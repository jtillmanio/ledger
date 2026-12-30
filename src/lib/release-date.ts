/**
 * *Coming out*'s dates on the add screens (tasks 5.7 and 5.57, D-252): what a date field holds, the day an add
 * sends for a book, and how that day reads. No database: safe in the browser.
 */
import type { DatesChecked } from "@/db/backfill";
import type { ReleaseDay } from "@/db/book-release-writes";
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
 * Hardcover dates a book it knows only the year of 1 January (or 31 December): such a date of its own is the year
 * alone. This pattern is the rule's one description (task 5.57b): `wantedReleases` matches it in SQL.
 */
export const YEAR_ALONE = "^\\d{4}-(01-01|12-31)$";
const YEAR_ALONE_RE = new RegExp(YEAR_ALONE);

/** Whether a stored date is the year alone: Hardcover's own only, never one you typed. */
export const isYearAlone = (date: string, source: string | null) => source === "hardcover" && YEAR_ALONE_RE.test(date);

/** Whether a book is out on `day` (the Eastern day): from its date on, or for a year alone once that year is over. */
export function isReleased(date: string, source: string | null, day: string): boolean {
  return isYearAlone(date, source) ? date.slice(0, 4) < day.slice(0, 4) : date <= day;
}

/** A date as a Coming out row says it: *4 May* (*4 May 2027* outside this year), or the year alone. */
export function releaseShort(date: string, source: string | null, now = new Date()): string {
  return isYearAlone(date, source) ? date.slice(0, 4) : releaseDay(date, now);
}

/**
 * Whether a row offers Hardcover's date over the one you typed (task 5.57): not when Hardcover's is already past and
 * yours is still to come, nor when it says only the year of the day you typed. Both read as Hardcover being behind.
 */
export function offersHardcoverDate(yours: string, theirs: string, day: string): boolean {
  if (theirs <= day && yours > day) return false;
  return !(isYearAlone(theirs, "hardcover") && theirs.slice(0, 4) === yours.slice(0, 4));
}

/** What *Check dates* says when Hardcover couldn't be reached, or the Ledger couldn't. */
export const CHECK_FAILED = "Couldn't check the dates. Try again.";

/** What *Check dates* found, in a sentence or two. */
export function checkedDatesWords(done: Exclude<DatesChecked, { status: "refused" }>): string {
  if (done.status === "stopped") return `Hardcover asked us to wait. Try again in ${done.retryIn} seconds.`;
  if (done.looked === 0) return "Hardcover doesn't know any of these books yet.";
  if (done.failed === done.looked) return CHECK_FAILED;
  const moved = done.changed.filter((c) => c.was !== null).length;
  const filled = done.changed.length - moved;
  const dates = (n: number) => `${n} ${n === 1 ? "date" : "dates"}`;
  const said = moved ? `${dates(moved)} moved${filled ? `, ${filled} filled in` : ""}.` : filled ? `${dates(filled)} filled in.` : "No dates changed.";
  const rest = done.failed ? `${done.failed} ${done.failed === 1 ? "book" : "books"} couldn't be checked.`
    : !done.asked && !done.changed.length ? "Every book was asked about in the last 7 days." : "";
  return [said, rest].filter(Boolean).join(" ");
}

/** *Out 4 May 2027*, *Out since 4 May 2025*, *No date yet*; Hardcover's year alone is the year. */
export function releaseWords(day: ReleaseDay, now = new Date()): string {
  if (day.date === null) return "No date yet";
  const source = day.source ?? null;
  return `${isReleased(day.date, source, today(now)) ? "Out since" : "Out"} ${releaseShort(day.date, source, now)}`;
}
