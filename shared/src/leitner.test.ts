import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  applyForgot,
  applyKnewIt,
  buildReviewQueue,
  calendarDay,
  defaultSettings,
  isDue,
  normalizeHeadword,
  normalizeSettings,
  scheduleNewWord,
  settingsError,
  summarizeBoxes,
  type ReviewCard,
} from "./leitner.ts";

const NOW = new Date("2026-06-15T09:00:00.000Z");
const TEHRAN = "Asia/Tehran";

function card(partial: Partial<ReviewCard> & Pick<ReviewCard, "id">): ReviewCard {
  return {
    boxNumber: 1,
    nextReviewAt: NOW.toISOString(),
    reviewCount: 0,
    createdAt: "2026-06-01T00:00:00.000Z",
    lastReviewedAt: null,
    ...partial,
  };
}

test("normalizeHeadword accepts 1-3 english words and strips wrapping punctuation", () => {
  assert.equal(normalizeHeadword("  Resilient "), "resilient");
  assert.equal(normalizeHeadword("«well-known»"), "well-known");
  assert.equal(normalizeHeadword("New York"), "new york");
  assert.equal(normalizeHeadword("it's"), "it's");
  assert.equal(normalizeHeadword("give up"), "give up");
  assert.equal(normalizeHeadword("one two three"), "one two three");
  assert.equal(normalizeHeadword("one two three four"), null);
  assert.equal(normalizeHeadword("hello!"), "hello");
  assert.equal(normalizeHeadword("123"), null);
  assert.equal(normalizeHeadword("سلام"), null);
});

test("knew it advances one box and schedules that box interval", () => {
  const settings = defaultSettings();
  const update = applyKnewIt(
    { boxNumber: 1, reviewCount: 0, correctCount: 0, wrongCount: 0 },
    settings,
    NOW,
    "UTC",
  );
  assert.equal(update.boxNumber, 2);
  assert.equal(update.correctCount, 1);
  assert.equal(update.wrongCount, 0);
  assert.equal(update.reviewCount, 1);
  assert.equal(calendarDay(new Date(update.nextReviewAt), "UTC"), "2026-06-18");
  assert.equal(isDue(update.nextReviewAt, NOW, "UTC"), false);
  assert.equal(isDue(update.nextReviewAt, new Date("2026-06-18T01:00:00.000Z"), "UTC"), true);
});

test("knew it stays in the last box", () => {
  const settings = normalizeSettings({ numBoxes: 3, boxIntervalsDays: [1, 2, 4] });
  const update = applyKnewIt(
    { boxNumber: 3, reviewCount: 4, correctCount: 4, wrongCount: 0 },
    settings,
    NOW,
    "UTC",
  );
  assert.equal(update.boxNumber, 3);
  assert.equal(calendarDay(new Date(update.nextReviewAt), "UTC"), "2026-06-19");
});

test("forgot resets to box 1 or steps back one", () => {
  const progress = { boxNumber: 3, reviewCount: 2, correctCount: 2, wrongCount: 0 };
  const reset = applyForgot(progress, defaultSettings(), NOW, "UTC");
  assert.equal(reset.boxNumber, 1);
  assert.equal(reset.wrongCount, 1);
  assert.equal(reset.correctCount, 2);
  assert.equal(calendarDay(new Date(reset.nextReviewAt), "UTC"), "2026-06-16");

  const stepped = applyForgot(
    progress,
    normalizeSettings({ wrongAnswerAction: "step_back_one" }),
    NOW,
    "UTC",
  );
  assert.equal(stepped.boxNumber, 2);
  assert.equal(calendarDay(new Date(stepped.nextReviewAt), "UTC"), "2026-06-18");

  const floor = applyForgot(
    { boxNumber: 1, reviewCount: 1, correctCount: 0, wrongCount: 1 },
    normalizeSettings({ wrongAnswerAction: "step_back_one" }),
    NOW,
    "UTC",
  );
  assert.equal(floor.boxNumber, 1);
});

test("tehran calendar days do not drift around midnight", () => {
  const lateUtc = new Date("2026-12-12T22:00:00.000Z");
  assert.equal(calendarDay(lateUtc, "UTC"), "2026-12-12");
  assert.equal(calendarDay(lateUtc, TEHRAN), "2026-12-13");
  const next = addDays(lateUtc, 1, TEHRAN);
  assert.equal(calendarDay(next, TEHRAN), "2026-12-14");
  assert.equal(isDue(next, lateUtc, TEHRAN), false);
});

