import assert from "node:assert/strict";
import test from "node:test";
import {
  LINK_CODE_ALPHABET,
  LINK_CODE_LENGTH,
  formatLinkCode,
  hashLinkCode,
  normalizeLinkCode,
} from "../../supabase/functions/_shared/link-code.ts";

test("link codes use an unambiguous alphabet and ignore spaces", () => {
  assert.equal(LINK_CODE_ALPHABET.includes("0"), false);
  assert.equal(LINK_CODE_ALPHABET.includes("O"), false);
  assert.equal(LINK_CODE_ALPHABET.includes("1"), false);
  assert.equal(LINK_CODE_ALPHABET.includes("I"), false);
  assert.equal(LINK_CODE_ALPHABET.includes("L"), false);
  assert.equal(normalizeLinkCode("ab23 cd4e"), "AB23CD4E");
  assert.equal(normalizeLinkCode("ab23-cd4e"), "AB23CD4E");
  assert.equal(formatLinkCode("AB23CD4E"), "AB23 CD4E");
  assert.equal(normalizeLinkCode("AB23CD"), "AB23CD");
  assert.equal(normalizeLinkCode("ABC"), null);
  assert.equal(normalizeLinkCode("AB23CD4O"), null);
  assert.equal(normalizeLinkCode(`A${"B".repeat(LINK_CODE_LENGTH)}`), null);
});

test("the same code and pepper always hash the same way", async () => {
  const first = await hashLinkCode("AB23CD4E", "pepper");
  const second = await hashLinkCode("AB23CD4E", "pepper");
  const other = await hashLinkCode("AB23CD4E", "other");
  assert.equal(first, second);
  assert.notEqual(first, other);
  assert.equal(first.length, 64);
});
