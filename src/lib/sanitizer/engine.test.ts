import { describe, expect, it } from 'vitest';
import {
  BUILTIN_RULES,
  DEFAULT_ENABLED_RULE_IDS,
  SAMPLE_PRESETS,
  luhnCheck,
  restoreText,
  sanitizeText,
  validateCustomRegex,
} from './index';

function runDefault(text: string, overrides?: Partial<Parameters<typeof sanitizeText>[1]>) {
  return sanitizeText(text, {
    mode: 'deterministic',
    enabledRuleIds: DEFAULT_ENABLED_RULE_IDS,
    customRules: [],
    jsonAware: true,
    jsonFormat: 'preserve',
    ...overrides,
  });
}

describe('Validators & Anti-False-Positive Logic', () => {
  it('validates Luhn checksums accurately', () => {
    expect(luhnCheck('4532015112830366')).toBe(true);
    expect(luhnCheck('4111111111111111')).toBe(true);
    expect(luhnCheck('4111111111111112')).toBe(false);
    expect(luhnCheck('8849201948573621')).toBe(false);
    expect(luhnCheck('12345')).toBe(false);
  });

  it('rejects non-Luhn 16-digit order/transaction IDs', () => {
    const input = 'order_id=4111-1111-1111-1112 tx=8849201948573621 valid_card=4532-0151-1283-0366';
    const res = runDefault(input);
    expect(res.output).toContain('4111-1111-1111-1112');
    expect(res.output).toContain('8849201948573621');
    expect(res.output).toContain('valid_card=[CARD_1]');
  });

  it('does not flag version numbers or 0.x.x.x as IPv4 addresses', () => {
    const input = [
      'Booting Spring Boot v3.2.4 with sdk version=1.0.2.4',
      'Client library 1.0.2.4 connected from ip=10.24.18.92',
      'Schema 0.1.2.3 initialized; listener bound to 192.168.1.50:8080',
    ].join('\n');

    const res = runDefault(input);
    expect(res.output).toContain('v3.2.4');
    expect(res.output).toContain('version=1.0.2.4');
    expect(res.output).toContain('library 1.0.2.4');
    expect(res.output).toContain('Schema 0.1.2.3');
    expect(res.output).toContain('ip=[IP_1]');
    expect(res.output).toContain('[IP_2]:8080');
  });

  it('does not flag UUIDs, timestamps, or bare order IDs as phone numbers', () => {
    const input = [
      'trace_id=550e8400-e29b-41d4-a716-446655440000',
      'timestamp=2026-12-17 19:09:51',
      'order_id=8472910384',
      'phone=9876543210 us=(415) 555-0199 intl=+91 98765 43210',
    ].join(' ');

    const res = runDefault(input);
    expect(res.output).toContain('550e8400-e29b-41d4-a716-446655440000');
    expect(res.output).toContain('19:09:51');
    expect(res.output).toContain('order_id=8472910384');
    expect(res.output).toContain('phone=[PHONE_1]');
    expect(res.output).toContain('us=[PHONE_2]');
    expect(res.output).toContain('intl=[PHONE_3]');
  });

  it('rejects invalid SSA SSN numbers and @2x asset filenames', () => {
    const input = 'img=hero@2x.png bad_ssn1=000-12-3456 bad_ssn2=666-12-3456 bad_ssn3=912-12-3456 good_ssn=412-55-8291';
    const res = runDefault(input);
    expect(res.output).toContain('hero@2x.png');
    expect(res.output).toContain('000-12-3456');
    expect(res.output).toContain('666-12-3456');
    expect(res.output).toContain('912-12-3456');
    expect(res.output).toContain('good_ssn=[SSN_1]');
  });

  it('ignores harmless boolean/status/low-entropy key-value fields', () => {
    const input = 'password=true token=expired api_key=null secret=aaaaaaaaaaaa real_secret="Xy9#kLm2!pQr8"';
    const res = runDefault(input);
    expect(res.output).toContain('password=true');
    expect(res.output).toContain('token=expired');
    expect(res.output).toContain('api_key=null');
    expect(res.output).toContain('secret=aaaaaaaaaaaa');
    expect(res.output).toContain('real_secret="[SECRET_1]"');
  });
});

