'use client';

import { Lock, RotateCcw, ShieldCheck, Sparkles, Zap } from 'lucide-react';

const HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Luhn + Entropy Verified', tone: 'text-amber-400' },
  { icon: Sparkles, label: 'JSON-Aware Escaping', tone: 'text-sky-400' },
  { icon: RotateCcw, label: 'Reversible Restore', tone: 'text-emerald-400' },
  { icon: Zap, label: 'ReDoS-Safe Worker', tone: 'text-violet-400' },
];

export function HeroHeader() {
  return (
    <section className="animate-fade-up mx-auto max-w-[1640px] px-3 pt-4 pb-2.5 sm:px-6 sm:pt-5 sm:pb-3">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/8 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
            <Lock className="h-3 w-3" />
            <span>Client-Side Privacy Workbench · Zero Backend · Works Offline</span>
          </div>

          <h1 className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            Sanitize{' '}
            <span className="animate-shimmer-pill bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400 bg-clip-text text-transparent">
              logs, JSON payloads &amp; stack traces
            </span>{' '}
            before sharing.
          </h1>

          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
            Scrub emails, phone numbers, SSNs, credit cards, JWTs, API keys, and DB URIs into
            consistent placeholders like{' '}
            <code className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[11px] text-amber-600 dark:text-amber-300">
              [EMAIL_1]
            </code>{' '}
            so AI assistants and teammates keep full debugging context without seeing sensitive
            data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Icon className={`h-3 w-3 ${item.tone}`} />
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
