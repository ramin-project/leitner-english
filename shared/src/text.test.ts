import assert from "node:assert/strict";
import test from "node:test";
import { splitByWord, tokenizeEnglish } from "./text.ts";

test("tokenizeEnglish keeps punctuation and exposes only english words", () => {
  const tokens = tokenizeEnglish('She said "well-known," then left.');
  assert.deepEqual(
    tokens.filter((token) => token.type === "word").map((token) => token.value),
    ["She", "said", "well-known", "then", "left"],
  );
  assert.equal(tokens.map((token) => token.value).join(""), 'She said "well-known," then left.');
});

test("splitByWord highlights the target word inside a persian sentence", () => {
  const parts = splitByWord("امروز تو جلسه خیلی resilient بودیم و کم نیاوردیم.", "resilient");
  assert.deepEqual(
    parts.filter((part) => part.hit).map((part) => part.text),
    ["resilient"],
  );
  assert.equal(parts.map((part) => part.text).join(""), "امروز تو جلسه خیلی resilient بودیم و کم نیاوردیم.");
});

test("splitByWord does not highlight a word hidden inside a longer english word", () => {
  const parts = splitByWord("The researcher remained calm.", "search");
  assert.equal(parts.some((part) => part.hit), false);
});
