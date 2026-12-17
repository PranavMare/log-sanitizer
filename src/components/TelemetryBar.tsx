'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Zap } from 'lucide-react';
import type { RedactionMode, SanitizeStats } from '@/lib/sanitizer/types';
import { CATEGORY_STYLES } from './categoryTheme';

interface TelemetryBarProps {
  stats: SanitizeStats;
  mode: RedactionMode;
  onModeChange: (mode: RedactionMode) => void;
  hasOutput: boolean;
  copied: boolean;
  onCopy: () => void;
  onDownload: () => void;
}

const MODES: Array<{ id: RedactionMode; label: string; hint: string }> = [
  {
    id: 'deterministic',
    label: 'Deterministic',
    hint: 'Consistent indexed tokens ([EMAIL_1], [EMAIL_2]) for tracing & restore',
  },
  {
    id: 'static',
    label: 'Static',
    hint: 'Uniform type tags ([EMAIL], [JWT], [IP])',
  },
  {
    id: 'partial',
    label: 'Partial',
    hint: 'Context-preserving masks (a***@corp.com, 192.168.***.***)',
  },
];

function useAnimatedCount(target: number, durationMs = 240): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === target) {
      return;
    }
    if (target === 0) {
      currentRef.current = 0;
      setDisplay(0);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

export function TelemetryBar({
  stats,
  mode,
  onModeChange,
  hasOutput,
  copied,
  onCopy,
  onDownload,
}: TelemetryBarProps) {
  const animatedTotal = useAnimatedCount(stats.totalRedactions);
  const activeIdx = Math.max(
    0,
    MODES.findIndex((m) => m.id === mode)
  );
  const topRules = stats.byRule.slice(0, 3);

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
      {/* Left: Live Telemetry Pills */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium tabular-nums transition-all duration-200 ${
            stats.totalRedactions > 0
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 shadow-[0_0_16px_-6px_rgba(16,185,129,0.7)] dark:text-emerald-300'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              stats.totalRedactions > 0 ? 'bg-emerald-500' : 'bg-zinc-400'
            }`}
          />
          <span>
            {animatedTotal} {animatedTotal === 1 ? 'Redaction' : 'Redactions'}
          </span>
        </span>

        {topRules.length > 0 && (
          <div className="hidden items-center gap-1.5 xl:flex">
            {topRules.map((item) => (
              <span
                key={item.ruleId}
                className="animate-fade-in inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)]"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${CATEGORY_STYLES[item.category].glowDotClass}`}
                />
                <span className="tabular-nums">
                  {item.count} {item.tokenLabel}
                </span>
              </span>
            ))}
            {stats.byRule.length > 3 && (
              <span className="text-[11px] text-[var(--text-muted)]">
                +{stats.byRule.length - 3}
              </span>
            )}
          </div>
        )}

        {stats.totalRedactions > 0 && (
          <span className="hidden items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:inline-flex">
            <Zap className="h-3 w-3 text-emerald-500" />
            <span>{stats.durationMs.toFixed(1)} ms</span>
          </span>
        )}
      </div>

      {/* Center: Sliding Pill Segmented Control */}
      <div
        className="relative grid grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
        role="radiogroup"
        aria-label="Redaction Mode"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--bg-surface)] shadow-sm ring-1 ring-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(${activeIdx * 100}%)` }}
        />
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={m.hint}
              onClick={() => onModeChange(m.id)}
              className={`relative z-10 min-w-[92px] rounded-lg px-2.5 py-1 text-center text-xs font-medium transition-colors duration-150 ${
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Right: Output Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDownload}
          disabled={!hasOutput}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-px hover:border-[var(--border-strong)] active:scale-95 disabled:pointer-events-none disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download</span>
        </button>

        <button
          type="button"
          onClick={onCopy}
          disabled={!hasOutput}
          title="Copy sanitized output (Ctrl/Cmd + Shift + C)"
          className={`inline-flex h-8 min-w-[128px] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${
            copied
              ? 'bg-emerald-600 text-white shadow-[0_0_24px_-4px_rgba(16,185,129,0.85)]'
              : hasOutput
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-[0_6px_20px_-6px_rgba(16,185,129,0.45)] hover:-translate-y-px hover:opacity-95'
                : 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Output</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