describe('Built-in Detection Coverage', () => {
  it('detects all built-in secret, PII, and network patterns', () => {
    const pem = [
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEAtestkeymaterial1234567890',
      '-----END RSA PRIVATE KEY-----',
    ].join('\n');

    const fakeGithub = ['ghp', '1234567890abcdef1234567890abcdef1234'].join('_');
    const fakeStripe = ['sk', 'live', '51AbCdEfGhIjKlMnOpQrStUvWxYz'].join('_');
    const fakeSlack = ['xoxb', '123456789012', '1234567890123', 'AbCdEfGhIjKlMnOp'].join('-');

    const input = [
      'email=dev@company.io',
      'card=4532015112830366',
      'ssn=412-55-8291',
      'jwt=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
      'Authorization: Bearer opaque_token_89a7bc65de43f210',
      'aws=AKIAIOSFODNN7EXAMPLE',
      `gh=${fakeGithub}`,
      `stripe=${fakeStripe}`,
      `slack=${fakeSlack}`,
      'db=mongodb+srv://admin:SuperPass99@cluster0.internal.net/prod?retryWrites=true',
      'auth=https://deploy:P@ss123@10.0.1.5/webhook',
      'ipv6=2001:db8:85a3::8a2e:370:7334',
      'mac=00:1A:2B:3C:4D:5E',
      'session_id=sess_99ab88cd77ef66',
      pem,
    ].join('\n');

    const res = runDefault(input);
    expect(res.output).toContain('email=[EMAIL_1]');
    expect(res.output).toContain('card=[CARD_1]');
    expect(res.output).toContain('ssn=[SSN_1]');
    expect(res.output).toContain('jwt=[JWT_1]');
    expect(res.output).toContain('Authorization: Bearer [BEARER_1]');
    expect(res.output).toContain('aws=[AWS_KEY_1]');
    expect(res.output).toContain('gh=[GITHUB_TOKEN_1]');
    expect(res.output).toContain('stripe=[STRIPE_KEY_1]');
    expect(res.output).toContain('slack=[SLACK_TOKEN_1]');
    expect(res.output).toContain('db=[DB_URI_1]');
    expect(res.output).toContain('auth=[AUTH_URL_1]');
    expect(res.output).toContain('ipv6=[IPV6_1]');
    expect(res.output).toContain('mac=[MAC_1]');
    expect(res.output).toContain('session_id=[SECRET_1]');
    expect(res.output).toContain('[PRIVATE_KEY_1]');
    expect(res.stats.totalRedactions).toBe(15);
  });

  it('supports every single built-in rule id', () => {
    expect(BUILTIN_RULES.length).toBeGreaterThanOrEqual(16);
    expect(DEFAULT_ENABLED_RULE_IDS.length).toBe(BUILTIN_RULES.length);
  });
});

describe('Overlap Resolution & Priority', () => {
  it('prioritizes DB_URI over embedded email, password, auth URL, and IPv4', () => {
    const input = 'Connecting to postgres://alice@corp.com:S3cr3tPass!@10.24.18.14:5432/billing';
    const res = runDefault(input);
    expect(res.output).toBe('Connecting to [DB_URI_1]');
    expect(res.stats.totalRedactions).toBe(1);
    expect(res.matches[0].ruleId).toBe('db_uri');
  });

  it('prioritizes JWT over Bearer and AUTH_URL over IPv4', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.signatureValue123456';
    const input = `Authorization: Bearer ${jwt} callback=https://svc:s3cr3t@192.168.10.5/cb`;
    const res = runDefault(input);
    expect(res.output).toBe('Authorization: Bearer [JWT_1] callback=[AUTH_URL_1]');
  });

  it('prioritizes PII over overlapping custom keyword', () => {
    const res = runDefault('alice@acme.io worked on acme internal launch', {
      customRules: [
        {
          id: 'c1',
          label: 'CODENAME',
          pattern: 'acme',
          isRegex: false,
          enabled: true,
        },
      ],
    });
    expect(res.output).toBe('[EMAIL_1] worked on [CODENAME_1] internal launch');
  });
});

