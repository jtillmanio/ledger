/**
 * *Coming out*'s dates on the add screens (tasks 5.7 and 5.57, D-252): what a date field holds, the day an add
 * sends for a book, and how that day reads. No database: safe in the browser.
 */
import type { ReleaseDay } from "@/db/writes";
import { isDay, today } from "@/lib/finish-date";
import { releaseDay } from "@/lib/format";

/** What a release date field holds: the day typed or picked (`YYYY-MM-DD`, or "" when none), and *No date yet*. */
export type ReleaseValue = { date: string; none: boolean };
export const NO_RELEASE: ReleaseValue = { date: "", none: false };

/** The message under the field when the add can't go yet. */
export const RELEASE_REQUIRED = "Pick a release date, or No date yet";

/** What a Hardcover result with no date says. */
export const NO_HARDCOVER_DATE = "No release date on Hardcover";

/**
 * The day an add sends for a book: what you chose in its field, else Hardcover's date (`theirs`). Hardcover's own
 * date in the field is still Hardcover's; any other is yours. Undefined when there is neither a real day nor
 * *No date yet*: that add must ask.
 */
export function releaseOf(value: ReleaseValue | undefined, theirs: string | null = null): ReleaseDay | undefined {
  if (!value) return theirs ? { date: theirs, source: "hardcover" } : undefined;
  if (value.none) return { date: null };
  if (!isDay(value.date)) return undefined;
  return { date: value.date, source: value.date === theirs ? "hardcover" : "hand" };
}

/**
 * *Out 4 May 2027*, *Out since 4 May 2025*, *No date yet*. Hardcover dates a book it knows only the year of
 * 1 January (or 31 December), so such a date of its own reads as the year alone.
 */
export function releaseWords(day: ReleaseDay, now = new Date()): string {
  if (day.date === null) return "No date yet";
  const to = today(now);
  const year = day.date.slice(0, 4);
  if (day.source === "hardcover" && /-(01-01|12-31)$/.test(day.date)) {
    return `${year < to.slice(0, 4) ? "Out since" : "Out"} ${year}`;
  }
  return `${day.date <= to ? "Out since" : "Out"} ${releaseDay(day.date, now)}`;
}
