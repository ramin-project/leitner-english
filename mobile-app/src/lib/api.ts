import type { EnrichResult, ParagraphRow, SettingsRow, WordRow } from "../types";
import { normalizeParagraph, normalizeWord, numberList } from "../types";
import { supabase, supabaseAnonKey, supabaseUrl } from "./supabase";
import { normalizeSettings, type LeitnerSettings, type ReviewCard } from "../../../shared/src/leitner";

async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("برای این کار وارد حساب شوید.");
  const response = await fetch(`${supabaseUrl}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: supabaseAnonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "درخواست به سرور ناموفق بود.");
  return payload;
}

export function enrichWord(input: {
  word: string;
  context?: string;
  source_url?: string;
  save?: boolean;
}): Promise<EnrichResult> {
  return callFunction<EnrichResult>("enrich-word", input);
}

export function generateParagraph(input: { date?: string; forceRegenerate?: boolean } = {}): Promise<{
  paragraph: ParagraphRow | null;
  cached: boolean;
  notice: string | null;
}> {
  return callFunction("generate-daily-paragraph", input);
}

export function createExtensionCode(): Promise<{ code: string; expiresAt: string }> {
  return callFunction("create-extension-code", {});
}

export async function loadWords(): Promise<WordRow[]> {
  const { data, error } = await supabase.from("words").select("*").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as WordRow[]).map(normalizeWord);
}

export async function loadSettings(): Promise<LeitnerSettings> {
  const { data, error } = await supabase.from("leitner_settings").select("*").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    const created = await supabase.rpc("ensure_leitner_settings");
    if (created.error) throw new Error(created.error.message);
    return settingsFromRow(created.data as SettingsRow);
  }
  return settingsFromRow(data as SettingsRow);
}

export function settingsFromRow(row: SettingsRow): LeitnerSettings {
  return normalizeSettings({
    numBoxes: row.num_boxes,
    boxIntervalsDays: numberList(row.box_intervals_days),
    dailyReviewLimit: row.daily_review_limit,
    newWordsPerDay: row.new_words_per_day,
    wrongAnswerAction: row.wrong_answer_action,
  });
}

export async function saveSettings(userId: string, settings: LeitnerSettings): Promise<void> {
  const { error } = await supabase.from("leitner_settings").upsert({
    user_id: userId,
    num_boxes: settings.numBoxes,
    box_intervals_days: settings.boxIntervalsDays,
    daily_review_limit: settings.dailyReviewLimit,
    new_words_per_day: settings.newWordsPerDay,
    wrong_answer_action: settings.wrongAnswerAction,
  });
  if (error) throw new Error(error.message);
}

export async function loadParagraphs(): Promise<ParagraphRow[]> {
  const { data, error } = await supabase.from("daily_paragraphs").select("*").order("date", { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  return ((data ?? []) as ParagraphRow[]).map(normalizeParagraph);
}

export function toReviewCard(word: WordRow): ReviewCard {
  return {
    id: word.id,
    boxNumber: word.box_number,
    nextReviewAt: word.next_review_at,
    reviewCount: word.review_count,
    createdAt: word.created_at,
    lastReviewedAt: word.last_reviewed_at,
  };
}
