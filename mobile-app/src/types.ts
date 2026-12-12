export interface WordRow {
  id: string;
  user_id: string;
  word: string;
  phonetic: string | null;
  part_of_speech: string | null;
  persian_meaning: string;
  english_examples: string[];
  persian_mixed_examples: string[];
  source_url: string | null;
  source_context: string | null;
  box_number: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  review_count: number;
  correct_count: number;
  wrong_count: number;
  created_at: string;
}

export interface SettingsRow {
  user_id: string;
  num_boxes: number;
  box_intervals_days: number[];
  daily_review_limit: number;
  new_words_per_day: number;
  wrong_answer_action: "reset_to_box_1" | "step_back_one";
  updated_at: string;
}

export interface ParagraphRow {
  id: string;
  user_id: string;
  date: string;
  english_paragraph: string;
  persian_translation: string;
  used_words: string[];
  created_at: string;
}

export interface Enrichment {
  word: string;
  persian_meaning: string;
  phonetic: string | null;
  part_of_speech: string | null;
  english_examples: string[];
  persian_mixed_examples: string[];
}

export interface EnrichResult {
  wordRecord: WordRow | null;
  alreadyExisted: boolean;
  enrichment: Enrichment;
}

export function stringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === "string");
    } catch {
      return [];
    }
  }
  return [];
}

export function numberList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is number => typeof item === "number");
}

export function normalizeWord(row: WordRow): WordRow {
  return {
    ...row,
    english_examples: stringList(row.english_examples),
    persian_mixed_examples: stringList(row.persian_mixed_examples),
  };
}

export function normalizeParagraph(row: ParagraphRow): ParagraphRow {
  return { ...row, used_words: stringList(row.used_words) };
}
