'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  RotateCcw,
  TableProperties,
} from 'lucide-react';
import { restoreText } from '@/lib/sanitizer/engine';
import type { MappingEntry } from '@/lib/sanitizer/types';

interface RestorePanelProps {
  mapping: Record<string, MappingEntry>;
  onOpenMappingDrawer: () => void;
}

export function RestorePanel({ mapping, onOpenMappingDrawer }: RestorePanelProps) {
  const [aiResponseText, setAiResponseText] = useState('');
  const [copied, setCopied] = useState(false);

  const mappingCount = Object.keys(mapping).length;
  const restored = useMemo(
    () => restoreText(aiResponseText, mapping),
    [aiResponseText, mapping]
  );

  const handleLoadDemoReply = () => {
    const placeholders = Object.keys(mapping);
    if (placeholders.length === 0) {
      return;
    }
    const sampleRefs = placeholders.slice(0, 3);
    const demo = [
      'Root Cause Summary:',
      `1. Requests associated with ${sampleRefs[0]} failed validation during upstream handshake.`,
      sampleRefs[1]
        ? `2. Check credentials or endpoint configuration for ${sampleRefs[1]} before retrying.`
        : '',
      sampleRefs[2] ? `3. Verify routing rule for ${sampleRefs[2]}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
    setAiResponseText(demo);
  };

  const handleCopy = async () => {
    if (!restored.output) {
      return;
    }
    await navigator.clipboard.writeText(restored.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!restored.output) {
      return;
    }
    const blob = new Blob([restored.output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'restored-response.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-fade-in flex min-h-0 flex-1 flex-col">
      {/* Restore Subheader */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <RotateCcw className="h-3.5 w-3.5 text-emerald-500" />
          <span>
            Paste an AI reply containing placeholders like{' '}
            <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
              [EMAIL_1]
            </code>{' '}
            to swap real values back locally.
          </span>
        </div>

        <div className="flex items-center gap-2">
          {mappingCount > 0 && (
            <button
              type="button"
              onClick={handleLoadDemoReply}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              Insert Example Reply
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMappingDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <TableProperties className="h-3.5 w-3.5 text-emerald-500" />
            <span>{mappingCount} Mapped Keys</span>
          </button>
        </div>
      </div>

      {/* Split Restore Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Left: AI Response Input */}
        <section className="flex min-h-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] lg:border-b-0 lg:border-r">
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 px-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Sanitized Text / AI Response
            </span>
            {aiResponseText && (
              <button
                type="button"
                onClick={() => setAiResponseText('')}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            value={aiResponseText}
            onChange={(e) => setAiResponseText(e.target.value)}
            spellCheck={false}
            placeholder={
              mappingCount === 0
                ? 'First sanitize a log in Deterministic mode (or import a mapping JSON file via "Mapped Keys"), then paste the AI response here...'
                : 'Paste the ChatGPT/Claude response containing [EMAIL_1], [DB_URI_1], etc...'
            }
            className="precision-scroll h-full w-full flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/55 focus:outline-none"
          />
        </section>

        {/* Right: Locally Restored Output */}
        <section className="flex min-h-0 flex-col bg-[var(--bg-output)]">
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Locally Restored Output
              </span>
              {restored.restoredCount > 0 && (
                <span className="animate-fade-in rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-300">
                  {restored.restoredCount} restored
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!restored.output}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <Download className="h-3 w-3" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!restored.output}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--text-primary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--bg-canvas)] disabled:opacity-40"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {restored.unmatchedPlaceholders.length > 0 && (
            <div className="flex items-center gap-1.5 border-b border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-[11px] text-amber-600 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Unmatched tokens in paste: {restored.unmatchedPlaceholders.join(', ')}. Import
                the corresponding mapping JSON if from an earlier session.
              </span>
            </div>
          )}

          <div className="precision-scroll flex-1 overflow-auto p-4 font-mono text-[13px] leading-6 text-[var(--text-primary)]">
            {restored.output ? (
              <pre className="m-0 whitespace-pre-wrap font-mono text-[13px] leading-6">
                {restored.segments.map((seg, idx) =>
                  seg.type === 'text' ? (
                    seg.text
                  ) : (
                    <span
                      key={idx}
                      title={`Restored from ${seg.placeholder}`}
                      className="animate-token-in rounded border border-emerald-500/35 bg-emerald-500/15 px-1 py-0.5 font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      {seg.text}
                    </span>
                  )
                )}
              </pre>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-2">
                  <span>Paste sanitized text</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Values swap back locally in your browser</span>
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
