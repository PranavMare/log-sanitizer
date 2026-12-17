import type { DetectionRule, RawCandidateMatch } from './types';
import {
  isLikelySecretValue,
  isValidCardCandidate,
  isValidEmail,
  isValidIpv4,
  isValidIpv6,
  isValidJwt,
  isValidPhoneCandidate,
  isValidSsn,
} from './validators';

function collectRegexMatches(
  text: string,
  regex: RegExp,
  rule: Omit<DetectionRule, 'findMatches'>,
  options?: {
    captureGroup?: number;
    validate?: (value: string, start: number, end: number) => boolean;
    trimTrailingChars?: string;
  }
): RawCandidateMatch[] {
  const results: RawCandidateMatch[] = [];
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, flags);
  const group = options?.captureGroup ?? 0;

  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }

    let rawValue = group === 0 ? match[0] : match[group];
    if (!rawValue) {
      continue;
    }

    let start = match.index;
    if (group > 0) {
      const offsetInFull = match[0].indexOf(rawValue);
      if (offsetInFull < 0) {
        continue;
      }
      start = match.index + offsetInFull;
    }
    let end = start + rawValue.length;

    if (options?.trimTrailingChars) {
      while (end > start && options.trimTrailingChars.includes(rawValue[rawValue.length - 1])) {
        rawValue = rawValue.slice(0, -1);
        end -= 1;
      }
    }

    if (!rawValue) {
      continue;
    }

    if (options?.validate && !options.validate(rawValue, start, end)) {
      continue;
    }

    results.push({
      start,
      end,
      rawValue,
      ruleId: rule.id,
      ruleName: rule.name,
      category: rule.category,
      tokenLabel: rule.tokenLabel,
      priority: rule.priority,
    });
  }

  return results;
}

