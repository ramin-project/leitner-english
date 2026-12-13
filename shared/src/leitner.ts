export const DEFAULT_INTERVALS = [1, 3, 7, 14, 30, 60, 120] as const;

export type WrongAnswerAction = "reset_to_box_1" | "step_back_one";

export interface LeitnerSettings {
  numBoxes: number;
  boxIntervalsDays: number[];
  dailyReviewLimit: number;
  newWordsPerDay: number;
  wrongAnswerAction: WrongAnswerAction;
}

export interface ProgressSnapshot {
  boxNumber: number;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
}

export interface ProgressUpdate extends ProgressSnapshot {
  nextReviewAt: string;
  lastReviewedAt: string;
}

export interface ReviewCard {
  id: string;
  boxNumber: number;
  nextReviewAt: string;
  reviewCount: number;
  createdAt: string;
  lastReviewedAt: string | null;
}

export interface BoxSummary {
  boxNumber: number;
  total: number;
  due: number;
}

export interface QueueOptions {
  now?: Date;
  timeZone?: string;
}

const PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;

export function normalizeHeadword(input: string): string | null {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(number)) return fallback;
  const integer = Math.trunc(number);
  if (integer < min) return min;
  if (integer > max) return max;
  return integer;
}

export function defaultSettings(): LeitnerSettings {
  return {
    numBoxes: 5,
    boxIntervalsDays: [1, 3, 7, 14, 30],
    dailyReviewLimit: 30,
    newWordsPerDay: 10,
    wrongAnswerAction: "reset_to_box_1",
  };
}

export function normalizeSettings(input?: Partial<LeitnerSettings> | null): LeitnerSettings {
  const base = defaultSettings();
  const numBoxes = clampInt(input?.numBoxes ?? base.numBoxes, 3, 7, base.numBoxes);
  const raw = Array.isArray(input?.boxIntervalsDays) ? input.boxIntervalsDays : base.boxIntervalsDays;
  const intervals = raw.map((value) => clampInt(value, 1, 365, 1));
  while (intervals.length < numBoxes) {
    intervals.push(DEFAULT_INTERVALS[intervals.length] ?? intervals[intervals.length - 1] ?? 1);
  }
  return {
    numBoxes,
    boxIntervalsDays: intervals.slice(0, numBoxes),
    dailyReviewLimit: clampInt(input?.dailyReviewLimit ?? base.dailyReviewLimit, 1, 500, base.dailyReviewLimit),
    newWordsPerDay: clampInt(input?.newWordsPerDay ?? base.newWordsPerDay, 0, 200, base.newWordsPerDay),
    wrongAnswerAction: input?.wrongAnswerAction === "step_back_one" ? "step_back_one" : "reset_to_box_1",
  };
}

export function settingsError(input: LeitnerSettings): string | null {
  if (!Number.isInteger(input.numBoxes) || input.numBoxes < 3 || input.numBoxes > 7) {
    return "تعداد خانه‌ها باید عددی از ۳ تا ۷ باشد.";
  }
  if (!Array.isArray(input.boxIntervalsDays) || input.boxIntervalsDays.length !== input.numBoxes) {
    return "هر خانه باید فاصله مرور خودش را داشته باشد.";
  }
  if (input.boxIntervalsDays.some((days) => !Number.isInteger(days) || days < 1 || days > 365)) {
    return "فاصله‌ها باید عدد درست روز، از ۱ تا ۳۶۵ باشند.";
  }
  if (!Number.isInteger(input.dailyReviewLimit) || input.dailyReviewLimit < 1 || input.dailyReviewLimit > 500) {
    return "سقف مرور روزانه باید بین ۱ و ۵۰۰ باشد.";
  }
  if (!Number.isInteger(input.newWordsPerDay) || input.newWordsPerDay < 0 || input.newWordsPerDay > 200) {
    return "تعداد واژه تازه باید بین ۰ و ۲۰۰ باشد.";
  }
  if (input.wrongAnswerAction !== "reset_to_box_1" && input.wrongAnswerAction !== "step_back_one") {
    return "رفتار پاسخ غلط نامعتبر است.";
  }
  return null;
}

export function calendarDay(date: Date, timeZone = "UTC"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error(`Could not format calendar day for ${timeZone}`);
  }
  return `${year}-${month}-${day}`;
}

