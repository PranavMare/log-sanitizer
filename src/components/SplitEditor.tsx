'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Code2,
  Eye,
  FileCode2,
  FileUp,
  Loader2,
  ShieldCheck,
  Sparkles,
  WrapText,
} from 'lucide-react';
import { SAMPLE_PRESETS } from '@/lib/sanitizer/presets';
import type {
  JsonFormatMode,
  OutputSegment,
  SanitizeStats,
} from '@/lib/sanitizer/types';
import { CATEGORY_STYLES } from './categoryTheme';
import { VirtualizedLineGutter } from './VirtualizedLineGutter';

export const ALLOWED_EXTENSIONS = ['.log', '.txt', '.json', '.csv', '.env', '.xml'] as const;
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const HIGHLIGHT_CHAR_LIMIT = 200_000;
const HIGHLIGHT_SEGMENT_LIMIT = 4500;
const WRAP_MIRROR_LINE_LIMIT = 1200;

interface SplitEditorProps {
  input: string;
  onInputChange: (next: string) => void;
  onFileLoaded: (content: string, filename: string) => void;
  onSelectPreset: (presetId: string) => void;
  output: string;
  segments: OutputSegment[];
  stats: SanitizeStats;
  warnings: string[];
  filename: string | null;
  jsonFormat: JsonFormatMode;
  onJsonFormatChange: (mode: JsonFormatMode) => void;
  isProcessing: boolean;
  progressLabel: string | null;
  mobilePane: 'input' | 'output';
  onTokenClick?: (tokenText: string) => void;
}

const PRESET_TAGS: Record<string, string[]> = {
  'spring-boot': ['DB URI', 'JWT', 'Email', 'IPv4'],
  'nested-json': ['SSN', 'Card (Luhn)', 'Phone', 'Bearer'],
  'elk-log': ['AWS Key', 'IPv6', 'Session ID', 'MAC'],
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function splitSegmentsByLine(segments: OutputSegment[]): OutputSegment[][] {
  const lines: OutputSegment[][] = [[]];
  for (const seg of segments) {
    if (!seg.text.includes('\n')) {
      lines[lines.length - 1].push(seg);
      continue;
    }
    const parts = seg.text.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) {
        lines.push([]);
      }
      if (parts[i].length > 0) {
        lines[lines.length - 1].push({ ...seg, text: parts[i] });
      }
    }
  }
  return lines;
}

