'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Github, Moon, ShieldCheck, Sun, WifiOff } from 'lucide-react';
import { siteConfig } from '@/config/site';

interface NavbarProps {
  isPrivacyPage?: boolean;
}

export function Navbar({ isPrivacyPage = false }: NavbarProps) {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [swReady, setSwReady] = useState<boolean>(false);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    setTheme(isDark ? 'dark' : 'light');
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration('/')
        .then((reg) => {
          if (reg && (reg.active || reg.waiting || reg.installing)) {
            setSwReady(true);
          }
          return navigator.serviceWorker.ready;
        })
        .then(() => setSwReady(true))
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(next);
    try {
      localStorage.setItem('logsanitizer_theme', next);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-[1640px] items-center justify-between px-4 sm:px-6">
        {/* Left: Brand Logo */}
        <a
          href="/"
          className="group flex items-center gap-2.5 text-[var(--text-primary)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs transition-all duration-200 group-hover:border-emerald-500/50 group-hover:shadow-[0_0_16px_-4px_rgba(16,185,129,0.45)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M12 3L19 5.8V11.8C19 16.5 15.9 20.1 12 21.5C8.1 20.1 5 16.5 5 11.8V5.8L12 3Z"
                stroke="#10B981"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M8.5 10.5H13.5M8.5 13.8H11.5M13.5 13.8H15.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">{siteConfig.name}</span>
            <span className="hidden text-[11px] font-medium text-[var(--text-muted)] md:inline">
              Zero-Trust Scrubber
            </span>
          </div>
        </a>

        {/* Center: High-trust privacy pill */}
        <a
          href={isPrivacyPage ? '/' : '/privacy'}
          title={
            isPrivacyPage
              ? 'Return to LogSanitizer workspace'
              : 'Inspect CSP & offline zero-network verification'
          }
          className="group flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3.5 py-1 text-xs font-medium text-[var(--text-secondary)] shadow-2xs transition-all duration-200 hover:-translate-y-px hover:border-emerald-500/45 hover:text-[var(--text-primary)] hover:shadow-[0_4px_20px_-6px_rgba(16,185,129,0.3)]"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-55" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="hidden sm:inline">100% Local · Zero Network Calls</span>
          <span className="sm:hidden">100% Local</span>
          {isPrivacyPage ? (
            <ArrowLeft className="h-3 w-3 text-[var(--text-muted)] transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:text-emerald-500" />
          ) : (
            <ArrowUpRight className="h-3 w-3 text-[var(--text-muted)] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-500" />
          )}
        </a>

        {/* Right: Offline status, theme toggle, GitHub */}
        <div className="flex items-center gap-2">
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors sm:flex ${
              !isOnline
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : swReady
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
            }`}
            title={
              !isOnline
                ? 'Offline Mode — running locally from Service Worker cache'
                : swReady
                  ? 'Offline PWA ready'
                  : 'Client-side engine active'
            }
          >
            {!isOnline ? (
              <WifiOff className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            <span>{!isOnline ? 'Offline Mode' : swReady ? 'Offline Ready' : 'Local Engine'}</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <a
            href={siteConfig.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub repository"
            title="View source on GitHub"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95"
          >
            <Github className="h-4 w-4" />
          </a>
        </div>
      </div>
    </header>
  );
}
