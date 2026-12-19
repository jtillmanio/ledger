// How last quarter went (task 5.62, TASK-302, D-253, D-256): the arithmetic under `quarterLookBack`. Pure, as
// `plan-open.ts` is: the day is an argument (the Eastern day, D-67) and nothing here is stored (hard rule 2).
import { quarterAfter } from "@/lib/plan-open";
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
