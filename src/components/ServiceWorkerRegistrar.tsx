'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cancelled = false;

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
        });

        const readyReg = await navigator.serviceWorker.ready;
        if (cancelled) {
          return;
        }

        const activeWorker = readyReg.active ?? registration.active;
        if (activeWorker) {
          // Cache same-origin runtime JS/CSS/font assets so offline reload works on first visit
          const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
          const origin = window.location.origin;
          const urls = Array.from(
            new Set(
              entries
                .map((e) => e.name)
                .filter((name) => name.startsWith(origin))
                .map((name) => name.slice(origin.length))
                .filter((path) => path.startsWith('/_next/static/') || path === '/manifest.webmanifest' || path === '/icon.svg')
            )
          );
          if (urls.length > 0) {
            activeWorker.postMessage({ type: 'CACHE_URLS', urls });
          }
        }
      } catch {
        // Silently ignore if SW registration is blocked by browser privacy mode
      }
    };

    void register();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