test("new words are due immediately and the queue respects both daily caps", () => {
  assert.equal(isDue(scheduleNewWord(NOW), NOW, "UTC"), true);
  const settings = normalizeSettings({ dailyReviewLimit: 2, newWordsPerDay: 1 });
  const words = [
    card({ id: "due-late", boxNumber: 2, reviewCount: 3, nextReviewAt: "2026-06-15T08:00:00.000Z" }),
    card({ id: "due-early", boxNumber: 4, reviewCount: 5, nextReviewAt: "2026-06-14T08:00:00.000Z" }),
    card({ id: "future", boxNumber: 2, reviewCount: 2, nextReviewAt: "2026-06-20T08:00:00.000Z" }),
    card({ id: "new-old", reviewCount: 0, createdAt: "2026-06-02T00:00:00.000Z" }),
    card({ id: "new-new", reviewCount: 0, createdAt: "2026-06-10T00:00:00.000Z" }),
  ];
  const queue = buildReviewQueue(words, settings, { now: NOW, timeZone: "UTC" });
  assert.deepEqual(queue.map((item) => item.id), ["due-early", "due-late", "new-old"]);
});

test("words introduced today consume the new-word allowance", () => {
  const settings = normalizeSettings({ newWordsPerDay: 2, dailyReviewLimit: 10 });
  const words = [
    card({
      id: "introduced",
      reviewCount: 1,
      boxNumber: 2,
      lastReviewedAt: NOW.toISOString(),
      nextReviewAt: "2026-06-18T12:00:00.000Z",
    }),
    card({ id: "fresh-1", reviewCount: 0, createdAt: "2026-06-01T00:00:00.000Z" }),
    card({ id: "fresh-2", reviewCount: 0, createdAt: "2026-06-02T00:00:00.000Z" }),
    card({
      id: "reviewed-yesterday",
      reviewCount: 1,
      boxNumber: 2,
      lastReviewedAt: "2026-06-14T12:00:00.000Z",
      nextReviewAt: "2026-06-15T12:00:00.000Z",
    }),
  ];
  const queue = buildReviewQueue(words, settings, { now: NOW, timeZone: "UTC" });
  assert.deepEqual(queue.map((item) => item.id), ["reviewed-yesterday", "fresh-1"]);
});

test("box summary counts totals and cards due on this calendar day", () => {
  const settings = normalizeSettings({ numBoxes: 3, boxIntervalsDays: [1, 3, 7] });
  const summary = summarizeBoxes(
    [
      { boxNumber: 1, nextReviewAt: NOW.toISOString() },
      { boxNumber: 1, nextReviewAt: "2026-06-16T12:00:00.000Z" },
      { boxNumber: 2, nextReviewAt: "2026-06-10T12:00:00.000Z" },
      { boxNumber: 9, nextReviewAt: NOW.toISOString() },
    ],
    settings,
    NOW,
    "UTC",
  );
  assert.deepEqual(summary, [
    { boxNumber: 1, total: 2, due: 1 },
    { boxNumber: 2, total: 1, due: 1 },
    { boxNumber: 3, total: 0, due: 0 },
  ]);
});

test("settings are clamped into the supported range and rejected when explicitly invalid", () => {
  const normalized = normalizeSettings({
    numBoxes: 9,
    boxIntervalsDays: [0, 2],
    dailyReviewLimit: 0,
    newWordsPerDay: 500,
    wrongAnswerAction: "step_back_one",
  });
  assert.equal(normalized.numBoxes, 7);
  assert.equal(normalized.boxIntervalsDays.length, 7);
  assert.equal(normalized.boxIntervalsDays[0], 1);
  assert.equal(normalized.boxIntervalsDays[1], 2);
  assert.equal(normalized.dailyReviewLimit, 1);
  assert.equal(normalized.newWordsPerDay, 200);
  assert.equal(settingsError(defaultSettings()), null);
  assert.ok(settingsError({ ...defaultSettings(), boxIntervalsDays: [1, 3] }));
});