describe('Redaction Modes & Deterministic Restoration', () => {
  it('assigns identical indexed placeholders for repeated values in deterministic mode', () => {
    const input = 'user1=alice@corp.io user2=bob@corp.io retry=alice@corp.io';
    const res = runDefault(input);
    expect(res.output).toBe('user1=[EMAIL_1] user2=[EMAIL_2] retry=[EMAIL_1]');
    expect(res.mapping['[EMAIL_1]'].original).toBe('alice@corp.io');
    expect(res.mapping['[EMAIL_1]'].count).toBe(2);
    expect(res.mapping['[EMAIL_2]'].original).toBe('bob@corp.io');
  });

  it('supports static masking mode', () => {
    const input = 'a@corp.io b@corp.io 192.168.1.10';
    const res = runDefault(input, { mode: 'static' });
    expect(res.output).toBe('[EMAIL] [EMAIL] [IP]');
  });

  it('supports context-preserving partial redaction mode', () => {
    const input = 'alice@corp.com 192.168.12.34 4532-0151-1283-0366 412-55-8291';
    const res = runDefault(input, { mode: 'partial' });
    expect(res.output).toBe('a***@corp.com 192.168.***.*** ****-****-****-0366 ***-**-8291');
  });

  it('restores placeholders locally in a single pass without cascading collisions', () => {
    const original = 'Alert for alice@corp.com and bob@corp.com (IP 10.20.30.40)';
    const sanitized = runDefault(original);
    const aiReply = `Check ${sanitized.matches[0].replacement} on host ${sanitized.matches[2].replacement} and notify ${sanitized.matches[1].replacement}.`;
    const restored = restoreText(aiReply, sanitized.mapping);

    expect(restored.output).toBe(
      'Check alice@corp.com on host 10.20.30.40 and notify bob@corp.com.'
    );
    expect(restored.restoredCount).toBe(3);
    expect(restored.unmatchedPlaceholders).toEqual([]);
  });
});

describe('JSON-Aware Mode & Presets', () => {
  it('preserves valid JSON with quotes, escaped newlines, and JSON secret keys', () => {
    const rawJson = JSON.stringify(
      {
        user: 'alice@corp.io',
        password: 'MySuperSecretPassword!9',
        note: 'Quote "test" for alice@corp.io\nNext line 192.168.1.25',
        pem: '-----BEGIN PRIVATE KEY-----\nABCDEF123456\n-----END PRIVATE KEY-----',
      },
      null,
      2
    );

    for (const jsonFormat of ['preserve', 'pretty', 'minify'] as const) {
      const res = runDefault(rawJson, { jsonAware: true, jsonFormat });
      expect(res.stats.isJson).toBe(true);
      expect(res.stats.jsonValidAfter).toBe(true);

      const parsed = JSON.parse(res.output) as Record<string, string>;
      expect(parsed.user).toBe('[EMAIL_1]');
      expect(parsed.password).toBe('[SECRET_1]');
      expect(parsed.note).toContain('Quote "test" for [EMAIL_1]');
      expect(parsed.note).toContain('[IP_1]');
      expect(parsed.pem).toBe('[PRIVATE_KEY_1]');
    }
  });

  it('sanitizes all 3 built-in sample presets cleanly', () => {
    for (const preset of SAMPLE_PRESETS) {
      const res = runDefault(preset.content);
      expect(res.stats.totalRedactions).toBeGreaterThanOrEqual(4);
      if (preset.id === 'nested-json') {
        expect(res.stats.isJson).toBe(true);
        expect(res.stats.jsonValidAfter).toBe(true);
        const parsed = JSON.parse(res.output);
        expect(parsed.payment.orderId).toBe('8849201948573621');
        expect(parsed.payment.cardNumber).toBe('[CARD_1]');
      }
    }
  });
});

