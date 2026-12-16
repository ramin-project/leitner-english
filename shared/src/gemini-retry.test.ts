import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GEMINI_MODEL,
  GeminiBusyError,
  geminiModelList,
  geminiRetryDelayMs,
  httpStatusFromError,
} from "../../supabase/functions/_shared/gemini-policy.ts";

test("primary model stays first and fallbacks drop blanks and duplicates", () => {
  assert.deepEqual(geminiModelList(undefined, undefined), [
    DEFAULT_GEMINI_MODEL,
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash-lite",
  ]);
  assert.deepEqual(
    geminiModelList("gemini-3.5-flash-lite", " gemini-2.5-flash-lite, gemini-3.5-flash-lite, ,gemini-2.0-flash "),
    ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
  );
  assert.deepEqual(geminiModelList("custom-model", ""), ["custom-model"]);
});

test("retry delays stay short and honor a small Retry-After", () => {
  assert.equal(geminiRetryDelayMs(0, null), 300);
  assert.equal(geminiRetryDelayMs(1, null), 600);
  assert.equal(geminiRetryDelayMs(2, null), 1200);
  assert.equal(geminiRetryDelayMs(8, null), 2000);
  assert.equal(geminiRetryDelayMs(0, "1"), 1000);
  assert.equal(geminiRetryDelayMs(0, "30"), 300);
});

test("a busy Gemini failure is the Persian message clients display", () => {
  const error = new GeminiBusyError();
  assert.equal(httpStatusFromError(error), 503);
  assert.match(error.message, /شلوغ است/);
  assert.equal(httpStatusFromError(new Error("other")), 500);
});
