import type { RegexSafetyResult } from './types';

/**
 * Computes the Luhn checksum on a numeric string.
 * Rejects strings shorter than 13 digits or containing non-digits.
 */
export function luhnCheck(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Validates credit card candidates for Visa, Mastercard, Amex, and Discover
 * using separator consistency, IIN/BIN prefix + length rules, and Luhn check.
 */
export function isValidCardCandidate(raw: string): boolean {
  const hasHyphen = raw.includes('-');
  const hasSpace = raw.includes(' ');
  if (hasHyphen && hasSpace) {
    return false;
  }

  // Enforce standard grouping if separators are used (prevents matching arbitrary logs)
  if (hasHyphen || hasSpace) {
    const sep = hasHyphen ? '-' : ' ';
    const groups = raw.split(sep).map((g) => g.length);
    const validGrouping =
      (groups.length === 4 && groups[0] === 4 && groups[1] === 4 && groups[2] === 4 && groups[3] === 4) ||
      (groups.length === 3 && groups[0] === 4 && groups[1] === 6 && groups[2] === 5) ||
      (groups.length === 4 && groups[0] === 4 && groups[1] === 4 && groups[2] === 4 && groups[3] === 1) ||
      (groups.length === 5 && groups[0] === 4 && groups[1] === 4 && groups[2] === 4 && groups[3] === 4 && groups[4] === 3);
    if (!validGrouping) {
      return false;
    }
  }

  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }

  // Reject all identical digits (e.g., 0000000000000000)
  if (/^(\d)\1+$/.test(digits)) {
    return false;
  }

  // Card network IIN & length checks (Visa, MC, Amex, Discover)
  const len = digits.length;
  const p2 = Number(digits.slice(0, 2));
  const p3 = Number(digits.slice(0, 3));
  const p4 = Number(digits.slice(0, 4));
  const p6 = Number(digits.slice(0, 6));

  const isVisa = digits.startsWith('4') && (len === 13 || len === 16 || len === 19);
  const isMastercard =
    len === 16 && ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720));
  const isAmex = len === 15 && (digits.startsWith('34') || digits.startsWith('37'));
  const isDiscover =
    (len === 16 || len === 19) &&
    (digits.startsWith('6011') ||
      digits.startsWith('65') ||
      (p3 >= 644 && p3 <= 649) ||
      (p6 >= 622126 && p6 <= 622925));

  if (!isVisa && !isMastercard && !isAmex && !isDiscover) {
    return false;
  }

  return luhnCheck(digits);
}

/**
 * Validates US SSN format according to SSA allocation constraints.
 */
export function isValidSsn(raw: string): boolean {
  const match = /^(\d{3})-(\d{2})-(\d{4})$/.exec(raw);
  if (!match) {
    return false;
  }
  const area = Number(match[1]);
  const group = Number(match[2]);
  const serial = Number(match[3]);

  if (area === 0 || area === 666 || area >= 900) {
    return false;
  }
  if (group === 0 || serial === 0) {
    return false;
  }
  return true;
}

const ASSET_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp', 'avif',
  'css', 'scss', 'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'map',
  'woff', 'woff2', 'ttf', 'otf', 'eot', 'pdf', 'zip', 'tar', 'gz',
  'log', 'txt', 'json', 'xml', 'yml', 'yaml', 'lock',
]);

/**
 * Filters out Retina asset names (@2x.png) and malformed email candidates.
 */
export function isValidEmail(raw: string): boolean {
  const atIdx = raw.indexOf('@');
  if (atIdx <= 0) {
    return false;
  }
  const local = raw.slice(0, atIdx);
  const domain = raw.slice(atIdx + 1).toLowerCase();
  if (local.length > 64 || domain.length > 253) {
    return false;
  }
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return false;
  }
  const parts = domain.split('.');
  if (parts.length < 2) {
    return false;
  }
  const tld = parts[parts.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    return false;
  }
  // Exclude common asset filenames like logo@2x.png
  if (/^\d+x$/i.test(parts[0]) && ASSET_EXTENSIONS.has(tld)) {
    return false;
  }
  if (ASSET_EXTENSIONS.has(tld) && parts.length === 2 && /^\d+x$/i.test(parts[0])) {
    return false;
  }
  return true;
}

const PHONE_CONTEXT_RE =
  /(?:phone|mobile|cell|tel|telephone|contact|whatsapp|msisdn|sms|call(?:er)?|fax)\b/i;

