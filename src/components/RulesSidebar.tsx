'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { BUILTIN_RULES } from '@/lib/sanitizer/rules';
import type { CustomRule, RuleCategory } from '@/lib/sanitizer/types';
import { validateCustomRegex } from '@/lib/sanitizer/validators';
import { normalizeTokenLabel } from '@/lib/sanitizer/masking';
import { CATEGORY_STYLES } from './categoryTheme';

interface RulesSidebarProps {
  enabledRuleIds: string[];
  onToggleRule: (ruleId: string) => void;
  onToggleCategory: (category: Exclude<RuleCategory, 'custom'>, enabled: boolean) => void;
  customRules: CustomRule[];
  onAddCustomRule: (rule: Omit<CustomRule, 'id'>) => void;
  onToggleCustomRule: (id: string) => void;
  onDeleteCustomRule: (id: string) => void;
  onClearCustomRules: () => void;
  onCollapseSidebar?: () => void;
  className?: string;
}

const BUILTIN_CATEGORIES: Array<Exclude<RuleCategory, 'custom'>> = [
  'pii',
  'secrets',
  'network',
];

export function RulesSidebar({
  enabledRuleIds,
  onToggleRule,
  onToggleCategory,
  customRules,
  onAddCustomRule,
  onToggleCustomRule,
  onDeleteCustomRule,
  onClearCustomRules,
  onCollapseSidebar,
  className = '',
}: RulesSidebarProps) {
  // Progressive disclosure: categories start collapsed so the workbench stays clean & focused
  const [expandedCategories, setExpandedCategories] = useState<Record<RuleCategory, boolean>>({
    pii: false,
    secrets: false,
    network: false,
    custom: true,
  });

  const [pattern, setPattern] = useState('');
  const [label, setLabel] = useState('');
  const [isRegex, setIsRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);

  const enabledSet = new Set(enabledRuleIds);
  const regexValidation =
    isRegex && pattern.trim().length > 0
      ? validateCustomRegex(pattern, caseSensitive ? 'g' : 'gi')
      : { safe: true };

  const toggleExpand = (cat: RuleCategory) => {
    setExpandedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pattern.trim();
    if (!trimmed) {
      return;
    }
    if (isRegex && !regexValidation.safe) {
      return;
    }
    onAddCustomRule({
      pattern: trimmed,
      label: normalizeTokenLabel(label || 'CUSTOM'),
      isRegex,
      caseSensitive,
      enabled: true,
    });
    setPattern('');
    setLabel('');
  };

  const activeBuiltinCount = enabledRuleIds.length;
  const totalBuiltinCount = BUILTIN_RULES.length;
  const activeCustomCount = customRules.filter((r) => r.enabled).length;
  const anyExpanded = BUILTIN_CATEGORIES.some((c) => expandedCategories[c]);

  const toggleAllBuiltinExpansion = () => {
    const next = !anyExpanded;
    setExpandedCategories((prev) => ({
      ...prev,
      pii: next,
      secrets: next,
      network: next,
    }));
  };

  return (
    <aside
      className={`flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] ${className}`}
      aria-label="Detection Rules"
    >
      {/* Sidebar Header */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Rules
          </span>
          <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
            {activeBuiltinCount + activeCustomCount}/{totalBuiltinCount + customRules.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleAllBuiltinExpansion}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {anyExpanded ? 'Collapse' : 'Expand'}
          </button>
          {onCollapseSidebar && (
            <button
              type="button"
              onClick={onCollapseSidebar}
              title="Collapse Rules Sidebar (Ctrl/Cmd + B)"
              aria-label="Collapse Rules Sidebar"
              className="hidden rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] lg:inline-flex"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Rule Categories */}
      <div className="precision-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
        {BUILTIN_CATEGORIES.map((category) => {
          const rules = BUILTIN_RULES.filter((r) => r.category === category);
          const enabledCount = rules.filter((r) => enabledSet.has(r.id)).length;
          const allEnabled = enabledCount === rules.length;
          const someEnabled = enabledCount > 0;
          const style = CATEGORY_STYLES[category];
          const isOpen = expandedCategories[category];

          return (
            <div
              key={category}
              className={`rounded-xl border transition-colors duration-150 ${
                someEnabled
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70'
                  : 'border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/30 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-2 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleExpand(category)}
                  aria-expanded={isOpen}
                  className="group flex min-w-0 flex-1 items-start gap-2 text-left"
                >
                  <ChevronRight
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
                      isOpen ? 'rotate-90 text-[var(--text-primary)]' : 'group-hover:text-[var(--text-primary)]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full transition-shadow ${
                          someEnabled ? style.glowDotClass : style.dotClass
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {style.label}
                      </span>
                      <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {enabledCount}/{rules.length}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate pl-4 text-[11px] text-[var(--text-muted)]">
                      {style.summary}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={allEnabled}
                  aria-label={`Toggle all ${style.label} rules`}
                  onClick={() => onToggleCategory(category, !allEnabled)}
                  className={`mt-0.5 relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                    someEnabled
                      ? allEnabled
                        ? style.switchOnClass
                        : `${style.switchOnClass} opacity-65`
                      : 'bg-zinc-500/35 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      someEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="accordion-content" data-open={isOpen ? 'true' : 'false'}>
                <div className="accordion-inner">
                  <div className="space-y-0.5 border-t border-[var(--border-subtle)] px-2.5 py-2">
                    {rules.map((rule) => {
                      const checked = enabledSet.has(rule.id);
                      return (
                        <div
                          key={rule.id}
                          onClick={() => onToggleRule(rule.id)}
                          className="group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-elevated)]"
                        >
                          <div className="min-w-0 flex-1">
                            <span
                              className={`block truncate text-xs font-medium transition-colors ${
                                checked
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {rule.name}
                            </span>
                            <span
                              className="block truncate font-mono text-[10px] text-[var(--text-muted)]"
                              title={rule.description}
                            >
                              {rule.example}
                            </span>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            aria-label={`Toggle ${rule.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleRule(rule.id);
                            }}
                            className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                              checked
                                ? style.switchOnClass
                                : 'bg-zinc-500/35 dark:bg-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                                checked ? 'translate-x-3.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Custom Rules Card */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
          <div className="flex items-center justify-between px-3 py-2.5">
            <button
              type="button"
              onClick={() => toggleExpand('custom')}
              aria-expanded={expandedCategories.custom}
              className="group flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
                  expandedCategories.custom ? 'rotate-90 text-[var(--text-primary)]' : ''
                }`}
              />
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activeCustomCount > 0
                    ? CATEGORY_STYLES.custom.glowDotClass
                    : CATEGORY_STYLES.custom.dotClass
                }`}
              />
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {CATEGORY_STYLES.custom.label}
              </span>
              <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                {activeCustomCount}/{customRules.length}
              </span>
            </button>
          </div>

          <div
            className="accordion-content"
            data-open={expandedCategories.custom ? 'true' : 'false'}
          >
            <div className="accordion-inner">
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-3">
                <form onSubmit={handleSubmitCustom} className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setIsRegex(false)}
                        className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                          !isRegex
                            ? 'bg-violet-500/18 text-violet-600 dark:text-violet-300'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Keyword
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsRegex(true)}
                        className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                          isRegex
                            ? 'bg-violet-500/18 text-violet-600 dark:text-violet-300'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        RegEx
                      </button>
                    </div>

                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={caseSensitive}
                        onChange={(e) => setCaseSensitive(e.target.checked)}
                        className="h-3 w-3 rounded border-[var(--border-strong)] accent-violet-500"
                      />
                      <span>Match case</span>
                    </label>
                  </div>

                  <input
                    type="text"
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    placeholder={isRegex ? 'e.g. PROJ-\\d{4,6}' : 'e.g. AcmeInternalCodename'}
                    aria-label="Custom rule pattern"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none"
                  />

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Tag (e.g. CODENAME)"
                      aria-label="Custom replacement label"
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs uppercase text-[var(--text-primary)] placeholder:normal-case placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!pattern.trim() || (isRegex && !regexValidation.safe)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white transition-all hover:bg-violet-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  {isRegex && pattern.trim() && !regexValidation.safe && (
                    <div className="animate-fade-in flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-600 dark:text-rose-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{regexValidation.reason}</span>
                    </div>
                  )}
                </form>

                {customRules.length > 0 ? (
                  <div className="space-y-1.5">
                    {customRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="animate-fade-in flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-violet-700 dark:text-violet-300">
                              [{rule.label}]
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {rule.isRegex ? 'RegEx' : 'Text'}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-primary)]">
                            {rule.pattern}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.enabled}
                            aria-label={`Toggle custom rule ${rule.label}`}
                            onClick={() => onToggleCustomRule(rule.id)}
                            className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                              rule.enabled
                                ? 'bg-violet-500'
                                : 'bg-zinc-500/35 dark:bg-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                                rule.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomRule(rule.id)}
                            aria-label={`Delete custom rule ${rule.label}`}
                            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-[var(--text-muted)]">
                        Saved in localStorage
                      </span>
                      <button
                        type="button"
                        onClick={onClearCustomRules}
                        className="text-[11px] font-medium text-rose-500 transition-colors hover:text-rose-400"
                      >
                        Clear storage
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Add company names, project codenames, or custom RegEx patterns. Saved locally.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
