import { sanitizeText } from '../sanitizer/engine';
import type { SanitizeOptions, SanitizeResult } from '../sanitizer/types';
import type { WorkerRequest, WorkerResponse } from './sanitizer.worker';

export const WORKER_THRESHOLD_BYTES = 200 * 1024;
const WORKER_TIMEOUT_MS = 2000;

export class SanitizerWorkerClient {
  private worker: Worker | null = null;
  private workerUnavailable = false;
  private nextRequestId = 1;
  private pending = new Map<
    number,
    {
      resolve: (res: SanitizeResult) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
      onProgress?: (percent: number, label: string) => void;
    }
  >();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./sanitizer.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        const job = this.pending.get(msg.id);
        if (!job) {
          return;
        }
        if (msg.type === 'progress') {
          job.onProgress?.(msg.percent, msg.label);
          return;
        }
        clearTimeout(job.timer);
        this.pending.delete(msg.id);
        if (msg.type === 'result') {
          job.resolve(msg.result);
        } else {
          job.reject(new Error(msg.error));
        }
      };
      this.worker.onerror = (err) => {
        for (const [, job] of this.pending) {
          clearTimeout(job.timer);
          job.reject(new Error(err.message || 'WORKER_LOAD_ERROR'));
        }
        this.pending.clear();
        this.terminateWorker();
      };
    }
    return this.worker;
  }

  terminateWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  async sanitize(
    text: string,
    options: SanitizeOptions,
    onProgress?: (percent: number, label: string) => void
  ): Promise<{ result: SanitizeResult; usedWorker: boolean }> {
    const hasActiveCustomRegex = options.customRules.some(
      (r) => r.enabled && r.isRegex && r.pattern.trim().length > 0
    );
    const shouldUseWorker =
      !this.workerUnavailable &&
      typeof Worker !== 'undefined' &&
      (text.length >= WORKER_THRESHOLD_BYTES || hasActiveCustomRegex);

    if (!shouldUseWorker) {
      return {
        result: sanitizeText(text, options),
        usedWorker: false,
      };
    }

    // Cancel stale in-flight requests cleanly
    for (const [oldId, oldJob] of this.pending) {
      clearTimeout(oldJob.timer);
      oldJob.reject(new Error('SUPERSEDED'));
      this.pending.delete(oldId);
    }

    const requestId = this.nextRequestId++;

    try {
      const worker = this.ensureWorker();
      const result = await new Promise<SanitizeResult>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(requestId);
          this.terminateWorker();
          reject(new Error('WORKER_TIMEOUT'));
        }, WORKER_TIMEOUT_MS);

        this.pending.set(requestId, { resolve, reject, timer, onProgress });
        worker.postMessage({ id: requestId, text, options } satisfies WorkerRequest);
      });

      return { result, usedWorker: true };
    } catch (err) {
      if (err instanceof Error && err.message === 'SUPERSEDED') {
        throw err;
      }
      if (err instanceof Error && err.message === 'WORKER_TIMEOUT' && hasActiveCustomRegex) {
        // Halt runaway custom regexes so the UI never freezes
        const safeResult = sanitizeText(text, {
          ...options,
          customRules: options.customRules.map((r) => (r.isRegex ? { ...r, enabled: false } : r)),
        });
        safeResult.warnings.push(
          'Custom RegEx exceeded 2000ms timeout and was halted (ReDoS protection).'
        );
        return { result: safeResult, usedWorker: true };
      }

      // Worker failed to load (e.g., offline uncached chunk or CSP restriction):
      // fall back to main thread safely since validateCustomRegex already screens ReDoS.
      this.workerUnavailable = true;
      this.terminateWorker();
      return {
        result: sanitizeText(text, options),
        usedWorker: false,
      };
    }
  }
}
