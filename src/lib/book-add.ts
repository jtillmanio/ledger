/**
 * Add books' request shapes (task 1.4c), shared by `POST /api/books`,
 * `POST /api/books/bulk` and the screen. No database: safe in the browser.
 */
import { MAX_FIELD } from "@/lib/book-parse";
import { normalizeLine } from "@/lib/bulk-parse";
import { isDay } from "@/lib/finish-date";
import { quarterName } from "@/lib/format";
import { isYearOrQuarter } from "@/lib/quarter";
import type { AddedEntry, Moved } from "@/db/book-add-writes";
import type { OwnedFormat } from "@/db/book-copy-writes";
import type { ReleaseDay, ReleaseSource } from "@/db/book-release-writes";
import type { Destination } from "@/db/plan-writes";
import { send } from "@/lib/send";
import { refusedUndo } from "@/lib/undo-refusal";

/** `reading_settings.words_per_page`'s column default, for a user with no settings row (architecture § Metadata sources: pages × 275). */
export const DEFAULT_WORDS_PER_PAGE = 275;

/** A shelf id is a slug; past this it is not one. */
export const MAX_ID = 300;
/** Pages, words and a series position: past these a number is a typo, and past an integer's range a 500. */
export const MAX_PAGES = 20_000;
export const MAX_WORDS = 10_000_000;
export const MAX_POSITION = 100_000;
/** Results checked for one add (task 5.55, D-250): an add from Search takes 100 books at most; a paste keeps MAX_LINES. */
export const MAX_PICKED = 100;

/**
 * Where the screen says an add is going: Someday, On deck (task 1.7), a year or a quarter (task 2.3,
 * one `period` value: `2027` or `2027-Q3`), a shelf by id and name, a format you own
 * (*Physical copy*, *Audiobook*: every mode, tasks 5.17 and 5.17b), a copy you want (*Want on paper*, *Want the
 * audiobook*: every mode, task 5.54), *Coming out* (task 5.7: Search and By hand only), whose date the screen holds beside the target and sends with it, or a shelf the add
 * will make, by the name typed for it (*New shelf…*, task 5.1).
 */
export type Target =
  | { kind: "someday" } | { kind: "on_deck" }
  | { kind: "period"; period: string }
  | { kind: "shelf"; shelfId: string; name: string }
  | { kind: "owned"; format: OwnedFormat }
  | { kind: "want"; format: OwnedFormat }
  | { kind: "release" }
  | { kind: "new_shelf"; name: string };

/** *Coming out*'s name on the screen (task 5.7): the chip, *Add to Coming out*, the toast. */
export const COMING_OUT = "Coming out";

/** A shelf's name as the write stores it (`shelfName` in `src/db/write-base.ts`, which the browser can't import): NFKC, trimmed, spaces collapsed. */
export const shelfLabel = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ");

/** The owned destinations' names (task 5.17): the Library's *Owned* filter calls them *Physical* and *Audiobook*. */
export const OWNED_NAMES: Record<OwnedFormat, string> = { physical: "Physical copy", audio: "Audiobook" };
/** The formats Add to offers, in its order (book-copy-writes.ts's OWNED_FORMATS, which the browser can't import). */
export const OWNED_CHOICES = Object.keys(OWNED_NAMES) as OwnedFormat[];
/** What the toast says of a book that has the format already, so the add wrote nothing (task 5.17b). */
export const OWNED_HAVE: Record<OwnedFormat, string> = { physical: "already owned on paper", audio: "already own the audiobook" };

/** The wanted copies' names (task 5.54, D-249): *Add to*'s second row calls them *Want on paper* and *Want the audiobook*. */
export const WANT_NAMES: Record<OwnedFormat, string> = { physical: "Want on paper", audio: "Want the audiobook" };
/** What the toast says of a book that wants the format already, so the add wrote nothing (task 5.54). */
export const WANT_HAVE: Record<OwnedFormat, string> = { physical: "already wanted on paper", audio: "already want the audiobook" };

/** *Someday*, *On deck*, *Q3 2027*, *Cosmere*, *Physical copy*: the target's name on the screen. A new shelf not named yet is *a new shelf*. */
export const targetName = (t: Target) => (t.kind === "someday" ? "Someday" : t.kind === "on_deck" ? "On deck"
  : t.kind === "period" ? quarterName(t.period) : t.kind === "owned" ? OWNED_NAMES[t.format]
    : t.kind === "want" ? WANT_NAMES[t.format] : t.kind === "release" ? COMING_OUT : t.kind === "new_shelf" ? shelfLabel(t.name) || "a new shelf" : t.name);

/** *Add to Someday*, *Add to On deck*, *Add to Cosmere*: what every result's primary button says. */
export const addTo = (t: Target) => `Add to ${targetName(t)}`;

