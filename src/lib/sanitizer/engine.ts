import { sanitizeJsonText, tryParseJsonObjectOrArray } from './json-aware';
import { normalizeTokenLabel, ReplacementTracker } from './masking';
import { BUILTIN_RULE_MAP } from './rules';
import type {
  CustomRule,
  DetectionRule,
  MappingEntry,
  OutputSegment,
  RawCandidateMatch,
  ResolvedMatch,
  RestoreResult,
  RestoreSegment,
  RuleBreakdown,
  RuleCategory,
  SanitizeOptions,
  SanitizeResult,
} from './types';
import { parseCustomRegexInput, validateCustomRegex } from './validators';

interface CompiledCustomRule {
  rule: CustomRule;
  tokenLabel: string;
  regex: RegExp;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileCustomRules(
  customRules: CustomRule[]
): { compiled: CompiledCustomRule[]; warnings: string[] } {
  const compiled: CompiledCustomRule[] = [];
  const warnings: string[] = [];

  for (const rule of customRules) {
    if (!rule.enabled || !rule.pattern.trim()) {
      continue;
    }

    const tokenLabel = normalizeTokenLabel(rule.label);
    const flags = rule.caseSensitive ? 'g' : 'gi';

    if (rule.isRegex) {
      const parsed = parseCustomRegexInput(rule.pattern, Boolean(rule.caseSensitive));
      const safety = validateCustomRegex(rule.pattern, parsed.flags);
      if (!safety.safe) {
        warnings.push(
          `Skipped custom regex "${rule.label || rule.pattern}": ${safety.reason ?? 'Unsafe pattern'}`
        );
        continue;
      }
      try {
        compiled.push({
          rule,
          tokenLabel,
          regex: new RegExp(parsed.pattern, parsed.flags),
        });
      } catch (err) {
        warnings.push(
          `Skipped invalid regex "${rule.label || rule.pattern}": ${err instanceof Error ? err.message : 'Invalid syntax'}`
        );
      }
    } else {
      compiled.push({
        rule,
        tokenLabel,
        regex: new RegExp(escapeRegExp(rule.pattern.trim()), flags),
      });
    }
  }

  return { compiled, warnings };
}

function findCustomMatches(text: string, compiled: CompiledCustomRule[]): RawCandidateMatch[] {
  const matches: RawCandidateMatch[] = [];

  for (const item of compiled) {
    const re = new RegExp(item.regex.source, item.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      matches.push({
        start: m.index,
        end: m.index + m[0].length,
        rawValue: m[0],
        ruleId: `custom:${item.rule.id}`,
        ruleName: item.rule.label.trim() || 'Custom Rule',
        category: 'custom',
        tokenLabel: item.tokenLabel,
        priority: 400,
      });
    }
  }

  return matches;
}

/**
 * Resolves overlapping candidate matches deterministically using:
 * 1) Higher priority wins (Secrets/URIs > PII > Custom > Network)
 * 2) Longest match wins
 * 3) Earlier start index wins
 * 4) Rule ID tie-breaker
 *
 * Uses binary-search interval insertion for O(k log k) runtime on large logs.
 */
export function resolveOverlaps(candidates: RawCandidateMatch[]): RawCandidateMatch[] {
  if (candidates.length === 0) {
    return [];
  }

  // Keep enclosing built-in PII/Secret matches intact when a custom rule only matches
  // a shorter substring inside them (e.g. keyword "acme" inside "alice@acme.io").
  // Equal-length or larger custom rules keep priority 400 and override built-ins.
  const builtinMatches = candidates.filter((c) => c.category !== 'custom');
  const filtered =
    builtinMatches.length === 0
      ? candidates
      : candidates.filter((cand) => {
          if (cand.category !== 'custom') {
            return true;
          }
          const candLen = cand.end - cand.start;
          return !builtinMatches.some(
            (b) =>
              b.start <= cand.start &&
              b.end >= cand.end &&
              b.end - b.start > candLen
          );
        });

  const sorted = [...filtered].sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) {
      return lenDiff;
    }
    if (a.start !== b.start) {
      return a.start - b.start;
    }
    return a.ruleId.localeCompare(b.ruleId);
  });

  const accepted: RawCandidateMatch[] = [];

  for (const cand of sorted) {
    if (cand.end <= cand.start) {
      continue;
    }

    // Binary search insertion position in `accepted` ordered by `start`
    let lo = 0;
    let hi = accepted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (accepted[mid].start < cand.start) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    const overlapsPrev = lo > 0 && accepted[lo - 1].end > cand.start;
    const overlapsNext = lo < accepted.length && cand.end > accepted[lo].start;

    if (!overlapsPrev && !overlapsNext) {
      accepted.splice(lo, 0, cand);
    }
  }

  return accepted;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function sanitizeText(text: string, options: SanitizeOptions): SanitizeResult {
  const startedAt = nowMs();

  const byCategory: Record<RuleCategory, number> = {
    pii: 0,
    secrets: 0,
    network: 0,
    custom: 0,
  };

  if (!text) {
    return {
      output: '',
      segments: [],
      matches: [],
      mapping: {},
      stats: {
        totalRedactions: 0,
        byCategory,
        byRule: [],
        durationMs: 0,
        isJson: false,
        jsonValidAfter: null,
      },
      warnings: [],
    };
  }

  const activeBuiltinRules: DetectionRule[] = [];
  const enabledSet = new Set(options.enabledRuleIds);
  for (const ruleId of enabledSet) {
    const rule = BUILTIN_RULE_MAP.get(ruleId);
    if (rule) {
      activeBuiltinRules.push(rule);
    }
  }

  const { compiled: compiledCustomRules, warnings } = compileCustomRules(options.customRules);
  const tracker = new ReplacementTracker(options.mode);
  const mapping: Record<string, MappingEntry> = {};
  const ruleCounts = new Map<string, RuleBreakdown>();

  const applyMatchesToString = (
    input: string,
    extraCandidates: RawCandidateMatch[] = []
  ): OutputSegment[] => {
    const candidates: RawCandidateMatch[] = [...extraCandidates];
    for (const rule of activeBuiltinRules) {
      candidates.push(...rule.findMatches(input));
    }
    if (compiledCustomRules.length > 0) {
      candidates.push(...findCustomMatches(input, compiledCustomRules));
    }

    const resolved = resolveOverlaps(candidates);
    if (resolved.length === 0) {
      return input ? [{ type: 'text', text: input }] : [];
    }

    const segs: OutputSegment[] = [];
    let cursor = 0;

    for (const item of resolved) {
      if (item.start > cursor) {
        segs.push({ type: 'text', text: input.slice(cursor, item.start) });
      }

      const replacement = tracker.resolveReplacement(item.rawValue, item.tokenLabel);

      byCategory[item.category] += 1;
      const existingRuleStat = ruleCounts.get(item.ruleId);
      if (existingRuleStat) {
        existingRuleStat.count += 1;
      } else {
        ruleCounts.set(item.ruleId, {
          ruleId: item.ruleId,
          ruleName: item.ruleName,
          tokenLabel: item.tokenLabel,
          category: item.category,
          count: 1,
        });
      }

      if (options.mode === 'deterministic') {
        const existingMapping = mapping[replacement];
        if (existingMapping) {
          existingMapping.count += 1;
        } else {
          mapping[replacement] = {
            placeholder: replacement,
            original: item.rawValue,
            category: item.category,
            ruleId: item.ruleId,
            ruleName: item.ruleName,
            tokenLabel: item.tokenLabel,
            count: 1,
          };
        }
      }

      segs.push({
        type: 'redacted',
        text: replacement,
        original: item.rawValue,
        ruleId: item.ruleId,
        ruleName: item.ruleName,
        category: item.category,
        tokenLabel: item.tokenLabel,
      });

      cursor = item.end;
    }

    if (cursor < input.length) {
      segs.push({ type: 'text', text: input.slice(cursor) });
    }

    return segs;
  };

  const jsonCheck = options.jsonAware !== false ? tryParseJsonObjectOrArray(text) : { valid: false as const };
  let segments: OutputSegment[];

  if (jsonCheck.valid) {
    const jsonFormat = options.jsonFormat ?? 'preserve';
    const secretKvEnabled = enabledSet.has('secret_kv');
    segments = sanitizeJsonText(
      text,
      jsonCheck.parsed,
      jsonFormat,
      secretKvEnabled,
      applyMatchesToString
    );
  } else {
    segments = applyMatchesToString(text);
  }

  let output = '';
  const finalMatches: ResolvedMatch[] = [];
  for (const seg of segments) {
    const startOffset = output.length;
    output += seg.text;
    if (seg.type === 'redacted') {
      finalMatches.push({
        start: startOffset,
        end: output.length,
        rawValue: seg.original,
        replacement: seg.text,
        ruleId: seg.ruleId,
        ruleName: seg.ruleName,
        category: seg.category,
        tokenLabel: seg.tokenLabel,
      });
    }
  }

  let jsonValidAfter: boolean | null = null;
  if (jsonCheck.valid) {
    try {
      JSON.parse(output);
      jsonValidAfter = true;
    } catch {
      jsonValidAfter = false;
      warnings.push('JSON syntax check after redaction failed; verify custom rules.');
    }
  }

  const byRule = Array.from(ruleCounts.values()).sort((a, b) => b.count - a.count);
  const totalRedactions = finalMatches.length;

  return {
    output,
    segments,
    matches: finalMatches,
    mapping,
    stats: {
      totalRedactions,
      byCategory,
      byRule,
      durationMs: Math.max(0, Math.round((nowMs() - startedAt) * 100) / 100),
      isJson: jsonCheck.valid,
      jsonValidAfter,
    },
    warnings,
  };
}

