// How last quarter went (task 5.62, TASK-302, D-253, D-256): the arithmetic under `quarterLookBack`. Pure, as
// `plan-open.ts` is: the day is an argument (the Eastern day, D-67) and nothing here is stored (hard rule 2). Then what
// the card draws from it (TASK-303, D-271): the quarters it shows for, its sentences, and the cookie that keeps it folded.
import { quarterAfter, quarterOf } from "@/lib/plan-open";
import { quarterStart } from "@/lib/quarter-close";
import { SETTING_BOUNDS, type ReadingSettings } from "@/lib/settings";

/** A day as its UTC midnight: Date.UTC counts whole days with no clock change. */
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The days of `period` gone by `day`, `day` included: all of them once it is over, 0 before it starts. */
export function quarterDaysTo(period: string, day: string): number {
  const days = (to: string) => (utc(to) - utc(quarterStart(period))) / 86_400_000;
  return Math.max(0, Math.min(days(day) + 1, days(quarterStart(quarterAfter(period)))));
}

/** The minutes a day you read, the nearest pace the setting takes (what *Plan at N* saves), and the setting now. */
export type ReadingPace = { minutes: number; offer: number; setting: number };

/**
 * The minutes a day `words` come to over `days` at your words a minute, to the minute. Null with no words or no days:
 * there is nothing to say a pace from. `offer` is inside `SETTING_BOUNDS`, so `PATCH /api/settings` takes it.
 */
export function readingPace(
  words: number, days: number, s: Pick<ReadingSettings, "minutesPerDay" | "wordsPerMinute">,
): ReadingPace | null {
  if (words <= 0 || days <= 0) return null;
  const minutes = Math.round(words / days / s.wordsPerMinute);
  const { min, max } = SETTING_BOUNDS.minutesPerDay;
  return { minutes, offer: Math.min(max, Math.max(min, minutes)), setting: s.minutesPerDay };
}

/** The first days of a quarter its sheet still shows the look back: a plan made before the last one ended sees it whole. */
export const LOOK_BACK_DAYS = 14;

/** The quarters whose planning sheet opens with the look back: the one the plan is due for, and a quarter just begun. */
export function lookBackPeriods(due: string | null, day: string): string[] {
  const now = quarterOf(day);
  const begun = quarterDaysTo(now, day) <= LOOK_BACK_DAYS;
  return [...new Set([...(due === null ? [] : [due]), ...(begun ? [now] : [])])];
}

/** *A*, *A and B*, *A, B and C*, then *A, B and 4 more*. */
export function listed(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  return shown.length < 2 ? shown.join("") : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** `31 minutes a day`. */
export const minutesADay = (n: number) => `${n} ${n === 1 ? "minute" : "minutes"} a day`;

/** The pace against your setting, a plain fact either way: *You read about 31 minutes a day. Your setting is 45.* */
export function paceLine({ minutes, setting }: ReadingPace, ended: boolean): string {
  const soFar = ended ? "" : " so far";
  if (minutes === setting) return `You read at your pace${soFar}, about ${minutesADay(minutes)}.`;
  return `You read ${minutes === 0 ? "less than a minute a day" : `about ${minutesADay(minutes)}`}${soFar}. Your setting is ${setting}.`;
}

/**
 * The quarters whose card is folded on this device, `2027-Q1.2027-Q2`: a cookie, as *Show covers* is (D-156). Two at
 * most, since no more are shown at once.
 */
export const LOOK_BACK_COOKIE = "ledger_look_back";
const KEPT = 2;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 200;

function folded(cookie: string): string[] {
  const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${LOOK_BACK_COOKIE}=`));
  return (value?.slice(LOOK_BACK_COOKIE.length + 1) ?? "").split(".").filter((p) => /^\d{4}-Q[1-4]$/.test(p));
}

/** Whether a `document.cookie` string says the card for `period` is folded. */
export const foldedIn = (cookie: string, period: string): boolean => folded(cookie).includes(period);

/** Keeps the card for `period` folded, or lets it open again. */
export function writeFolded(period: string, fold: boolean, doc: Document = document): void {
  const rest = folded(doc.cookie).filter((p) => p !== period);
  const value = (fold ? [...rest, period].slice(-KEPT) : rest).join(".");
  const secure = doc.location?.protocol === "https:" ? "; Secure" : "";
  doc.cookie = `${LOOK_BACK_COOKIE}=${value}; path=/; max-age=${value ? COOKIE_MAX_AGE : 0}; SameSite=Lax${secure}`;
}
