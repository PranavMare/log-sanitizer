import { sanitizeText } from '../sanitizer/engine';
import type { SanitizeOptions, SanitizeResult } from '../sanitizer/types';

export interface WorkerRequest {
  id: number;
  text: string;
  options: SanitizeOptions;
}

export type WorkerResponse =
  | {
      id: number;
      type: 'progress';
      percent: number;
      label: string;
    }
  | {
      id: number;
      type: 'result';
      result: SanitizeResult;
    }
  | {
      id: number;
      type: 'error';
      error: string;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, text, options } = event.data;
  try {
    self.postMessage({
      id,
      type: 'progress',
      percent: 25,
      label: 'Scanning patterns in background worker...',
    } satisfies WorkerResponse);

    const result = sanitizeText(text, options);

    self.postMessage({
      id,
      type: 'result',
      result,
    } satisfies WorkerResponse);
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Worker sanitization failed.',
    } satisfies WorkerResponse);
  }
};