describe('Custom RegEx ReDoS Protection', () => {
  it('blocks catastrophic backtracking patterns and accepts safe custom regexes', () => {
    expect(validateCustomRegex('(a+)+').safe).toBe(false);
    expect(validateCustomRegex('([a-z]*)*').safe).toBe(false);
    expect(validateCustomRegex('(.*)+').safe).toBe(false);
    expect(validateCustomRegex('a*').safe).toBe(false);
    expect(validateCustomRegex('PROJ-\\d{4,6}').safe).toBe(true);
  });

  it('skips unsafe custom regex gracefully with a warning', () => {
    const res = runDefault('ticket PROJ-1234 belongs to alice@corp.io', {
      customRules: [
        { id: 'bad', label: 'BAD', pattern: '(a+)+', isRegex: true, enabled: true },
        { id: 'good', label: 'TICKET', pattern: 'PROJ-\\d{4}', isRegex: true, enabled: true },
      ],
    });
    expect(res.warnings.length).toBe(1);
    expect(res.output).toBe('ticket [TICKET_1] belongs to [EMAIL_1]');
  });

  it('prevents cascading replacement when restoring values containing placeholder-like strings', () => {
    const res = runDefault('key="literal-[EMAIL_2]" email=bob@corp.io');
    const restored = restoreText(res.output, res.mapping);
    expect(restored.output).toBe('key="literal-[EMAIL_2]" email=bob@corp.io');
  });

  it('handles partial masking across network and secret formats', () => {
    const input =
      'mac=00:1A:2B:3C:4D:5E ipv6=2001:db8:85a3::8a2e aws=AKIAIOSFODNN7EXAMPLE db=postgres://admin:secret@db.internal:5432/app';
    const res = runDefault(input, { mode: 'partial' });
    expect(res.output).toContain('mac=00:1A:2B:**:**:**');
    expect(res.output).toContain('ipv6=2001:db8::****');
    expect(res.output).toContain('aws=AKIA************MPLE');
    expect(res.output).toContain('db=postgres://***:***@db.internal:5432/app');
  });

  it('prioritizes custom rules over built-ins when matching equal or larger spans', () => {
    const input = [
      'user=alice.chen@acme-corp.io',
      'session_id=sess_7f9c2a1b4e8d',
      'Authorization: Bearer tok_live_9f8a7b6c5d4e3f2a1b0c',
      'ip=10.24.18.92',
    ].join('\n');

    const res = runDefault(input, {
      customRules: [
        { id: 'c1', label: 'VIP_EMAIL', pattern: 'alice.chen@acme-corp.io', isRegex: false, enabled: true },
        { id: 'c2', label: 'SESSION', pattern: 'sess_[a-f0-9]+', isRegex: true, enabled: true },
        { id: 'c3', label: 'AUTH_HDR', pattern: 'Bearer tok_[a-z0-9_]+', isRegex: true, enabled: true },
        { id: 'c4', label: 'PROD_IP', pattern: '10.24.18.92', isRegex: false, enabled: true },
      ],
    });

    expect(res.output).toContain('user=[VIP_EMAIL_1]');
    expect(res.output).toContain('session_id=[SESSION_1]');
    expect(res.output).toContain('Authorization: [AUTH_HDR_1]');
    expect(res.output).toContain('ip=[PROD_IP_1]');
  });

  it('supports JS /pattern/flags literals and bounded repetitions while blocking ReDoS', () => {
    expect(validateCustomRegex('(\\d{1,3}\\.){3}\\d{1,3}').safe).toBe(true);
    expect(validateCustomRegex('(a+){3}').safe).toBe(false);
    expect(validateCustomRegex('/proj-\\d+/gi', 'gi').safe).toBe(true);

    const res = runDefault('issue PROJ-4821 from host 172.16.10.5 path /api/v1/users', {
      customRules: [
        { id: 'lit', label: 'ISSUE', pattern: '/proj-\\d+/i', isRegex: true, enabled: true },
        { id: 'bounded', label: 'CIDR_IP', pattern: '(\\d{1,3}\\.){3}\\d{1,3}', isRegex: true, enabled: true },
        { id: 'path', label: 'ROUTE', pattern: '/api/v1/users', isRegex: true, enabled: true },
      ],
    });

    expect(res.output).toBe('issue [ISSUE_1] from host [CIDR_IP_1] path [ROUTE_1]');
  });

  it('processes a 250KB log payload rapidly with deterministic mapping', () => {
    const fakeStripe = ['sk', 'live', '51AbCdEfGhIjKlMnOpQrStUvWxYz'].join('_');
    const line = `2026-12-17T14:22:08Z INFO user=alice@corp.io ip=192.168.10.22 token=${fakeStripe}\n`;
    const largeLog = line.repeat(2600);
    expect(largeLog.length).toBeGreaterThan(250_000);
    const res = runDefault(largeLog);
    expect(res.stats.totalRedactions).toBe(7800);
    expect(Object.keys(res.mapping).length).toBe(3);
  });
});