/** Where a planned book was before the add moved it (D-300), for the toast: *2028*, *On deck and Q1 2027*. */
export const movedFrom = ({ prior }: Moved) =>
  prior.map((p) => (p.period === "on_deck" ? "On deck" : quarterName(p.period))).join(" and ");

/**
 * What a request sends for the screen's target; *Coming out* carries its release date and where it came from (task
 * 5.57), typed unless told otherwise, or null for *no date yet*.
 */
export const destinationOf = (t: Target, date: string | null = null, source: ReleaseSource = "hand"): Destination =>
  (t.kind === "shelf" ? { kind: "shelf", shelfId: t.shelfId }
    : t.kind === "period" ? { kind: "period", period: t.period }
      : t.kind === "owned" ? { kind: "owned", format: t.format }
        : t.kind === "want" ? { kind: "want", format: t.format }
          : t.kind === "release" ? { kind: "release", ...(date === null ? { date } : { date, source }) }
          : t.kind === "new_shelf" ? { kind: "new_shelf", name: t.name } : { kind: t.kind });

/**
 * An add's undo, from the screen (task 1.4c, AC-5): rejects when it couldn't,
 * and then nothing changed. `note` reopens the inbox note the add resolved (task 1.4b).
 * An add that made its shelf (task 5.1) says so, and its undo removes the shelf too.
 */
export async function undoAdd(entry: AddedEntry, note?: { id: number; bookId: string }) {
  const { destination, created, added, statused, promoted, unparked, moved, newShelf, got, dates, restored } = entry;
  const res = await send("/api/books", "DELETE", {
    destination, created, added, statused, ...(promoted?.length ? { promoted } : {}),
    // A Parked book the add unparked goes back to Parked, on its day (task 5.15).
    ...(unparked?.length ? { unparked } : {}), ...(newShelf && { newShelf: true }),
    // A planned book the add moved goes back to every period it left (D-300).
    ...(moved?.length ? { moved } : {}),
    // A wanted copy the add made the one you own (task 5.54): its undo makes it wanted again.
    ...(got?.length ? { got } : {}),
    // Several books to Coming out, each on its own day (task 5.55): the undo checks each against its own.
    ...(dates?.length ? { dates } : {}),
    // A book the add brought back from *Remove* gets its old release again (task 5.7c).
    ...(restored?.length ? { restored } : {}),
    ...(note && { note }),
  });
  if (!res.ok) throw refusedUndo(res);
}

/**
 * A series' name as an add compares it (task 5.19): cleaned as the write cleans it, case aside. Two series are one
 * name when these are equal; punctuation counts, so *Foo* and *Foo.* are two.
 */
export const seriesNameKey = (name: string) => normalizeLine(name).toLowerCase();

/**
 * A series page's gap row *Add* (task 5.9b, TASK-142): Add books on *By hand*, *Series* and *#* filled. The link
 * names the series and carries its id (task 5.19), which says which one when two have that name. A link with no id,
 * or one no series has, goes by the name (`createBooks` in `src/db/book-add-writes.ts`), so a shared link needs no lookup,
 * and a name the Ledger doesn't hold is made by the add, as typing it is.
 */
export const handHref = (series: { id: string; name: string }, n: number) =>
  `/books/add?series=${encodeURIComponent(series.name)}&n=${n}&id=${encodeURIComponent(series.id)}`;

/** What By hand starts with: the series' name, the position as the *#* field holds it (`""` for none), and the series' id when the link has one. */
export type HandStart = { series: string; position: string; seriesId?: string };

/**
 * `handHref`'s reader, for the page's `series`, `n` and `id` search params, which are the URL's and so untrusted:
 * null when there is no series to start with (one name, 1 to MAX_FIELD characters, spaces collapsed as By hand
 * cleans them), and then Add books opens as it always did. `n` fills *#* only as a plain number from 0 to
 * MAX_POSITION (the series page draws a `#0` and a `#2.5`); anything else leaves *#* empty. An `id` that can't be
 * one is left out; whether a series has it is the write's to say.
 */
export function handParam(series: string | string[] | undefined, n?: string | string[], id?: string | string[]): HandStart | null {
  // As By hand's own check cleans a series (`checkHand`): trimmed, spaces collapsed, no more rewriting than that.
  const name = typeof series === "string" ? series.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > MAX_FIELD) return null;
  const position = typeof n === "string" && /^\d+(\.\d+)?$/.test(n) && Number(n) <= MAX_POSITION ? n : "";
  const seriesId = typeof id === "string" ? id.trim() : "";
  return { series: name, position, ...(seriesId && seriesId.length <= MAX_ID && { seriesId }) };
}