/**
 * Validates US, India, and E.164 phone numbers while rejecting timestamps,
 * order IDs, version strings, and UUID chunks.
 */
export function isValidPhoneCandidate(
  raw: string,
  fullText: string,
  start: number,
  end: number
): boolean {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return false;
  }
  if (/^(\d)\1+$/.test(digits)) {
    return false;
  }
  // Avoid matching pieces of UUIDs
  const prevChar = start > 0 ? fullText[start - 1] : '';
  const nextChar = end < fullText.length ? fullText[end] : '';
  if (prevChar === '-' || nextChar === '-') {
    return false;
  }

  // Check if candidate is part of a date/timestamp like 2026-12-17
  if (/^\d{4}[-/.]\d{2}[-/.]\d{2}$/.test(trimmed)) {
    return false;
  }

  const hasPlus = trimmed.startsWith('+');
  const hasSeparators = /[\s().-]/.test(trimmed);

  // Bare 10-digit unformatted numbers (e.g. Indian mobile 9876543210)
  // require phone-related context nearby to avoid flagging order IDs.
  if (!hasPlus && !hasSeparators) {
    if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
      return false;
    }
    const lineStart = fullText.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lookbackStart = Math.max(lineStart, start - 36);
    const context = fullText.slice(lookbackStart, start);
    return PHONE_CONTEXT_RE.test(context);
  }

  // Dotted numbers with 3 groups like 415.555.0132 must have exact 3-3-4 lengths
  if (trimmed.includes('.') && !hasPlus) {
    const dotGroups = trimmed.split('.');
    if (
      dotGroups.length !== 3 ||
      dotGroups[0].length !== 3 ||
      dotGroups[1].length !== 3 ||
      dotGroups[2].length !== 4
    ) {
      return false;
    }
  }

  // Formatted US/India numbers without '+' need at least 10 digits
  if (!hasPlus && digits.length < 10) {
    return false;
  }

  return true;
}

/**
 * Computes Shannon entropy in bits per character.
 */
