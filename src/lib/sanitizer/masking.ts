import type { RedactionMode } from './types';

/**
 * Normalizes a user-provided custom label into a safe uppercase placeholder tag.
 */
export function normalizeTokenLabel(label: string): string {
  const cleaned = label
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'CUSTOM';
}

function maskTokenGeneric(value: string): string {
  const len = value.length;
  if (len <= 4) {
    return '*'.repeat(Math.max(3, len));
  }
  if (len <= 8) {
    return `${value[0]}${'*'.repeat(len - 2)}${value[len - 1]}`;
  }
  if (len <= 15) {
    return `${value.slice(0, 2)}${'*'.repeat(4)}${value.slice(-2)}`;
  }
  return `${value.slice(0, 4)}***${value.slice(-4)}`;
}

/**
 * Produces a context-preserving partial redaction for a matched value.
 */
export function partialMaskValue(rawValue: string, tokenLabel: string): string {
  switch (tokenLabel) {
    case 'EMAIL': {
      const atIdx = rawValue.indexOf('@');
      if (atIdx <= 0) {
        return '***@***';
      }
      const local = rawValue.slice(0, atIdx);
      const domain = rawValue.slice(atIdx + 1);
      return `${local[0]}***@${domain}`;
    }

    case 'PHONE': {
      const trimmed = rawValue.trim();
      const digits = trimmed.replace(/\D/g, '');
      const last4 = digits.slice(-4);
      if (trimmed.startsWith('+')) {
        const prefixMatch = /^(\+\d{1,3}[\s.-]?)/.exec(trimmed);
        const prefix = prefixMatch ? prefixMatch[1] : '+';
        return `${prefix}*****${last4}`;
      }
      if (trimmed.includes('(')) {
        return `(***) ***-${last4}`;
      }
      if (trimmed.includes('.')) {
        return `***.***.${last4}`;
      }
      if (trimmed.includes('-')) {
        return `***-***-${last4}`;
      }
      return `******${last4}`;
    }

    case 'SSN': {
      return `***-**-${rawValue.slice(-4)}`;
    }

    case 'CARD': {
      const digits = rawValue.replace(/[\s-]/g, '');
      const last4 = digits.slice(-4);
      if (digits.length === 15) {
        return `****-******-*${last4}`;
      }
      return `****-****-****-${last4}`;
    }

    case 'IP': {
      const octets = rawValue.split('.');
      if (octets.length === 4) {
        return `${octets[0]}.${octets[1]}.***.***`;
      }
      return '***.***.***.***';
    }

    case 'IPV6': {
      const parts = rawValue.split(':').filter((p) => p.length > 0);
      if (parts.length >= 2) {
        return `${parts[0]}:${parts[1]}::****`;
      }
      return '****::****';
    }

    case 'MAC': {
      const sep = rawValue.includes('-') ? '-' : ':';
      const bytes = rawValue.split(sep);
      if (bytes.length === 6) {
        return `${bytes[0]}${sep}${bytes[1]}${sep}${bytes[2]}${sep}**${sep}**${sep}**`;
      }
      return '**:**:**:**:**:**';
    }

    case 'AUTH_URL':
    case 'DB_URI': {
      const schemeIdx = rawValue.indexOf('://');
      if (schemeIdx < 0) {
        return maskTokenGeneric(rawValue);
      }
      const scheme = rawValue.slice(0, schemeIdx + 3);
      const rest = rawValue.slice(schemeIdx + 3);
      const atIdx = rest.indexOf('@');
      if (atIdx >= 0) {
        const afterAt = rest.slice(atIdx + 1);
        return `${scheme}***:***@${afterAt}`;
      }
      const slashIdx = rest.indexOf('/');
      const host = slashIdx >= 0 ? rest.slice(0, slashIdx) : rest;
      const path = slashIdx >= 0 ? rest.slice(slashIdx) : '';
      return `${scheme}${maskTokenGeneric(host)}${path}`;
    }

    case 'JWT': {
      if (rawValue.length <= 12) {
        return 'eyJ***';
      }
      return `${rawValue.slice(0, 6)}...${rawValue.slice(-4)}`;
    }

    case 'PRIVATE_KEY': {
      const beginMatch = /^-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/.exec(rawValue);
      const endMatch = /-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----$/.exec(rawValue);
      const header = beginMatch ? beginMatch[0] : '-----BEGIN PRIVATE KEY-----';
      const footer = endMatch ? endMatch[0] : '-----END PRIVATE KEY-----';
      return `${header}\n[REDACTED]\n${footer}`;
    }

    case 'AWS_KEY': {
      return `${rawValue.slice(0, 4)}************${rawValue.slice(-4)}`;
    }

    default:
      return maskTokenGeneric(rawValue);
  }
}

export class ReplacementTracker {
  private readonly mode: RedactionMode;
  private readonly counters = new Map<string, number>();
  private readonly valueToPlaceholder = new Map<string, string>();

  constructor(mode: RedactionMode) {
    this.mode = mode;
  }

  resolveReplacement(rawValue: string, tokenLabel: string): string {
    if (this.mode === 'static') {
      return `[${tokenLabel}]`;
    }
    if (this.mode === 'partial') {
      return partialMaskValue(rawValue, tokenLabel);
    }

    // Deterministic mode: identical raw values with same label get same indexed token
    const cacheKey = `${tokenLabel}\u0000${rawValue}`;
    const existing = this.valueToPlaceholder.get(cacheKey);
    if (existing) {
      return existing;
    }

    const nextIdx = (this.counters.get(tokenLabel) ?? 0) + 1;
    this.counters.set(tokenLabel, nextIdx);
    const placeholder = `[${tokenLabel}_${nextIdx}]`;
    this.valueToPlaceholder.set(cacheKey, placeholder);
    return placeholder;
  }
}
