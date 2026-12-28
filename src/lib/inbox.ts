import { daysBetween, easternDay, today, ZONE } from "@/lib/finish-date";
import { releaseDay } from "@/lib/format";
import { MEDIA, type Medium } from "@/lib/last-medium";
import { reviewDueOn, type ParkedMedia, type ParkedReviewState } from "@/lib/parked";
import { opensLabel } from "@/lib/plan-open";
import { isRowId } from "@/lib/row-id";

/**
 * Quick capture (task 1.4b, product #21): what a note may hold, and where its
 * **Resolve** leads. No database: safe in the browser.
 */

export const KINDS = ["books", "comics", "watch", "music"] as const;
/** What a note is about; null is *Unsure*. */
export type Kind = (typeof KINDS)[number];

/** The capture's kind control, in the order the mockup draws it. */
export const KIND_CHOICES: { kind: Kind | null; label: string }[] = [
  { kind: "books", label: "Books" },
  { kind: "comics", label: "Comics" },
  { kind: "watch", label: "Watch" },
  { kind: "music", label: "Music" },
  { kind: null, label: "Unsure" },
];

/** A note longer than this is not a jotted thought. */
export const MAX_NOTE = 2000;

/** What *Save* refuses, under the field. */
export const EMPTY_NOTE = "Write something first";

/** A note's text, trimmed, or undefined when it is blank or too long. */
export function noteText(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s && s.length <= MAX_NOTE ? s : undefined;
}

/** A kind a request names: a kind, null for Unsure (or none given), else undefined. */
export function noteKind(v: unknown): Kind | null | undefined {
  if (v === undefined || v === null) return null;
  return (KINDS as readonly unknown[]).includes(v) ? v as Kind : undefined;
}

/** A note id a request names, or undefined. */
export function noteId(v: unknown): number | undefined {
  return isRowId(v) ? v : undefined;
}

/** A `?note=` search param, or null. */
export function noteParam(v: string | string[] | undefined): number | null {
  return typeof v === "string" && /^\d{1,10}$/.test(v) ? noteId(Number(v)) ?? null : null;
}

/** A `?q=` search param, capped like a note, or "". */
export function queryParam(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.trim().slice(0, MAX_NOTE) : "";
}

// The month a note was jotted, in Eastern like every date the app shows (task 1.16).
const monthYear = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: ZONE });

/** When a note was jotted, by the Eastern day, as the mockup says it: *today*, *2 days ago*, *last week*, then *Mar 2026*. */
export function jotted(at: Date | string, now: Date = new Date()): string {
  const days = daysBetween(easternDay(new Date(at)), today(now));
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return monthYear.format(new Date(at));
}

/**
 * The *Parked review* row's line (task 5.15, TASK-111, D-105): *3 parked · due since 15 Oct*, or *3 parked*
 * before the first review, when it fell due as soon as something was parked. A plain fact, no nudge copy.
 * The count is every medium's (D-182), and says *across two media* when more than one has something parked
 * (frame F3). `now` fixes "this year" for the day, as every date the app shows (task 1.16).
 */
export function parkedReviewLine(review: ParkedReviewState & Partial<ParkedMedia>, now: Date = new Date()): string {
  const since = reviewDueOn(review);
  const media = parkedMedia(review).length;
  const n = `${review.parked.toLocaleString("en-US")} parked${media > 1 ? ` across ${MEDIA_WORDS[media] ?? media} media` : ""}`;
  return since ? `${n} · due since ${releaseDay(since, now)}` : n;
}

const MEDIA_WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five" };

/** Each medium's group in the parked review, or null for one with none: nothing in comics is parked (task 6.74), and
 * music joins with its own group (TASK-234). */
const PARKED_GROUP: Record<Medium, keyof ParkedMedia | null> = { comics: null, books: "books", watch: "watch", music: null };

/** The media with something parked, in navigation order: the *Parked review* row's badges. */
export function parkedMedia(review: Partial<ParkedMedia>): (keyof ParkedMedia)[] {
  return MEDIA.flatMap((m) => {
    const group = PARKED_GROUP[m];
    return group && (review[group] ?? 0) > 0 ? [group] : [];
  });
}

/**
 * The *Plan Q1 2027* row's line (task 5.34, TASK-212, D-210, D-105): *starts 1 Jan* while the quarter is
 * still ahead, *started 1 Jan* once it is under way and still unplanned. A plain fact, no nudge copy.
 * `day` is the Eastern day (D-67); a period that isn't a quarter reads as *planning*.
 */
export function planReminderLine(period: string, day: string): string {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (!m) return "planning";
  const start = `${m[1]}-${String((Number(m[2]) - 1) * 3 + 1).padStart(2, "0")}-01`;
  return `${start > day ? "starts" : "started"} ${opensLabel(start)}`;
}

/** The started-series review (task 5.37, TASK-218, D-218): a page, reached from the Inbox row and the Series list. */
export const STARTED_HREF = "/books/started";

/**
 * The *Series you've started* row's line (task 5.37, TASK-218, D-218, D-105): *84 series to decide*, the count of
 * series the review still lists. A plain fact, no nudge copy; the row is drawn only while it is above 0.
 */
export function startedSeriesLine(count: number): string {
  return `${count.toLocaleString("en-US")} series to decide`;
}

/** Where the dashboard line and the Inbox row take you: the plan page on the due quarter's year, its sheet open on it. */
export function planReminderHref(period: string): string {
  return `/books/plan?year=${period.slice(0, 4)}&plan=${period}`;
}

/**
 * Where **Resolve** takes a note, as `kind` (task 1.4b, 2.15): the existing add
 * flow, its search pre-filled with the note's text, carrying the note so the
 * add that completes resolves it.
 *
 * - books: Add books (`/books/add`).
 * - comics: Add issues → Search on the last-touched run (owner, 2026-10-09; *New
 *   Run* joins it at 3.2). Null when there is no run to add to.
 * - watch: `/watch/add` (D-28); the add resolves the note into the title it wrote (`inbox.title_id`, 8.2,
 *   D-217).
 * - music: `/music/add`; the follow resolves the note into the artist it wrote (`inbox.artist_id`, 9.2,
 *   TASK-230). TASK-231 builds the screen.
 */
export function resolveHref(note: { id: number; text: string }, kind: Kind, lastRun: string | null): string | null {
  const q = new URLSearchParams({ q: note.text, note: String(note.id) }).toString();
  if (kind === "books") return `/books/add?${q}`;
  if (kind === "watch") return `/watch/add?${q}`;
  if (kind === "music") return `/music/add?${q}`;
  return lastRun === null ? null : `/comics/${encodeURIComponent(lastRun)}/add?${q}`;
}
