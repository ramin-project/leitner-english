import { isAuthed, requireUser } from "../_shared/auth.ts";
import { geminiJson, httpStatusFromError } from "../_shared/gemini.ts";
import { json, preflight } from "../_shared/http.ts";
import { asStringArray, normalizeHeadword } from "../_shared/words.ts";

interface VocabWord {
  word: string;
  persian_meaning: string;
  part_of_speech: string | null;
  box_number: number;
  created_at: string;
  next_review_at: string;
}

interface GeminiParagraph {
  english_paragraph?: string;
  persian_translation?: string;
  used_words?: unknown;
}

const STARTERS: VocabWord[] = [
  stub("curious", "کنجکاو", "adjective"),
  stub("resilient", "تاب‌آور", "adjective"),
  stub("focus", "تمرکز", "noun"),
  stub("improve", "بهتر کردن", "verb"),
  stub("together", "با هم", "adverb"),
  stub("notice", "متوجه شدن", "verb"),
];

const schema = {
  type: "object" as const,
  properties: {
    english_paragraph: { type: "string" },
    persian_translation: { type: "string" },
    used_words: { type: "array", items: { type: "string" } },
  },
  required: ["english_paragraph", "persian_translation", "used_words"],
};

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const auth = await requireUser(req);
    if (!isAuthed(auth)) return auth;

    const body = await req.json().catch(() => ({}));
    const date = typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : new Date().toISOString().slice(0, 10);
    if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return json({ error: "Date must be YYYY-MM-DD." }, 400);
    const force = body?.forceRegenerate === true;

    if (!force) {
      const { data: cached, error } = await auth.supabase
        .from("daily_paragraphs")
        .select("*")
        .eq("user_id", auth.user.id)
        .eq("date", date)
        .maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (cached) return json({ paragraph: cached, cached: true, notice: null });
    }

    const { data: rows, error: wordsError } = await auth.supabase
      .from("words")
      .select("word, persian_meaning, part_of_speech, box_number, created_at, next_review_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(40);
    if (wordsError) return json({ error: wordsError.message }, 400);

    const saved = (rows ?? []) as VocabWord[];
    if (saved.length === 0) {
      return json({
        paragraph: null,
        cached: false,
        notice: "برای متن روزانه حداقل یک واژه ذخیره کنید. از افزونه کروم یا دکمه افزودن استفاده کنید.",
        savedCount: 0,
      });
    }

    const picked = pickWords(saved);
    const usingStarters = saved.length < 3;
    const pool = usingStarters ? mergeWords(picked, STARTERS).slice(0, 8) : picked;
    const generated = await writeParagraph(pool);
    const used = usedFromParagraph(generated.english_paragraph, generated.used_words, pool);
    if (used.length === 0) {
      return json({ error: "The paragraph did not use your vocabulary. Try regenerate." }, 502);
    }

    const record = {
      user_id: auth.user.id,
      date,
      english_paragraph: generated.english_paragraph,
      persian_translation: generated.persian_translation,
      used_words: used,
    };
    const { data, error } = await auth.supabase
      .from("daily_paragraphs")
      .upsert(record, { onConflict: "user_id,date" })
      .select("*")
      .single();
    if (error) return json({ error: error.message }, 400);

    return json({
      paragraph: data,
      cached: false,
      notice: usingStarters
        ? "کمتر از ۳ واژه ذخیره شده است، برای همین چند واژه شروع به متن اضافه شد. واژه‌های خودتان را بیشتر کنید."
        : null,
      savedCount: saved.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return json({ error: message }, httpStatusFromError(error));
  }
});

function stub(word: string, persian: string, pos: string): VocabWord {
  return {
    word,
    persian_meaning: persian,
    part_of_speech: pos,
    box_number: 1,
    created_at: new Date(0).toISOString(),
    next_review_at: new Date(0).toISOString(),
  };
}

function pickWords(words: VocabWord[]): VocabWord[] {
  const recent = [...words].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);
  const active = [...words]
    .sort((a, b) => a.box_number - b.box_number || a.next_review_at.localeCompare(b.next_review_at))
    .slice(0, 8);
  return mergeWords(recent, active).slice(0, 15);
}

function mergeWords(left: VocabWord[], right: VocabWord[]): VocabWord[] {
  const seen = new Set<string>();
  const merged: VocabWord[] = [];
  for (const word of [...left, ...right]) {
    const key = word.word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(word);
  }
  return merged;
}

async function writeParagraph(words: VocabWord[]): Promise<{ english_paragraph: string; persian_translation: string; used_words: string[] }> {
  const list = words
    .map((word) => `- ${word.word} (${word.part_of_speech || "word"}): ${word.persian_meaning}`)
    .join("\n");
  const prompt = `Write one cohesive, engaging English paragraph for an intermediate learner.
Use as many of these vocabulary items as fits naturally. Do not force a word into an awkward sentence, and do not add a vocabulary list or headings.

Vocabulary:
${list}

Return JSON:
- english_paragraph: one paragraph, about 80 to 130 words, concrete and spoken rather than academic
- persian_translation: a fluent Persian translation of that same paragraph, natural prose, not word-by-word
- used_words: the exact English vocabulary items from the list that appear in the paragraph

Only include words from the list in used_words.`;

  const raw = await geminiJson<GeminiParagraph>(prompt, schema);
  const english = (raw.english_paragraph ?? "").trim();
  const persian = (raw.persian_translation ?? "").trim();
  const used = asStringArray(raw.used_words) ?? [];
  if (english.length < 40 || persian.length < 10) {
    throw new Error("Gemini returned an empty paragraph. Try again.");
  }
  return { english_paragraph: english, persian_translation: persian, used_words: used };
}

function usedFromParagraph(paragraph: string, reported: string[], pool: VocabWord[]): string[] {
  const allowed = new Map(pool.map((word) => [word.word.toLowerCase(), word.word]));
  const found = new Set<string>();
  for (const item of reported) {
    const normalized = normalizeHeadword(item) ?? item.trim().toLowerCase();
    const canonical = allowed.get(normalized);
    if (canonical && appears(paragraph, canonical)) found.add(canonical);
  }
  for (const word of pool) {
    if (appears(paragraph, word.word)) found.add(word.word);
  }
  return [...found];
}

function appears(paragraph: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z])${escaped}(?![A-Za-z])`, "i").test(paragraph);
}
