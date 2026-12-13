import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  detectDirection,
  normalizePersian,
  searchDictionary,
  type DictionaryDb,
  type DictionaryRow,
} from "./dictionary.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bundledDb = path.join(root, "mobile-app/assets/dictionary.db");

function memoryDb(rows: Array<[string, string, string, string, string | null, string | null, number]>): DictionaryDb {
  const db = new DatabaseSync(":memory:");
  db.exec(`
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
  `);
  const insert = db.prepare(
    "INSERT INTO entries (en, en_norm, fa, fa_norm, pos, gloss, weight) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  for (const row of rows) insert.run(...row);
  return {
    all(sql, params) {
      return db.prepare(sql).all(...params) as unknown as DictionaryRow[];
    },
  };
}

test("persian normalization folds arabic variants and diacritics", () => {
  assert.equal(normalizePersian("كِتاب"), "کتاب");
  assert.equal(normalizePersian("می‌روم"), "میروم");
  assert.equal(normalizePersian("آبادان"), "ابادان");
  assert.equal(detectDirection("کتاب"), "fa-en");
  assert.equal(detectDirection("book"), "en-fa");
});

test("search ranks exact english and persian matches ahead of prefixes", () => {
  const db = memoryDb([
    ["book", "book", "کتاب", "کتاب", "noun", "bound sheets", 1],
    ["booklet", "booklet", "کتابچه", "کتابچه", "noun", "small book", 1],
    ["notebook", "notebook", "دفتر", "دفتر", "noun", null, 1],
    ["friend", "friend", "دوست", "دوست", "noun", "companion", 0],
    ["friendly", "friendly", "دوستانه", "دوستانه", "adjective", null, 1],
    ["give up", "give up", "دست کشیدن", "دست کشیدن", "phrase", "stop trying", 0],
    ["scatter", "scatter", "پراکندن", "پراکندن", "verb", null, 1],
  ]);

  const english = searchDictionary(db, "book");
  assert.equal(english.direction, "en-fa");
  assert.equal(english.hits[0]?.english, "book");
  assert.deepEqual(english.hits[0]?.persian, ["کتاب"]);
  assert.ok(english.hits.some((hit) => hit.english === "booklet"));
  assert.equal(english.hits.some((hit) => hit.english === "notebook"), false);
  assert.equal(searchDictionary(db, "cat").hits.some((hit) => hit.english === "scatter"), false);
  assert.ok(searchDictionary(db, "up").hits.some((hit) => hit.english === "give up"));

  const persian = searchDictionary(db, "كتاب");
  assert.equal(persian.direction, "fa-en");
  assert.equal(persian.hits[0]?.english, "book");

  const friend = searchDictionary(db, "دوست", "fa-en");
  assert.equal(friend.hits[0]?.english, "friend");
  assert.deepEqual(friend.hits[0]?.persian, ["دوست"]);

  assert.deepEqual(searchDictionary(db, "   ").hits, []);
  assert.equal(searchDictionary(db, "bo").hits.some((hit) => hit.english === "notebook"), false);
});

test("bundled dictionary answers both directions offline", () => {
  assert.equal(existsSync(bundledDb), true, "run npm run build:dictionary --prefix shared");
  const sqlite = new DatabaseSync(bundledDb, { readOnly: true });
  const db: DictionaryDb = {
    all(sql, params) {
      return sqlite.prepare(sql).all(...params) as unknown as DictionaryRow[];
    },
  };
  const count = sqlite.prepare("SELECT COUNT(*) AS c FROM entries").get() as { c: number };
  assert.ok(count.c >= 5000, `expected thousands of entries, got ${count.c}`);

  const book = searchDictionary(db, "book");
  assert.ok(book.hits[0]?.persian.some((meaning) => meaning.includes("کتاب")));

  const ketab = searchDictionary(db, "کتاب");
  assert.ok(ketab.hits.some((hit) => hit.english.toLowerCase() === "book"));

  const hello = searchDictionary(db, "hello");
  assert.ok(hello.hits[0]?.persian.some((meaning) => meaning.includes("سلام")));

  const salam = searchDictionary(db, "سلام");
  assert.ok(salam.hits.some((hit) => hit.english.toLowerCase() === "hello"));

  const resilient = searchDictionary(db, "resilient");
  assert.ok(resilient.hits[0]?.persian.some((meaning) => meaning.includes("تاب")));

  sqlite.close();
});
