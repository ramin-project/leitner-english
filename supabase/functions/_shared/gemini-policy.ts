export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/** Other free models tried after the primary keeps returning a transient error. */
export const DEFAULT_GEMINI_FALLBACKS = ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite"];

export class GeminiBusyError extends Error {
  readonly status = 503;

  constructor() {
    super("سرویس هوش مصنوعی الان شلوغ است. چند لحظه صبر کنید و دوباره تلاش کنید.");
    this.name = "GeminiBusyError";
  }
}

export function geminiModelList(primary: string | undefined, fallbacks: string | undefined): string[] {
  const first = primary?.trim() || DEFAULT_GEMINI_MODEL;
  const fallbackSource = fallbacks === undefined ? DEFAULT_GEMINI_FALLBACKS.join(",") : fallbacks;
  const models: string[] = [];
  const seen = new Set<string>();
  for (const model of [first, ...fallbackSource.split(",")]) {
    const name = model.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    models.push(name);
  }
  return models;
}

/** Short backoff that stays inside an Edge Function wall-clock budget. */
export function geminiRetryDelayMs(attempt: number, retryAfterHeader: string | null): number {
  const exponential = Math.min(300 * 2 ** attempt, 2_000);
  if (!retryAfterHeader) return exponential;
  const seconds = Number(retryAfterHeader);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 2) return exponential;
  return Math.max(exponential, Math.round(seconds * 1000));
}

export function httpStatusFromError(error: unknown, fallback = 500): number {
  if (error instanceof GeminiBusyError) return error.status;
  return fallback;
}
