import { Navbar } from '@/components/Navbar';
import { siteConfig } from '@/config/site';

export const metadata = {
  title: `Privacy & Zero-Network Verification — ${siteConfig.name}`,
  description:
    'Verify strict Content-Security-Policy (connect-src none), offline PWA Service Worker, and 100% client-side log sanitization.',
};

const CSP_HEADER_SNIPPET = `Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  font-src 'self';
  worker-src 'self' blob:;
  manifest-src 'self';
  connect-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';`;

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar isPrivacyPage />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-8">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Verifiable Client-Side Privacy Architecture</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Zero Network Calls. Enforced by the Browser.
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {siteConfig.name} processes every log line, stack trace, and JSON payload inside your
            local JavaScript runtime and Web Worker. It does not operate a backend API and cannot
            exfiltrate data over XHR, <code className="font-mono">fetch()</code>, or WebSockets.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold">1. Strict Content Security Policy</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Production responses enforce <code className="font-mono">connect-src &apos;none&apos;</code>{' '}
              and <code className="font-mono">font-src &apos;self&apos;</code>. Any attempt by a
              script to initiate an outbound network connection is blocked directly by the browser
              kernel.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold">2. Zero External CDN Requests</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Inter and JetBrains Mono are compiled and self-hosted via{' '}
              <code className="font-mono">next/font</code>. Icons and manifest assets ship locally
              from the same origin.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold">3. Memory Hygiene</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Pasted logs, uploaded files, and deterministic mapping tables are never written to{' '}
              <code className="font-mono">localStorage</code>,{' '}
              <code className="font-mono">sessionStorage</code>, cookies, or URL parameters. Only
              your custom rule definitions and theme preference are saved locally.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold">4. Timeout-Guarded Web Worker</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Large files (200 KB–10 MB) and custom regular expressions execute inside an isolated
              Web Worker with static ReDoS screening and a 2,000 ms watchdog termination guard.
            </p>
          </div>
        </div>

        {/* DevTools Self-Audit Steps */}
        <section className="mt-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-semibold">How to Verify Yourself in 30 Seconds</h2>
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong className="text-[var(--text-primary)]">Step 1:</strong> Open Chrome/Firefox
              DevTools (<code className="font-mono">F12</code>) and select the{' '}
              <strong className="text-[var(--text-primary)]">Network</strong> tab.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Step 2:</strong> Click{' '}
              <em>Clear network log</em>, or switch DevTools throttling to{' '}
              <strong className="text-[var(--text-primary)]">Offline</strong> (or turn off Wi-Fi).
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Step 3:</strong> Return to the
              workspace, load a sample preset or drop a 5 MB <code className="font-mono">.log</code>{' '}
              file, switch between Deterministic / Static / Partial modes, and copy or download.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Expected result:</strong> Exactly{' '}
              <strong className="text-emerald-500">0 outbound network requests</strong> and full
              offline functionality backed by the Service Worker cache.
            </li>
          </ol>

          <div className="mt-6">
            <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Active Production CSP Header
            </p>
            <pre className="precision-scroll overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-5 text-[var(--text-secondary)]">
              {CSP_HEADER_SNIPPET}
            </pre>
          </div>
        </section>

        <div className="mt-8 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <a href="/" className="font-medium text-emerald-500 hover:underline">
            ← Return to LogSanitizer Workspace
          </a>
          <span>Built by {siteConfig.author}</span>
        </div>
      </main>
    </div>
  );
}
