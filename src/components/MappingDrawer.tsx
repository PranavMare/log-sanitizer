'use client';

import { useMemo, useRef, useState } from 'react';
import { Download, Search, Trash2, Upload, X } from 'lucide-react';
import type { MappingEntry } from '@/lib/sanitizer/types';
import { CATEGORY_STYLES } from './categoryTheme';

interface MappingDrawerProps {
  open: boolean;
  onClose: () => void;
  mapping: Record<string, MappingEntry>;
  onImportMapping: (imported: Record<string, MappingEntry>) => void;
  onClearImportedMapping: () => void;
}

export function MappingDrawer({
  open,
  onClose,
  mapping,
  onImportMapping,
  onClearImportedMapping,
}: MappingDrawerProps) {
  const [query, setQuery] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => {
    const all = Object.values(mapping);
    if (!query.trim()) {
      return all;
    }
    const q = query.toLowerCase();
    return all.filter(
      (e) =>
        e.placeholder.toLowerCase().includes(q) ||
        e.original.toLowerCase().includes(q) ||
        e.ruleName.toLowerCase().includes(q)
    );
  }, [mapping, query]);

  if (!open) {
    return null;
  }

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(mapping, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'logsanitizer-mapping.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    setImportError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setImportError('Invalid mapping JSON format.');
        return;
      }
      const normalized: Record<string, MappingEntry> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (
          v &&
          typeof v === 'object' &&
          'original' in v &&
          typeof (v as MappingEntry).original === 'string'
        ) {
          const item = v as MappingEntry;
          normalized[k] = {
            placeholder: item.placeholder || k,
            original: item.original,
            category: item.category || 'custom',
            ruleId: item.ruleId || 'imported',
            ruleName: item.ruleName || 'Imported',
            tokenLabel: item.tokenLabel || 'CUSTOM',
            count: typeof item.count === 'number' ? item.count : 1,
          };
        } else if (typeof v === 'string') {
          normalized[k] = {
            placeholder: k,
            original: v,
            category: 'custom',
            ruleId: 'imported',
            ruleName: 'Imported',
            tokenLabel: 'CUSTOM',
            count: 1,
          };
        }
      }
      onImportMapping(normalized);
    } catch {
      setImportError('Could not parse mapping JSON file.');
    }
  };

  const totalEntries = Object.keys(mapping).length;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Local Reversible Mapping Table"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Local Reversible Mapping Table
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Kept strictly in memory unless exported locally as JSON
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mapping table"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Actions & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter placeholders or values..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500/50 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleImportFile(file);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleDownloadJson}
              disabled={totalEntries === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            {totalEntries > 0 && (
              <button
                type="button"
                onClick={onClearImportedMapping}
                title="Clear imported mapping overrides"
                className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)] transition-colors hover:border-rose-500/40 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {importError && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-5 py-2 text-xs text-rose-500">
            {importError}
          </div>
        )}

        {/* Table Body */}
        <div className="precision-scroll flex-1 overflow-y-auto p-5">
          {entries.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-center">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {totalEntries === 0
                  ? 'No deterministic mappings generated yet'
                  : 'No mappings match your search'}
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-[var(--text-muted)]">
                Sanitize logs using Deterministic mode (default) or import a previously exported
                mapping JSON file.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Placeholder</th>
                    <th className="px-3.5 py-2.5 font-semibold">Original Local Value</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Hits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {entries.map((entry) => {
                    const style = CATEGORY_STYLES[entry.category];
                    return (
                      <tr key={entry.placeholder} className="hover:bg-[var(--bg-elevated)]/60">
                        <td className="px-3.5 py-2.5 align-top font-mono">
                          <span className={style.tokenClass}>{entry.placeholder}</span>
                        </td>
                        <td className="max-w-[260px] break-all px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-primary)]">
                          {entry.original}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[var(--text-muted)]">
                          {entry.count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
