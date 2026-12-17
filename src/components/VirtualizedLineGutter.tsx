'use client';

import { forwardRef, useMemo } from 'react';

interface VirtualizedLineGutterProps {
  lineCount: number;
  scrollTop: number;
  viewportHeight?: number;
}

const LINE_HEIGHT_PX = 24; // matches Tailwind leading-6 (1.5rem)
const OVERSCAN_LINES = 25;

export const VirtualizedLineGutter = forwardRef<HTMLDivElement, VirtualizedLineGutterProps>(
  function VirtualizedLineGutter({ lineCount, scrollTop, viewportHeight = 900 }, ref) {
    const safeLines = Math.max(1, lineCount);

    const { startLine, endLine, topSpacer, bottomSpacer } = useMemo(() => {
      if (safeLines <= 400) {
        return {
          startLine: 1,
          endLine: safeLines,
          topSpacer: 0,
          bottomSpacer: 0,
        };
      }

      const firstVisible = Math.floor(scrollTop / LINE_HEIGHT_PX) + 1;
      const visibleCount = Math.ceil(viewportHeight / LINE_HEIGHT_PX);
      const start = Math.max(1, firstVisible - OVERSCAN_LINES);
      const end = Math.min(safeLines, firstVisible + visibleCount + OVERSCAN_LINES);

      return {
        startLine: start,
        endLine: end,
        topSpacer: (start - 1) * LINE_HEIGHT_PX,
        bottomSpacer: Math.max(0, (safeLines - end) * LINE_HEIGHT_PX),
      };
    }, [safeLines, scrollTop, viewportHeight]);

    const numbers = useMemo(() => {
      const list: number[] = [];
      for (let i = startLine; i <= endLine; i++) {
        list.push(i);
      }
      return list;
    }, [startLine, endLine]);

    return (
      <div
        ref={ref}
        aria-hidden="true"
        className="w-12 shrink-0 select-none overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-inset)] py-3 pr-2.5 text-right font-mono text-[12px] leading-6 tabular-nums text-[var(--text-muted)]"
      >
        {topSpacer > 0 && <div style={{ height: topSpacer }} />}
        {numbers.map((num) => (
          <div key={num} className="h-6 leading-6">
            {num}
          </div>
        ))}
        {bottomSpacer > 0 && <div style={{ height: bottomSpacer }} />}
      </div>
    );
  }
);
