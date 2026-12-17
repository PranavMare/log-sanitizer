import { SECRET_JSON_KEY_RE } from './rules';
import type {
  JsonFormatMode,
  OutputSegment,
  RawCandidateMatch,
} from './types';
import { isLikelySecretValue } from './validators';

export interface JsonStringToken {
  start: number;
  end: number;
  enclosingKey?: string;
}

export function tryParseJsonObjectOrArray(
  text: string
): { valid: true; parsed: unknown } | { valid: false } {
  const trimmed = text.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return { valid: false };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed !== null && typeof parsed === 'object') {
      return { valid: true, parsed };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

/**
 * Single-pass scanner over valid JSON that locates all string value tokens
 * along with their enclosing object property key (if any).
 */
export function scanJsonValueStrings(text: string): JsonStringToken[] {
  const tokens: JsonStringToken[] = [];
  type Frame =
    | { type: 'object'; expectKey: boolean; lastKey: string | null }
    | { type: 'array' };
  const stack: Frame[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      continue;
    }
    if (ch === '{') {
      stack.push({ type: 'object', expectKey: true, lastKey: null });
      continue;
    }
    if (ch === '}') {
      stack.pop();
      continue;
    }
    if (ch === '[') {
      stack.push({ type: 'array' });
      continue;
    }
    if (ch === ']') {
      stack.pop();
      continue;
    }
    if (ch === ',') {
      const top = stack[stack.length - 1];
      if (top && top.type === 'object') {
        top.expectKey = true;
        top.lastKey = null;
      }
      continue;
    }
    if (ch === ':') {
      const top = stack[stack.length - 1];
      if (top && top.type === 'object') {
        top.expectKey = false;
      }
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === '\\') {
          j += 2;
          continue;
        }
        if (text[j] === '"') {
          break;
        }
        j++;
      }
      const end = j + 1;
      const top = stack[stack.length - 1];
      if (top && top.type === 'object' && top.expectKey) {
        top.lastKey = JSON.parse(text.slice(i, end)) as string;
      } else {
        tokens.push({
          start: i,
          end,
          enclosingKey: top && top.type === 'object' ? (top.lastKey ?? undefined) : undefined,
        });
      }
      i = j;
    }
  }

  return tokens;
}

export type StringSanitizerFn = (
  value: string,
  extraCandidates?: RawCandidateMatch[]
) => OutputSegment[];

function buildSecretKeyCandidate(
  value: string,
  enclosingKey: string | undefined,
  secretKvEnabled: boolean
): RawCandidateMatch[] {
  if (
    !secretKvEnabled ||
    !enclosingKey ||
    !SECRET_JSON_KEY_RE.test(enclosingKey) ||
    !isLikelySecretValue(value, enclosingKey)
  ) {
    return [];
  }
  return [
    {
      start: 0,
      end: value.length,
      rawValue: value,
      ruleId: 'secret_kv',
      ruleName: 'Key-Value Secrets',
      category: 'secrets',
      tokenLabel: 'SECRET',
      priority: 290,
    },
  ];
}

function escapeJsonStringContent(str: string): string {
  // JSON.stringify guarantees valid JSON escaping; strip surrounding quotes
  return JSON.stringify(str).slice(1, -1);
}

function pushTextSegment(segments: OutputSegment[], text: string): void {
  if (!text) {
    return;
  }
  const prev = segments[segments.length - 1];
  if (prev && prev.type === 'text') {
    prev.text += text;
  } else {
    segments.push({ type: 'text', text });
  }
}

export function sanitizeJsonText(
  text: string,
  parsed: unknown,
  format: JsonFormatMode,
  secretKvEnabled: boolean,
  sanitizeString: StringSanitizerFn
): OutputSegment[] {
  if (format === 'preserve') {
    const tokens = scanJsonValueStrings(text);
    const segments: OutputSegment[] = [];
    let cursor = 0;

    for (const token of tokens) {
      if (token.start > cursor) {
        pushTextSegment(segments, text.slice(cursor, token.start));
      }

      const rawToken = text.slice(token.start, token.end);
      const decoded = JSON.parse(rawToken) as string;
      const extra = buildSecretKeyCandidate(decoded, token.enclosingKey, secretKvEnabled);
      const innerSegments = sanitizeString(decoded, extra);

      const hasRedaction = innerSegments.some((s) => s.type === 'redacted');
      if (!hasRedaction) {
        // Keep exact original literal representation when untouched
        pushTextSegment(segments, rawToken);
      } else {
        pushTextSegment(segments, '"');
        for (const seg of innerSegments) {
          if (seg.type === 'text') {
            pushTextSegment(segments, escapeJsonStringContent(seg.text));
          } else {
            segments.push({
              ...seg,
              text: escapeJsonStringContent(seg.text),
            });
          }
        }
        pushTextSegment(segments, '"');
      }

      cursor = token.end;
    }

    if (cursor < text.length) {
      pushTextSegment(segments, text.slice(cursor));
    }

    return segments;
  }

  // Pretty-print or Minify JSON traversal emitting exact OutputSegment[]
  const pretty = format === 'pretty';
  const segments: OutputSegment[] = [];

  function writeValue(val: unknown, depth: number, enclosingKey?: string): void {
    if (val === null) {
      pushTextSegment(segments, 'null');
      return;
    }
    if (typeof val === 'boolean' || typeof val === 'number') {
      pushTextSegment(segments, String(val));
      return;
    }
    if (typeof val === 'string') {
      const extra = buildSecretKeyCandidate(val, enclosingKey, secretKvEnabled);
      const innerSegments = sanitizeString(val, extra);
      pushTextSegment(segments, '"');
      for (const seg of innerSegments) {
        if (seg.type === 'text') {
          pushTextSegment(segments, escapeJsonStringContent(seg.text));
        } else {
          segments.push({
            ...seg,
            text: escapeJsonStringContent(seg.text),
          });
        }
      }
      pushTextSegment(segments, '"');
      return;
    }
    if (Array.isArray(val)) {
      if (val.length === 0) {
        pushTextSegment(segments, '[]');
        return;
      }
      pushTextSegment(segments, pretty ? '[\n' : '[');
      const indent = pretty ? '  '.repeat(depth + 1) : '';
      const closeIndent = pretty ? '  '.repeat(depth) : '';
      for (let i = 0; i < val.length; i++) {
        if (pretty) {
          pushTextSegment(segments, indent);
        }
        writeValue(val[i], depth + 1);
        if (i < val.length - 1) {
          pushTextSegment(segments, pretty ? ',\n' : ',');
        } else if (pretty) {
          pushTextSegment(segments, '\n');
        }
      }
      pushTextSegment(segments, `${closeIndent}]`);
      return;
    }
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      if (entries.length === 0) {
        pushTextSegment(segments, '{}');
        return;
      }
      pushTextSegment(segments, pretty ? '{\n' : '{');
      const indent = pretty ? '  '.repeat(depth + 1) : '';
      const closeIndent = pretty ? '  '.repeat(depth) : '';
      for (let i = 0; i < entries.length; i++) {
        const [k, v] = entries[i];
        if (pretty) {
          pushTextSegment(segments, indent);
        }
        pushTextSegment(segments, `${JSON.stringify(k)}${pretty ? ': ' : ':'}`);
        writeValue(v, depth + 1, k);
        if (i < entries.length - 1) {
          pushTextSegment(segments, pretty ? ',\n' : ',');
        } else if (pretty) {
          pushTextSegment(segments, '\n');
        }
      }
      pushTextSegment(segments, `${closeIndent}}`);
    }
  }

  writeValue(parsed, 0);
  return segments;
}
