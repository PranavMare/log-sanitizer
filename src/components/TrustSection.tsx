'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { siteConfig } from '@/config/site';
import { CATEGORY_STYLES } from './categoryTheme';

const PATTERN_GROUPS = [
  {
    category: 'pii' as const,
    title: 'Personal Info (PII)',
    items: [
      'Email addresses (ignores @2x asset filenames)',
      'Phone numbers (US, India, E.164 international)',
      'US Social Security Numbers (SSA validation)',
      'Credit cards: Visa, MC, Amex, Discover (Luhn verified)',
    ],
  },
  {
    category: 'secrets' as const,
    title: 'Secrets & Auth',
    items: [
      'JWTs (eyJ... with JSON header verification)',
      'Bearer tokens, AWS (AKIA...), GitHub, Stripe, Slack',
      'PEM Private Key blocks (-----BEGIN ... PRIVATE KEY-----)',
      'DB URIs & key-value secrets (length + entropy checked)',
    ],
  },
  {
    category: 'network' as const,
    title: 'Network & Infra',
    items: [
      'IPv4 addresses (ignores versions like 1.0.2.4)',
      'IPv6 addresses (full, compressed, IPv4-mapped)',
      '48-bit MAC addresses (colon & hyphen delimited)',
      'HTTP/FTP/WS URLs with embedded credentials',
    ],
  },
  {
    category: 'custom' as const,
    title: 'Custom Rules',
    items: [
      'Plain-text company names & internal codenames',
      'Custom RegEx patterns with [LABEL_N] tags',
      'Static ReDoS analyzer blocks backtracking traps',
      '2-second timeout-guarded Web Worker isolation',
    ],
  },
];

const FAQS = [
  {
    q: 'Does any log data ever leave my browser?',
    a: "No. Every pattern match, Luhn check, JSON parse, and restoration runs strictly in local browser memory. Production builds enforce Content-Security-Policy connect-src 'none' and register a Service Worker so you can disable Wi-Fi and verify zero network requests.",
  },
  {
    q: 'Why does Deterministic mode use numbered placeholders like [EMAIL_1]?',
    a: 'Replacing every address with [REDACTED] destroys debugging context. Numbered placeholders preserve entity relationships across hundreds of log lines so you and an LLM can trace whether five failures came from the same user or five separate accounts.',
  },
  {
    q: 'How does the engine avoid false positives on order IDs and software versions?',
    a: 'Credit card matches require both valid IIN/BIN prefixes and passing the Luhn checksum, preventing false hits on 16-digit order IDs. IPv4 detection checks surrounding version context (such as v3.2.4 or version=1.0.2.4) to preserve diagnostic metadata.',
  },
  {
    q: 'Can I reverse placeholders after getting a reply from ChatGPT or Claude?',
    a: 'Yes. Deterministic mode builds an in-memory local mapping table that you can inspect, export as JSON, and use in the Restore tab to swap placeholders back to original values in one pass without sending real values to any AI provider.',
  },
];

function handleSpotlightMove(e: React.MouseEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

export function TrustSection() {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  return (
    <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        {/* Header + Shortcuts Strip */}
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-500">
              Engine &amp; Verification
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Precision redaction without sacrificing debugging context.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Built for backend stack traces, ELK logs, Kubernetes manifests, and nested JSON API
              payloads—keeping structure and entity traceability intact.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 transition-colors hover:border-[var(--border-strong)]">
              <strong className="text-[var(--text-primary)]">⌘/Ctrl+⇧+C</strong> Copy
            </span>
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 transition-colors hover:border-[var(--border-strong)]">
              <strong className="text-[var(--text-primary)]">⌘/Ctrl+K</strong> Clear
            </span>
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 transition-colors hover:border-[var(--border-strong)]">
              <strong className="text-[var(--text-primary)]">⌘/Ctrl+B</strong> Rules
            </span>
          </div>
        </div>

        {/* Supported Patterns Grid with Spotlight Hover */}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PATTERN_GROUPS.map((group) => {
            const style = CATEGORY_STYLES[group.category];
            return (
              <div
                key={group.category}
                onMouseMove={handleSpotlightMove}
                className="spotlight-card group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--border-strong)] hover:shadow-lg"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${style.glowDotClass}`} />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{group.title}</h3>
                </div>
                <ul className="mt-3.5 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--text-muted)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* 3 Core Architectural Pillars with Spotlight Hover */}
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div
            onMouseMove={handleSpotlightMove}
            className="spotlight-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-emerald-500/35 hover:shadow-lg"
          >
            <span className="font-mono text-[11px] font-semibold text-emerald-500">
              01 · PRIORITY OVERLAP ENGINE
            </span>
            <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              Secrets beat PII beat Network
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              When an IP or email sits inside a PostgreSQL connection string, priority and
              longest-match resolution scrub the full URI as{' '}
              <code className="rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[11px]">
                [DB_URI_1]
              </code>{' '}
              without nested fragmentation.
            </p>
          </div>

          <div
            onMouseMove={handleSpotlightMove}
            className="spotlight-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-emerald-500/35 hover:shadow-lg"
          >
            <span className="font-mono text-[11px] font-semibold text-emerald-500">
              02 · JSON-AWARE SERIALIZATION
            </span>
            <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              Zero Broken Quotes or Escapes
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Valid JSON payloads are tokenized at string values so quotes, escaped newlines, and
              PEM blocks remain 100% parseable across Orig, Pretty, and Minify views.
            </p>
          </div>

          <div
            onMouseMove={handleSpotlightMove}
            className="spotlight-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-emerald-500/35 hover:shadow-lg"
          >
            <span className="font-mono text-[11px] font-semibold text-emerald-500">
              03 · REVERSIBLE LOCAL RESTORE
            </span>
            <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              Round-Trip AI Debugging
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Share sanitized logs with any LLM, then paste the response into the Restore tab to
              swap{' '}
              <code className="rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[11px]">
                [EMAIL_1]
              </code>{' '}
              and{' '}
              <code className="rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[11px]">
                [IP_1]
              </code>{' '}
              back locally in a single pass.
            </p>
          </div>
        </div>

        {/* Interactive FAQ Accordion */}
        <div className="mt-12">
          <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
            Frequently Asked Questions
          </h3>
          <div className="mt-4 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--bg-elevated)]/50"
                  >
                    <span className="text-sm font-medium text-[var(--text-primary)]">{faq.q}</span>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
                        isOpen ? 'rotate-90 text-emerald-500' : ''
                      }`}
                    />
                  </button>
                  <div className="accordion-content" data-open={isOpen ? 'true' : 'false'}>
                    <div className="accordion-inner">
                      <p className="px-5 pb-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {faq.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Minimal Footer */}
        <footer className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Built by{' '}
              <strong className="font-medium text-[var(--text-secondary)]">
                {siteConfig.author}
              </strong>
            </span>
            <span>·</span>
            <a
              href={siteConfig.portfolioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Portfolio
            </a>
            <span>·</span>
            <a
              href={siteConfig.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              GitHub
            </a>
          </div>

          <a href="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
            Privacy &amp; CSP Verification →
          </a>
        </footer>
      </div>
    </section>
  );
}
