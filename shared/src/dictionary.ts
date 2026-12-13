export type SearchDirection = "auto" | "en-fa" | "fa-en";
export type ResolvedDirection = "en-fa" | "fa-en";

export interface DictionaryRow {
  en: string;
  fa: string;
  pos: string | null;
  gloss: string | null;
  rank: number;
}

export interface DictionaryHit {
  english: string;
  pos: string | null;
  glosses: string[];
  persian: string[];
  rank: number;
}

export interface DictionaryDb {
  all(sql: string, params: Array<string | number>): DictionaryRow[];
}

export interface SearchPlan {
  sql: string;
  params: Array<string | number>;
}

export interface SearchResponse {
  direction: ResolvedDirection;
  query: string;
  hits: DictionaryHit[];
}

const PERSIAN_LETTER = /[\u0600-\u06FF]/;

export function normalizeEnglish(input: string): string {
  return input.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
}

export function normalizePersian(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/\u200c/g, "")
    .replace(/[^\u0600-\u06FFa-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function detectDirection(query: string): ResolvedDirection {
  return PERSIAN_LETTER.test(query) ? "fa-en" : "en-fa";
}

export function resolveDirection(query: string, requested: SearchDirection = "auto"): ResolvedDirection {
  if (requested === "en-fa" || requested === "fa-en") return requested;
  return detectDirection(query);
}

export function buildSearchQuery(query: string, direction: ResolvedDirection, rawLimit = 30): SearchPlan | null {
  const limit = Math.min(Math.max(Math.trunc(rawLimit) || 30, 1), 50);
  const rawCap = Math.min(limit * 6, 180);
  if (direction === "fa-en") {
    const normalized = normalizePersian(query);
    if (!normalized) return null;
    return {
      sql: `SELECT en, fa, pos, gloss,
              CASE
                WHEN fa_norm = ? THEN 0
                WHEN fa_norm LIKE ? THEN 1
                ELSE 2
              END AS rank
            FROM entries
            WHERE fa_norm = ?
               OR fa_norm LIKE ?
               OR fa_norm LIKE ?
               OR (? >= 4 AND instr(fa_norm, ?) > 0)
            ORDER BY rank ASC, weight ASC, length(fa_norm) ASC, en ASC
            LIMIT ?`,
      params: [
        normalized,
        `${normalized}%`,
        normalized,
        `${normalized}%`,
        `% ${normalized}%`,
        normalized.length,
        normalized,
        rawCap,
      ],
    };
  }

  const normalized = normalizeEnglish(query);
  if (!normalized || !/[a-z0-9]/.test(normalized)) return null;
  return {
    sql: `SELECT en, fa, pos, gloss,
            CASE
              WHEN en_norm = ? THEN 0
              WHEN en_norm LIKE ? THEN 1
              ELSE 2
            END AS rank
          FROM entries
          WHERE en_norm = ?
             OR en_norm LIKE ?
             OR en_norm LIKE ?
             OR en_norm LIKE ?
             OR (? >= 4 AND instr(en_norm, ?) > 0)
          ORDER BY rank ASC, weight ASC, length(en_norm) ASC, en ASC
          LIMIT ?`,
    params: [
      normalized,
      `${normalized}%`,
      normalized,
      `${normalized}%`,
      `% ${normalized}%`,
      `%-${normalized}%`,
      normalized.length,
      normalized,
      rawCap,
    ],
  };
}

function uniquePush(list: string[], value: string | null): void {
  if (!value) return;
  const cleaned = value.trim();
  if (!cleaned || list.includes(cleaned)) return;
  list.push(cleaned);
}

function onTokenBoundary(haystack: string, query: string): boolean {
  return haystack.split(/[\s'-]+/).some((token) => token === query || token.startsWith(query));
}

export function groupHits(rows: DictionaryRow[], limit = 30): DictionaryHit[] {
  const groups = new Map<string, DictionaryHit>();
  for (const row of rows) {
    if (row.rank > 2) continue;
    const key = `${normalizeEnglish(row.en)}|${row.pos ?? ""}`;
    let hit = groups.get(key);
    if (!hit) {
      hit = {
        english: row.en,
        pos: row.pos,
        glosses: [],
        persian: [],
        rank: row.rank,
      };
      groups.set(key, hit);
    }
    hit.rank = Math.min(hit.rank, row.rank);
    uniquePush(hit.persian, row.fa);
    uniquePush(hit.glosses, row.gloss);
  }
  return [...groups.values()]
    .sort((a, b) => a.rank - b.rank || a.english.length - b.english.length || a.english.localeCompare(b.english))
    .slice(0, limit);
}

export function searchDictionary(
  db: DictionaryDb,
  query: string,
  direction: SearchDirection = "auto",
  limit = 30,
): SearchResponse {
  const resolved = resolveDirection(query, direction);
  const plan = buildSearchQuery(query, resolved, limit);
  if (!plan) return { direction: resolved, query: query.trim(), hits: [] };
  const needle = resolved === "fa-en" ? normalizePersian(query) : normalizeEnglish(query);
  const rows = db.all(plan.sql, plan.params).filter((row) => {
    const haystack = resolved === "fa-en" ? normalizePersian(row.fa) : normalizeEnglish(row.en);
    return onTokenBoundary(haystack, needle);
  });
  return {
    direction: resolved,
    query: query.trim(),
    hits: groupHits(rows, limit),
  };
}
