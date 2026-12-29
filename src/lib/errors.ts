import type { Format } from './format';
import { accountErrorText, interactionErrorText, marketErrorText } from './labels';

/** A failure with a stable code, either raised here or named by the backend. */
export class FenError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'FenError';
  }
}

export function errorCode(error: unknown): string {
  if (error instanceof FenError) return error.code;
  if (!error || typeof error !== 'object') return '';
  const e = error as { name?: string; message?: string; code?: string | number; status?: number };
  if (e.name === 'AuthRetryableFetchError' || e.name === 'TimeoutError' || e.name === 'AbortError') return 'NETWORK';
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(e.message ?? '')) return 'NETWORK';
  if (e.name?.startsWith('Auth')) return String(e.code ?? e.status ?? '');
  return e.message ?? '';
}

const all = { ...accountErrorText, ...marketErrorText, ...interactionErrorText };

export function errorText(f: Format, error: unknown): string {
  const label = all[errorCode(error)];
  return label
    ? f.n(f.t(label[0], label[1]))
    : f.t('محصلش المطلوب. اتأكد إن النت شغال وجرّب تاني.', 'Something went wrong. Check your internet and try again.');
}
