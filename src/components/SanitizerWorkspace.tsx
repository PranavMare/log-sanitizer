'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Shield,
  Sparkles,
  TableProperties,
  Trash2,
} from 'lucide-react';
import { sanitizeText } from '@/lib/sanitizer/engine';
import { normalizeTokenLabel } from '@/lib/sanitizer/masking';
import { SAMPLE_PRESETS } from '@/lib/sanitizer/presets';
import { BUILTIN_RULES, DEFAULT_ENABLED_RULE_IDS } from '@/lib/sanitizer/rules';
import type {
  CustomRule,
  JsonFormatMode,
  MappingEntry,
  RedactionMode,
  RuleCategory,
  SanitizeResult,
} from '@/lib/sanitizer/types';
import { SanitizerWorkerClient, WORKER_THRESHOLD_BYTES } from '@/lib/worker/sanitizerClient';
import { HeroHeader } from './HeroHeader';
import { MappingDrawer } from './MappingDrawer';
import { RestorePanel } from './RestorePanel';
import { RulesSidebar } from './RulesSidebar';
import { SplitEditor } from './SplitEditor';
import { TelemetryBar } from './TelemetryBar';

const CUSTOM_RULES_STORAGE_KEY = 'logsanitizer_custom_rules_v1';

const EMPTY_RESULT: SanitizeResult = {
  output: '',
  segments: [],
  matches: [],
  mapping: {},
  stats: {
    totalRedactions: 0,
    byCategory: { pii: 0, secrets: 0, network: 0, custom: 0 },
    byRule: [],
    durationMs: 0,
    isJson: false,
    jsonValidAfter: null,
  },
  warnings: [],
};

function buildSanitizedFilename(original: string | null, isJson: boolean): string {
  if (!original) {
    return isJson ? 'sanitized-payload.json' : 'sanitized-log.txt';
  }
  const lastDot = original.lastIndexOf('.');
  if (lastDot <= 0) {
    return `${original}-sanitized`;
  }
  return `${original.slice(0, lastDot)}-sanitized${original.slice(lastDot)}`;
}

