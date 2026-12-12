import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { normalizeEnglish, normalizePersian } from "../src/dictionary.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sourcePath = path.join(repoRoot, "mobile-app/dictionary/source/en-fa-enwiktionary.txt");
const supplementPath = path.join(repoRoot, "mobile-app/dictionary/source/supplement.tsv");
const outputPath = path.join(repoRoot, "mobile-app/assets/dictionary.db");

const POS_MAP: Record<string, string> = {
  n: "noun",
  v: "verb",
  adj: "adjective",
  adv: "adverb",
  prep: "preposition",
  conj: "conjunction",
  pron: "pronoun",
  interj: "interjection",
  int: "interjection",
  num: "numeral",
  part: "particle",
  particle: "particle",
  prop: "proper noun",
  phrase: "phrase",
  prefix: "prefix",
  suffix: "suffix",
  det: "determiner",
  art: "article",
  initialism: "noun",
  abbrev: "noun",
  contr: "contraction",
  prov: "proverb",
  name: "proper noun",
  noun: "noun",
  verb: "verb",
  adjective: "adjective",
  adverb: "adverb",
  preposition: "preposition",
  conjunction: "conjunction",
  pronoun: "pronoun",
  interjection: "interjection",
  numeral: "numeral",
};

interface Entry {
  en: string;
  enNorm: string;
  fa: string;
  faNorm: string;
  pos: string | null;
  gloss: string | null;
  weight: number;
}

function mapPos(raw: string | undefined): string | null {
  if (!raw) return null;
  const token = raw.trim().toLowerCase().split(/[\s,/]+/)[0] ?? "";
  return POS_MAP[token] ?? (token || null);
}

function cleanDisplay(value: string): string {
  return value
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function persianPhrases(raw: string): string[] {
  const matches = raw.match(/[\u0600-\u06FF\u200c\u064B-\u065F\u0670]+(?:\s+[\u0600-\u06FF\u200c\u064B-\u065F\u0670]+)*/g) ?? [];
  const phrases: string[] = [];
  for (const match of matches) {
    const display = cleanDisplay(match);
    const letters = display.replace(/\u200c/g, "");
    if (letters.length < 2 && letters !== "و") continue;
    if (display.length > 80) continue;
    phrases.push(display);
  }
  return phrases;
}

function remember(entries: Entry[], seen: Set<string>, entry: Entry): void {
  if (!entry.enNorm || !entry.faNorm) return;
  const key = `${entry.enNorm}|${entry.pos ?? ""}|${entry.faNorm}`;
  if (seen.has(key)) return;
  seen.add(key);
  entries.push(entry);
}

function parseWiktionary(text: string, entries: Entry[], seen: Set<string>): void {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf(" :: ");
    if (separator < 0) continue;
    const left = trimmed.slice(0, separator).trim();
    const right = trimmed.slice(separator + 4);
    const match = left.match(/^(.+?)\s+\{([^}]+)\}\s*(?:\((.*)\))?$/);
    if (!match) continue;
    const head = match[1].trim();
    if (head.length > 48 || !/[A-Za-z]/.test(head) || /[\\/=]/.test(head)) continue;
    const enNorm = normalizeEnglish(head);
    if (!enNorm || enNorm.length > 48) continue;
    const pos = mapPos(match[2]);
    const gloss = (match[3] ?? "").replace(/\s+/g, " ").trim().slice(0, 180) || null;
    for (const fa of persianPhrases(right)) {
      remember(entries, seen, {
        en: head,
        enNorm,
        fa,
        faNorm: normalizePersian(fa),
        pos,
        gloss,
        weight: 1,
      });
    }
  }
}

function parseSupplement(text: string, entries: Entry[], seen: Set<string>): number {
  let added = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [en, posRaw, persianRaw, glossRaw] = trimmed.split("\t");
    if (!en || !persianRaw) continue;
    const enNorm = normalizeEnglish(en);
    if (!enNorm) continue;
    const pos = mapPos(posRaw);
    const gloss = glossRaw?.trim() || null;
    for (const fa of persianRaw.split("|").map((part) => cleanDisplay(part)).filter(Boolean)) {
      const before = entries.length;
      remember(entries, seen, {
        en: en.trim(),
        enNorm,
        fa,
        faNorm: normalizePersian(fa),
        pos,
        gloss,
        weight: 0,
      });
      if (entries.length > before) added += 1;
    }
  }
  return added;
}

const entries: Entry[] = [];
const seen = new Set<string>();
parseWiktionary(readFileSync(sourcePath, "utf8"), entries, seen);
const supplementAdded = parseSupplement(readFileSync(supplementPath, "utf8"), entries, seen);

mkdirSync(path.dirname(outputPath), { recursive: true });
const db = new DatabaseSync(outputPath);
db.exec(`
  PRAGMA journal_mode = DELETE;
  DROP TABLE IF EXISTS entries;
  DROP TABLE IF EXISTS meta;
  CREATE TABLE entries (
    id INTEGER PRIMARY KEY,
    en TEXT NOT NULL,
    en_norm TEXT NOT NULL,
    fa TEXT NOT NULL,
    fa_norm TEXT NOT NULL,
    pos TEXT,
    gloss TEXT,
    weight INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE INDEX idx_entries_en_norm ON entries(en_norm);
  CREATE INDEX idx_entries_fa_norm ON entries(fa_norm);
`);
const insert = db.prepare(
  "INSERT INTO entries (en, en_norm, fa, fa_norm, pos, gloss, weight) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
db.exec("BEGIN");
for (const entry of entries) {
  insert.run(entry.en, entry.enNorm, entry.fa, entry.faNorm, entry.pos, entry.gloss, entry.weight);
}
const meta = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
meta.run("version", "1");
meta.run("entries", String(entries.length));
meta.run("supplement_rows", String(supplementAdded));
meta.run("license", "CC BY-SA 3.0 and GFDL for the Wiktionary extract; original supplement");
meta.run("source", "open-dsl-dict/wiktionary-dict en-fa-enwiktionary.txt 20150102");
db.exec("COMMIT");
const integrity = db.prepare("PRAGMA integrity_check").get() as { integrity_check: string };
if (integrity.integrity_check !== "ok") {
  throw new Error(`SQLite integrity check failed: ${integrity.integrity_check}`);
}
db.close();

const metaPath = path.join(repoRoot, "mobile-app/assets/dictionary-meta.json");
writeFileSync(
  metaPath,
  JSON.stringify(
    {
      version: 1,
      entries: entries.length,
      supplementRows: supplementAdded,
      source: "en-fa-enwiktionary.txt + supplement.tsv",
    },
    null,
    2,
  ),
);
console.log(`Wrote ${entries.length} entries (${supplementAdded} from the supplement) to ${outputPath}`);
