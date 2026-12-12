import { normalizeHeadword } from "../../shared/src/leitner.ts";
import { configReady, getConfig, getSession, saveSession, type StoredSession } from "./storage.ts";

export interface Enrichment {
  word: string;
  persian_meaning: string;
  phonetic: string | null;
  part_of_speech: string | null;
  english_examples: string[];
  persian_mixed_examples: string[];
}

export interface WordRecord {
  id: string;
  word: string;
  persian_meaning: string;
  phonetic: string | null;
  part_of_speech: string | null;
  english_examples: string[];
  persian_mixed_examples: string[];
  box_number: number;
  created_at: string;
}

export interface EnrichResponse {
  wordRecord: WordRecord | null;
  alreadyExisted: boolean;
  enrichment: Enrichment;
}

export interface RecentWord {
  word: string;
  persian_meaning: string;
  box_number: number;
  created_at: string;
}

export interface Dashboard {
  email: string;
  total: number;
  due: number;
  recent: RecentWord[];
}

interface AuthPayload {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { email?: string };
  error_description?: string;
  msg?: string;
  error?: string;
  message?: string;
}

function authError(payload: AuthPayload, fallback: string): string {
  return payload.error_description || payload.msg || payload.message || payload.error || fallback;
}

async function requireConfig() {
  const config = await getConfig();
  if (!configReady(config)) {
    throw new Error("Add your Supabase URL and anon key in the extension popup.");
  }
  return config;
}

function sessionFrom(payload: AuthPayload, email: string): StoredSession {
  if (!payload.access_token || !payload.refresh_token) {
    throw new Error("Confirm your email, then sign in. Supabase did not return a session.");
  }
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (payload.expires_in ?? 3600),
    email: payload.user?.email || email,
  };
}

export async function signIn(email: string, password: string): Promise<StoredSession> {
  const config = await requireConfig();
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const payload = (await response.json()) as AuthPayload;
  if (!response.ok) throw new Error(authError(payload, "Could not sign in."));
  const session = sessionFrom(payload, email);
  await saveSession(session);
  return session;
}

export async function signUp(email: string, password: string): Promise<StoredSession> {
  const config = await requireConfig();
  const response = await fetch(`${config.url}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const payload = (await response.json()) as AuthPayload;
  if (!response.ok) throw new Error(authError(payload, "Could not create the account."));
  const session = sessionFrom(payload, email);
  await saveSession(session);
  return session;
}

export async function signOut(): Promise<void> {
  const config = await getConfig();
  const session = await getSession();
  if (session && configReady(config)) {
    await fetch(`${config.url}/auth/v1/logout`, {
      method: "POST",
      headers: { apikey: config.anonKey, Authorization: `Bearer ${session.access_token}` },
    }).catch(() => undefined);
  }
  await saveSession(null);
}

export async function validSession(): Promise<StoredSession> {
  const config = await requireConfig();
  const current = await getSession();
  if (!current) throw new Error("Sign in from the extension popup first.");
  if (current.expires_at * 1000 > Date.now() + 60_000) return current;

  const response = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: current.refresh_token }),
  });
  const payload = (await response.json()) as AuthPayload;
  if (!response.ok) {
    await saveSession(null);
    throw new Error("Your session expired. Sign in again.");
  }
  const next = sessionFrom(payload, current.email);
  await saveSession(next);
  return next;
}

async function rest(path: string, prefer?: string): Promise<Response> {
  const config = await requireConfig();
  const session = await validSession();
  const headers: Record<string, string> = {
    apikey: config.anonKey,
    Authorization: `Bearer ${session.access_token}`,
    Accept: "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${config.url}/rest/v1/${path}`, { headers });
  if (response.status === 401) {
    await saveSession(null);
    throw new Error("Your session expired. Sign in again.");
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(payload.message || "Could not reach Supabase.");
  }
  return response;
}

function countFrom(response: Response): number {
  const header = response.headers.get("content-range");
  const match = header?.match(/\/(\d+)\s*$/);
  return match ? Number(match[1]) : 0;
}

export async function loadDashboard(): Promise<Dashboard> {
  const session = await validSession();
  const now = encodeURIComponent(new Date().toISOString());
  const [totalResponse, dueResponse, recentResponse] = await Promise.all([
    rest("words?select=id&limit=1", "count=exact"),
    rest(`words?select=id&next_review_at=lte.${now}&limit=1`, "count=exact"),
    rest("words?select=word,persian_meaning,box_number,created_at&order=created_at.desc&limit=5"),
  ]);
  return {
    email: session.email,
    total: countFrom(totalResponse),
    due: countFrom(dueResponse),
    recent: (await recentResponse.json()) as RecentWord[],
  };
}

export async function enrichWord(input: {
  word: string;
  context?: string;
  source_url?: string;
  save?: boolean;
}): Promise<EnrichResponse> {
  const normalized = normalizeHeadword(input.word);
  if (!normalized) throw new Error("Select one to three English words.");
  const config = await requireConfig();
  const session = await validSession();
  const response = await fetch(`${config.url}/functions/v1/enrich-word`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...input, word: normalized }),
  });
  const payload = (await response.json().catch(() => ({}))) as EnrichResponse & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Could not look up that word.");
  return payload;
}