export function SplitEditor({
  input,
  onInputChange,
  onFileLoaded,
  onSelectPreset,
  output,
  segments,
  stats,
  warnings,
  filename,
  jsonFormat,
  onJsonFormatChange,
  isProcessing,
  progressLabel,
  mobilePane,
  onTokenClick,
}: SplitEditorProps) {
  const [outputView, setOutputView] = useState<'highlighted' | 'raw'>('highlighted');
  const [wordWrap, setWordWrap] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [scanPulseKey, setScanPulseKey] = useState(0);

  const [inputScrollTop, setInputScrollTop] = useState(0);
  const [outputScrollTop, setOutputScrollTop] = useState(0);
  const [inputLineHeights, setInputLineHeights] = useState<number[] | null>(null);
  const [textareaInnerWidth, setTextareaInnerWidth] = useState(0);

  const inputTextareaRef = useRef<HTMLTextAreaElement>(null);
  const inputGutterRef = useRef<HTMLDivElement>(null);
  const inputMirrorRef = useRef<HTMLDivElement>(null);
  const outputScrollerRef = useRef<HTMLDivElement>(null);
  const outputRawRef = useRef<HTMLTextAreaElement>(null);
  const outputGutterRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollSyncLock = useRef<'input' | 'output' | null>(null);

  const inputLinesArray = useMemo(() => (input ? input.split('\n') : ['']), [input]);

  const inputStats = useMemo(() => {
    const bytes = new Blob([input]).size;
    return {
      lines: inputLinesArray.length,
      chars: input.length,
      bytes,
    };
  }, [input, inputLinesArray.length]);

  const outputLinesArray = useMemo(() => (output ? output.split('\n') : ['']), [output]);
  const outputLinesBySegment = useMemo(() => {
    if (output.length > HIGHLIGHT_CHAR_LIMIT || segments.length > HIGHLIGHT_SEGMENT_LIMIT) {
      return [];
    }
    return splitSegmentsByLine(segments);
  }, [output.length, segments]);

  const isTooLargeToHighlight =
    output.length > HIGHLIGHT_CHAR_LIMIT || segments.length > HIGHLIGHT_SEGMENT_LIMIT;
  const effectiveOutputView = isTooLargeToHighlight ? 'raw' : outputView;

  // Trigger subtle scan-sweep highlight pulse whenever new redactions complete
  useEffect(() => {
    if (stats.totalRedactions > 0) {
      setScanPulseKey((prev) => prev + 1);
    }
  }, [output, stats.totalRedactions]);

  // Measure textarea inner width so wrapped line numbers stay pixel-aligned
  useEffect(() => {
    const ta = inputTextareaRef.current;
    if (!ta || typeof ResizeObserver === 'undefined') {
      return;
    }
    const updateWidth = () => {
      setTextareaInnerWidth(ta.clientWidth);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(ta);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (
      !wordWrap ||
      !input ||
      inputLinesArray.length > WRAP_MIRROR_LINE_LIMIT ||
      textareaInnerWidth <= 0 ||
      !inputMirrorRef.current
    ) {
      setInputLineHeights(null);
      return;
    }

    const mirror = inputMirrorRef.current;
    mirror.style.width = `${textareaInnerWidth}px`;
    const heights: number[] = [];
    for (let i = 0; i < mirror.children.length; i++) {
      const h = (mirror.children[i] as HTMLElement).getBoundingClientRect().height;
      heights.push(Math.max(24, Math.round(h)));
    }
    setInputLineHeights(heights);
  }, [wordWrap, input, inputLinesArray, textareaInnerWidth]);

  const syncOutputScrollPosition = useCallback((top: number, left: number) => {
    if (outputGutterRef.current) {
      outputGutterRef.current.scrollTop = top;
    }
    if (outputScrollerRef.current) {
      outputScrollerRef.current.scrollTop = top;
      outputScrollerRef.current.scrollLeft = left;
    }
    if (outputRawRef.current) {
      outputRawRef.current.scrollTop = top;
      outputRawRef.current.scrollLeft = left;
    }
    setOutputScrollTop(top);
  }, []);

  const handleInputScroll = () => {
    const el = inputTextareaRef.current;
    if (!el) {
      return;
    }
    if (inputGutterRef.current) {
      inputGutterRef.current.scrollTop = el.scrollTop;
    }
    setInputScrollTop(el.scrollTop);

    if (scrollSyncLock.current === 'output') {
      return;
    }
    scrollSyncLock.current = 'input';
    syncOutputScrollPosition(el.scrollTop, el.scrollLeft);
    requestAnimationFrame(() => {
      if (scrollSyncLock.current === 'input') {
        scrollSyncLock.current = null;
      }
    });
  };

  const handleOutputScroll = (el: HTMLElement) => {
    if (outputGutterRef.current) {
      outputGutterRef.current.scrollTop = el.scrollTop;
    }
    setOutputScrollTop(el.scrollTop);

    if (scrollSyncLock.current === 'input') {
      return;
    }
    scrollSyncLock.current = 'output';
    if (inputTextareaRef.current) {
      inputTextareaRef.current.scrollTop = el.scrollTop;
      inputTextareaRef.current.scrollLeft = el.scrollLeft;
    }
    if (inputGutterRef.current) {
      inputGutterRef.current.scrollTop = el.scrollTop;
    }
    setInputScrollTop(el.scrollTop);
    requestAnimationFrame(() => {
      if (scrollSyncLock.current === 'output') {
        scrollSyncLock.current = null;
      }
    });
  };

  const processFile = useCallback(
    async (file: File) => {
      setFileError(null);
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!hasValidExt) {
        setFileError(
          `Unsupported file "${file.name}". Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`
        );
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setFileError(
          `File "${file.name}" (${formatBytes(file.size)}) exceeds the 10 MB limit.`
        );
        return;
      }
      try {
        const text = await file.text();
        onFileLoaded(text, file.name);
      } catch {
        setFileError(`Could not read "${file.name}".`);
      }
    },
    [onFileLoaded]
  );

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) {
      return;
    }
    setIsDragOver(false);
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
      {/* Hidden mirror for pixel-accurate wrapped textarea line numbers */}
      {wordWrap && input && inputLinesArray.length <= WRAP_MIRROR_LINE_LIMIT && (
        <div
          ref={inputMirrorRef}
          aria-hidden="true"
          className="pointer-events-none invisible fixed -z-50 left-[-9999px] top-0 box-border px-3.5 font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]"
        >
          {inputLinesArray.map((line, i) => (
            <div key={i}>{line || '\u00A0'}</div>
          ))}
        </div>
      )}

      {/* LEFT PANE: RAW INPUT */}
      <section
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`relative flex min-h-0 min-w-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] lg:border-b-0 lg:border-r ${
          mobilePane === 'input' ? 'flex' : 'hidden lg:flex'
        }`}
        aria-label="Raw Input Pane"
      >
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Raw Input
            </span>
            {stats.isJson && (
              <span className="animate-fade-in rounded-full border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-mono text-[10px] font-medium text-sky-600 dark:text-sky-300">
                JSON
              </span>
            )}
            {filename && (
              <span
                className="max-w-[140px] truncate rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                title={filename}
              >
                {filename}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {inputStats.lines.toLocaleString()} ln · {formatBytes(inputStats.bytes)}
            </span>

            <button
              type="button"
              onClick={() => setWordWrap((prev) => !prev)}
              aria-pressed={wordWrap}
              title={wordWrap ? 'Disable soft line wrap' : 'Wrap long lines inside pane'}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                wordWrap
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <WrapText className="h-3 w-3" />
              <span className="hidden sm:inline">Wrap</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:-translate-y-px hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
            >
              <FileUp className="h-3 w-3" />
              <span className="hidden sm:inline">Upload</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_EXTENSIONS.join(',')}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void processFile(file);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>
        </div>

        {fileError && (
          <div className="animate-fade-in flex items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs text-rose-600 dark:text-rose-300">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{fileError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFileError(null)}
              className="text-[11px] underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <VirtualizedLineGutter
            ref={inputGutterRef}
            lineCount={inputStats.lines}
            scrollTop={inputScrollTop}
            lineHeights={inputLineHeights}
          />

          <textarea
            ref={inputTextareaRef}
            value={input}
            onChange={(e) => {
              setFileError(null);
              onInputChange(e.target.value);
            }}
            onScroll={handleInputScroll}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap={wordWrap ? 'soft' : 'off'}
            aria-label="Raw log or JSON input"
            placeholder=""
            className={`precision-scroll h-full w-full flex-1 resize-none bg-transparent px-3.5 py-3 font-mono text-[13px] leading-6 text-[var(--text-primary)] focus:outline-none ${
              wordWrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre overflow-x-auto'
            }`}
          />

          {/* Clean Interactive Empty State Card */}
          {!input && !isDragOver && (
            <div
              onClick={() => inputTextareaRef.current?.focus()}
              className="animate-fade-in absolute inset-0 left-11 flex cursor-text items-center justify-center p-4 sm:p-6"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md cursor-default rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-5 shadow-xl backdrop-blur-sm transition-all duration-200 hover:border-emerald-500/40"
              >
                <div className="flex items-center gap-3">
                  <div className="animate-float-slow flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-500 shadow-[0_0_20px_-6px_rgba(16,185,129,0.6)]">
                    <FileCode2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Paste logs or drop a file
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      <span className="font-mono">.log .txt .json .csv .env .xml</span> up to 10
                      MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:-translate-y-px hover:border-emerald-500/50 active:scale-95"
                  >
                    <FileUp className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Browse</span>
                  </button>
                </div>

                <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    <Sparkles className="h-3 w-3 text-amber-400" />
                    <span>Try a realistic sample</span>
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SAMPLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPreset(preset.id)}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/45 hover:bg-[var(--bg-elevated)] hover:shadow-[0_6px_20px_-10px_rgba(16,185,129,0.5)] active:scale-[0.99]"
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold text-[var(--text-primary)]">
                            {preset.label}
                          </span>
                          <span className="mt-0.5 flex flex-wrap gap-1">
                            {(PRESET_TAGS[preset.id] ?? []).map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-[var(--bg-surface)] px-1.5 py-0.2 font-mono text-[10px] text-[var(--text-muted)]"
                              >
                                {tag}
                              </span>
                            ))}
                          </span>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-emerald-500" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {isDragOver && (
            <div className="animate-fade-in pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-500/12 backdrop-blur-[2px]">
              <div className="rounded-xl border border-emerald-500/40 bg-[var(--bg-surface)] px-5 py-3 text-center shadow-lg">
                <p className="text-sm font-semibold text-emerald-500">
                  Drop file to scrub locally
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  Zero bytes leave your browser
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT PANE: SANITIZED OUTPUT */}
      <section
        className={`relative flex min-h-0 min-w-0 flex-col bg-[var(--bg-output)] ${
          mobilePane === 'output' ? 'flex' : 'hidden lg:flex'
        }`}
        aria-label="Sanitized Output Pane"
      >
        <div className="relative flex h-9 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5">
          {/* Subtle animated scanline sweep when sanitization completes */}
          {scanPulseKey > 0 && (
            <span
              key={scanPulseKey}
              aria-hidden="true"
              className="animate-scan-sweep pointer-events-none absolute bottom-0 left-0 h-[1.5px] w-1/3 bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
            />
          )}

          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
                stats.totalRedactions > 0
                  ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                  : 'bg-zinc-400'
              }`}
            />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Sanitized Output
            </span>
            {stats.isJson && stats.jsonValidAfter && (
              <span className="animate-fade-in hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-300 sm:inline-flex">
                <ShieldCheck className="h-3 w-3" />
                <span>Valid JSON</span>
              </span>
            )}
            {isProcessing && (
              <span className="animate-fade-in inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>{progressLabel ?? 'Worker active'}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {stats.isJson && (
              <div
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]"
                role="group"
                aria-label="JSON Formatting"
              >
                {(['preserve', 'pretty', 'minify'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onJsonFormatChange(fmt)}
                    className={`rounded-md px-2 py-0.5 capitalize transition-all duration-150 ${
                      jsonFormat === fmt
                        ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-2xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {fmt === 'preserve' ? 'Orig' : fmt}
                  </button>
                ))}
              </div>
            )}

            <div
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]"
              role="group"
              aria-label="Output View Mode"
            >
              <button
                type="button"
                disabled={isTooLargeToHighlight}
                onClick={() => setOutputView('highlighted')}
                title={
                  isTooLargeToHighlight
                    ? 'Highlighted view disabled above 200 KB to maintain 60fps'
                    : 'Show color-coded entity badges'
                }
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                  effectiveOutputView === 'highlighted'
                    ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Highlighted</span>
              </button>
              <button
                type="button"
                onClick={() => setOutputView('raw')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-all duration-150 ${
                  effectiveOutputView === 'raw'
                    ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Code2 className="h-3 w-3" />
                <span>Raw</span>
              </button>
            </div>
          </div>
        </div>

        {(warnings.length > 0 || isTooLargeToHighlight) && (
          <div className="animate-fade-in flex flex-wrap items-center gap-2 border-b border-amber-500/25 bg-amber-500/8 px-3.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
            {isTooLargeToHighlight && (
              <span>
                Large payload mode (&gt;200 KB): showing plaintext preview for 60fps. Full
                redactions apply to Copy &amp; Download.
              </span>
            )}
            {warnings.map((w, idx) => (
              <span key={idx} className="inline-flex items-center gap-1">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>{w}</span>
              </span>
            ))}
          </div>
        )}

        {/* Output Content */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {effectiveOutputView === 'highlighted' ? (
            wordWrap && output ? (
              /* Wrapped line-by-line renderer: zero horizontal overflow + 100% aligned line numbers */
              <div
                ref={outputScrollerRef}
                onScroll={(e) => handleOutputScroll(e.currentTarget)}
                className="precision-scroll h-full w-full flex-1 overflow-y-auto overflow-x-hidden py-3"
              >
                <div className="space-y-0 font-mono text-[13px] leading-6 text-[var(--text-primary)]">
                  {outputLinesBySegment.map((lineSegs, lineIdx) => (
                    <div key={lineIdx} className="flex items-start hover:bg-[var(--bg-elevated)]/35">
                      <span
                        aria-hidden="true"
                        className="w-11 shrink-0 select-none border-r border-[var(--border-subtle)] pr-2.5 text-right text-[12px] leading-6 tabular-nums text-[var(--text-muted)]"
                      >
                        {lineIdx + 1}
                      </span>
                      <div className="min-w-0 flex-1 px-3.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {lineSegs.length === 0 ? (
                          '\u00A0'
                        ) : (
                          lineSegs.map((seg, segIdx) => {
                            if (seg.type === 'text') {
                              return seg.text;
                            }
                            const style = CATEGORY_STYLES[seg.category];
                            return (
                              <span
                                key={`${lineIdx}-${segIdx}-${seg.text}`}
                                onClick={() => onTokenClick?.(seg.text)}
                                title={`${seg.ruleName} (${style.shortLabel}) · Click to copy token`}
                                className={`animate-token-in inline ${style.tokenClass}`}
                              >
                                {seg.text}
                              </span>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Unwrapped / Empty Highlighted View */
              <>
                <VirtualizedLineGutter
                  ref={outputGutterRef}
                  lineCount={outputLinesArray.length}
                  scrollTop={outputScrollTop}
                />
                <div
                  ref={outputScrollerRef}
                  onScroll={(e) => handleOutputScroll(e.currentTarget)}
                  className="precision-scroll h-full w-full flex-1 overflow-auto px-3.5 py-3 font-mono text-[13px] leading-6 text-[var(--text-primary)]"
                >
                  {output ? (
                    <pre className="m-0 whitespace-pre font-mono text-[13px] leading-6">
                      {segments.map((seg, idx) => {
                        if (seg.type === 'text') {
                          return seg.text;
                        }
                        const style = CATEGORY_STYLES[seg.category];
                        return (
                          <span
                            key={`${idx}-${seg.text}`}
                            onClick={() => onTokenClick?.(seg.text)}
                            title={`${seg.ruleName} (${style.shortLabel}) · Click to copy token`}
                            className={`animate-token-in inline ${style.tokenClass}`}
                          >
                            {seg.text}
                          </span>
                        );
                      })}
                    </pre>
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <p className="select-none text-xs text-[var(--text-muted)]/60">
                        Sanitized output &amp; entity highlights will render here live
                      </p>
                    </div>
                  )}
                </div>
              </>
            )
          ) : (
            /* Raw Textarea View */
            <>
              <VirtualizedLineGutter
                ref={outputGutterRef}
                lineCount={outputLinesArray.length}
                scrollTop={outputScrollTop}
              />
              <textarea
                ref={outputRawRef}
                value={output}
                readOnly
                onScroll={(e) => handleOutputScroll(e.currentTarget)}
                spellCheck={false}
                wrap={wordWrap ? 'soft' : 'off'}
                aria-label="Sanitized plaintext output"
                placeholder="Sanitized output will appear here instantly..."
                className={`precision-scroll h-full w-full flex-1 resize-none bg-transparent px-3.5 py-3 font-mono text-[13px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/55 focus:outline-none ${
                  wordWrap
                    ? 'whitespace-pre-wrap [overflow-wrap:anywhere]'
                    : 'whitespace-pre overflow-x-auto'
                }`}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
