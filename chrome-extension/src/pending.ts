export interface PendingAdd {
  word: string;
  context: string;
  sourceUrl: string;
  at: number;
}

export const PENDING_KEY = "pendingAdd";
export const PENDING_TTL_MS = 30_000;
export const POPUP_PORT = "leitner-popup";