function zonedNoon(year: number, month: number, day: number, timeZone: string): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(utcGuess);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(lookup.year),
    Number(lookup.month) - 1,
    Number(lookup.day),
    Number(lookup.hour),
    Number(lookup.minute),
    Number(lookup.second),
  );
  return new Date(utcGuess.getTime() - (asUtc - utcGuess.getTime()));
}

export function addDays(from: Date, days: number, timeZone = "UTC"): Date {
  const [year, month, day] = calendarDay(from, timeZone).split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return zonedNoon(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate(), timeZone);
}

export function isDue(nextReviewAt: string | Date, now: Date, timeZone = "UTC"): boolean {
  const next = typeof nextReviewAt === "string" ? new Date(nextReviewAt) : nextReviewAt;
  return calendarDay(next, timeZone) <= calendarDay(now, timeZone);
}

export function intervalForBox(settings: LeitnerSettings, boxNumber: number): number {
  const normalized = normalizeSettings(settings);
  const index = Math.min(Math.max(boxNumber, 1), normalized.numBoxes) - 1;
  return normalized.boxIntervalsDays[index] ?? 1;
}

function finish(
  progress: ProgressSnapshot,
  boxNumber: number,
  settings: LeitnerSettings,
  now: Date,
  timeZone: string,
  knewIt: boolean,
): ProgressUpdate {
  const safeBox = Math.min(Math.max(boxNumber, 1), settings.numBoxes);
  return {
    boxNumber: safeBox,
    reviewCount: progress.reviewCount + 1,
    correctCount: progress.correctCount + (knewIt ? 1 : 0),
    wrongCount: progress.wrongCount + (knewIt ? 0 : 1),
    nextReviewAt: addDays(now, intervalForBox(settings, safeBox), timeZone).toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}

export function applyKnewIt(
  progress: ProgressSnapshot,
  settingsInput: LeitnerSettings,
  now = new Date(),
  timeZone = "UTC",
): ProgressUpdate {
  const settings = normalizeSettings(settingsInput);
  const nextBox = Math.min(progress.boxNumber + 1, settings.numBoxes);
  return finish(progress, nextBox, settings, now, timeZone, true);
}

export function applyForgot(
  progress: ProgressSnapshot,
  settingsInput: LeitnerSettings,
  now = new Date(),
  timeZone = "UTC",
): ProgressUpdate {
  const settings = normalizeSettings(settingsInput);
  const nextBox =
    settings.wrongAnswerAction === "step_back_one" ? Math.max(1, progress.boxNumber - 1) : 1;
  return finish(progress, nextBox, settings, now, timeZone, false);
}

export function scheduleNewWord(now = new Date()): string {
  return now.toISOString();
}

function introducedToday(card: ReviewCard, now: Date, timeZone: string): boolean {
  if (card.reviewCount !== 1 || !card.lastReviewedAt) return false;
  return calendarDay(new Date(card.lastReviewedAt), timeZone) === calendarDay(now, timeZone);
}

export function buildReviewQueue(words: ReviewCard[], settingsInput: LeitnerSettings, options: QueueOptions = {}): ReviewCard[] {
  const settings = normalizeSettings(settingsInput);
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? "UTC";
  const introduced = words.filter((word) => introducedToday(word, now, timeZone)).length;
  const newSlots = Math.max(0, settings.newWordsPerDay - introduced);

  const due = words
    .filter((word) => word.reviewCount > 0 && isDue(word.nextReviewAt, now, timeZone))
    .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt) || a.boxNumber - b.boxNumber)
    .slice(0, settings.dailyReviewLimit);

  const fresh = words
    .filter((word) => word.reviewCount === 0)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .slice(0, newSlots);

  const seen = new Set<string>();
  const queue: ReviewCard[] = [];
  for (const card of [...due, ...fresh]) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    queue.push(card);
  }
  return queue;
}

export function summarizeBoxes(
  words: Array<Pick<ReviewCard, "boxNumber" | "nextReviewAt">>,
  settingsInput: LeitnerSettings,
  now = new Date(),
  timeZone = "UTC",
): BoxSummary[] {
  const settings = normalizeSettings(settingsInput);
  const summaries: BoxSummary[] = [];
  for (let boxNumber = 1; boxNumber <= settings.numBoxes; boxNumber += 1) {
    const inBox = words.filter((word) => word.boxNumber === boxNumber);
    summaries.push({
      boxNumber,
      total: inBox.length,
      due: inBox.filter((word) => isDue(word.nextReviewAt, now, timeZone)).length,
    });
  }
  return summaries;
}