/** Keys that would carry a year, a quarter or a month apart from the one period value: refused (task 2.3, D-38). */
export const SPLIT_PERIOD_KEYS = ["year", "quarter", "month"] as const;
/** True when an object carries a year, a quarter or a month as a value of its own. */
export const splitsPeriod = (o: Record<string, unknown>) => SPLIT_PERIOD_KEYS.some((k) => k in o);

/**
 * What a 400 says a destination may be; `owned` adds the paste's formats (task 5.17), `want` a copy you want
 * (task 5.54), `release` *Coming out* (task 5.7), `newShelf` a shelf the add makes (task 5.1).
 */
export const destinationShapes = ({ owned = false, want = false, release = false, newShelf = false } = {}) => {
  const shapes = ["{ kind: 'someday' }", "{ kind: 'on_deck' }", "{ kind: 'period', period: '2027-Q1' or '2027' }", "{ kind: 'shelf', shelfId }"];
  if (newShelf) shapes.push(`{ kind: 'new_shelf', name } (1 to ${MAX_FIELD} characters)`);
  if (owned) shapes.push("{ kind: 'owned', format: 'physical' or 'audio' }");
  if (want) shapes.push("{ kind: 'want', format: 'physical' or 'audio' }");
  if (release) shapes.push("{ kind: 'release', date: 'YYYY-MM-DD', source: 'hardcover' or 'hand' } (date: null, with no source, for no date yet)");
  return `destination is ${shapes.slice(0, -1).join(", ")} or ${shapes.at(-1)}`;
};

/**
 * A release day as a request says it (task 5.57, D-252): a real calendar day with where it came from, or null alone,
 * which is *No date yet* said out loud. Undefined for anything else: a day without its source, a source without a
 * day, and neither.
 */
export function parseReleaseDay(date: unknown, source: unknown): ReleaseDay | undefined {
  if (date === null) return source === undefined || source === null ? { date } : undefined;
  return isDay(date) && (source === "hardcover" || source === "hand") ? { date, source } : undefined;
}

/**
 * The destination a request names, or undefined when it names none properly. Missing means Someday.
 * A format you own (task 5.17) counts only where the caller says so: *Paste a list* and its undo. So does
 * a copy you want (task 5.54), which every add and its undo take. So does
 * *Coming out* (task 5.7): an add from Search or By hand and its undo, with `parseReleaseDay`'s day and source, or null.
 * A new shelf (task 5.1) counts only in an add (`POST /api/books`, `/api/books/bulk`), never an undo, and
 * only with a name of 1 to MAX_FIELD characters as a shelf stores it (`shelfLabel`, not `text`, which
 * would also rewrite dashes): the write throws on an empty one.
 */
export function parseDestination(
  raw: unknown, { owned = false, want = false, release = false, newShelf = false } = {},
): Destination | undefined {
  if (raw === undefined || raw === null) return { kind: "someday" };
  if (typeof raw !== "object") return undefined;
  const d = raw as Record<string, unknown>;
  if (release && d.kind === "release") {
    const day = parseReleaseDay(d.date, d.source);
    return day && { kind: "release", ...day };
  }
  if (owned && d.kind === "owned") {
    return d.format === "physical" || d.format === "audio" ? { kind: "owned", format: d.format } : undefined;
  }
  if (want && d.kind === "want") {
    return d.format === "physical" || d.format === "audio" ? { kind: "want", format: d.format } : undefined;
  }
  if (newShelf && d.kind === "new_shelf") {
    const name = typeof d.name === "string" ? shelfLabel(d.name) : "";
    return name && name.length <= MAX_FIELD ? { kind: "new_shelf", name } : undefined;
  }
  if (d.kind === "someday") return { kind: "someday" };
  if (d.kind === "on_deck") return { kind: "on_deck" };
  // A year or a quarter (task 2.3): one `period` value, and nothing beside it that splits it.
  if (d.kind === "period") {
    return isYearOrQuarter(d.period) && !splitsPeriod(d)
      ? { kind: "period", period: d.period } : undefined;
  }
  if (d.kind === "shelf" && typeof d.shelfId === "string" && d.shelfId && d.shelfId.length <= MAX_ID) {
    return { kind: "shelf", shelfId: d.shelfId };
  }
  return undefined;
}

/** A trimmed, normalised string of 1 to MAX_FIELD characters, or undefined. */
export function text(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = normalizeLine(v);
  return s && s.length <= MAX_FIELD ? s : undefined;
}

/** A whole number from 1 to `max`, null when absent, or undefined when it is something else. */
export function count(v: unknown, max: number): number | null | undefined {
  if (v === undefined || v === null) return null;
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= max ? v : undefined;
}