export function SanitizerWorkspace() {
  const [input, setInput] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [mode, setMode] = useState<RedactionMode>('deterministic');
  const [jsonFormat, setJsonFormat] = useState<JsonFormatMode>('preserve');
  const [enabledRuleIds, setEnabledRuleIds] = useState<string[]>(DEFAULT_ENABLED_RULE_IDS);
  const [customRules, setCustomRules] = useState<CustomRule[]>([]);

  const [result, setResult] = useState<SanitizeResult>(EMPTY_RESULT);
  const [importedMapping, setImportedMapping] = useState<Record<string, MappingEntry>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workspaceTab, setWorkspaceTab] = useState<'sanitize' | 'restore'>('sanitize');
  const [mobileTab, setMobileTab] = useState<'input' | 'output' | 'rules'>('input');
  const [mappingDrawerOpen, setMappingDrawerOpen] = useState(false);

  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const workerClientRef = useRef<SanitizerWorkerClient | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const immediateNextRunRef = useRef(false);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2200);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_RULES_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter(
              (r): r is CustomRule =>
                Boolean(r) &&
                typeof r === 'object' &&
                typeof r.id === 'string' &&
                typeof r.pattern === 'string' &&
                typeof r.label === 'string'
            )
            .map((r) => ({
              id: r.id,
              pattern: r.pattern,
              label: normalizeTokenLabel(r.label),
              isRegex: Boolean(r.isRegex),
              caseSensitive: Boolean(r.caseSensitive),
              enabled: r.enabled !== false,
            }));
          setCustomRules(valid);
        }
      }
    } catch {
      // Ignore storage parsing errors
    }
  }, []);

  useEffect(() => {
    workerClientRef.current = new SanitizerWorkerClient();
    return () => {
      workerClientRef.current?.terminateWorker();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (copyResetTimerRef.current) {
        clearTimeout(copyResetTimerRef.current);
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const persistCustomRules = useCallback((next: CustomRule[]) => {
    try {
      if (next.length === 0) {
        localStorage.removeItem(CUSTOM_RULES_STORAGE_KEY);
      } else {
        localStorage.setItem(CUSTOM_RULES_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!input) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setResult(EMPTY_RESULT);
      setIsProcessing(false);
      setProgressLabel(null);
      return;
    }

    let cancelled = false;
    const hasCustomRegex = customRules.some(
      (r) => r.enabled && r.isRegex && r.pattern.trim().length > 0
    );
    const delayMs = immediateNextRunRef.current ? 0 : 150;
    immediateNextRunRef.current = false;

    const run = async () => {
      const options = {
        mode,
        enabledRuleIds,
        customRules,
        jsonAware: true,
        jsonFormat,
      };

      const needsWorker =
        input.length >= WORKER_THRESHOLD_BYTES || hasCustomRegex;

      if (!needsWorker || !workerClientRef.current) {
        const res = sanitizeText(input, options);
        if (!cancelled) {
          setResult(res);
          setIsProcessing(false);
          setProgressLabel(null);
        }
        return;
      }

      setIsProcessing(true);
      setProgressLabel('Offloading to worker...');
      try {
        const { result: workerRes } = await workerClientRef.current.sanitize(
          input,
          options,
          (_pct, label) => {
            if (!cancelled) {
              setProgressLabel(label);
            }
          }
        );
        if (!cancelled) {
          setResult(workerRes);
          setIsProcessing(false);
          setProgressLabel(null);
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'SUPERSEDED') {
          return;
        }
        // Fallback to safe main-thread execution if worker fails unexpectedly
        const fallback = sanitizeText(input, {
          ...options,
          customRules: options.customRules.map((r) => (r.isRegex ? { ...r, enabled: false } : r)),
        });
        if (!cancelled) {
          setResult(fallback);
          setIsProcessing(false);
          setProgressLabel(null);
        }
      }
    };

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (delayMs === 0) {
      void run();
    } else {
      debounceTimerRef.current = setTimeout(() => {
        void run();
      }, delayMs);
    }

    return () => {
      cancelled = true;
    };
  }, [input, mode, jsonFormat, enabledRuleIds, customRules]);

  const combinedMapping = useMemo<Record<string, MappingEntry>>(
    () => ({ ...importedMapping, ...result.mapping }),
    [importedMapping, result.mapping]
  );

  const ruleHits = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of result.stats.byRule) {
      map[item.ruleId] = item.count;
    }
    return map;
  }, [result.stats.byRule]);

  const handleCopy = useCallback(async () => {
    if (!result.output) {
      return;
    }
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      showToast('Sanitized output copied to clipboard');
      if (copyResetTimerRef.current) {
        clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast('Clipboard write blocked by browser');
    }
  }, [result.output, showToast]);

  const handleCopyToken = useCallback(
    async (tokenText: string) => {
      try {
        await navigator.clipboard.writeText(tokenText);
        showToast(`Copied ${tokenText}`);
      } catch {
        // Ignore clipboard block
      }
    },
    [showToast]
  );

  const handleDownload = useCallback(() => {
    if (!result.output) {
      return;
    }
    const downloadName = buildSanitizedFilename(filename, result.stats.isJson);
    const mime = result.stats.isJson
      ? 'application/json;charset=utf-8'
      : 'text/plain;charset=utf-8';
    const blob = new Blob([result.output], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${downloadName}`);
  }, [result.output, result.stats.isJson, filename, showToast]);

  const handleClearAll = useCallback(() => {
    immediateNextRunRef.current = true;
    setInput('');
    setFilename(null);
    setResult(EMPTY_RESULT);
    setImportedMapping({});
    setCopied(false);
    showToast('In-memory workspace cleared');
  }, [showToast]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      return;
    }
    immediateNextRunRef.current = true;
    setInput(preset.content);
    setFilename(preset.filename);
    setWorkspaceTab('sanitize');
    setMobileTab('output');
  }, []);

  const handleFileLoaded = useCallback(
    (content: string, loadedFilename: string) => {
      immediateNextRunRef.current = true;
      setInput(content);
      setFilename(loadedFilename);
      setWorkspaceTab('sanitize');
      setMobileTab('output');
      showToast(`Loaded ${loadedFilename}`);
    },
    [showToast]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) {
        return;
      }
      const key = e.key.toLowerCase();
      if (e.shiftKey && key === 'c') {
        if (result.output) {
          e.preventDefault();
          void handleCopy();
        }
      } else if (!e.shiftKey && key === 'k') {
        e.preventDefault();
        handleClearAll();
      } else if (!e.shiftKey && key === 'b') {
        e.preventDefault();
        setSidebarOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCopy, handleClearAll, result.output]);

  const handleToggleRule = (ruleId: string) => {
    immediateNextRunRef.current = true;
    setEnabledRuleIds((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    );
  };

  const handleToggleCategory = (
    category: Exclude<RuleCategory, 'custom'>,
    enabled: boolean
  ) => {
    immediateNextRunRef.current = true;
    const catIds = BUILTIN_RULES.filter((r) => r.category === category).map((r) => r.id);
    setEnabledRuleIds((prev) => {
      const next = new Set(prev);
      for (const id of catIds) {
        if (enabled) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return Array.from(next);
    });
  };

  const handleAddCustomRule = (rule: Omit<CustomRule, 'id'>) => {
    immediateNextRunRef.current = true;
    const newRule: CustomRule = {
      ...rule,
      id: `cr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setCustomRules((prev) => {
      const next = [...prev, newRule];
      persistCustomRules(next);
      return next;
    });
    showToast(`Added custom rule [${newRule.label}]`);
  };

  const handleToggleCustomRule = (id: string) => {
    immediateNextRunRef.current = true;
    setCustomRules((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
      persistCustomRules(next);
      return next;
    });
  };

  const handleDeleteCustomRule = (id: string) => {
    immediateNextRunRef.current = true;
    setCustomRules((prev) => {
      const next = prev.filter((r) => r.id !== id);
      persistCustomRules(next);
      return next;
    });
  };

  const handleClearCustomRules = () => {
    immediateNextRunRef.current = true;
    setCustomRules([]);
    persistCustomRules([]);
    showToast('Cleared custom rules from browser storage');
  };

  const mappingCount = Object.keys(combinedMapping).length;
  const activeRuleCount =
    enabledRuleIds.length + customRules.filter((r) => r.enabled).length;

  return (
    <div className="hero-grid-bg">
      {/* Compact Top Product Intro & Description */}
      <HeroHeader />

      {/* Framed Interactive Workbench */}
      <div className="mx-auto max-w-[1640px] px-2.5 pb-6 pt-1 sm:px-6 sm:pb-8">
        <div className="workbench-frame animate-fade-up relative flex h-[680px] min-h-[560px] flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:h-[calc(100dvh-215px)]">
          {/* Unified Top Command Toolbar */}
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                title="Toggle Rules Sidebar (Ctrl/Cmd + B)"
                aria-label="Toggle Rules Sidebar"
                className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 hover:-translate-y-px active:scale-95 lg:inline-flex ${
                  sidebarOpen
                    ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                )}
                <span>Rules</span>
                <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {activeRuleCount}
                </span>
              </button>

              {/* Sliding Workspace Mode Switcher */}
              <div
                className="relative grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
                role="tablist"
                aria-label="Workspace Mode"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/2)] rounded-lg bg-[var(--bg-elevated)] shadow-2xs ring-1 ring-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `translateX(${workspaceTab === 'restore' ? 100 : 0}%)`,
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'sanitize'}
                  onClick={() => setWorkspaceTab('sanitize')}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1 font-medium transition-colors ${
                    workspaceTab === 'sanitize'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Sanitize</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'restore'}
                  onClick={() => setWorkspaceTab('restore')}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1 font-medium transition-colors ${
                    workspaceTab === 'restore'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
                  <span>Restore</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMappingDrawerOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-all duration-150 hover:-translate-y-px hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
              >
                <TableProperties className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Mapping</span>
                <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-primary)]">
                  {mappingCount}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="hidden items-center gap-1 md:flex">
                <span className="mr-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Samples:
                </span>
                {SAMPLE_PRESETS.map((preset) => {
                  const isActive = filename === preset.filename;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      title={preset.description}
                      className={`group inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-all duration-150 hover:-translate-y-px active:scale-95 ${
                        isActive
                          ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-600 shadow-[0_0_16px_-6px_rgba(16,185,129,0.6)] dark:text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="h-3 w-3 text-amber-400 transition-transform duration-200 group-hover:rotate-12" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleClearAll}
                disabled={!input && Object.keys(importedMapping).length === 0}
                title="Clear all in-memory state (Ctrl/Cmd + K)"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-all duration-150 hover:-translate-y-px hover:border-rose-500/40 hover:text-rose-400 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </div>
          </div>

          {workspaceTab === 'sanitize' && (
            <div className="flex shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 lg:hidden">
              <div className="grid w-full grid-cols-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs">
                {(
                  [
                    { id: 'input', label: 'Input' },
                    {
                      id: 'output',
                      label:
                        result.stats.totalRedactions > 0
                          ? `Output (${result.stats.totalRedactions})`
                          : 'Sanitized Output',
                    },
                    { id: 'rules', label: 'Rules' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMobileTab(tab.id)}
                    className={`rounded-md py-1 font-medium transition-colors ${
                      mobileTab === tab.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {workspaceTab === 'sanitize' ? (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <div
                className={`hidden h-full shrink-0 overflow-hidden transition-[width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block ${
                  sidebarOpen ? 'w-[288px] opacity-100' : 'w-0 opacity-0'
                }`}
              >
                <div className="h-full w-[288px]">
                  <RulesSidebar
                    inputText={input}
                    enabledRuleIds={enabledRuleIds}
                    onToggleRule={handleToggleRule}
                    onToggleCategory={handleToggleCategory}
                    customRules={customRules}
                    ruleHits={ruleHits}
                    onAddCustomRule={handleAddCustomRule}
                    onToggleCustomRule={handleToggleCustomRule}
                    onDeleteCustomRule={handleDeleteCustomRule}
                    onClearCustomRules={handleClearCustomRules}
                    onCollapseSidebar={() => setSidebarOpen(false)}
                  />
                </div>
              </div>

              {mobileTab === 'rules' && (
                <div className="h-full w-full lg:hidden">
                  <RulesSidebar
                    inputText={input}
                    enabledRuleIds={enabledRuleIds}
                    onToggleRule={handleToggleRule}
                    onToggleCategory={handleToggleCategory}
                    customRules={customRules}
                    ruleHits={ruleHits}
                    onAddCustomRule={handleAddCustomRule}
                    onToggleCustomRule={handleToggleCustomRule}
                    onDeleteCustomRule={handleDeleteCustomRule}
                    onClearCustomRules={handleClearCustomRules}
                  />
                </div>
              )}

              <div
                className={`min-h-0 min-w-0 flex-1 flex-col ${
                  mobileTab === 'rules' ? 'hidden lg:flex' : 'flex'
                }`}
              >
                <SplitEditor
                  input={input}
                  onInputChange={setInput}
                  onFileLoaded={handleFileLoaded}
                  onSelectPreset={handleSelectPreset}
                  output={result.output}
                  segments={result.segments}
                  stats={result.stats}
                  warnings={result.warnings}
                  filename={filename}
                  jsonFormat={jsonFormat}
                  onJsonFormatChange={(fmt) => {
                    immediateNextRunRef.current = true;
                    setJsonFormat(fmt);
                  }}
                  isProcessing={isProcessing}
                  progressLabel={progressLabel}
                  mobilePane={mobileTab === 'output' ? 'output' : 'input'}
                  onTokenClick={(tok) => void handleCopyToken(tok)}
                />
              </div>
            </div>
          ) : (
            <RestorePanel
              mapping={combinedMapping}
              onOpenMappingDrawer={() => setMappingDrawerOpen(true)}
            />
          )}

          {workspaceTab === 'sanitize' && (
            <TelemetryBar
              stats={result.stats}
              mode={mode}
              onModeChange={(nextMode) => {
                immediateNextRunRef.current = true;
                setMode(nextMode);
              }}
              hasOutput={Boolean(result.output)}
              copied={copied}
              onCopy={() => void handleCopy()}
              onDownload={handleDownload}
            />
          )}
        </div>
      </div>

      <MappingDrawer
        open={mappingDrawerOpen}
        onClose={() => setMappingDrawerOpen(false)}
        mapping={combinedMapping}
        onImportMapping={(imported) => {
          setImportedMapping(imported);
          showToast(`Imported ${Object.keys(imported).length} local mappings`);
        }}
        onClearImportedMapping={() => {
          setImportedMapping({});
          showToast('Cleared imported mappings');
        }}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-in pointer-events-none fixed top-16 right-6 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
