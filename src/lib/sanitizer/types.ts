export type RuleCategory = 'pii' | 'secrets' | 'network' | 'custom';

export type RedactionMode = 'deterministic' | 'static' | 'partial';

export type JsonFormatMode = 'preserve' | 'pretty' | 'minify';

export interface RawCandidateMatch {
  start: number;
  end: number;
  rawValue: string;
  ruleId: string;
  ruleName: string;
  category: RuleCategory;
  tokenLabel: string;
  priority: number;
}

export interface DetectionRule {
  id: string;
  name: string;
  description: string;
  category: RuleCategory;
  tokenLabel: string;
  priority: number;
  enabledByDefault: boolean;
  example: string;
  findMatches: (text: string) => RawCandidateMatch[];
}

export interface CustomRule {
  id: string;
  label: string;
  pattern: string;
  isRegex: boolean;
  caseSensitive?: boolean;
  enabled: boolean;
}

export interface ResolvedMatch {
  start: number;
  end: number;
  rawValue: string;
  replacement: string;
  ruleId: string;
  ruleName: string;
  category: RuleCategory;
  tokenLabel: string;
}

export type OutputSegment =
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'redacted';
      text: string;
      original: string;
      ruleId: string;
      ruleName: string;
      category: RuleCategory;
      tokenLabel: string;
    };

export interface MappingEntry {
  placeholder: string;
  original: string;
  category: RuleCategory;
  ruleId: string;
  ruleName: string;
  tokenLabel: string;
  count: number;
}

export interface RuleBreakdown {
  ruleId: string;
  ruleName: string;
  tokenLabel: string;
  category: RuleCategory;
  count: number;
}

export interface SanitizeStats {
  totalRedactions: number;
  byCategory: Record<RuleCategory, number>;
  byRule: RuleBreakdown[];
  durationMs: number;
  isJson: boolean;
  jsonValidAfter: boolean | null;
}

export interface SanitizeOptions {
  mode: RedactionMode;
  enabledRuleIds: string[];
  customRules: CustomRule[];
  jsonAware?: boolean;
  jsonFormat?: JsonFormatMode;
}

export interface SanitizeResult {
  output: string;
  segments: OutputSegment[];
  matches: ResolvedMatch[];
  mapping: Record<string, MappingEntry>;
  stats: SanitizeStats;
  warnings: string[];
}

export interface RegexSafetyResult {
  safe: boolean;
  reason?: string;
}

export interface RestoreSegment {
  type: 'text' | 'restored';
  text: string;
  placeholder?: string;
  category?: RuleCategory;
}

export interface RestoreResult {
  output: string;
  segments: RestoreSegment[];
  restoredCount: number;
  matchedPlaceholders: string[];
  unmatchedPlaceholders: string[];
}