/**
 * Single-pass restoration of deterministic placeholders back to original local values.
 */
export function restoreText(
  sanitizedText: string,
  mapping: Record<string, MappingEntry>
): RestoreResult {
  if (!sanitizedText) {
    return {
      output: '',
      segments: [],
      restoredCount: 0,
      matchedPlaceholders: [],
      unmatchedPlaceholders: [],
    };
  }

  const keys = Object.keys(mapping).sort((a, b) => b.length - a.length);
  if (keys.length === 0) {
    const unmatched = Array.from(
      new Set(sanitizedText.match(/\[[A-Z0-9_]+_\d+\]/g) ?? [])
    );
    return {
      output: sanitizedText,
      segments: [{ type: 'text', text: sanitizedText }],
      restoredCount: 0,
      matchedPlaceholders: [],
      unmatchedPlaceholders: unmatched,
    };
  }

  const pattern = keys.map(escapeRegExp).join('|');
  const re = new RegExp(pattern, 'g');

  const segments: RestoreSegment[] = [];
  const matchedSet = new Set<string>();
  let restoredCount = 0;
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(sanitizedText)) !== null) {
    const placeholder = m[0];
    const entry = mapping[placeholder];
    if (!entry) {
      continue;
    }

    if (m.index > cursor) {
      segments.push({ type: 'text', text: sanitizedText.slice(cursor, m.index) });
    }
    segments.push({
      type: 'restored',
      text: entry.original,
      placeholder,
      category: entry.category,
    });
    matchedSet.add(placeholder);
    restoredCount += 1;
    cursor = m.index + placeholder.length;
  }

  if (cursor < sanitizedText.length) {
    segments.push({ type: 'text', text: sanitizedText.slice(cursor) });
  }

  const output = segments.map((s) => s.text).join('');
  const remainingTokens = output.match(/\[[A-Z0-9_]+_\d+\]/g) ?? [];
  const unmatchedPlaceholders = Array.from(
    new Set(remainingTokens.filter((tok) => !mapping[tok]))
  );

  return {
    output,
    segments,
    restoredCount,
    matchedPlaceholders: Array.from(matchedSet),
    unmatchedPlaceholders,
  };
}
