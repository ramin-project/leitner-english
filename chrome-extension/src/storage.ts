export interface ExtensionConfig {
  url: string;
  anonKey: string;
}

export interface StoredSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  email: string;
}

const URL_KEY = "supabaseUrl";
const ANON_KEY = "supabaseAnonKey";
const SESSION_KEY = "session";

export async function getConfig(): Promise<ExtensionConfig> {
  const stored = await chrome.storage.local.get([URL_KEY, ANON_KEY]);
  return {
    url: String(stored[URL_KEY] ?? "").replace(/\/$/, ""),
    anonKey: String(stored[ANON_KEY] ?? ""),
  };
}

export async function saveConfig(config: ExtensionConfig): Promise<void> {
  await chrome.storage.local.set({
    [URL_KEY]: config.url.replace(/\/$/, ""),
    [ANON_KEY]: config.anonKey.trim(),
  });
}

export async function getSession(): Promise<StoredSession | null> {
  const stored = await chrome.storage.local.get(SESSION_KEY);
  const session = stored[SESSION_KEY] as StoredSession | undefined;
  if (!session?.access_token || !session.refresh_token) return null;
  return session;
}

export async function saveSession(session: StoredSession | null): Promise<void> {
  if (!session) {
    await chrome.storage.local.remove(SESSION_KEY);
    return;
  }
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}

export function configReady(config: ExtensionConfig): boolean {
  return config.url.startsWith("https://") && config.anonKey.length > 20;
}