export const BUILTIN_RULES: DetectionRule[] = [
  // =====================
  // Personal Info (PII)
  // =====================
  {
    id: 'email',
    name: 'Email Addresses',
    description: 'Detects email addresses while ignoring @2x asset filenames.',
    category: 'pii',
    tokenLabel: 'EMAIL',
    priority: 200,
    enabledByDefault: true,
    example: 'alice.chen@acme.io',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\b[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,15}\b/g,
        this,
        {
          validate: (val) => isValidEmail(val),
        }
      );
    },
  },
  {
    id: 'phone',
    name: 'Phone Numbers',
    description: 'Detects US, India, and E.164 international phone numbers.',
    category: 'pii',
    tokenLabel: 'PHONE',
    priority: 190,
    enabledByDefault: true,
    example: '+1-415-555-0199 / +91 98765 43210',
    findMatches(text) {
      const patterns = [
        // E.164 / '+' prefixed international numbers (supports +1 (415) 555-0199, +91 98765 43210)
        /(?<![\w.])\+[1-9]\d{0,2}[\s.-]\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?![\w.-])/g,
        /(?<![\w.])\+[1-9](?:[\s.-]?\d){6,14}(?![\w.-])/g,
        // US formatted phone numbers
        /(?<![\w.-])(?:\(\d{3}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?![\w.-])/g,
        // India formatted or contextual 10-digit numbers
        /(?<![\w.-])(?:(?:91|0)[\s.-])?[6-9]\d{4}[\s.-]\d{5}(?![\w.-])/g,
        /(?<![\w.-])[6-9]\d{9}(?![\w.-])/g,
      ];

      const rawMatches: RawCandidateMatch[] = [];
      for (const p of patterns) {
        rawMatches.push(
          ...collectRegexMatches(text, p, this, {
            validate: (val, start, end) => isValidPhoneCandidate(val, text, start, end),
          })
        );
      }

      // Deduplicate phone sub-matches (e.g. keep +1 (415) 555-0199 over (415) 555-0199)
      rawMatches.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
      const selected: RawCandidateMatch[] = [];
      for (const m of rawMatches) {
        const overlaps = selected.some((s) => !(m.end <= s.start || m.start >= s.end));
        if (!overlaps) {
          selected.push(m);
        }
      }
      return selected;
    },
  },
  {
    id: 'ssn',
    name: 'Social Security Numbers',
    description: 'Detects US SSNs validated against SSA area/group/serial bounds.',
    category: 'pii',
    tokenLabel: 'SSN',
    priority: 210,
    enabledByDefault: true,
    example: '412-55-8291',
    findMatches(text) {
      return collectRegexMatches(text, /(?<![\w.-])\d{3}-\d{2}-\d{4}(?![\w.-])/g, this, {
        validate: (val) => isValidSsn(val),
      });
    },
  },
  {
    id: 'credit_card',
    name: 'Credit Cards',
    description: 'Detects Visa, Mastercard, Amex, and Discover with Luhn checksum.',
    category: 'pii',
    tokenLabel: 'CARD',
    priority: 220,
    enabledByDefault: true,
    example: '4532-0151-1283-0366',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /(?<![\w.-])\d(?:[ -]?\d){12,18}(?![\w.-])/g,
        this,
        {
          validate: (val) => isValidCardCandidate(val),
        }
      );
    },
  },

  // =====================
  // Secrets & Auth
  // =====================
  {
    id: 'private_key',
    name: 'Private Key Blocks',
    description: 'Detects PEM RSA, EC, OpenSSH, and PKCS8 private key blocks.',
    category: 'secrets',
    tokenLabel: 'PRIVATE_KEY',
    priority: 360,
    enabledByDefault: true,
    example: '-----BEGIN PRIVATE KEY-----...',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /-----BEGIN (?:[A-Z0-9 ]{1,30} )?PRIVATE KEY-----[\s\S]{1,16384}?-----END (?:[A-Z0-9 ]{1,30} )?PRIVATE KEY-----/g,
        this
      );
    },
  },
  {
    id: 'db_uri',
    name: 'Database Connection URIs',
    description: 'Detects Postgres, MongoDB, MySQL, Redis, AMQP, and JDBC URIs.',
    category: 'secrets',
    tokenLabel: 'DB_URI',
    priority: 350,
    enabledByDefault: true,
    example: 'postgres://admin:pass@db.internal:5432/prod',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\b(?:jdbc:)?(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|mssql|cockroachdb):\/\/[^\s"'`<>)}\]]{4,512}/gi,
        this,
        { trimTrailingChars: '.,' }
      );
    },
  },
  {
    id: 'jwt',
    name: 'JSON Web Tokens (JWT)',
    description: 'Detects eyJ... three-segment JWTs with JSON header verification.',
    category: 'secrets',
    tokenLabel: 'JWT',
    priority: 330,
    enabledByDefault: true,
    example: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig...',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g,
        this,
        {
          validate: (val) => isValidJwt(val),
        }
      );
    },
  },
  {
    id: 'aws_key',
    name: 'AWS Access Keys',
    description: 'Detects AWS IAM & STS access key IDs (AKIA, ASIA, ABIA, ACCA).',
    category: 'secrets',
    tokenLabel: 'AWS_KEY',
    priority: 325,
    enabledByDefault: true,
    example: 'AKIAIOSFODNN7EXAMPLE',
    findMatches(text) {
      return collectRegexMatches(text, /\b(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/g, this);
    },
  },
  {
    id: 'github_token',
    name: 'GitHub Tokens',
    description: 'Detects GitHub PATs, OAuth, app, and fine-grained tokens.',
    category: 'secrets',
    tokenLabel: 'GITHUB_TOKEN',
    priority: 325,
    enabledByDefault: true,
    example: 'ghp_9xK2mP7q••••••••••••',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\b(?:gh[pousr]_[A-Za-z0-9_]{30,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g,
        this
      );
    },
  },
  {
    id: 'stripe_key',
    name: 'Stripe API Keys',
    description: 'Detects Stripe secret, restricted, webhook, and live publishable keys.',
    category: 'secrets',
    tokenLabel: 'STRIPE_KEY',
    priority: 325,
    enabledByDefault: true,
    example: 'sk_test_51N9xYz••••••••••••',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\b(?:(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,128}|whsec_[A-Za-z0-9]{20,128}|pk_live_[A-Za-z0-9]{16,128})\b/g,
        this
      );
    },
  },
  {
    id: 'slack_token',
    name: 'Slack Tokens & Webhooks',
    description: 'Detects Slack bot/user/app tokens (xox*) and incoming webhook URLs.',
    category: 'secrets',
    tokenLabel: 'SLACK_TOKEN',
    priority: 325,
    enabledByDefault: true,
    example: 'xoxb-1234567890-••••••••',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\bxox(?:b|p|a|r|s)-[0-9A-Za-z-]{16,255}\b|https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{6,}\/B[A-Z0-9]{6,}\/[A-Za-z0-9]{16,}/g,
        this
      );
    },
  },
  {
    id: 'bearer',
    name: 'Bearer Tokens',
    description: 'Detects Authorization: Bearer <token> credentials.',
    category: 'secrets',
    tokenLabel: 'BEARER',
    priority: 315,
    enabledByDefault: true,
    example: 'Bearer tok_live_98a7sd98a7sd...',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\bBearer\s+([A-Za-z0-9._~+/=-]{16,2048})/gi,
        this,
        {
          captureGroup: 1,
          validate: (val) => isLikelySecretValue(val, 'bearer'),
        }
      );
    },
  },
  {
    id: 'secret_kv',
    name: 'Key-Value Secrets',
    description:
      'Detects password=, api_key:, secret=, session_id=, and token= assignments with entropy checks.',
    category: 'secrets',
    tokenLabel: 'SECRET',
    priority: 290,
    enabledByDefault: true,
    example: 'api_key=live_9f8a7b6c5d4e3f',
    findMatches(text) {
      const kvRegex =
        /(?<![A-Za-z0-9_-])(["']?)([A-Za-z0-9_.-]{0,30}(?:password|passwd|pwd|passphrase|secret|api[_-]?key|api[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|encryption[_-]?key|signing[_-]?key|credential|credentials|db[_-]?pass(?:word)?|x-api-key|client[_-]?secret|aws[_-]?secret[_-]?access[_-]?key|session[_-]?id|session[_-]?token|jsessionid|phpsessid|token))\1\s*[:=]\s*(?:"([^"\\\r\n]*(?:\\.[^"\\\r\n]*)*)"|'([^'\\\r\n]*(?:\\.[^'\\\r\n]*)*)'|([^\s,;'"`<>}\]]+))/gi;

      const matches: RawCandidateMatch[] = [];
      let m: RegExpExecArray | null;
      while ((m = kvRegex.exec(text)) !== null) {
        const keyName = m[2];
        const doubleQuoted = m[3];
        const singleQuoted = m[4];
        const unquoted = m[5];

        const rawVal = doubleQuoted ?? singleQuoted ?? unquoted;
        if (rawVal === undefined || rawVal.length === 0) {
          continue;
        }
        // Strip trailing '&' in query params for unquoted values
        let cleanVal = rawVal;
        if (unquoted !== undefined && cleanVal.includes('&')) {
          cleanVal = cleanVal.split('&')[0];
        }
        if (!cleanVal || !isLikelySecretValue(cleanVal, keyName)) {
          continue;
        }

        // Locate value slice accurately inside the matched substring
        const afterSeparatorIdx = m[0].search(/[:=]/);
        const searchFrom = afterSeparatorIdx >= 0 ? afterSeparatorIdx : 0;
        const valOffset = m[0].indexOf(cleanVal, searchFrom);
        if (valOffset < 0) {
          continue;
        }
        const start = m.index + valOffset;
        const end = start + cleanVal.length;

        matches.push({
          start,
          end,
          rawValue: cleanVal,
          ruleId: this.id,
          ruleName: this.name,
          category: this.category,
          tokenLabel: this.tokenLabel,
          priority: this.priority,
        });
      }
      return matches;
    },
  },

  // =====================
  // Network & Infra
  // =====================
  {
    id: 'auth_url',
    name: 'URLs with Embedded Auth',
    description: 'Detects HTTP/HTTPS/FTP/WS URLs embedding user:password@ credentials.',
    category: 'network',
    tokenLabel: 'AUTH_URL',
    priority: 260,
    enabledByDefault: true,
    example: 'https://deploy:s3cr3t@internal.corp/hook',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /\b(?:https?|ftps?|wss?):\/\/[^\s"'`<>@:/]+:[^\s"'`<>@]+@[^\s"'`<>)}\]]+/gi,
        this,
        { trimTrailingChars: '.,;' }
      );
    },
  },
  {
    id: 'ipv6',
    name: 'IPv6 Addresses',
    description: 'Detects full, compressed, and IPv4-mapped IPv6 addresses.',
    category: 'network',
    tokenLabel: 'IPV6',
    priority: 105,
    enabledByDefault: true,
    example: '2001:db8:85a3::8a2e:370:7334',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /(?<![0-9a-fA-F:])(?:[0-9a-fA-F]{0,4}:){2,7}(?:[0-9a-fA-F]{0,4}|\d{1,3}(?:\.\d{1,3}){3})(?:%[0-9a-zA-Z_.-]+)?(?![0-9a-fA-F:])/g,
        this,
        {
          validate: (val) => isValidIpv6(val),
        }
      );
    },
  },
  {
    id: 'ipv4',
    name: 'IPv4 Addresses',
    description: 'Detects IPv4 addresses while ignoring software version numbers (e.g. 1.0.2.4).',
    category: 'network',
    tokenLabel: 'IP',
    priority: 100,
    enabledByDefault: true,
    example: '192.168.14.82',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.])/g,
        this,
        {
          validate: (val, start, end) => isValidIpv4(val, text, start, end),
        }
      );
    },
  },
  {
    id: 'mac',
    name: 'MAC Addresses',
    description: 'Detects colon- and hyphen-delimited 48-bit hardware MAC addresses.',
    category: 'network',
    tokenLabel: 'MAC',
    priority: 95,
    enabledByDefault: true,
    example: '00:1A:2B:3C:4D:5E',
    findMatches(text) {
      return collectRegexMatches(
        text,
        /(?<![\w:-])(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}(?![\w:-])/g,
        this
      );
    },
  },
];

export const BUILTIN_RULE_MAP = new Map<string, DetectionRule>(
  BUILTIN_RULES.map((rule) => [rule.id, rule])
);

export const DEFAULT_ENABLED_RULE_IDS: string[] = BUILTIN_RULES.filter(
  (r) => r.enabledByDefault
).map((r) => r.id);

export const SECRET_JSON_KEY_RE =
  /^(?:[A-Za-z0-9_.-]{0,30}(?:password|passwd|pwd|passphrase|secret|api[_-]?key|api[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|encryption[_-]?key|signing[_-]?key|credential|credentials|db[_-]?pass(?:word)?|x-api-key|client[_-]?secret|aws[_-]?secret[_-]?access[_-]?key|session[_-]?id|session[_-]?token|jsessionid|phpsessid))$/i;