export function calculateEntropy(value: string): number {
  if (!value) {
    return 0;
  }
  const counts = new Map<string, number>();
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  const len = value.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const NON_SECRET_PLACEHOLDERS = new Set([
  'true', 'false', 'null', 'undefined', 'none', 'nil', 'empty', 'nan',
  'redacted', 'masked', 'hidden', 'sanitized', 'censored', 'removed',
  'changeme', 'change_me', 'placeholder', 'example', 'sample', 'dummy',
  'your_api_key', 'your_secret', 'your_token', 'your_password',
  'expired', 'invalid', 'missing', 'required', 'present', 'absent',
  'valid', 'verified', 'revoked', 'unknown', 'default', 'bearer',
  'oauth', 'basic', 'digest', 'enabled', 'disabled', 'active', 'inactive',
  'success', 'failed', 'error', 'localhost', 'production', 'staging',
  'development', 'testing', 'password', 'secret', 'token', 'apikey', 'api_key',
]);

/**
 * Checks whether a key-value secret candidate has sufficient length and entropy
 * and is not a common boolean/status/placeholder value.
 */
export function isLikelySecretValue(rawValue: string, keyName = ''): boolean {
  const value = rawValue.trim();
  if (value.length < 6) {
    return false;
  }
  // Already redacted or bracketed template token
  if (/^\[[A-Z0-9_]+(?:_\d+)?\]$/.test(value) || /^<[^>]+>$/.test(value)) {
    return false;
  }
  // Mask characters only (*** or xxx)
  if (/^[*xX._-]+$/.test(value)) {
    return false;
  }
  const lower = value.toLowerCase();
  if (NON_SECRET_PLACEHOLDERS.has(lower)) {
    return false;
  }
  // Reject repeated single character like aaaaaaaa
  if (/^(.)\1+$/.test(value)) {
    return false;
  }

  const entropy = calculateEntropy(value);
  const lowerKey = keyName.toLowerCase();
  const isWeakKey = lowerKey === 'token' || lowerKey.endsWith('_token') || lowerKey.endsWith('token');

  // Stricter threshold for generic "token" keys to avoid harmless status strings
  if (isWeakKey) {
    if (value.length < 8) {
      return false;
    }
    if (entropy < 2.1 && !/[\d_-]/.test(value)) {
      return false;
    }
  } else if (entropy < 1.8 && value.length < 12) {
    return false;
  }

  return true;
}

function decodeBase64UrlPrefix(segment: string): string | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const base64 = padded + '='.repeat(padLen);
    if (typeof atob === 'function') {
      return atob(base64);
    }
    return Buffer.from(base64, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Validates JWT structure (3 dot-separated base64url segments, >= 24 chars,
 * and decoded header is JSON object starting with '{').
 */
export function isValidJwt(raw: string): boolean {
  if (raw.length < 24) {
    return false;
  }
  const parts = raw.split('.');
  if (parts.length !== 3) {
    return false;
  }
  if (!parts[0].startsWith('eyJ') || parts[1].length < 5 || parts[2].length < 5) {
    return false;
  }
  const decodedHeader = decodeBase64UrlPrefix(parts[0]);
  if (!decodedHeader) {
    return false;
  }
  return decodedHeader.trimStart().startsWith('{');
}

const VERSION_CONTEXT_RE =
  /(?:\b(?:version|ver|v|release|rel|build|sdk|protocol|schema|engine|driver|agent|runtime|client_version|api_version|app_version|java|jdk|node|python|spring|react|next|chrome|ubuntu|android|ios)\s*[:=\s"'/]*$)/i;

const IP_CONTEXT_RE =
  /(?:\b(?:ip|ipv4|addr|address|host|hostname|from|to|src|dst|source|dest|destination|client|server|remote|remote_addr|client_ip|x-forwarded-for|forwarded|node|peer|endpoint|bind|listen|connect(?:ing|ed)?)\b\s*[:=\s"'/]*$)/i;

/**
 * Validates IPv4 addresses while filtering out software version numbers (e.g., 1.0.2.4, v1.2.3.4).
 */
export function isValidIpv4(
  raw: string,
  fullText: string,
  start: number,
  end: number
): boolean {
  const octets = raw.split('.');
  if (octets.length !== 4) {
    return false;
  }
  const nums: number[] = [];
  for (const part of octets) {
    if (!/^\d{1,3}$/.test(part)) {
      return false;
    }
    // RFC-style: reject leading zeros like 01.02.03.04
    if (part.length > 1 && part.startsWith('0')) {
      return false;
    }
    const n = Number(part);
    if (n < 0 || n > 255) {
      return false;
    }
    nums.push(n);
  }

  // Reject 0.x.x.x (version numbers or unspecified 0.0.0.0)
  if (nums[0] === 0) {
    return false;
  }

  // Immediately prefixed with 'v' or 'V' (e.g. v1.0.2.4)
  if (start > 0 && (fullText[start - 1] === 'v' || fullText[start - 1] === 'V')) {
    const beforeV = start > 1 ? fullText[start - 2] : '';
    if (!beforeV || !/[a-zA-Z0-9_]/.test(beforeV)) {
      return false;
    }
  }

  // Suffix like -alpha, -beta, -rc.1, +build
  const after = fullText.slice(end, end + 10);
  if (/^(?:-(?:alpha|beta|rc|snapshot|dev|pre)|(?:\+build))/i.test(after)) {
    return false;
  }

  const lineStart = fullText.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const lookback = fullText.slice(Math.max(lineStart, start - 36), start);
  const hasIpContext = IP_CONTEXT_RE.test(lookback);
  const hasPortOrCidr = /^:\d{1,5}(?:\b|$)|^\/\d{1,2}(?:\b|$)/.test(after);

  if (VERSION_CONTEXT_RE.test(lookback) && !hasIpContext && !hasPortOrCidr) {
    return false;
  }

  // Heuristic for small version-like quads such as 1.0.2.4 or 2.1.0.3 without IP context/port
  const looksLikeSmallVersion =
    nums[0] <= 9 && nums[1] <= 20 && nums[2] <= 50 && nums[3] <= 50;
  if (looksLikeSmallVersion && !hasIpContext && !hasPortOrCidr) {
    return false;
  }

  return true;
}

/**
 * Validates IPv6 addresses (full, compressed, and IPv4-mapped), rejecting time strings and MAC addresses.
 */
export function isValidIpv6(raw: string): boolean {
  if (!raw.includes(':') || raw === '::') {
    return false;
  }
  // Reject 6-byte MAC address format (xx:xx:xx:xx:xx:xx)
  if (/^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(raw)) {
    return false;
  }

  // Strip optional zone index like %eth0
  const zoneIdx = raw.indexOf('%');
  const addr = zoneIdx >= 0 ? raw.slice(0, zoneIdx) : raw;

  const doubleColonParts = addr.split('::');
  if (doubleColonParts.length > 2) {
    return false;
  }

  const validateGroup = (g: string): boolean => /^[0-9a-fA-F]{1,4}$/.test(g);
  const validateEmbeddedIpv4 = (tail: string): boolean => {
    const octets = tail.split('.');
    if (octets.length !== 4) {
      return false;
    }
    return octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255);
  };

  if (doubleColonParts.length === 2) {
    const [left, right] = doubleColonParts;
    const leftGroups = left ? left.split(':') : [];
    const rightGroups = right ? right.split(':') : [];

    let embeddedIpv4Slots = 0;
    if (rightGroups.length > 0 && rightGroups[rightGroups.length - 1].includes('.')) {
      const last = rightGroups.pop()!;
      if (!validateEmbeddedIpv4(last)) {
        return false;
      }
      embeddedIpv4Slots = 2;
    }

    if (!leftGroups.every(validateGroup) || !rightGroups.every(validateGroup)) {
      return false;
    }

    const totalGroups = leftGroups.length + rightGroups.length + embeddedIpv4Slots;
    return totalGroups <= 7;
  }

  const groups = addr.split(':');
  let embeddedIpv4Slots = 0;
  if (groups[groups.length - 1].includes('.')) {
    const last = groups.pop()!;
    if (!validateEmbeddedIpv4(last)) {
      return false;
    }
    embeddedIpv4Slots = 2;
  }

  if (groups.length + embeddedIpv4Slots !== 8) {
    return false;
  }
  return groups.every(validateGroup);
}

export interface ParsedCustomRegex {
  pattern: string;
  flags: string;
  isSlashLiteral: boolean;
  hasTrailingFlags: boolean;
}

/**
 * Normalizes custom regex input, unwrapping JS-style /pattern/flags literals
 * (e.g. /PROJ-\d+/gi) while preserving raw path patterns like /api/v1/users.
 */
export function parseCustomRegexInput(
  rawPattern: string,
  caseSensitive = false
): ParsedCustomRegex {
  const trimmed = rawPattern.trim();
  const literalWithFlags = /^\/((?:[^/\\]|\\.|\[(?:[^\]\\]|\\.)*\])+)\/([gimsuy]+)$/.exec(
    trimmed
  );
  if (literalWithFlags) {
    const body = literalWithFlags[1];
    const explicitFlags = literalWithFlags[2].replace(/y/g, '');
    const flagSet = new Set<string>(['g']);
    for (const ch of explicitFlags) {
      if ('gimsu'.includes(ch)) {
        flagSet.add(ch);
      }
    }
    if (!caseSensitive) {
      flagSet.add('i');
    }
    return {
      pattern: body,
      flags: Array.from(flagSet).join(''),
      isSlashLiteral: true,
      hasTrailingFlags: true,
    };
  }

  const slashWrappedOnly = /^\/((?:[^/\\]|\\.|\[(?:[^\]\\]|\\.)*\])+)\/$/.test(trimmed);
  return {
    pattern: trimmed,
    flags: caseSensitive ? 'g' : 'gi',
    isSlashLiteral: slashWrappedOnly,
    hasTrailingFlags: false,
  };
}

/**
 * Static ReDoS safety analyzer for user-supplied custom regular expressions.
 * Detects syntax errors and catastrophic backtracking patterns (nested quantifiers,
 * quantified wildcard alternations, etc.).
 */
export function validateCustomRegex(pattern: string, flags = 'g'): RegexSafetyResult {
  if (!pattern || pattern.trim().length === 0) {
    return { safe: false, reason: 'Pattern cannot be empty.' };
  }
  if (pattern.length > 500) {
    return { safe: false, reason: 'Pattern exceeds 500 character limit.' };
  }

  const parsed = parseCustomRegexInput(pattern, !flags.includes('i'));
  const body = parsed.pattern;

  const cleanFlags = Array.from(new Set(parsed.flags.split(''))).join('');
  if (/[^gimsuy]/.test(cleanFlags)) {
    return { safe: false, reason: 'Unsupported RegExp flags.' };
  }

  try {
    const testRe = new RegExp(body, cleanFlags);
    // Reject patterns that match the empty string (e.g. ".*", "a*")
    const nonGlobalFlags = cleanFlags.replace(/g/g, '');
    if (new RegExp(`^(?:${body})$`, nonGlobalFlags).test('')) {
      return {
        safe: false,
        reason: 'Pattern matches empty strings; make it require at least one character.',
      };
    }
    void testRe;
  } catch (err) {
    return {
      safe: false,
      reason: err instanceof Error ? err.message : 'Invalid regular expression syntax.',
    };
  }

  // Strip escaped characters and character classes to inspect group/quantifier nesting cleanly
  let depth = 0;
  const groupHasAnyQuantifier: boolean[] = [false];
  const groupHasUnboundedQuantifier: boolean[] = [false];
  let inCharClass = false;
  let lastTokenWasGroupEnd = false;
  let lastClosedHadAnyQ = false;
  let lastClosedHadUnboundedQ = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];

    if (ch === '\\') {
      lastTokenWasGroupEnd = false;
      i++; // Skip escaped char
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      lastTokenWasGroupEnd = false;
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      lastTokenWasGroupEnd = false;
      continue;
    }

    if (ch === '(') {
      depth++;
      if (depth > 10) {
        return { safe: false, reason: 'Group nesting too deep (max 10).' };
      }
      groupHasAnyQuantifier[depth] = false;
      groupHasUnboundedQuantifier[depth] = false;
      lastTokenWasGroupEnd = false;
      continue;
    }

    if (ch === ')') {
      const innerAny = groupHasAnyQuantifier[depth] ?? false;
      const innerUnbounded = groupHasUnboundedQuantifier[depth] ?? false;
      depth = Math.max(0, depth - 1);
      if (innerAny && depth > 0) {
        groupHasAnyQuantifier[depth] = true;
      }
      if (innerUnbounded && depth > 0) {
        groupHasUnboundedQuantifier[depth] = true;
      }
      lastTokenWasGroupEnd = true;
      lastClosedHadAnyQ = innerAny;
      lastClosedHadUnboundedQ = innerUnbounded;
      continue;
    }

    const isQuantifierStart = ch === '+' || ch === '*' || ch === '{';
    if (isQuantifierStart) {
      let isActualQuantifier = ch === '+' || ch === '*';
      let isUnbounded = ch === '+' || ch === '*';
      let isSmallFixedRepeat = false;

      if (ch === '{') {
        const rest = body.slice(i);
        const braceMatch = /^\{(\d+)(?:,(\d*))?\}/.exec(rest);
        if (braceMatch) {
          isActualQuantifier = true;
          const minVal = Number(braceMatch[1]);
          const maxPart = braceMatch[2];
          if (maxPart === undefined) {
            isUnbounded = false;
            isSmallFixedRepeat = minVal <= 6;
          } else if (maxPart === '') {
            isUnbounded = true;
          } else {
            const maxVal = Number(maxPart);
            isUnbounded = maxVal - minVal > 10;
          }
          i += braceMatch[0].length - 1;
        }
      }

      if (isActualQuantifier) {
        if (lastTokenWasGroupEnd) {
          if (lastClosedHadUnboundedQ || (lastClosedHadAnyQ && !isSmallFixedRepeat)) {
            return {
              safe: false,
              reason:
                'Potential ReDoS risk: nested quantifiers inside a repeated group (e.g. (a+)+).',
            };
          }
        }
        if (depth > 0) {
          groupHasAnyQuantifier[depth] = true;
          if (isUnbounded) {
            groupHasUnboundedQuantifier[depth] = true;
          }
        }
        // Skip optional lazy '?'
        if (body[i + 1] === '?') {
          i++;
        }
      }
      lastTokenWasGroupEnd = false;
      continue;
    }

    lastTokenWasGroupEnd = false;
  }

  // Catch classic overlapping alternation inside repeated group: (a|a)+, (\w|a)*, (.|\s)+
  if (/\((?:\?:)?[^()]*\|[^()]*\)\s*[+*]/.test(body)) {
    const altGroupRegex = /\((?:\?:)?([^()]*\|[^()]*)\)\s*(?:[+*]|\{\d+,\})/g;
    let m: RegExpExecArray | null;
    while ((m = altGroupRegex.exec(body)) !== null) {
      const altBody = m[1];
      if (/[.*+\\[\]]/.test(altBody)) {
        return {
          safe: false,
          reason:
            'Potential ReDoS risk: quantified alternation containing wildcards or character classes.',
        };
      }
    }
  }

  return { safe: true };
}
