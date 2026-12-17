import type { RuleCategory } from '@/lib/sanitizer/types';

export interface CategoryStyle {
  label: string;
  shortLabel: string;
  summary: string;
  dotClass: string;
  glowDotClass: string;
  badgeClass: string;
  tokenClass: string;
  switchOnClass: string;
}

export const CATEGORY_STYLES: Record<RuleCategory, CategoryStyle> = {
  pii: {
    label: 'Personal Info (PII)',
    shortLabel: 'PII',
    summary: 'Emails, Phones, SSNs, Cards (Luhn)',
    dotClass: 'bg-amber-400',
    glowDotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]',
    badgeClass:
      'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    tokenClass:
      'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/35 rounded px-1 py-0.5 font-medium shadow-[0_1px_0_rgba(245,158,11,0.15)] transition-colors hover:bg-amber-500/25',
    switchOnClass: 'bg-amber-500',
  },
  secrets: {
    label: 'Secrets & Auth',
    shortLabel: 'Secrets',
    summary: 'JWTs, Bearer, AWS/GitHub/Stripe, DB URIs',
    dotClass: 'bg-rose-400',
    glowDotClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.65)]',
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    tokenClass:
      'bg-rose-500/15 text-rose-800 dark:text-rose-200 border border-rose-500/35 rounded px-1 py-0.5 font-medium shadow-[0_1px_0_rgba(244,63,94,0.15)] transition-colors hover:bg-rose-500/25',
    switchOnClass: 'bg-rose-500',
  },
  network: {
    label: 'Network & Infra',
    shortLabel: 'Network',
    summary: 'IPv4, IPv6, MAC, Basic-Auth URLs',
    dotClass: 'bg-sky-400',
    glowDotClass: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.65)]',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    tokenClass:
      'bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-500/35 rounded px-1 py-0.5 font-medium shadow-[0_1px_0_rgba(14,165,233,0.15)] transition-colors hover:bg-sky-500/25',
    switchOnClass: 'bg-sky-500',
  },
  custom: {
    label: 'Custom Rules',
    shortLabel: 'Custom',
    summary: 'Keywords & ReDoS-guarded RegEx',
    dotClass: 'bg-violet-400',
    glowDotClass: 'bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.65)]',
    badgeClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    tokenClass:
      'bg-violet-500/15 text-violet-800 dark:text-violet-200 border border-violet-500/35 rounded px-1 py-0.5 font-medium shadow-[0_1px_0_rgba(139,92,246,0.15)] transition-colors hover:bg-violet-500/25',
    switchOnClass: 'bg-violet-500',
  },
};
