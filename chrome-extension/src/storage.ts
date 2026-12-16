export interface StoredSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  email: string;
}

const SESSION_KEY = "session";
const LEGACY_KEYS = ["supabaseUrl", "supabaseAnonKey"];

export async function getSession(): Promise<StoredSession | null> {
  const stored = await chrome.storage.local.get(SESSION_KEY);
  const session = stored[SESSION_KEY] as StoredSession | undefined;
  if (!session?.access_token || !session.refresh_token) return null;
  return session;
}

export async function saveSession(session: StoredSession | null): Promise<void> {
  await chrome.storage.local.remove(LEGACY_KEYS);
  if (!session) {
    await chrome.storage.local.remove(SESSION_KEY);
    return;
  }
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}
