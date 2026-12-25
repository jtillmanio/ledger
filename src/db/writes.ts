import { and, between, desc, eq, gt, gte, inArray, isNotNull, isNull, like, ne, not, notInArray, or, sql } from "drizzle-orm";
import {
  db, authors, books, bookSeries, bookSourceNames, bookStatus, calibreDecisions, inbox, issueProgress, issues, listenQueue, readEvents, readingPlan,
  readingSettings, runIssues,
  bookCopies, hardcoverCache, planAcceptance, planRecipe, quarterKeep, quarterPlanned, releases, runQueue, runs, shelfBooks, seriesFollows, seriesReviewed, authorFollows, universeFollows, shelfFollows, subseriesFollows,
  shelves, sql as pg, volumeRules,
} from "./index";
import { DEFAULT_WORDS_PER_PAGE, seriesNameKey } from "@/lib/book-add";
import { bookKey } from "@/lib/book-parse";
import { normalizeLine } from "@/lib/bulk-parse";
import { START_AFTER_FINISH, startAfterFinish, today, type Finish } from "@/lib/finish-date";
import { type Precision, quarterName } from "@/lib/format";
import type { Kind } from "@/lib/inbox";
import { bookId, issueSlug, slug } from "@/lib/issue-slug";
import { evenOut, firstQuarterOf } from "@/lib/plan-rail";
import { closedReason, DEFAULT_PLAN_OPENS_WEEKS, isQuarterOpen, quarterAfter, quarterOf, quarterOpensOn } from "@/lib/plan-open";
import { endedQuarter } from "@/lib/quarter-close";
import { sameRecipe, type RecipeSlot } from "@/lib/plan-recipe";
import type { ParkedCadence } from "@/lib/parked";
import { DEFAULT_SETTINGS, periodCapacity, type PlanView, type SavedSettings, type SettingsPatch } from "@/lib/settings";

/** Every `book_status.status` value. `unlisted` is the level below Someday (task 1.21, D-86): a
 * book you have but haven't put on your list. `listening` is Reading by ear (task 1.23, D-85).
 * `parked` is put away on purpose (task 5.15, D-105): not now, but not gone. */
export const BOOK_STATUSES = ["to_read", "reading", "listening", "read", "dnf", "unlisted", "parked"] as const;
/** What the status control may set: never `unlisted`, which an undo puts back (D-86) and the parked review's
 * *Unlisted* writes from Parked alone (`UNLISTS_FROM`, task 5.15). */
export const SETTABLE_STATUSES = ["to_read", "reading", "listening", "read", "dnf", "parked"] as const;
/** The statuses a book may be parked from (task 5.15): on your list, not finished or given up. */
export const PARKS_FROM: readonly string[] = ["to_read", "reading", "listening"];
/** The one status a book may be set Unlisted from (task 5.15, D-105): the review lets a Parked book go. */
export const UNLISTS_FROM: readonly string[] = ["parked"];
/** A read in progress (task 1.23): one state at a time, by eye or by ear. Each
 * carries the start (1.17), and switching between them keeps it. */
export const IN_PROGRESS: readonly string[] = ["reading", "listening"];

export type BookStatusInput = {
  bookId: string;
  status: string;
  /** When it was finished: required for `read`, ignored otherwise. */
  finish?: Finish;
  /** When the read began (task 1.17): only with `reading`, `listening` or `read`;
   * undefined = leave it, or stamp today on entering Reading or Listening. */
  start?: Finish;
  /** undefined = leave as is; null = clear it. */
  rating?: number | null;
  /** Which of your audiobook copies a finish from Listening was (task 5.53); null or undefined = not said. */
  copyId?: number | null;
};

/** A status write refused by what is stored (task 1.17): thrown inside the
 * write, so the transaction rolls back and nothing is written. The route
 * answers 400 with the message. */
export class RefusedStatus extends Error {}

/** A start after its finish (task 1.17). */
export class StartAfterFinish extends RefusedStatus {
  constructor() {
    super(START_AFTER_FINISH);
  }
}

/** A book's status row as a status write found it; the read it logged or
 * re-dated. Enough for the undo to put exactly that back (task 1.2). */
export type BookStatusChange = {
  bookId: string;
  /** The status this write set. */
  status: string;
  /** The row before, or null when the book had none. The start is the read in
   * progress's (task 1.17). */
  prior: {
    status: string; finishedOn: string | null; precision: Precision;
    startedOn: string | null; startPrecision: Precision;
    /** The day it was parked (task 5.15), set exactly when `status` is `parked`; missing from a change sent before 5.15. */
    parkedOn?: string | null;
    /** Where you were in the book (task 1.9b), a whole percent or null. A finish clears it and its undo puts this
     * back; no other status write touches it. Missing from a change sent before 1.9b. */
    positionPercent?: number | null;
  } | null;
  /** The read_events row this write appended. */
  appended: number | null;
  /** How the appended read was read (task 1.23): `audio` when it was finished from Listening. */
  format?: "text" | "audio" | null;
  /** The read_events row this write re-dated, with the dates it had. */
  edited: {
    id: number; finishedOn: string | null; precision: Precision;
    startedOn: string | null; startPrecision: Precision;
  } | null;
  /** The read_events row this write logged for a read the status held alone. */
  backfilled: number | null;
  /** The re-dated read's old year's ranking, when the re-date took a ranked read out of it (task 3.4c);
   * null otherwise, missing from a change answered before 3.4c. The undo puts those ranks back. */
  unranked?: RankExit | null;
  /** What a finish from Reading or Listening followed for you (task 2.2h, D-117), each with the
   * state it had: `null` for no row. The undo puts each back. Missing from a change sent
   * before 2.2h, which followed nothing. */
  follows?: FinishFollow[];
  /** The listen-queue position this write took the book off (task 5.14): entering Listening,
   * Read or DNF unqueues it. Null when it wasn't queued; missing from a change sent before 5.14. */
  unqueued?: number | null;
  /** The plan rows a park took the book out of (task 5.15), each with its place, which the undo
   * puts back; empty for any other write, missing from a change sent before 5.15. */
  unplanned?: PlanPrior[];
  /** The next book of the series a finish from Reading or Listening put On deck (task 5.36, D-218), null when it
   * placed none; missing from a change sent before 5.36, or from a write that isn't the app's (the Calibre sync's). */
  decked?: Decked | null;
};

/** The status a book a finish put On deck had (task 5.36): To read at Someday, Unlisted, or no row (`null`). */
export type DeckedPrior = "to_read" | "unlisted" | null;
/** A book a finish put On deck (task 5.36), at `ordinal`, and the status it had; the take-back's answer says the
 * same of where it was taken from, and the row's date added (`addedAt`, task 5.38c) when it had one, which the
 * take-back's undo puts back. */
export type Decked = { bookId: string; ordinal: number; prior: DeckedPrior; addedAt?: string };
/** The placed book as the finish's response names it, for the toast's chip (TASK-216). */
export type OnDeck = { id: string; title: string };

/** A `Decked` as a route was sent it: a book id, a positive ordinal, one of the three priors. */
export function isDecked(u: unknown): u is Decked {
  if (typeof u !== "object" || u === null) return false;
  const { bookId, ordinal, prior, addedAt } = u as Record<string, unknown>;
  return typeof bookId === "string" && bookId.length > 0 && bookId.length <= 200
    && Number.isInteger(ordinal) && (ordinal as number) >= 1 && (ordinal as number) <= 2147483647
    && (prior === null || prior === "to_read" || prior === "unlisted")
    && (addedAt === undefined || isStamp(addedAt));
}

/**
 * A plan row's date added as an undo token carries it (task 5.38c, TASK-225): an ISO 8601 time with its zone, as
 * `toISOString` writes one. Missing from a token answered before 5.38c, or for a row that had none (a loaded one).
 */
export function isStamp(v: unknown): v is string {
  return typeof v === "string" && v.length <= 40
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
}

/** A plan row's `added_at` for its undo token: the ISO time, or nothing when the row has none (task 5.38c). */
const stampOf = (addedAt: Date | null) => (addedAt ? { addedAt: addedAt.toISOString() } : {});

/** One follow a finish set to `reading`, and what it was before (task 2.2h). */
export type FinishFollow = { kind: AutoKind; id: string; prior: "tracking" | null };

/** Serialises writes to one book's status and reading log, and checks the book
 * is live: a status for a removed book is refused, not written. */
async function lockBook(tx: Tx, bookId: string) {
  const [live] = await tx.select({ id: books.id }).from(books)
    .where(and(eq(books.id, bookId), isNull(books.deletedAt))).for("no key update");
  return Boolean(live);
}

/**
 * Refuses a copy a read can't name (task 5.53, D-249): only a listen says one, null being *Not sure*, and only
 * an audiobook copy you own of that book will do.
 * Called under the book's lock, which every write that removes a copy takes, so the copy is still there at the write.
 */
async function checkListenCopy(tx: Tx, bookId: string, format: string | null, copyId: number | null) {
  if (format !== "audio") throw new RefusedStatus("only a listen says which copy it was");
  if (copyId !== null && !(await ownsAudiobook(tx, bookId, copyId))) throw new RefusedStatus("that isn't an audiobook copy you own of this book");
}

async function ownsAudiobook(tx: Tx, bookId: string, copyId: number): Promise<boolean> {
  const [copy] = await tx.select({ id: bookCopies.id }).from(bookCopies).where(and(
    eq(bookCopies.id, copyId), eq(bookCopies.bookId, bookId), eq(bookCopies.format, "audio"), eq(bookCopies.state, "own")));
  return Boolean(copy);
}

/**
 * A book's latest read: the latest finish, an undated read last, two on one day
 * the later logged (task 1.17c; owner at TASK-151's plan gate). Not the highest
 * id: a past read logged today (`logPastRead`) is the newest row but may be the
 * oldest read. Every reader of the latest read sorts the same way (the lateral
 * joins in `queries.ts`, `bookReads`, the Calibre sync).
 */
async function latestRead(tx: Tx, userId: string, bookId: string) {
  const [row] = await tx
    .select({
      id: readEvents.id, finishedOn: readEvents.finishedOn, precision: readEvents.finishedOnPrecision,
      startedOn: readEvents.startedOn, startPrecision: readEvents.startedOnPrecision,
    })
    .from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId)))
    .orderBy(sql`${readEvents.finishedOn} DESC NULLS LAST`, desc(readEvents.id)).limit(1);
  return row ? { ...row, precision: row.precision as Precision, startPrecision: row.startPrecision as Precision } : null;
}

/** No start: NULL and `none` (data model 2.17). */
const NO_START = { startedOn: null, startedOnPrecision: "none" } as const;
const asStart = (f: Finish) => ({ startedOn: f.on, startedOnPrecision: f.precision });
/** A read's finish, as `book_status` holds it in step (task 1.17b). */
const asFinish = (d: { finishedOn: string | null; precision: Precision }) =>
  ({ finishedOn: d.finishedOn, finishedOnPrecision: d.precision });

/** The id of a book's newest `read_events` row, the last logged, whatever its finish; null with none. */
async function newestRead(tx: Tx, userId: string, bookId: string): Promise<number | null> {
  const [row] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId)))
    .orderBy(desc(readEvents.id)).limit(1);
  return row?.id ?? null;
}

/** Does another of the book's reads sort after `read` (its id, with this finish) in `latestRead`'s order:
 * a later finish, a dated read after an undated one, or the same finish logged later? */
async function readSortsAfter(tx: Tx, userId: string, bookId: string, read: { id: number; finishedOn: string | null }) {
  const after = read.finishedOn === null
    ? or(isNotNull(readEvents.finishedOn), gt(readEvents.id, read.id))
    : or(sql`${readEvents.finishedOn} > ${read.finishedOn}::date`,
      and(sql`${readEvents.finishedOn} = ${read.finishedOn}::date`, gt(readEvents.id, read.id)));
  const [later] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId), ne(readEvents.id, read.id), after))
    .limit(1);
  return Boolean(later);
}

/** The read a new read finishing `on` would sort just after in `latestRead`'s order: the latest of the book's
 * reads finished on or before it (an undated read sorts first, and a new read after any on its day), or null
 * when it would be the earliest. A new read's `reread_of` (task 1.17c; owner at TASK-151's plan gate). */
async function readBefore(tx: Tx, userId: string, bookId: string, on: string | null): Promise<number | null> {
  const before = on === null
    ? isNull(readEvents.finishedOn)
    : or(isNull(readEvents.finishedOn), sql`${readEvents.finishedOn} <= ${on}::date`);
  const [row] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId), before))
    .orderBy(sql`${readEvents.finishedOn} DESC NULLS LAST`, desc(readEvents.id)).limit(1);
  return row?.id ?? null;
}

/** Put the latest read's finish on `book_status` (task 1.17b, D-133; task 1.17c), so the two never
 * disagree whichever read a write moved, added or took away. A book with no read keeps its own. */
async function keepFinishInStep(tx: Tx, userId: string, bookId: string) {
  const last = await latestRead(tx, userId, bookId);
  if (last) {
    await tx.update(bookStatus).set(asFinish(last))
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
  }
}

/**
 * Set a book's status (task 1.5, R1-03). `read_events` is the log and
 * `book_status` the current-status projection over it, both written here in
 * one transaction:
 *
 * - Entering `read` from any other status appends a read, its `reread_of` the
 *   book's previous one, so reading a book again (Reading, then Read) adds to
 *   its history and never overwrites it (product #22). Finished from
 *   `listening` it is a listen, `format = 'audio'` (task 1.23, D-85); from any
 *   other status `text`. A re-date keeps the read's format.
 * - `read` on a book already read re-dates its latest read: a correction, not
 *   another read. One read before the log existed gets its first row instead.
 * - `book_status.finished_on` follows the read; the year is derived from it (D-21).
 * - A re-date that moves a ranked read to another year, or to no date, takes it
 *   out of its old year's ranking in this transaction (task 3.4c, `leaveYear`):
 *   that year closes up, the read waits unranked, and `unranked` holds the old
 *   ranks for the undo. A re-date within the year keeps the rank. `read` takes
 *   the ranking lock before the book's, as every rank write does.
 * - Leaving `read` keeps the finish date, and any field the input leaves out is
 *   kept: a bare status change never wipes a rating or a finish (R0-C1). A read
 *   the status held with no log row is logged first, so it keeps its year (D-65).
 *
 * The start (task 1.17, data model 2.18) belongs to the read in progress:
 *
 * - Entering `reading` or `listening` stamps today, Eastern and `exact`, unless
 *   `book_status` already holds a start (To read or DNF, then Reading again,
 *   keeps it; so does switching between Reading and Listening, task 1.23).
 * - Finishing moves it onto the read it appends and clears it here, so the next
 *   Reading starts a fresh read and the first read's row keeps its own.
 * - A `start` sent with `reading` or `listening` sets the start in progress; with `read` it is
 *   the start of the read this write appends or re-dates. *Started* on a Read
 *   book edits the latest read's and may leave the finish out, which keeps it
 *   exactly as stored (a guessed month stays a guess).
 * - `copyId` (task 5.53, D-249) is which of your audiobook copies a finish from
 *   Listening was, written on the read it appends, so its undo takes it back with
 *   the read. With any other write, or a copy that isn't an audiobook you own of
 *   this book, it throws `RefusedStatus` and nothing is written.
 * - A start after its finish throws `StartAfterFinish`, and `read` with no
 *   finish to keep throws `RefusedStatus`: nothing is written.
 *
 * A finish from Reading or Listening also follows the narrowest of the book's
 * subseries, series and universe that has a book left (task 2.2h, D-117; task
 * 5.41, D-224; `followFinish`), in this transaction, so a follow that can't be
 * written leaves the book as it was.
 *
 * Entering Listening, Read or DNF takes the book off the listen queue (task
 * 5.14) in this transaction, the books after it closing the gap; `unqueued` is
 * the position it had, and the undo puts it back there.
 *
 * A read this write appends finishes the book's planned reread (task 5.26): its
 * reread plan row goes, the quarter closing up, behind the plan lock, and
 * `unplanned` holds its place for the undo. A re-date leaves it. *Read again*
 * (Read to Reading or Listening) takes a reread On deck out of it, On deck
 * closing up, `unplanned` holding its place (task 5.39, D-218); a reread planned
 * in a year or a quarter keeps its row. Any other move off Read (To read or DNF; Park
 * and *Unlisted* refuse a Read book) takes the reread out wherever it is planned (task
 * 5.32), the same way: it would show as a plain To read book, or hide and hold a place.
 *
 * Parking (task 5.15, D-105) is only for a book To read, Reading or Listening
 * (`PARKS_FROM`); any other, a book with no status row included, throws
 * `RefusedStatus` and nothing is written. It stamps `parked_on` with today,
 * Eastern, and takes the book out of every plan row it has behind the plan lock,
 * each quarter closing up (`unplanned` holds each row's place for the undo), and
 * off the listen queue. The start stays on `book_status`, so a book parked mid-read
 * says so (`isParkedMidRead`) and picks up its read where it left it. Every other
 * status clears `parked_on`. `unlisted` is the review's *Unlisted* (`UNLISTS_FROM`): a
 * Parked book only, any other throws `RefusedStatus`; its undo puts back `parked` and
 * the day.
 *
 * A finish in the app from Reading or Listening also puts the next book of the
 * series it follows On deck (task 5.36, D-218; `deckNext`), in this transaction:
 * `decked` holds it for the undo and `onDeck` names it. That is this function's
 * alone (`saveBookStatusIn`'s `deck`), so the Calibre sync's first read places nothing.
 *
 * Answers null for a book that is missing or removed; otherwise the change, the
 * start this write left on the read in progress or the read (`start`), and the
 * book's note, which no status write changes (`note`; task 5.5's closing card
 * opens on it).
 */
export async function saveBookStatus(
  userId: string, input: BookStatusInput, now = new Date(),
): Promise<SavedStatus | null> {
  // `read` may re-date a ranked read out of its year (task 3.4c): the ranking lock comes first.
  return inTx(userId, input.status === "read", (tx) => saveBookStatusIn(tx, userId, input, now, true));
}

export type SavedStatus = BookStatusChange & {
  follows: FinishFollow[]; start: Finish; note: string | null;
  /** The book `decked` put On deck, with its title (task 5.36): null when none. */
  onDeck: OnDeck | null;
};

/**
 * `saveBookStatus` inside a caller's transaction (task 4.4c: the Calibre sync's first read comes in
 * through the same write the app makes). The caller holds the ranking lock first when `status` is
 * `read` (`rankingLock`), as `saveBookStatus` does. `deck` (task 5.36) is the app's: only a finish in the
 * app puts the next book On deck, never the sync's.
 */
export async function saveBookStatusIn(
  tx: Tx, userId: string, input: BookStatusInput, now = new Date(), deck = false,
): Promise<SavedStatus | null> {
  const { bookId, status, finish, start, rating, copyId = null } = input;
  if (status === "read" && !finish && !start) throw new Error("saveBookStatus: read needs a finish date");
  if (start && !IN_PROGRESS.includes(status) && status !== "read") {
    throw new Error("saveBookStatus: a start goes with reading, listening or read");
  }

  if (!(await lockBook(tx, bookId))) return null;
  const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
  const [before] = await tx
    .select({
      status: bookStatus.status, finishedOn: bookStatus.finishedOn, precision: bookStatus.finishedOnPrecision,
      startedOn: bookStatus.startedOn, startPrecision: bookStatus.startedOnPrecision, notes: bookStatus.notes,
      parkedOn: bookStatus.parkedOn, positionPercent: bookStatus.positionPercent,
    })
    // FOR UPDATE, after the book's lock (task 5.15): an add that moves the book (`promote`) takes the status row
    // without the book's lock, so this waits for it and reads what it left. A stale `parked` would let *Unlisted*
    // pass over a book the add has just planned.
    .from(bookStatus).where(mine).for("update");
  // Parked is put away from your list (task 5.15): never a book finished, given up, Unlisted or with no status.
  if (status === "parked" && !(before && PARKS_FROM.includes(before.status))) {
    throw new RefusedStatus("only a book to read, reading or listening can be parked");
  }
  // The review lets a Parked book go (task 5.15): Unlisted is written from Parked and nowhere else.
  if (status === "unlisted" && !(before && UNLISTS_FROM.includes(before.status))) {
    throw new RefusedStatus("only a parked book can be set to unlisted");
  }
  // The start of the read in progress, if one is held.
  const held: Finish | null = before && before.startPrecision !== "none"
    ? { on: before.startedOn, precision: before.startPrecision as Precision } : null;
  let kept: Finish = { on: null, precision: "none" };
  let finished: Finish | null = null;

  let appended: number | null = null;
  let format: BookStatusChange["format"] = null;
  let edited: BookStatusChange["edited"] = null;
  let backfilled: number | null = null;
  let unranked: RankExit | null = null;
  // A read loaded before the log existed (the workbook's) lives only in the
  // status, and book_reads counts it only while the status is `read`. Leaving
  // `read` would unread it, so it goes into the log first, with its own date.
  if (before?.status === "read" && status !== "read" && !(await latestRead(tx, userId, bookId))) {
    const [row] = await tx.insert(readEvents)
      .values({ userId, bookId, finishedOn: before.finishedOn, finishedOnPrecision: before.precision })
      .returning({ id: readEvents.id });
    backfilled = row.id;
  }
  if (status === "read") {
    const latest = await latestRead(tx, userId, bookId);
    if (before?.status === "read" && latest) {
      // A correction of the latest read: its start and finish stay unless sent.
      finished = finish ?? { on: latest.finishedOn, precision: latest.precision };
      kept = start ?? { on: latest.startedOn, precision: latest.startPrecision };
      if (startAfterFinish(kept, finished)) throw new StartAfterFinish();
      const was = await rankedRead(tx, userId, latest.id);
      await tx.update(readEvents)
        .set({ finishedOn: finished.on, finishedOnPrecision: finished.precision, ...asStart(kept) })
        .where(eq(readEvents.id, latest.id));
      edited = latest;
      // Out of its year, a ranked read leaves that year's ranking (task 3.4c).
      unranked = was && (await leaveYear(tx, userId, was));
    } else {
      // *Started* alone on a read the status holds with no log row (the
      // workbook's) logs that read with its own finish, as leaving `read` does.
      const own = before?.status === "read"
        ? { on: before.finishedOn, precision: before.precision as Precision } : null;
      finished = finish ?? own;
      if (!finished) throw new RefusedStatus("finish is needed to mark a book read");
      const dated = { finishedOn: finished.on, finishedOnPrecision: finished.precision };
      // A new read carries the start in progress, which leaves book_status.
      kept = start ?? held ?? kept;
      if (startAfterFinish(kept, finished)) throw new StartAfterFinish();
      // Finished from Listening, it was a listen (task 1.23, D-85): the state
      // the book was in when you finished it says how it was read.
      format = before?.status === "listening" ? "audio" : "text";
      if (copyId !== null) await checkListenCopy(tx, bookId, format, copyId);
      const [row] = await tx.insert(readEvents)
        // Its previous read is the one finished just before it, as a past read's is (task 1.17c).
        .values({ userId, bookId, ...dated, ...asStart(kept), format, copyId, rereadOf: await readBefore(tx, userId, bookId, finished.on) })
        .returning({ id: readEvents.id });
      appended = row.id;
    }
  }
  // A copy goes with the read a finish appends (task 5.53): a correction or any other status names none.
  if (copyId !== null && appended === null) throw new RefusedStatus("only a listen says which copy it was");
  const inProgress = IN_PROGRESS.includes(status);
  if (inProgress) {
    // Entering Reading or Listening begins a read unless one is in progress;
    // staying, or switching between the two, keeps it (task 1.23).
    const stamp: Finish = before && IN_PROGRESS.includes(before.status) ? kept : { on: today(now), precision: "exact" };
    kept = start ?? held ?? stamp;
  }

  const set = {
    status,
    ...(finished && { finishedOn: finished.on, finishedOnPrecision: finished.precision }),
    ...(status === "read" && NO_START),
    // The position goes with the start (task 1.9b): a finish ends the read it measured, so a reread starts with none.
    ...(status === "read" && { positionPercent: null }),
    ...(inProgress && asStart(kept)),
    ...(rating !== undefined && { rating }),
    // Set exactly while Parked (task 5.15, its CHECK): stamped on entering it, cleared on leaving it.
    parkedOn: status === "parked" ? today(now) : null,
  };
  await tx.insert(bookStatus).values({ userId, bookId, ...set })
    .onConflictDoUpdate({ target: [bookStatus.userId, bookStatus.bookId], set });
  // The finish is the latest read's (task 1.17c): a correction that moves the latest read before
  // another makes that one the latest, and book_status follows it.
  if (finished) await keepFinishInStep(tx, userId, bookId);
  // A finish in the app follows what the book belongs to (task 2.2h, D-117): only a
  // read appended from Reading or Listening, never a past read logged from To read.
  const finishedReading = appended !== null && before !== undefined && IN_PROGRESS.includes(before.status);
  // It also puts the series' next book On deck (task 5.36), here, before this write takes the plan lock or the
  // listen queue's: the next book's lock and status row come first, as a park takes them.
  const placed = deck && finishedReading ? await deckNext(tx, userId, bookId) : null;
  // Parking takes the book out of its plan (task 5.15): every row, each quarter closing up, kept for the undo.
  let unplanned: PlanPrior[] = [];
  if (status === "parked") {
    unplanned = await inPlan(userId, tx, async () => {
      const rows = await tx.select(PRIOR_FIELDS)
        .from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId))).orderBy(readingPlan.period);
      await moveToSomeday(userId, bookId, tx);
      return rows.map(asPrior);
    });
  }
  // The read that finishes a planned reread takes it out of the plan (task 5.26), its quarter closing up, kept
  // for the undo. A read appended, never a re-date, and never the workbook's read logged by *Started* on a book
  // already Read: the reread is the read this write finished.
  if (appended !== null && before?.status !== "read") {
    unplanned = await inPlan(userId, tx, async () => {
      const rows = await tx.select(PRIOR_FIELDS)
        .from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), eq(readingPlan.reread, true)));
      for (const r of rows) await takeOutOfPlan(userId, bookId, r.period, tx);
      return rows.map(asPrior);
    });
  }
  // *Read again* takes a reread On deck out of it (task 5.39, D-218): On deck is a queue, and a book in hand has
  // left it, so the books after it close up; kept for the undo. A reread planned in a year or a quarter keeps its
  // row when started (5.26): that is where the read is planned to happen. Any other move off Read (To read, DNF)
  // calls the reread off, so its row goes from whichever period holds it (task 5.32): one row at most (D-206).
  if (before?.status === "read" && status !== "read") {
    unplanned = await inPlan(userId, tx, async () => {
      const [r] = await tx.select(PRIOR_FIELDS).from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), eq(readingPlan.reread, true),
          inProgress ? eq(readingPlan.period, "on_deck") : undefined));
      if (!r) return [];
      await takeOutOfPlan(userId, bookId, r.period, tx);
      return [asPrior(r)];
    });
  }
  const follows = finishedReading ? await followFinish(tx, userId, bookId) : [];
  // Entering Listening, Read or DNF takes the book off the listen queue (task 5.14); staying
  // (a Read book re-dated) leaves it, so a book queued for a re-listen keeps its place.
  let unqueued: number | null = null;
  if (LEAVES_LISTEN_QUEUE.includes(status) && before?.status !== status) {
    await lockListen(tx);
    unqueued = await unqueueListen(tx, bookId);
  }
  return {
    bookId, status,
    prior: before ? {
      status: before.status, finishedOn: before.finishedOn, precision: before.precision as Precision,
      startedOn: before.startedOn, startPrecision: before.startPrecision as Precision, parkedOn: before.parkedOn,
      positionPercent: before.positionPercent,
    } : null,
    appended, format, edited, backfilled, unranked, follows, unqueued, unplanned,
    decked: placed?.decked ?? null, onDeck: placed?.onDeck ?? null,
    start: status === "read" || inProgress ? kept : held ?? kept,
    // A status write leaves the note alone: the closing card opens on it (task 5.5).
    note: before?.notes ?? null,
  };
}

/**
 * Undo one status write: put back exactly what `saveBookStatus` changed. The
 * read it appended or backfilled is deleted, the read it re-dated gets its dates back, and the
 * status row returns to its prior status, finish and start (a rating is never touched).
 * Each follow the finish set to `reading` goes back to what it was, row or no row
 * (task 2.2h), unless it has been changed since: then it stays as it was set.
 * A book that had no row loses the one the write made, unless something has
 * been added to it since, when it goes back to a bare `to_read`.
 *
 * Refuses, changing nothing, when anything moved on in between: the book's
 * status is no longer the one this write set, a read has been added since (the
 * read it logged is no longer the book's newest row, or the read it re-dated would
 * not be the latest again with its old dates back; task 1.17c), the read it would delete has been
 * ranked since (task 3.4b: its year would keep a gap), or it would put an Unlisted book
 * back under a plan row it has gained since (task 1.21), or take the status
 * row of a book that had none, and has been planned since, out from under its
 * plan row (task 2.3), or put a park's plan rows back in a period the book is in
 * again since, or put a book back to Parked under a plan row or a listen-queue row it has gained since
 * (tasks 5.15, 5.18). A re-date's undo (task 3.4c) also refuses once the old year's
 * ranking has moved since the re-date took the read out of it (`asLeft`), or when
 * the read has been ranked since and its old date would carry that rank into
 * another year; otherwise the old year's ranks come back with the date.
 *
 * A park's undo (task 5.15) clears `parked_on` with the status, puts each plan
 * row back at its place (`restoreToPlan`, so the quarter reads exactly as
 * before) and the book back on the listen queue; the undo of leaving Parked
 * puts its `parked_on` back.
 *
 * `note` (task 5.5): the reason the closing card wrote after a DNF, as
 * `saveBookNote` answered it. Its earlier note comes back in this transaction,
 * before the status, so the two are undone together or not at all; a note
 * changed since refuses the whole undo. It must be the same book's.
 *
 * A finish's `decked` (task 5.36): the book it put On deck comes off (On deck
 * closes up) and gets back the status it had. Refuses, changing nothing, once that
 * book has moved since (`stillDecked`: started, parked, read, off On deck or planned
 * somewhere too), as 5.18's undos refuse rather than take back a later action.
 */
export async function undoBookStatus(userId: string, change: BookStatusChange, note?: NoteChange): Promise<boolean> {
  const {
    bookId, status, prior, appended, edited, backfilled, unranked = null, follows = [], unqueued = null, unplanned = [],
    decked = null,
  } = change;
  if (decked && decked.bookId === bookId) throw new Error("undoBookStatus: a finish never puts its own book On deck");
  if (note && note.bookId !== bookId) throw new Error("undoBookStatus: the note is another book's");
  // A re-date's undo may move ranks back (task 3.4c): the ranking lock comes first.
  return inTx(userId, edited !== null, async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const [now] = await tx.select({ status: bookStatus.status, notes: bookStatus.notes }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
    if (now?.status !== status) return false;
    if (note && now.notes !== note.note) return false;
    // The book the finish put On deck is still just where it left it (task 5.36). Its lock, its status row and the
    // plan lock are taken here, after this book's, in the order the finish took them.
    if (decked && (await stillDecked(tx, userId, decked.bookId)) === null) return false;
    // Back to Unlisted or Parked, or to no row at all, under a plan row would leave a planned book off your
    // list (tasks 1.21, 2.3, 5.15): a Parked book is in no plan.
    if (prior === null || prior.status === "unlisted" || prior.status === "parked") {
      const [planned] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId))).limit(1);
      if (planned) return false;
    }
    // Nor back to Parked under a listen_queue row written since (task 5.18): a Parked book is on no queue. Read under
    // the queue's lock, taken after the book's as a status write takes them, so a *Queue to listen* that waits on it
    // sees the book Parked and refuses. No plan lock follows: only a park has `unplanned`, and a park is never from
    // Parked (`PARKS_FROM`), so a change claiming both is not one a status write answered and puts no plan row back.
    if (prior?.status === "parked") {
      if (unplanned.length > 0) return false;
      await lockListen(tx);
      if ((await listenPosition(tx, bookId)) !== null) return false;
    }
    // A park's plan rows go back only to periods the book isn't in again (task 5.15), and a reread's (finished, task
    // 5.26, or called off by a move off Read, task 5.32) only while the book has no planned reread again.
    // Read under the plan lock (after the book's, as a status write takes them), so no plan write slips in between
    // this check and the restore below.
    if (unplanned.length > 0) {
      const periods = inArray(readingPlan.period, unplanned.map((p) => p.period));
      const again = await inPlan(userId, tx, async () => (await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId),
          unplanned.some((p) => p.reread) ? or(periods, eq(readingPlan.reread, true)) : periods)).limit(1)).length > 0);
      if (again) return false;
    }
    // The log hasn't moved on since (task 1.17c: judged by what was added, since the latest read is the latest
    // finish, not the newest row). A read this write appended or backfilled is still the book's newest row; a
    // read it corrected is still there and would be the latest again with its old dates back.
    const logged = appended ?? backfilled;
    if (logged !== null && (await newestRead(tx, userId, bookId)) !== logged) return false;
    if (edited) {
      if (!(await readDates(tx, userId, bookId, edited.id))) return false;
      if (await readSortsAfter(tx, userId, bookId, edited)) return false;
    }
    // A read ranked since holds a place in its year (task 3.4b): deleting it would leave a gap.
    const made = [appended, backfilled].filter((id): id is number => id !== null);
    if (made.length > 0) {
      const ranked = await tx.select({ id: readEvents.id }).from(readEvents)
        .where(and(inArray(readEvents.id, made), isNotNull(readEvents.yearRank)));
      if (ranked.length > 0) return false;
    }
    // A re-date's old year puts its ranks back only as the re-date left them (task 3.4c).
    if (edited) {
      if (unranked && !(await asLeft(tx, userId, unranked))) return false;
      if (await rankedAcross(tx, userId, edited.id, edited.finishedOn)) return false;
    }

    // Nothing refuses past here, and returning false would still commit: the writes start now.
    // The reason's note first, so a book that had no row still loses it only with no note on it (below).
    if (note) {
      await tx.update(bookStatus).set({ notes: note.prior })
        .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
    }
    for (const id of [appended, backfilled]) {
      if (id !== null) await tx.delete(readEvents).where(eq(readEvents.id, id));
    }
    if (edited) {
      await tx.update(readEvents).set({
        finishedOn: edited.finishedOn, finishedOnPrecision: edited.precision,
        startedOn: edited.startedOn, startedOnPrecision: edited.startPrecision,
      }).where(eq(readEvents.id, edited.id));
      if (unranked) await setRanks(tx, userId, unranked.before);
    }
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    if (prior) {
      await tx.update(bookStatus)
        .set({
          status: prior.status, finishedOn: prior.finishedOn, finishedOnPrecision: prior.precision,
          startedOn: prior.startedOn, startedOnPrecision: prior.startPrecision, parkedOn: prior.parkedOn ?? null,
          // The position goes with the start (task 1.9b). Only a finish cleared it, and while the book stays Read
          // nothing can set one, so its undo puts it back. An undo that takes the start away (To read → Reading
          // undone) takes any position set since with it, or the next Reading would bring an old one back. Any
          // other write left both alone (Reading ↔ Listening, DNF, Park): a position set since stays.
          ...(status === "read" && prior.positionPercent !== undefined && { positionPercent: prior.positionPercent }),
          ...(status !== "read" && prior.startPrecision === "none" && { positionPercent: null }),
        })
        .where(mine);
    } else {
      const gone = await tx.delete(bookStatus)
        .where(and(mine, isNull(bookStatus.rating), isNull(bookStatus.notes)))
        .returning({ bookId: bookStatus.bookId });
      if (gone.length === 0) {
        await tx.update(bookStatus)
          .set({ status: "to_read", finishedOn: null, finishedOnPrecision: "none", ...NO_START, parkedOn: null, positionPercent: null })
          .where(mine);
      }
    }
    // The finish is the latest read's (task 1.17b, D-133), so the two never
    // disagree: a read this write didn't touch, re-dated since (`redateBookRead`),
    // keeps its new finish here too. A read it re-dated got its old dates back above.
    await keepFinishInStep(tx, userId, bookId);
    for (const f of follows) {
      const row = followRow(tx, userId, f.kind, f.id);
      const [current] = await row.get();
      if (current?.state !== "reading") continue;
      if (f.prior === null) await row.drop();
      else await row.put(f.prior);
    }
    // Off On deck, with the status it had (task 5.36).
    if (decked) await undeck(tx, userId, decked.bookId, decked.prior);
    // Back in the plan where it was (task 5.15; a finished reread's row, task 5.26): the books from its place on
    // move down one.
    if (unplanned.length > 0) {
      await inPlan(userId, tx, async () => {
        for (const p of unplanned) await restoreToPlan(userId, bookId, p.period, p.ordinal, tx, p.reread === true, p.addedAt ?? null);
      });
    }
    // Back on the listen queue where it was (task 5.14), moved there if it was queued again since.
    if (unqueued !== null) {
      await lockListen(tx);
      await restoreListenIn(tx, bookId, unqueued);
    }
    return true;
  });
}

/** A read's two dates as stored (task 1.17b). The read in progress has no finish: NULL and `none`. */
export type ReadDates = {
  startedOn: string | null; startPrecision: Precision;
  finishedOn: string | null; precision: Precision;
};

/** A re-date of one read, as `redateBookRead` made it: enough for its undo to put it back. */
export type BookRedate = {
  bookId: string;
  /** The `read_events` row re-dated, or null for the read in progress (its start on `book_status`). */
  readId: number | null;
  before: ReadDates;
  after: ReadDates;
  /** The read's old year's ranking, when the re-date took a ranked read out of it (task 3.4c); null
   * otherwise, missing from a re-date answered before 3.4c. The undo puts those ranks back. */
  unranked?: RankExit | null;
};

export type BookRedateInput = { bookId: string; readId: number | null; start?: Finish; finish?: Finish };

const readOf = (userId: string, bookId: string, readId: number) =>
  and(eq(readEvents.id, readId), eq(readEvents.userId, userId), eq(readEvents.bookId, bookId));

async function readDates(tx: Tx, userId: string, bookId: string, readId: number): Promise<ReadDates | null> {
  const [row] = await tx
    .select({
      startedOn: readEvents.startedOn, startPrecision: readEvents.startedOnPrecision,
      finishedOn: readEvents.finishedOn, precision: readEvents.finishedOnPrecision,
    })
    .from(readEvents).where(readOf(userId, bookId, readId));
  return row ? { ...row, startPrecision: row.startPrecision as Precision, precision: row.precision as Precision } : null;
}

const sameDates = (a: ReadDates, b: ReadDates) => a.startedOn === b.startedOn && a.startPrecision === b.startPrecision
  && a.finishedOn === b.finishedOn && a.precision === b.precision;

/**
 * Re-date one read of a book (task 1.17b, D-131): any read, not only the latest.
 * A date left out stays exactly as stored; the format and the status never change.
 *
 * - A `read_events` row (`readId`) gets its start, its finish or both. An earlier
 *   read changes its own row only. `book_status`'s finish is then the latest
 *   read's (the latest finish, `latestRead`, task 1.17c), so the two never
 *   disagree (D-133): re-dating the latest read moves it, and so does moving a
 *   read past the latest or the latest before another. `book_status`'s start is
 *   the read in progress's, never a finished read's, and stays as it is (data
 *   model 2.18; owner, 2026-11-09).
 * - The read in progress (`readId` null) gets a start on `book_status`, only
 *   while the book is Reading or Listening. This is the start picked right after
 *   a status change: the status change's own undo puts back the whole row it
 *   found, so one Undo covers both.
 *
 * A finished read moved to another year, or to no date, leaves its old year's
 * ranking if it held a place there (task 3.4c, `leaveYear`), in this
 * transaction: that year closes up, the read waits unranked in its new year, and
 * `unranked` holds the old ranks for the undo. Within the year it keeps its rank.
 * A finished read's re-date takes the ranking lock before the book's, as every
 * rank write does, so the two never deadlock.
 *
 * A start after its finish throws `StartAfterFinish`, and a read in progress
 * that isn't one throws `RefusedStatus`: nothing is written. Answers null for a
 * book that is missing or removed, or a read that isn't this book's.
 */
export async function redateBookRead(userId: string, input: BookRedateInput): Promise<BookRedate | null> {
  const { bookId, readId, start, finish } = input;
  if (!start && !finish) throw new Error("redateBookRead: a start, a finish or both");
  if (readId === null && (finish || !start)) throw new Error("redateBookRead: the read in progress has a start only");
  return inTx(userId, readId !== null, async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    if (readId === null) {
      const [row] = await tx
        .select({ status: bookStatus.status, startedOn: bookStatus.startedOn, startPrecision: bookStatus.startedOnPrecision })
        .from(bookStatus).where(mine);
      if (!row || !IN_PROGRESS.includes(row.status)) {
        throw new RefusedStatus("a start is re-dated on a read in progress, reading or listening");
      }
      const before: ReadDates = {
        startedOn: row.startedOn, startPrecision: row.startPrecision as Precision, finishedOn: null, precision: "none",
      };
      await tx.update(bookStatus).set(asStart(start!)).where(mine);
      return {
        bookId, readId, before, after: { ...before, startedOn: start!.on, startPrecision: start!.precision }, unranked: null,
      };
    }
    return redateFinished(tx, userId, bookId, readId, start, finish);
  });
}

/**
 * A finished read's re-date (`redateBookRead` with a `readId`) inside a caller's transaction (task
 * 4.4c: the Calibre sync re-dates a read through the same write an edit in the app makes). The
 * caller holds the ranking lock first (`rankingLock`): a re-date may take a ranked read out of its year.
 */
export async function redateReadIn(
  tx: Tx, userId: string, input: BookRedateInput & { readId: number },
): Promise<BookRedate | null> {
  const { bookId, readId, start, finish } = input;
  if (!start && !finish) throw new Error("redateBookRead: a start, a finish or both");
  if (!(await lockBook(tx, bookId))) return null;
  return redateFinished(tx, userId, bookId, readId, start, finish);
}

/** A finished read's re-date, under the ranking lock and the book's. */
async function redateFinished(
  tx: Tx, userId: string, bookId: string, readId: number, start: Finish | undefined, finish: Finish | undefined,
): Promise<BookRedate | null> {
  const before = await readDates(tx, userId, bookId, readId);
  if (!before) return null;
  const started = start ?? { on: before.startedOn, precision: before.startPrecision };
  const finished = finish ?? { on: before.finishedOn, precision: before.precision };
  if (startAfterFinish(started, finished)) throw new StartAfterFinish();
  const after: ReadDates = {
    startedOn: started.on, startPrecision: started.precision, finishedOn: finished.on, precision: finished.precision,
  };
  const was = await rankedRead(tx, userId, readId);
  await tx.update(readEvents).set({ ...asStart(started), ...asFinish(after) }).where(eq(readEvents.id, readId));
  // Moved before or past another read, it may stop or start being the latest (task 1.17c).
  await keepFinishInStep(tx, userId, bookId);
  const unranked = was && (await leaveYear(tx, userId, was));
  return { bookId, readId, before, after, unranked };
}

/**
 * Undo one re-date: the read gets back the dates it had, and the latest read's
 * finish goes back onto `book_status` with it. Refuses, changing nothing, when
 * the read no longer holds the dates the re-date gave it, or the read in progress
 * is no longer one. A re-date that took the read out of its year's ranking
 * (task 3.4c) puts every rank it changed back, and refuses, changing nothing,
 * once that year's ranking has moved since (`asLeft`); any re-date's undo also
 * refuses when the read has been ranked since and its old date would carry that
 * rank into another year (a tie there, a gap where it is).
 */
export async function undoBookRedate(userId: string, redate: BookRedate): Promise<boolean> {
  const { bookId, readId, before, after, unranked = null } = redate;
  return inTx(userId, readId !== null, async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    if (readId === null) {
      const [row] = await tx
        .select({ status: bookStatus.status, startedOn: bookStatus.startedOn, startPrecision: bookStatus.startedOnPrecision })
        .from(bookStatus).where(mine);
      if (!row || !IN_PROGRESS.includes(row.status)) return false;
      if (row.startedOn !== after.startedOn || row.startPrecision !== after.startPrecision) return false;
      await tx.update(bookStatus).set({ startedOn: before.startedOn, startedOnPrecision: before.startPrecision }).where(mine);
      return true;
    }
    const now = await readDates(tx, userId, bookId, readId);
    if (!now || !sameDates(now, after)) return false;
    if (unranked && !(await asLeft(tx, userId, unranked))) return false;
    if (await rankedAcross(tx, userId, readId, before.finishedOn)) return false;
    await tx.update(readEvents)
      .set({ startedOn: before.startedOn, startedOnPrecision: before.startPrecision, ...asFinish(before) })
      .where(eq(readEvents.id, readId));
    if (unranked) await setRanks(tx, userId, unranked.before);
    await keepFinishInStep(tx, userId, bookId);
    return true;
  });
}

/** A listen's copy as `setReadCopy` changed it (task 5.53): enough for its undo to put it back. */
export type ReadCopyChange = { bookId: string; readId: number; before: number | null; after: number | null };

/**
 * Say which audiobook copy a finished listen was, change it, or take it off (`copyId` null; task 5.53,
 * D-249): the read's copy alone, never its dates, its rank or the book's status. Under the book's lock, so
 * the copy can't be removed meanwhile. Throws `RefusedStatus`, writing nothing, for a text read or for a copy
 * that isn't an audiobook you own of this book. Answers null for a book that is missing or removed, or a read
 * that isn't this book's.
 */
export async function setReadCopy(
  userId: string, bookId: string, readId: number, copyId: number | null,
): Promise<ReadCopyChange | null> {
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const [read] = await tx.select({ format: readEvents.format, copyId: readEvents.copyId })
      .from(readEvents).where(readOf(userId, bookId, readId));
    if (!read) return null;
    await checkListenCopy(tx, bookId, read.format, copyId);
    await tx.update(readEvents).set({ copyId }).where(eq(readEvents.id, readId));
    return { bookId, readId, before: read.copyId, after: copyId };
  });
}

/**
 * Undo `setReadCopy`: the listen names the copy it named before. Refuses, changing nothing, when the read
 * has gone or names another copy since, or the copy it would name again is no longer one you own.
 */
export async function undoReadCopy(userId: string, { bookId, readId, before, after }: ReadCopyChange): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const [read] = await tx.select({ format: readEvents.format, copyId: readEvents.copyId })
      .from(readEvents).where(readOf(userId, bookId, readId));
    if (read?.format !== "audio" || read.copyId !== after) return false;
    if (before !== null && !(await ownsAudiobook(tx, bookId, before))) return false;
    await tx.update(readEvents).set({ copyId: before }).where(eq(readEvents.id, readId));
    return true;
  });
}

/** A past read asked of a book that isn't Read (task 1.17c): the route's 409. Marking it Read takes a past finish (1.17b). */
export class NotRead extends Error {
  constructor() {
    super("only a book already read takes a past read");
  }
}

export type PastReadInput = {
  bookId: string; start?: Finish; finish: Finish; format: "text" | "audio";
  /** Which of your audiobook copies a past listen was (task 5.53); null or undefined = not said. */
  copyId?: number | null;
};

/** A past read as `logPastRead` logged it: enough for its undo to take exactly that back. */
export type PastRead = {
  bookId: string;
  /** The `read_events` row logged. */
  readId: number;
  /** The read the status held with no log row (the workbook's), logged first; else null. */
  backfilled: number | null;
  /** `book_status`'s finish before the add, which the undo puts back. */
  prior: { finishedOn: string | null; precision: Precision };
  /** The book's status and reads as the add left them (`bookLogState`): the undo refuses unless they still are. */
  reads: string;
};

/**
 * Every value of a book's status row and its reads that a write could change,
 * as one string (task 1.17c): what a past read's undo compares, so any later
 * write to the book's reads (an add, a re-date, a rank, a copy named, a status write) refuses it.
 */
async function bookLogState(tx: Tx, userId: string, bookId: string): Promise<string> {
  const [status] = await tx
    .select({
      status: bookStatus.status, finishedOn: bookStatus.finishedOn, precision: bookStatus.finishedOnPrecision,
      startedOn: bookStatus.startedOn, startPrecision: bookStatus.startedOnPrecision,
    })
    .from(bookStatus).where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
  const reads = await tx
    .select({
      id: readEvents.id, finishedOn: readEvents.finishedOn, precision: readEvents.finishedOnPrecision,
      startedOn: readEvents.startedOn, startPrecision: readEvents.startedOnPrecision,
      format: readEvents.format, rereadOf: readEvents.rereadOf, rank: readEvents.yearRank, copyId: readEvents.copyId,
    })
    .from(readEvents).where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId)))
    .orderBy(readEvents.id);
  return JSON.stringify({ status: status ?? null, reads });
}

/**
 * Log a past read of a book already Read (task 1.17c, F-17): one new
 * `read_events` row with its own dates and format, beside the book's other reads,
 * which stay exactly as they are. No rank is written (D-101: ranks move only
 * through the rank helpers), so no ranking lock is taken; the book's lock
 * serialises it with every other write to the book's reads.
 *
 * - Its `reread_of` is the read finished just before it in the latest-read order
 *   (an undated read first), NULL when it is the earliest; no existing row's link
 *   is rewritten (owner at TASK-151's plan gate).
 * - `book_status`'s finish is the latest read's afterwards: a read that finishes
 *   after the latest moves it, an earlier one leaves it alone.
 * - A Read book whose read the status holds with no log row (the workbook's,
 *   D-65) has that read logged first with the status's finish, as leaving `read`
 *   does, or `book_reads` would stop counting it.
 * - A listen may name which copy it was (`copyId`, task 5.53).
 *
 * Throws `NotRead` for a book with no status or any but Read,
 * `StartAfterFinish` for a start after its finish, and `RefusedStatus` for a
 * copy the read can't name (`checkListenCopy`): nothing is written. Answers
 * null for a book that is missing or removed.
 */
export async function logPastRead(userId: string, input: PastReadInput): Promise<PastRead | null> {
  return db.transaction((tx) => logPastReadIn(tx, userId, input));
}

/** `logPastRead` inside a caller's transaction (task 4.4c: a listen Calibre dates comes in as one). */
export async function logPastReadIn(tx: Tx, userId: string, input: PastReadInput): Promise<PastRead | null> {
  const { bookId, finish, format, copyId = null } = input;
  const start = input.start ?? { on: null, precision: "none" };
  if (startAfterFinish(start, finish)) throw new StartAfterFinish();
  if (!(await lockBook(tx, bookId))) return null;
  const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
  const [status] = await tx
    .select({ status: bookStatus.status, finishedOn: bookStatus.finishedOn, precision: bookStatus.finishedOnPrecision })
    .from(bookStatus).where(mine).for("update");
  if (status?.status !== "read") throw new NotRead();
  if (copyId !== null) await checkListenCopy(tx, bookId, format, copyId);
  const prior = { finishedOn: status.finishedOn, precision: status.precision as Precision };

  let backfilled: number | null = null;
  if (!(await latestRead(tx, userId, bookId))) {
    const [row] = await tx.insert(readEvents)
      .values({ userId, bookId, ...asFinish(prior) })
      .returning({ id: readEvents.id });
    backfilled = row.id;
  }
  const [row] = await tx.insert(readEvents)
    .values({
      userId, bookId, finishedOn: finish.on, finishedOnPrecision: finish.precision, ...asStart(start), format, copyId,
      rereadOf: await readBefore(tx, userId, bookId, finish.on),
    })
    .returning({ id: readEvents.id });
  await keepFinishInStep(tx, userId, bookId);
  return { bookId, readId: row.id, backfilled, prior, reads: await bookLogState(tx, userId, bookId) };
}

/**
 * Make one of a book's reads a listen (task 4.4c, D-184; owner at TASK-158's plan gate): the
 * Calibre sync, when Calibre dates a listen on the day a read the Ledger logged as `text` finished
 * (extract loads every Calibre read as `text`). Only the format changes: its dates, rank and links
 * stay. Inside the caller's transaction, under the book's lock. False for a removed book, or a read
 * that isn't this book's.
 */
export async function makeListenIn(tx: Tx, userId: string, bookId: string, readId: number): Promise<boolean> {
  if (!(await lockBook(tx, bookId))) return false;
  const changed = await tx.update(readEvents).set({ format: "audio" })
    .where(and(eq(readEvents.id, readId), eq(readEvents.userId, userId), eq(readEvents.bookId, bookId)))
    .returning({ id: readEvents.id });
  return changed.length > 0;
}

/**
 * Undo one past read: delete the row it logged (and the read it logged from the
 * status, if any) and put `book_status`'s finish and precision back. Refuses,
 * changing nothing, unless the book's status and reads are exactly as the add
 * left them (`bookLogState`): another read added, re-dated, ranked or taken
 * away, or a status write, since. A removed book refuses too.
 */
export async function undoPastRead(userId: string, logged: PastRead): Promise<boolean> {
  const { bookId, readId, backfilled, prior, reads } = logged;
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    if ((await bookLogState(tx, userId, bookId)) !== reads) return false;
    // The add's rows are the book's newest: the logged read last, the backfilled one just before it.
    const ids = (await tx.select({ id: readEvents.id }).from(readEvents)
      .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId))).orderBy(desc(readEvents.id)))
      .map((r) => r.id);
    if (ids[0] !== readId) return false;
    if (backfilled !== null && (ids[1] !== backfilled || ids.length !== 2)) return false;

    await tx.delete(readEvents).where(readOf(userId, bookId, readId));
    if (backfilled !== null) await tx.delete(readEvents).where(readOf(userId, bookId, backfilled));
    await tx.update(bookStatus).set(asFinish(prior))
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
    return true;
  });
}

/** One read's place in its finish year's ranking (task 3.4b): null when it is out of it. */
export type RankRow = { readId: number; rank: number | null };

/** A rank write as `rankRead` made it: every read it changed, before and after, for its undo. */
export type RankChange = {
  /** The read ranked or taken out, and its book. */
  readId: number;
  bookId: string;
  /** The finish year ranked in, or null for a read with no date taken out. */
  year: number | null;
  before: RankRow[];
  after: RankRow[];
  /** The year's ranked reads in order as the write left them, ranked 1…N: the undo refuses unless the year still is. */
  left: number[];
  /** The read this write logged for a read the status held alone (D-65), which the undo deletes; else null. */
  backfilled: number | null;
};

/** Which read to rank: one by its id, or a book's latest read (logged first when only its status holds it). */
export type RankTarget = { readId: number } | { bookId: string };

/** A re-date that took a ranked read out of its old year's ranking (task 3.4c): that year, every rank the
 * re-date changed there, before and after, and the year's ranked reads in order as it left them, ranked 1…N. */
export type RankExit = { year: number; before: RankRow[]; after: RankRow[]; left: number[] };

/** Serialises every rank write of one user, as `inQueue` does the comics queue. */
async function inRanking<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await rankingLock(tx, userId);
    return fn(tx);
  });
}

/** The ranking lock inside a caller's transaction: taken before any book's, as every rank write takes it. */
export async function rankingLock(tx: Tx, userId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:rank:${userId}`}))`);
}

/**
 * A transaction that takes the ranking lock first when it may move a rank (task
 * 3.4c). One lock order everywhere: the ranking lock, then the book's row lock
 * (`lockBook`), as `rankRead` takes them, so a re-date and a rank write of the
 * same book never wait on each other in opposite orders.
 */
function inTx<T>(userId: string, ranks: boolean, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return ranks ? inRanking(userId, fn) : db.transaction(fn);
}

/** A year's ranked reads of live books in their order (`year_rank`, then the read's id). */
function yearRanking(tx: Tx, userId: string, year: number) {
  return tx
    .select({ readId: readEvents.id, rank: readEvents.yearRank })
    .from(readEvents)
    .innerJoin(books, and(eq(books.id, readEvents.bookId), isNull(books.deletedAt)))
    .where(and(eq(readEvents.userId, userId), isNotNull(readEvents.yearRank),
      sql`extract(year FROM ${readEvents.finishedOn}) = ${year}`))
    .orderBy(readEvents.yearRank, readEvents.id);
}

async function setRanks(tx: Tx, userId: string, rows: RankRow[]) {
  for (const { readId, rank } of rows) {
    await tx.update(readEvents).set({ yearRank: rank })
      .where(and(eq(readEvents.userId, userId), eq(readEvents.id, readId)));
  }
}

/** One book read of this user's, by its id: its book, its rank and its finish year. */
async function rankedRead(tx: Tx, userId: string, readId: number) {
  const [row] = await tx
    .select({
      id: readEvents.id, bookId: readEvents.bookId, rank: readEvents.yearRank,
      year: sql<number | null>`extract(year FROM ${readEvents.finishedOn})::int`,
    })
    .from(readEvents)
    .where(and(eq(readEvents.id, readId), eq(readEvents.userId, userId), isNotNull(readEvents.bookId)));
  return row ? { ...row, bookId: row.bookId! } : null;
}

/**
 * Put a read with a finish date at `rank` in its year's ranking, or take it out
 * (`null`) (task 3.4b, D-101, D-122). The rank belongs to the read, not the
 * book, so a book read in two years holds a place in each. A year's ranks are
 * contiguous from 1 over its ranked reads of live books: placing a read at rank
 * n (clamped to the end) moves the reads at n and below down one, moving a
 * ranked read shifts only those between, moving an unranked one in ranks it,
 * and taking one out closes the gap, as the comics queue keeps its ordinals
 * (data model 2.16). The year is the read's `extract(year FROM finished_on)`
 * (D-21), never stored. The whole year is renumbered from 1 in its order
 * (`year_rank`, then the read's id), so a gap or a tie a re-date left before
 * task 3.4c (which now takes the read out, `leaveYear`) is healed by the next
 * write to that year. Writes no rating: the rank is the
 * only rating (D-3).
 *
 * `{ readId }` names the read; `{ bookId }` the book's latest read, and a book
 * whose `read` status holds its read with no log row (`book_reads`) has that
 * read logged first, with the status's finish (D-65; owner at 3.4b's plan
 * gate), which the undo deletes. Throws `RefusedStatus`, writing nothing, when
 * the read has no date (*No year*: no year to rank in) or the book has no read.
 * Answers null for a read or book that is missing or removed; otherwise every
 * rank it changed, which `undoRank` puts back.
 */
export async function rankRead(userId: string, target: RankTarget, rank: number | null): Promise<RankChange | null> {
  if (rank !== null && !(Number.isInteger(rank) && rank >= 1)) throw new Error("rankRead: a rank is a whole number from 1");
  return inRanking(userId, async (tx) => {
    let own: { id: number; bookId: string; rank: number | null; year: number | null } | null;
    let backfilled: number | null = null;
    if ("readId" in target) {
      // The book first, then the read again under its lock: a status undo or a
      // re-date that commits while this waits has moved or deleted it by then.
      const found = await rankedRead(tx, userId, target.readId);
      if (!found || !(await lockBook(tx, found.bookId))) return null;
      own = await rankedRead(tx, userId, target.readId);
    } else {
      const { bookId } = target;
      if (!(await lockBook(tx, bookId))) return null;
      const latest = await latestRead(tx, userId, bookId);
      if (latest) {
        own = await rankedRead(tx, userId, latest.id);
      } else {
        const [status] = await tx
          .select({ status: bookStatus.status, finishedOn: bookStatus.finishedOn, precision: bookStatus.finishedOnPrecision })
          .from(bookStatus).where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
        if (status?.status !== "read" || rank === null) throw new RefusedStatus("the book has no read to rank");
        if (status.finishedOn === null) throw new RefusedStatus("a read with no finish date has no year to rank in");
        const [row] = await tx.insert(readEvents)
          .values({ userId, bookId, finishedOn: status.finishedOn, finishedOnPrecision: status.precision })
          .returning({ id: readEvents.id });
        backfilled = row.id;
        own = await rankedRead(tx, userId, row.id);
      }
    }
    if (!own) return null;
    if (own.year === null && rank !== null) throw new RefusedStatus("a read with no finish date has no year to rank in");
    const { before, after, left } = await rerank(tx, userId, own, rank);
    return { readId: own.id, bookId: own.bookId, year: own.year, before, after, left, backfilled };
  });
}

/**
 * Put a read at `rank` in `own.year`'s ranking, or take it out (`null`), and
 * renumber the year from 1 in its order: what `rankRead` writes, and a re-date's
 * `leaveYear`. `own.rank` is the read's rank before; the read need not be in the
 * year any more (a re-date has moved it). Answers every rank changed, before and
 * after, and the year's ranked reads in order as left.
 */
async function rerank(
  tx: Tx, userId: string, own: { id: number; rank: number | null; year: number | null }, rank: number | null,
): Promise<Pick<RankChange, "before" | "after" | "left">> {
  const readId = own.id;
  const ranked = own.year === null ? [] : await yearRanking(tx, userId, own.year);
  const order = ranked.map((r) => r.readId).filter((id) => id !== readId);
  if (rank !== null) order.splice(Math.min(rank, order.length + 1) - 1, 0, readId);
  const next = new Map(order.map((id, i) => [id, i + 1]));
  const prior = new Map<number, number | null>(ranked.map((r) => [r.readId, r.rank]));
  prior.set(readId, own.rank);

  const before: RankRow[] = [];
  const after: RankRow[] = [];
  for (const [id, was] of prior) {
    const now = next.get(id) ?? null;
    if (now === was) continue;
    before.push({ readId: id, rank: was });
    after.push({ readId: id, rank: now });
  }
  await setRanks(tx, userId, after);
  return { before, after, left: order };
}

/**
 * After a re-date (task 3.4c, D-101): a read ranked in its year (`was`, read
 * before the re-date wrote) whose finish year is no longer that year, another
 * year or none, leaves that year's ranking, which closes up as `rankRead(…,
 * null)` closes it. The read waits unranked in its new year. Run in the re-date's
 * transaction, under the ranking lock (`inTx`). Answers the change for the undo,
 * or null when nothing moved (unranked, or re-dated within the year).
 */
async function leaveYear(
  tx: Tx, userId: string, was: { id: number; rank: number | null; year: number | null },
): Promise<RankExit | null> {
  if (was.rank === null || was.year === null) return null;
  if ((await rankedRead(tx, userId, was.id))?.year === was.year) return null;
  return { year: was.year, ...(await rerank(tx, userId, was, null)) };
}

/**
 * Is a year's ranking exactly as a rank write left it: its ranked reads `left`,
 * ranked 1…N, and every read the write changed still holding the rank it gave?
 * `undoRank` and a re-date's undo (task 3.4c) put ranks back only then, so an
 * undo never leaves a tie or a gap.
 */
async function asLeft(tx: Tx, userId: string, change: { year: number | null; after: RankRow[]; left: number[] }) {
  const { year, after, left } = change;
  if (year !== null) {
    const now = (await yearRanking(tx, userId, year)).map((r) => `${r.readId}:${r.rank}`);
    const was = left.map((id, i) => `${id}:${i + 1}`);
    if (now.length !== was.length || now.some((r, i) => r !== was[i])) return false;
  }
  if (after.length > 0) {
    const rows = await tx.select({ readId: readEvents.id, rank: readEvents.yearRank }).from(readEvents)
      .where(and(eq(readEvents.userId, userId), inArray(readEvents.id, after.map((r) => r.readId))));
    const now = new Map(rows.map((r) => [r.readId, r.rank]));
    if (after.some((r) => !now.has(r.readId) || now.get(r.readId) !== r.rank)) return false;
  }
  return true;
}

/**
 * Would putting a read back at the finish `on` carry a rank it holds now into
 * another year (task 3.4c)? A re-date's undo refuses then: the rank was given in
 * the year it is in, and would leave a gap there and a tie where it went.
 */
async function rankedAcross(tx: Tx, userId: string, readId: number, on: string | null) {
  const now = await rankedRead(tx, userId, readId);
  return now !== null && now.rank !== null && now.year !== (on === null ? null : Number(on.slice(0, 4)));
}

/** More rows than any year's ranked reads: a rank change bigger than this isn't one a write answered. */
const MAX_RANK_ROWS = 1000;
const isRowId = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 2147483647;

function isRankRows(rows: unknown): rows is RankRow[] {
  return Array.isArray(rows) && rows.length <= MAX_RANK_ROWS && rows.every((r) => {
    if (typeof r !== "object" || r === null) return false;
    const { readId, rank } = r as Record<string, unknown>;
    return isRowId(readId) && (rank === null || isRowId(rank));
  });
}

/**
 * A re-date's rank change as `leaveYear` answered it for the read `readId`
 * (task 3.4c), checked before an undo writes it back (the two routes'
 * `DELETE`): a whole year, the same reads before and after, the read itself
 * ranked before and unranked after, and not among the year's reads left.
 */
export function isRankExit(u: unknown, readId: number): u is RankExit {
  if (typeof u !== "object" || u === null) return false;
  const { year, before, after, left } = u as Record<string, unknown>;
  if (!Number.isInteger(year)) return false;
  if (!isRankRows(before) || !isRankRows(after) || before.length !== after.length) return false;
  if (!before.every((r, i) => r.readId === after[i].readId)) return false;
  if (!Array.isArray(left) || left.length > MAX_RANK_ROWS || !left.every(isRowId) || left.includes(readId)) return false;
  const i = before.findIndex((r) => r.readId === readId);
  return i >= 0 && before[i].rank !== null && after[i].rank === null;
}

/**
 * Undo one rank write: every read it changed gets its rank back, and a read it
 * logged from the status is deleted. Refuses, changing nothing, when the year's
 * ranking is no longer exactly as the write left it (any later rank write to
 * that year, a read re-dated into or out of it), a read it changed no longer
 * holds the rank the write gave it or is gone, or the read it logged is no
 * longer the book's latest with the book still Read. Checking the whole year,
 * not only the reads changed, keeps an undo after a later append from leaving a
 * tie or a gap.
 */
export async function undoRank(userId: string, change: RankChange): Promise<boolean> {
  const { bookId, year, before, after, left, backfilled } = change;
  return inRanking(userId, async (tx) => {
    if (!(await asLeft(tx, userId, { year, after, left }))) return false;
    if (backfilled !== null) {
      if (!(await lockBook(tx, bookId))) return false;
      // Still the book's newest row: nothing logged since (task 1.17c). Not the latest read, which is the
      // latest finish: an earlier past read logged since would leave it the latest, and the undo would delete it.
      if ((await newestRead(tx, userId, bookId)) !== backfilled) return false;
      const [status] = await tx.select({ status: bookStatus.status }).from(bookStatus)
        .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
      if (status?.status !== "read") return false;
    }
    if (after.length > 0) await setRanks(tx, userId, before);
    // The read the status held alone goes back to the status alone: book_reads counts it the same.
    if (backfilled !== null) await tx.delete(readEvents).where(eq(readEvents.id, backfilled));
    return true;
  });
}

/** A note write as `saveBookNote` made it: the note before and the note written. */
export type NoteChange = { bookId: string; prior: string | null; note: string | null };

/**
 * Write a book's note (task 3.4): trimmed, and an empty note clears it (NULL).
 * The note lives on `book_status`, so a book with no status row is refused
 * (`RefusedStatus`; owner at the plan gate: no row is made to hold it). Answers
 * null for a book that is missing or removed; otherwise the change `undoBookNote`
 * puts back.
 */
export async function saveBookNote(userId: string, bookId: string, text: string): Promise<NoteChange | null> {
  const note = text.trim() || null;
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    const [row] = await tx.select({ notes: bookStatus.notes }).from(bookStatus).where(mine);
    if (!row) throw new RefusedStatus("put the book on your list before writing a note");
    await tx.update(bookStatus).set({ notes: note }).where(mine);
    return { bookId, prior: row.notes, note };
  });
}

/** Undo one note write: the note before comes back, unless the note has changed since. */
export async function undoBookNote(userId: string, change: NoteChange): Promise<boolean> {
  const { bookId, prior, note } = change;
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    const [row] = await tx.select({ notes: bookStatus.notes }).from(bookStatus).where(mine);
    if (!row || row.notes !== note) return false;
    await tx.update(bookStatus).set({ notes: prior }).where(mine);
    return true;
  });
}

/** A position write as `setBookPosition` made it: the percent before and the percent written (task 1.9b). */
export type PositionChange = { bookId: string; prior: number | null; percent: number | null };

/**
 * Where you are in a book (task 1.9b, owner at TASK-167's plan gate): a whole percent from 0 to 100 on
 * `book_status.position_percent`, or null to clear it. Set only on a book Reading or Listening, the read it
 * measures being in progress; any other book is refused (`RefusedStatus`), writing nothing. Answers null for a
 * book that is missing or removed; otherwise the change `undoBookPosition` puts back. Words left is derived
 * (`book_position`), never stored.
 */
export async function setBookPosition(userId: string, bookId: string, percent: number | null): Promise<PositionChange | null> {
  if (percent !== null && !(Number.isInteger(percent) && percent >= 0 && percent <= 100)) {
    throw new Error("setBookPosition: a position is a whole percent from 0 to 100");
  }
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    const [row] = await tx.select({ status: bookStatus.status, percent: bookStatus.positionPercent })
      .from(bookStatus).where(mine).for("update");
    if (!row || !IN_PROGRESS.includes(row.status)) {
      throw new RefusedStatus("only a book you are reading or listening to has a position");
    }
    await tx.update(bookStatus).set({ positionPercent: percent }).where(mine);
    return { bookId, prior: row.percent, percent };
  });
}

/** Undo one position write: the percent before comes back, unless the position or the book's state has changed
 * since (a finish clears it; a book no longer in progress takes no position). */
export async function undoBookPosition(userId: string, change: PositionChange): Promise<boolean> {
  const { bookId, prior, percent } = change;
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    const [row] = await tx.select({ status: bookStatus.status, percent: bookStatus.positionPercent })
      .from(bookStatus).where(mine).for("update");
    if (!row || !IN_PROGRESS.includes(row.status) || row.percent !== percent) return false;
    await tx.update(bookStatus).set({ positionPercent: prior }).where(mine);
    return true;
  });
}

/** A read placement's date as it stood before a re-date: what its undo puts back. */
export type IssuePrior = { completedAt: string | null; precision: string };

/**
 * *Change date…* on a spine row (task 1.5, owner 2026-10-09): re-date one
 * placement that is read here. A day is stored as its Eastern midnight, like
 * the range mark's (task 1.16, D-67); Today is now(). Only this placement's row is
 * written; the same issue in another run keeps its own date (data model 2.14).
 * Answers the row as it was, or null when the placement isn't read here, or
 * it, its issue or its run has been removed. The date travels as Postgres text, as the issue route's does.
 */
export async function redateIssue(
  userId: string, placementId: number, finish: Finish, { today = false } = {},
): Promise<IssuePrior | null> {
  const at = today ? sql`now()`
    : finish.on === null ? null : sql`${finish.on}::date::timestamp AT TIME ZONE 'America/New_York'`;
  return db.transaction(async (tx) => {
    const mine = and(eq(issueProgress.userId, userId), eq(issueProgress.placementId, placementId));
    const [before] = await tx
      .select({ completedAt: sql<string | null>`${issueProgress.completedAt}::text`, precision: issueProgress.completedAtPrecision })
      .from(issueProgress)
      // Only a placement the app still shows, as the mark's POST checks (task 0.4).
      .innerJoin(runIssues, and(eq(runIssues.id, issueProgress.placementId), isNull(runIssues.deletedAt)))
      .innerJoin(issues, and(eq(issues.id, runIssues.issueId), isNull(issues.deletedAt)))
      .innerJoin(runs, and(eq(runs.id, runIssues.runId), isNull(runs.deletedAt)))
      .where(mine).for("update", { of: issueProgress });
    if (!before) return null;
    await tx.update(issueProgress).set({ completedAt: at, completedAtPrecision: finish.precision }).where(mine);
    return before;
  });
}

/** How a range is dated (task 1.1, R3-07). `original` is Adopt's alone. */
export const RANGE_MODES = ["today", "date", "spread", "none", "original"] as const;
export type RangeMode = (typeof RANGE_MODES)[number];

/** Calendar days, `YYYY-MM-DD`, each stored as its `America/New_York` midnight
 * (task 1.16, D-67; until then its UTC midnight, owner 2026-10-10). */
export type RangeDates = { date?: string; from?: string; to?: string };

export type RangeResult =
  | { ok: true; inserted: number[]; skipped: number }
  | { ok: false; reason: "foreign" | "no-prior" };

/**
 * Mark many placements of one run read: one statement, so one round trip, and
 * all of it or none of it. Every id must be a live placement of `runId` (R3-10:
 * the client sends ids, never sequences, and a stale tab is checked here, D-9);
 * a single foreign or removed one writes nothing. With `original`, every
 * placement must have a read elsewhere to copy.
 *
 * ON CONFLICT DO NOTHING: a placement already read here keeps its date and is
 * counted as skipped. Overwriting a real date with today's is the failure this
 * exists for. The dates follow the roadmap's table row for row (docs/archive/TASKS.md
 * 1.1, as built): today is now() exact; a picked day is exact; Spread gives the k-th of n
 * placements, in reading order, from + round(k * (to - from) / (n - 1)) days,
 * approximate, so the first gets `from` and the last `to`; No date is NULL and
 * none; Original dates copy issue_read_runs' earliest dated read and its
 * precision, NULL and none when every prior read is undated.
 *
 * Raw SQL rather than the builder: the check, the dates and the insert are CTEs
 * of one statement, and Original dates joins a view.
 */
export async function markRange(
  userId: string, runId: string, placementIds: number[], mode: RangeMode, dates: RangeDates = {},
): Promise<RangeResult> {
  const { date = null, from = null, to = null } = dates;
  // The route checks these too; here a bad call fails loudly instead of
  // tripping the precision CHECK or writing a decreasing spread.
  if (mode === "date" && !date) throw new Error("markRange: Pick a date needs a date");
  if (mode === "spread" && !(from && to && from <= to)) throw new Error("markRange: Spread needs from <= to");
  const [row] = await pg<{ is_foreign: boolean; no_prior: boolean; matched: number; inserted: number[] }[]>`
    WITH wanted AS (
      SELECT DISTINCT unnest(${placementIds}::int[]) AS id
    ), placed AS (
      SELECT ri.id, ri.issue_id,
             (ROW_NUMBER() OVER (ORDER BY ri.sequence) - 1)::int AS k,
             COUNT(*) OVER ()::int AS n
      FROM live_run_issues ri
      JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL
      WHERE ri.run_id = ${runId} AND ri.id IN (SELECT id FROM wanted)
    ), dated AS (
      SELECT p.id, irr.issue_id IS NULL AS no_prior,
        CASE ${mode}::text
          WHEN 'today'    THEN now()
          WHEN 'date'     THEN ${date}::date::timestamp AT TIME ZONE 'America/New_York'
          WHEN 'spread'   THEN (${from}::date + CASE WHEN p.n = 1 THEN ${to}::date - ${from}::date
                                 ELSE round(p.k * (${to}::date - ${from}::date)::numeric / (p.n - 1))::int
                                 END)::timestamp AT TIME ZONE 'America/New_York'
          WHEN 'original' THEN irr.first_read_at
        END AS at,
        CASE ${mode}::text
          WHEN 'spread'   THEN 'approximate'
          WHEN 'none'     THEN 'none'
          WHEN 'original' THEN COALESCE(irr.first_read_precision, 'none')
          ELSE 'exact'
        END AS precision
      FROM placed p
      LEFT JOIN issue_read_runs irr ON irr.issue_id = p.issue_id AND irr.user_id = ${userId}
    ), verdict AS (
      SELECT (SELECT COUNT(*) FROM wanted) <> (SELECT COUNT(*) FROM placed) AS is_foreign,
             ${mode}::text = 'original' AND EXISTS (SELECT 1 FROM dated WHERE no_prior) AS no_prior
    ), ins AS (
      INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
      SELECT ${userId}, d.id, d.at, d.precision
      FROM dated d, verdict v
      WHERE NOT v.is_foreign AND NOT v.no_prior
      ON CONFLICT DO NOTHING
      RETURNING placement_id
    )
    SELECT v.is_foreign, v.no_prior, (SELECT COUNT(*) FROM placed)::int AS matched,
           COALESCE((SELECT array_agg(placement_id ORDER BY placement_id) FROM ins), '{}') AS inserted
    FROM verdict v
  `;
  if (row.is_foreign) return { ok: false, reason: "foreign" };
  if (row.no_prior) return { ok: false, reason: "no-prior" };
  return { ok: true, inserted: row.inserted, skipped: row.matched - row.inserted.length };
}

/**
 * A range's undo: delete this user's rows for exactly the placements the range
 * inserted. Scoped to `runId`, so an id from another run is never touched.
 * Returns how many rows went.
 */
export async function unmarkRange(userId: string, runId: string, placementIds: number[]): Promise<number> {
  const gone = await pg`
    DELETE FROM issue_progress p
    USING run_issues ri
    WHERE p.user_id = ${userId} AND p.placement_id = ri.id
      AND ri.run_id = ${runId} AND ri.id = ANY(${placementIds}::int[])
    RETURNING p.placement_id`;
  return gone.length;
}

/**
 * Remove an issue from a run. The placement is soft-deleted, never deleted: a
 * hard delete cascades to its issue_progress row and drops reading history
 * (R3-06). Restoring the placement brings its read mark back, because the mark
 * points at the placement's id (task 0.8a).
 */
export async function removeIssueFromRun(runId: string, issueId: string) {
  await db
    .update(runIssues)
    .set({ deletedAt: sql`now()` })
    .where(and(eq(runIssues.runId, runId), eq(runIssues.issueId, issueId), isNull(runIssues.deletedAt)));
}

/**
 * Put an issue at `sequence` in a run. When the issue already has a placement
 * here that was soft-deleted, that row is restored and moved (S-07): the
 * (run_id, issue_id) and (run_id, sequence) slots are full-table unique, so a
 * second row could not be inserted beside it, and the old row must not be
 * hard-deleted to make room. Placements at or after `sequence` shift up by one,
 * deleted ones too, so a restore later never lands on an occupied slot. Their
 * ids do not change, so every read mark stays on its issue (task 0.8a).
 * Returns false when the issue is already live in the run and nothing changed.
 */
export async function addIssueToRun(
  runId: string,
  issueId: string,
  sequence: number,
  placement: { type?: string; notes?: string | null } = {},
): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Deliberately unfiltered: the soft-deleted row is the one to restore.
    const [existing] = await tx
      .select()
      .from(runIssues)
      .where(and(eq(runIssues.runId, runId), eq(runIssues.issueId, issueId)));
    if (existing && existing.deletedAt === null) return false;

    // (run_id, sequence) is DEFERRABLE INITIALLY DEFERRED (migration 0007), so
    // one "sequence + 1" may pass through a taken slot mid-statement (R0-15).
    await tx
      .update(runIssues)
      .set({ sequence: sql`${runIssues.sequence} + 1` })
      .where(and(eq(runIssues.runId, runId), gte(runIssues.sequence, sequence)));

    if (existing) {
      await tx
        .update(runIssues)
        .set({ sequence, deletedAt: null, ...placement })
        .where(and(eq(runIssues.runId, runId), eq(runIssues.issueId, issueId)));
    } else {
      await tx.insert(runIssues).values({ runId, issueId, sequence, ...placement });
    }
    return true;
  });
}

/** What a Metron search said about one label (task 1.3b). */
export type MetronFacts = { metronId: number; coverDate: string | null; coverUrl: string | null };

/** A transaction handle: what `insertIssuesIntoRun`'s `within` is given. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Write the *Always use <year> for <series>* rules an insert staged (task 1.12):
 * an any-run, any-issue rule each. A series that already has one is left as it
 * is (a stale tab; changing a rule is 3.9's), and what was written comes back.
 */
export async function addVolumeRules(tx: Tx, rules: { series: string; year: number }[]) {
  const written: { series: string; year: number }[] = [];
  for (const rule of rules) {
    const [have] = await tx.select({ id: volumeRules.id }).from(volumeRules)
      .where(and(eq(volumeRules.series, rule.series), isNull(volumeRules.runId),
        isNull(volumeRules.issueFrom), isNull(volumeRules.issueTo)));
    if (have) continue;
    await tx.insert(volumeRules).values({ series: rule.series, year: rule.year });
    written.push(rule);
  }
  return written;
}

export type InsertResult =
  | {
    ok: true;
    /** The sequence the batch was placed after; the undo needs it back. */
    after: number;
    /** Placements created, in reading order. */
    created: number[];
    /** Removed placements brought back, each with the sequence it had before. */
    restored: { id: number; sequence: number }[];
    /** Labels already live in the run (a stale tab, D-9): left alone. */
    skipped: string[];
    /** `issues` rows this insert created. */
    newIssues: string[];
    /** Removed `issues` rows this insert brought back to place them; the undo removes them again. */
    revived: string[];
  }
  | { ok: false; reason: "no-run" | "foreign-after" };

/**
 * Add issues to a run, in order, after one of its placements (task 1.3c, 2.15).
 * `after` is a live placement's id, 0 for the start of the run, or null for its
 * end. All of it or none of it: one transaction.
 *
 * - A label the catalog has (matched case-insensitively, D-54, the row spelled
 *   exactly as typed first) reuses that `issues` row, bringing it back if it was
 *   removed from the catalog, since the label is UNIQUE; a new one is created with extract's id for it (D-15), `-2`
 *   and up when another label already holds that slug, exactly as extract does.
 * - A label whose placement here was removed restores that row: same id, so its
 *   read mark comes back (S-07). One still live is skipped, never placed twice
 *   (D-19).
 * - Later placements, removed ones too, shift up once by the batch's size; their
 *   ids don't change, so no progress row moves (task 0.8a).
 *
 * `metron` is what Metron said about the labels that came from a search (task
 * 1.3b, 2.15), keyed by `lower(label)`: an issue this insert creates gets its
 * `metron_id`, cover and cover date, source `metron`. A reused row is left as it
 * is: backfill is 4.1's, and never overwrites.
 *
 * `within` runs inside the same transaction, after the placements: task 1.12's
 * *Always use 2004* writes its volume rule there, so a rule and the insert it
 * came with stand or fall together.
 */
export async function insertIssuesIntoRun(
  runId: string,
  after: number | null,
  labels: string[],
  { within, metron }: { within?: (tx: Tx) => Promise<void>; metron?: Map<string, MetronFacts> } = {},
): Promise<InsertResult> {
  return db.transaction(async (tx) => {
    // The run row is the lock: two inserts into one run take turns. NO KEY
    // UPDATE, so rows that only reference the run aren't held up.
    const [run] = await tx.select({ id: runs.id }).from(runs)
      .where(and(eq(runs.id, runId), isNull(runs.deletedAt), eq(runs.placeholder, false)))
      .for("no key update");
    if (!run) return { ok: false, reason: "no-run" } as const;

    const placed = await tx
      .select({ id: runIssues.id, sequence: runIssues.sequence, issueId: runIssues.issueId, deletedAt: runIssues.deletedAt })
      .from(runIssues).where(eq(runIssues.runId, runId));
    let p = 0;
    if (after === null) p = Math.max(0, ...placed.map((r) => r.sequence));
    else if (after !== 0) {
      const anchor = placed.find((r) => r.id === after && r.deletedAt === null);
      if (!anchor) return { ok: false, reason: "foreign-after" } as const;
      p = anchor.sequence;
    }

    // Each label once, in the order given.
    const wanted = new Map<string, string>();
    for (const label of labels) if (!wanted.has(label.toLowerCase())) wanted.set(label.toLowerCase(), label);
    const keys = [...wanted.keys()];

    const found = keys.length === 0 ? [] : await tx
      .select({ id: issues.id, label: issues.label, deletedAt: issues.deletedAt })
      .from(issues).where(inArray(sql`lower(${issues.label})`, keys));
    // Two catalog rows can differ only in case: the one spelled as typed wins.
    const byKey = new Map<string, string>();
    const removed = new Set(found.filter((i) => i.deletedAt !== null).map((i) => i.id));
    for (const i of found) {
      const k = i.label.toLowerCase();
      if (!byKey.has(k) || i.label === wanted.get(k)) byKey.set(k, i.id);
    }

    const fresh = keys.filter((k) => !byKey.has(k)).map((k) => wanted.get(k)!);
    const newIssues: (typeof issues.$inferInsert)[] = [];
    if (fresh.length) {
      const bases = fresh.map(issueSlug);
      const taken = new Set((await tx.select({ id: issues.id }).from(issues)
        .where(or(...bases.map((b) => or(eq(issues.id, b), like(issues.id, `${b}-%`))))))
        .map((r) => r.id));
      fresh.forEach((label, i) => {
        let id = bases[i];
        for (let n = 2; taken.has(id); n++) id = `${bases[i]}-${n}`;
        taken.add(id);
        const facts = metron?.get(label.toLowerCase());
        newIssues.push(facts ? {
          id, label, metronId: facts.metronId, coverUrl: facts.coverUrl,
          coverDate: facts.coverDate, coverDateSource: facts.coverDate ? "metron" : null,
        } : { id, label });
        byKey.set(label.toLowerCase(), id);
      });
      await tx.insert(issues).values(newIssues);
    }

    const byIssue = new Map(placed.map((r) => [r.issueId, r]));
    const batch: ({ restore: number; old: number } | { issueId: string })[] = [];
    const skipped: string[] = [];
    for (const k of keys) {
      const issueId = byKey.get(k)!;
      const placement = byIssue.get(issueId);
      if (placement && placement.deletedAt === null) skipped.push(wanted.get(k)!);
      else if (placement) batch.push({ restore: placement.id, old: placement.sequence });
      else batch.push({ issueId });
    }

    // A catalog row removed elsewhere is the same comic: bring it back to place
    // it, rather than trip the label's UNIQUE with a second one. Only if it is
    // placed: a skipped label leaves it as it was.
    const revived = batch.map((b) => ("issueId" in b ? b.issueId : placed.find((r) => r.id === b.restore)!.issueId))
      .filter((id) => removed.has(id));
    if (revived.length) await tx.update(issues).set({ deletedAt: null }).where(inArray(issues.id, revived));

    const restored: { id: number; sequence: number }[] = [];
    let created: number[] = [];
    if (batch.length) {
      // (run_id, sequence) is DEFERRABLE INITIALLY DEFERRED (migration 0007):
      // the shift may pass through a taken slot mid-statement (R0-15).
      await tx.update(runIssues)
        .set({ sequence: sql`${runIssues.sequence} + ${batch.length}` })
        .where(and(eq(runIssues.runId, runId), gt(runIssues.sequence, p)));
      const rows: { runId: string; issueId: string; sequence: number }[] = [];
      for (const [i, item] of batch.entries()) {
        const sequence = p + 1 + i;
        if ("restore" in item) {
          await tx.update(runIssues).set({ sequence, deletedAt: null }).where(eq(runIssues.id, item.restore));
          restored.push({ id: item.restore, sequence: item.old });
        } else {
          rows.push({ runId, issueId: item.issueId, sequence });
        }
      }
      if (rows.length) {
        const ids = await tx.insert(runIssues).values(rows)
          .returning({ id: runIssues.id, sequence: runIssues.sequence });
        created = ids.sort((a, b) => a.sequence - b.sequence).map((r) => r.id);
      }
    }

    await within?.(tx);
    return { ok: true, after: p, created, restored, skipped, newIssues: newIssues.map((i) => i.id), revived } as const;
  });
}

/**
 * An insert's undo (task 1.3c, AC-5): every placement it created is
 * soft-deleted (Hard rule 4), every one it restored is removed again at the
 * sequence it had, and every other placement goes back to its old sequence. The
 * `issues` rows it created stay: they are catalog, and harmless; the ones it
 * brought back are removed again. No progress row is touched. A re-hidden
 * placement's `deleted_at` is the undo's time, not its first removal's: nothing
 * reads when a placement was removed, only whether.
 *
 * The created placements give up their slots, so they move past the end of the
 * run. Refuses, changing nothing, unless the batch still sits exactly where the
 * insert put it: something else changed the run in between.
 *
 * `within` runs inside the same transaction once the undo has gone through:
 * the issues route reopens the inbox note the insert resolved there (task 1.4b).
 */
export async function undoInsert(
  runId: string,
  insert: { after: number; created: number[]; restored: { id: number; sequence: number }[]; revived?: string[] },
  { within }: { within?: (tx: Tx) => Promise<void> } = {},
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { after, created, restored, revived = [] } = insert;
    const [run] = await tx.select({ id: runs.id }).from(runs).where(eq(runs.id, runId)).for("no key update");
    if (!run) return false;

    const rows = await tx
      .select({ id: runIssues.id, sequence: runIssues.sequence, deletedAt: runIssues.deletedAt, issueId: runIssues.issueId })
      .from(runIssues).where(eq(runIssues.runId, runId));
    const mine = new Set([...created, ...restored.map((r) => r.id)]);
    const k = mine.size;
    const block = rows.filter((r) => r.sequence > after && r.sequence <= after + k);
    if (k === 0 || k !== created.length + restored.length || block.length !== k
      || block.some((r) => !mine.has(r.id) || r.deletedAt !== null)) return false;

    await tx.update(runIssues)
      .set({ sequence: sql`${runIssues.sequence} - ${k}` })
      .where(and(eq(runIssues.runId, runId), gt(runIssues.sequence, after + k)));
    for (const r of restored) {
      await tx.update(runIssues).set({ sequence: r.sequence, deletedAt: sql`now()` })
        .where(and(eq(runIssues.runId, runId), eq(runIssues.id, r.id)));
    }

    if (created.length) {
      const old = new Map(restored.map((r) => [r.id, r.sequence]));
      const createdSet = new Set(created);
      const top = Math.max(0, ...rows.filter((r) => !createdSet.has(r.id))
        .map((r) => old.get(r.id) ?? (r.sequence > after + k ? r.sequence - k : r.sequence)));
      const order = block.filter((r) => createdSet.has(r.id)).sort((a, b) => a.sequence - b.sequence).map((r) => r.id);
      await tx.update(runIssues)
        .set({
          deletedAt: sql`now()`,
          sequence: sql`${top} + array_position(ARRAY[${sql.join(order.map((id) => sql`${id}`), sql`, `)}]::int[], ${runIssues.id})`,
        })
        .where(and(eq(runIssues.runId, runId), inArray(runIssues.id, order)));
    }
    // Only issues this batch placed: a body can't remove any other catalog row.
    const placedIssues = new Set(block.map((r) => r.issueId));
    const rehide = revived.filter((id) => placedIssues.has(id));
    if (rehide.length) {
      await tx.update(issues).set({ deletedAt: sql`now()` })
        .where(and(inArray(issues.id, rehide), isNull(issues.deletedAt)));
    }
    await within?.(tx);
    return true;
  });
}

/* ------------------------------------------------------------------ *
 * Quick capture (task 1.4b)
 * ------------------------------------------------------------------ */

/** Save a note: its text, and a kind or none (*Unsure*). Nothing else is asked. */
export async function saveNote(userId: string, text: string, kind: Kind | null) {
  const [row] = await db.insert(inbox).values({ userId, rawText: text, kind })
    .returning({ id: inbox.id, createdAt: inbox.createdAt });
  return row;
}

/**
 * What a resolved note now points at: the book, the run, the title (task 8.2, D-217) or the artist (task 9.2,
 * TASK-230) its add wrote to.
 */
export type NoteLink = { bookId: string } | { runId: string } | { titleId: string } | { artistId: string };

/**
 * Resolve an open note of this user's into what an add wrote, inside that
 * add's transaction (task 1.4b, AC-3), so the two stand or fall together.
 * Returns the note's id when it resolved it, null when there was nothing to
 * resolve: not this user's, gone, or resolved already (an add only claims a
 * note once).
 */
export async function resolveNote(tx: Tx, userId: string, noteId: number, link: NoteLink): Promise<number | null> {
  const [row] = await tx.update(inbox)
    .set({
      resolvedAt: sql`now()`, bookId: "bookId" in link ? link.bookId : null, runId: "runId" in link ? link.runId : null,
      titleId: "titleId" in link ? link.titleId : null, artistId: "artistId" in link ? link.artistId : null,
    })
    .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId), isNull(inbox.resolvedAt)))
    .returning({ id: inbox.id });
  return row?.id ?? null;
}

/**
 * An add's undo puts back the note that add resolved (task 1.4b): unresolved,
 * linked to nothing. Only while it still points where the add pointed it, so
 * an undo never reopens a note something else resolved.
 */
export async function reopenNote(tx: Tx, userId: string, noteId: number, link: NoteLink) {
  await tx.update(inbox)
    .set({ resolvedAt: null, bookId: null, runId: null, titleId: null, artistId: null })
    .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId),
      "bookId" in link ? eq(inbox.bookId, link.bookId)
        : "runId" in link ? eq(inbox.runId, link.runId)
        : "titleId" in link ? eq(inbox.titleId, link.titleId) : eq(inbox.artistId, link.artistId)));
}

/* ---------------------------------------------------------------- the plan */

/**
 * A plan period (task 1.7, D-37, D-38): `2027-Q1`, `2027` or `on_deck`. Only
 * the database reads one (`reading_plan`'s CHECKs, `plan_period`); nothing
 * here parses it.
 */
export type Period = string;

/**
 * Every plan write goes through the helpers below (task 1.7): they keep each
 * quarter's `ordinal`, and On deck's (task 5.33, D-210), contiguous from 1 and
 * a bare year's NULL. Each
 * runs in a transaction, `outer` when the caller has one, behind one lock per
 * user, so two moves of one plan never interleave (the quarter order's UNIQUE
 * is deferred to commit, so a renumber may pass through a duplicate).
 */
async function inPlan<T>(userId: string, outer: Tx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const run = async (tx: Tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:plan:${userId}`}))`);
    return fn(tx);
  };
  return outer ? run(outer) : db.transaction(run);
}

const planRow = (userId: string, bookId: string, period: Period) =>
  and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), eq(readingPlan.period, period));

/** What an undo needs of a plan row it takes away: its period, place, kind and date added (task 5.38c). */
const PRIOR_FIELDS = {
  period: readingPlan.period, ordinal: readingPlan.ordinal, reread: readingPlan.reread, addedAt: readingPlan.addedAt,
};

/** A plan row as its undo token carries it: `reread` and `addedAt` only when it has them, as tokens did before. */
const asPrior = (r: { period: Period; ordinal: number | null; reread: boolean; addedAt: Date | null }): PlanPrior =>
  ({ period: r.period, ordinal: r.ordinal, ...(r.reread && { reread: true }), ...stampOf(r.addedAt) });

/** The ordinal a book joining `period` takes: the end of a quarter or of On deck (task 5.33), NULL in a bare year. */
const nextOrdinal = (userId: string, period: Period) => sql`CASE WHEN ${period} ~ '-Q' OR ${period} = 'on_deck' THEN (
  SELECT COALESCE(MAX(q.ordinal), 0) + 1 FROM reading_plan q WHERE q.user_id = ${userId} AND q.period = ${period}
) END`;

/**
 * A write that would put a book in a quarter not open yet (task 5.34, TASK-209, D-210): the quarter you're
 * in and, from N weeks before it starts, the next take books; every later one is closed. Thrown inside the
 * write's transaction, so nothing it did is kept; every route that writes the plan answers it with a 409,
 * `answer()`: *Q2 2027 opens 18 Mar.*, with the period and the day it opens.
 */
export class ClosedQuarter extends Error {
  constructor(readonly period: Period, readonly opensOn: string) {
    super(closedReason(period, opensOn));
  }

  answer() {
    return { error: this.message, reason: "closed" as const, period: this.period, opensOn: this.opensOn };
  }
}

/**
 * The one check a book joining a quarter goes through (task 5.34): `placeInPlan`, and `movePlan` when the
 * book joins `to`, so 2.3's move, 1.4c's add, 2.7's moves and *Even out*, 2.8's and 2.10's all keep to it.
 * N is `reading_settings.plan_opens_weeks` (the default with no row), today the Eastern day (D-67). A bare
 * year, On deck and a quarter open whatever N is (the one you're in, or one already over) read no settings. An undo
 * (`restoreToPlan`, `undoEvenOut`) is no new placement and never comes here.
 */
async function assertOpen(tx: Tx, userId: string, period: Period) {
  const day = today();
  if (isQuarterOpen(period, day, 0)) return;
  const [row] = await tx.select({ weeks: readingSettings.planOpensWeeks }).from(readingSettings)
    .where(eq(readingSettings.userId, userId));
  const weeks = row?.weeks ?? DEFAULT_PLAN_OPENS_WEEKS;
  if (!isQuarterOpen(period, day, weeks)) throw new ClosedQuarter(period, quarterOpensOn(period, weeks));
}

/** Renumber `period` 1…N in its current order; a level with no ordinals is left alone. */
async function closeGap(tx: Tx, userId: string, period: Period) {
  await tx.update(readingPlan)
    .set({
      ordinal: sql`(SELECT count(*)::int FROM reading_plan q
        WHERE q.user_id = ${userId} AND q.period = ${period} AND q.ordinal IS NOT NULL
          AND (q.ordinal, q.book_id) <= (${readingPlan.ordinal}, ${readingPlan.bookId}))`,
    })
    .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period), sql`${readingPlan.ordinal} IS NOT NULL`));
}

/**
 * Place a book in `period`: a quarter or On deck appends it at the end. False, writing
 * nothing, when it is there already. `reread` (task 5.26) writes a planned reread of a Read book.
 * Throws `ClosedQuarter`, writing nothing, for a quarter not open yet (task 5.34).
 */
export async function placeInPlan(userId: string, bookId: string, period: Period, outer?: Tx, reread = false): Promise<boolean> {
  return insertPlan(userId, bookId, period, outer, reread, true);
}

/** `placeInPlan`, with the open-quarter check (`check`) or without it, for the preview's rolled-back move (task 5.34). */
async function insertPlan(userId: string, bookId: string, period: Period, outer: Tx | undefined, reread: boolean, check: boolean) {
  return inPlan(userId, outer, async (tx) => {
    // A book already there doesn't join it: a re-add of one planned in a now-closed quarter is the quiet false it was.
    if (check && !(await tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(planRow(userId, bookId, period))).length) {
      await assertOpen(tx, userId, period);
    }
    // A book joining a period is stamped (task 5.38c): *Recommended* ranks an On deck book by it.
    return (await tx.insert(readingPlan)
      .values({ userId, bookId, period, ordinal: nextOrdinal(userId, period), reread, addedAt: sql`now()` })
      .onConflictDoNothing({ target: [readingPlan.userId, readingPlan.bookId, readingPlan.period] })
      .returning({ bookId: readingPlan.bookId })).length > 0;
  });
}

/**
 * Move a book from `from` to `to`: `from` closes its gap, and a quarter or On
 * deck `to` takes it at the end. A book already in `to` just leaves `from`. False,
 * writing nothing, when the book isn't in `from`. Throws `ClosedQuarter`, writing nothing, when the
 * book would join a quarter not open yet (task 5.34); leaving one is always allowed.
 */
export async function movePlan(userId: string, bookId: string, from: Period, to: Period, outer?: Tx): Promise<boolean> {
  return shiftPlan(userId, bookId, from, to, outer, true);
}

/**
 * `movePlan`, with the open-quarter check (`check`) or without it, for an undo putting a book back (task 5.34). A book
 * joining `to` is stamped (`stamp`, task 5.38c), unless the move is *Even out*'s or its undo's, which redistribute the
 * same books and keep each row's date added; a book already in `to` keeps that row's.
 */
async function shiftPlan(
  userId: string, bookId: string, from: Period, to: Period, outer: Tx | undefined, check: boolean, stamp = true,
) {
  if (from === to) return false;
  return inPlan(userId, outer, async (tx) => {
    const [there] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(planRow(userId, bookId, to));
    if (!there && check) await assertOpen(tx, userId, to);
    const moved = there
      ? await tx.delete(readingPlan).where(planRow(userId, bookId, from)).returning({ bookId: readingPlan.bookId })
      : await tx.update(readingPlan).set({ period: to, ordinal: nextOrdinal(userId, to), ...(stamp && { addedAt: sql`now()` }) })
        .where(planRow(userId, bookId, from)).returning({ bookId: readingPlan.bookId });
    if (moved.length === 0) return false;
    await closeGap(tx, userId, from);
    return true;
  });
}

/** Take a book out of `period` and close the gap it leaves. False when it isn't there. */
export async function takeOutOfPlan(userId: string, bookId: string, period: Period, outer?: Tx): Promise<boolean> {
  return inPlan(userId, outer, async (tx) => {
    const gone = await tx.delete(readingPlan).where(planRow(userId, bookId, period)).returning({ bookId: readingPlan.bookId });
    if (gone.length === 0) return false;
    await closeGap(tx, userId, period);
    return true;
  });
}

/**
 * Put a quarter, or On deck (task 5.33), in this order, 1…N. False, writing
 * nothing, unless `bookIds` is exactly its books, each once.
 */
export async function reorderQuarter(userId: string, period: Period, bookIds: string[], outer?: Tx): Promise<boolean> {
  return inPlan(userId, outer, async (tx) => {
    const now = (await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period), sql`${readingPlan.ordinal} IS NOT NULL`)))
      .map((r) => r.bookId);
    const asked = new Set(bookIds);
    if (now.length === 0 || asked.size !== bookIds.length || now.length !== asked.size || now.some((id) => !asked.has(id))) {
      return false;
    }
    const list = sql`ARRAY[${sql.join(bookIds.map((id) => sql`${id}`), sql`, `)}]::text[]`;
    await tx.update(readingPlan).set({ ordinal: sql`array_position(${list}, ${readingPlan.bookId})` })
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period)));
    return true;
  });
}

/**
 * Move a book within its quarter, or within On deck (task 5.33), to place `to`
 * (clamped to 1…N): the books between close up behind it, and every book keeps
 * its level. *Move up*, *Move down* and a drop on the status screen's Up next (task 1.9). `to` is a
 * place among all the quarter's books, hidden ones too (a book that is no longer
 * `to_read` keeps its place, as a started run does in the queue). Answers the
 * ordinal the book now has; null, writing nothing, when it isn't in that quarter.
 */
export async function moveInQuarter(userId: string, bookId: string, period: Period, to: number, outer?: Tx): Promise<number | null> {
  return inPlan(userId, outer, async (tx) => {
    const order = (await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period), sql`${readingPlan.ordinal} IS NOT NULL`))
      .orderBy(readingPlan.ordinal)).map((r) => r.bookId);
    if (!order.includes(bookId)) return null;
    const target = Math.min(Math.max(1, Math.trunc(to)), order.length);
    order.splice(order.indexOf(bookId), 1);
    order.splice(target - 1, 0, bookId);
    await reorderQuarter(userId, period, order, tx);
    return target;
  });
}

/** *Move to top*: the book becomes its quarter's (or On deck's) 1 and the rest follow in order. False when it isn't there. */
export async function moveToTop(userId: string, bookId: string, period: Period, outer?: Tx): Promise<boolean> {
  return inPlan(userId, outer, async (tx) => {
    const top = await tx.update(readingPlan).set({ ordinal: 0 })
      .where(and(planRow(userId, bookId, period), sql`${readingPlan.ordinal} IS NOT NULL`))
      .returning({ bookId: readingPlan.bookId });
    if (top.length === 0) return false;
    await closeGap(tx, userId, period);
    return true;
  });
}

/**
 * *Move to Someday*: every plan row of the book goes, and each quarter (or On
 * deck) it left closes its gap. Its `book_status` row is left exactly as it is: Someday is a
 * `to_read` book with no plan row (D-37). Answers the periods it left.
 */
export async function moveToSomeday(userId: string, bookId: string, outer?: Tx): Promise<Period[]> {
  return inPlan(userId, outer, async (tx) => {
    const left = (await tx.delete(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId)))
      .returning({ period: readingPlan.period })).map((r) => r.period);
    for (const period of left) await closeGap(tx, userId, period);
    return left;
  });
}

const isQuarter = (period: Period) => period.includes("-Q");
/** A level with an order (D-37, D-210): a quarter, or On deck (task 5.33). Only a bare year has none. */
const isRanked = (period: Period) => isQuarter(period) || period === "on_deck";

/**
 * Put a book back into `period` at `ordinal` (task 2.3): an undo's way back.
 * In a quarter or On deck (task 5.33) the books from that place on move down
 * one, so it stays 1…N; past the end it joins the end. A bare year takes no
 * place. False, writing nothing, when the book is there already, or `reread` (task 5.26) and the
 * book has its one planned reread elsewhere. `addedAt` is the date added the row had (task 5.38c), put
 * back as it was: none for a row that had none, or a token answered before 5.38c.
 */
export async function restoreToPlan(
  userId: string, bookId: string, period: Period, ordinal: number | null, outer?: Tx, reread = false,
  addedAt: string | null = null,
): Promise<boolean> {
  const stamped = addedAt === null ? null : new Date(addedAt);
  return inPlan(userId, outer, async (tx) => {
    const [there] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId),
        reread ? or(eq(readingPlan.period, period), eq(readingPlan.reread, true)) : eq(readingPlan.period, period)));
    if (there) return false;
    if (!isRanked(period)) {
      await tx.insert(readingPlan).values({ userId, bookId, period, ordinal: null, reread, addedAt: stamped });
      return true;
    }
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period)));
    const at = Math.min(Math.max(1, Math.trunc(ordinal ?? n + 1)), n + 1);
    await tx.update(readingPlan).set({ ordinal: sql`${readingPlan.ordinal} + 1` })
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period), gte(readingPlan.ordinal, at)));
    await tx.insert(readingPlan).values({ userId, bookId, period, ordinal: at, reread, addedAt: stamped });
    return true;
  });
}

/** One end of the plan editor's move (task 2.3): a period, or Someday, a `to_read` book with no plan row (D-37). */
export type PlanEnd = Period | "someday";

/** A plan row as it was before a move, which the move's undo puts back. `reread`: it was a planned
 * reread (task 5.26); missing, as in an undo answered before 5.26, it was not. `addedAt`: its date added
 * (task 5.38c), an ISO time; missing for a row that had none, or in an undo answered before 5.38c. */
export type PlanPrior = { period: Period; ordinal: number | null; reread?: boolean; addedAt?: string };

/** What a move did, and all its undo needs. */
export type PlanMove = {
  bookId: string; from: PlanEnd; to: PlanEnd;
  /** The move wrote the book's row in `to` (false when it was there already, or `to` is Someday). */
  placed: boolean;
  /** The rows the move took away, with their places: `from`'s, or every row for Someday. */
  prior: PlanPrior[];
  /** It moved a Read book's planned reread (task 5.26); missing in a move answered before 5.26, it didn't. */
  reread?: boolean;
};

/**
 * The plan editor's move (task 2.3, D-37): a book from one level to another,
 * through the helpers above, so a quarter it joins takes it at the end and a
 * quarter it leaves closes up.
 *
 * - From Someday, the book must be `to_read`, live and in no period; it is placed in `to`.
 * - To Someday, every plan row of the book goes (`moveToSomeday`); `book_status` is untouched.
 * - Between periods, `movePlan`.
 *
 * A planned reread (task 5.26) moves the same way, on its own row: from Someday, a live Read book with no
 * planned reread is placed as one (its rows from reads finished where they were planned stay as they are);
 * between periods, the row at `from` keeps what it is; to Someday, only a reread row goes. On deck takes one
 * too (task 5.39, D-218). A move never lands on a period where the book has a row of the other kind.
 *
 * Null, writing nothing, when the book isn't at `from`, or `from` is `to`, or it would land on such a row.
 * Throws `ClosedQuarter`, writing nothing, when `to` is a quarter not open yet (task 5.34).
 */
export async function planMove(userId: string, bookId: string, from: PlanEnd, to: PlanEnd, outer?: Tx): Promise<PlanMove | null> {
  return movePlanEnd(userId, bookId, from, to, outer, true);
}

/**
 * `planMove`, with the open-quarter check (`check`) or without it: the preview makes the move only to read
 * the figure and rolls it back, so it writes nothing and is never refused (task 5.34).
 */
async function movePlanEnd(userId: string, bookId: string, from: PlanEnd, to: PlanEnd, outer: Tx | undefined, check: boolean) {
  if (from === to) return null;
  return inPlan(userId, outer, async (tx) => {
    const all = await tx.select(PRIOR_FIELDS)
      .from(readingPlan).where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId)));
    if (from === "someday") {
      const [waiting] = await tx.select({ status: bookStatus.status }).from(bookStatus)
        .innerJoin(books, eq(books.id, bookStatus.bookId))
        .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId),
          inArray(bookStatus.status, ["to_read", "read"]), isNull(books.deletedAt)));
      if (!waiting) return null;
      const reread = waiting.status === "read";
      // A To read book is in no period; a Read book has no planned reread, and no row at all in `to`. A reread
      // goes in a year, a quarter or On deck (task 5.39, D-218), where it joins the end.
      if (reread ? all.some((r) => r.reread || r.period === to) : all.length > 0) return null;
      await insertPlan(userId, bookId, to, tx, reread, check);
      return { bookId, from, to, placed: true, prior: [], ...(reread && { reread }) };
    }
    const left = all.find((r) => r.period === from);
    if (!left) return null;
    const { reread } = left;
    const flag = reread ? { reread } : {};
    const prior = asPrior;
    if (to === "someday") {
      // Someday is no plan row (D-37): every row goes, each kept with its kind for the undo; a reread only its own.
      if (reread) await takeOutOfPlan(userId, bookId, from, tx);
      else await moveToSomeday(userId, bookId, tx);
      return { bookId, from, to, placed: false, prior: reread ? [prior(left)] : all.map(prior), ...flag };
    }
    const there = all.find((r) => r.period === to);
    if (there && there.reread !== reread) return null;
    await shiftPlan(userId, bookId, from, to, tx, check);
    return { bookId, from, to, placed: !there, prior: [prior(left)], ...flag };
  });
}

/**
 * A move's undo (task 2.3): the book leaves `to`, when the move put it there,
 * and each row it took away comes back at its old place (`restoreToPlan`), so
 * the quarter it left reads exactly as before. Refuses, changing nothing, when
 * the book has moved on since: it is no longer in `to`, or is back in a period
 * it left. A row comes back only to a live book on your list: never to one
 * removed, Unlisted, Parked or with no status (a plan row is always a listed book's,
 * tasks 1.21, 5.18), and after a move to Someday only to one still `to_read` (read
 * or started since, it has moved on).
 */
export async function undoPlanMove(userId: string, move: PlanMove): Promise<boolean> {
  return undoPlanMoves(userId, [move]);
}

/**
 * Several moves' one undo (task 2.7: *move the overage*): each move undone, last first, in one
 * transaction, so every row and ordinal they changed comes back. All or nothing: when one of them
 * has moved on since, the whole undo refuses and nothing is changed. `also` runs last in the same transaction.
 */
export async function undoPlanMoves(userId: string, moves: PlanMove[], also?: (tx: Tx) => Promise<void>): Promise<boolean> {
  const refused = Symbol("refused");
  try {
    return await db.transaction((tx) => inPlan(userId, tx, async () => {
      for (const move of [...moves].reverse()) await undoMoveIn(tx, userId, move, refused);
      await also?.(tx);
      return true;
    }));
  } catch (e) {
    if (e === refused) return false;
    throw e;
  }
}

/** One move's undo inside the caller's plan transaction; throws `refused` when it has moved on since. */
async function undoMoveIn(tx: Tx, userId: string, move: PlanMove, refused: symbol) {
  const { bookId, to, placed, prior } = move;
  const reread = move.reread === true;
  if (prior.length) {
    const [listed] = await tx.select({ status: bookStatus.status }).from(bookStatus)
      .innerJoin(books, eq(books.id, bookStatus.bookId))
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId), isNull(books.deletedAt)));
    // A plan row is a listed book's: never one Unlisted (task 1.21) or Parked since (tasks 5.15, 5.18).
    if (!listed || listed.status === "unlisted" || listed.status === "parked") throw refused;
    // Back from Someday only as it left: a To read book still to read, a planned reread's book still Read (5.26).
    if (to === "someday" && listed.status !== (reread ? "read" : "to_read")) throw refused;
  }
  const mine = and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId));
  if (to === "someday") {
    // Planned again since: it isn't at Someday any more (a reread: it has a planned reread again).
    const [planned] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(reread ? and(mine, eq(readingPlan.reread, true)) : mine).limit(1);
    if (planned) throw refused;
  } else if (placed) {
    // The row the move wrote, of its own kind: a row of the other kind in `to` is never the move's.
    const [row] = await tx.select({ reread: readingPlan.reread }).from(readingPlan).where(planRow(userId, bookId, to));
    if (!row || row.reread !== reread || !(await takeOutOfPlan(userId, bookId, to, tx))) throw refused;
  }
  for (const p of prior) {
    if (!(await restoreToPlan(userId, bookId, p.period, p.ordinal, tx, p.reread === true, p.addedAt ?? null))) throw refused;
  }
}

/** A book to place, and where, a year or a quarter (task 5.61). `reread`: it was a Read book when it was offered, so placing it plans a reread. */
export type Place = { bookId: string; period: Period; reread?: boolean };

/** What placing many did, and all its one undo needs: each book's move in order, and the statuses written on the way. */
export type PlacedMany = {
  moves: PlanMove[];
  /** Books that had no status, given `to_read`. */
  statused: string[];
  /** Unlisted books moved to `to_read` (task 1.21), and Parked ones with the day each was parked (5.15). */
  promoted: string[]; unparked: Unparked[];
  /** The Unlisted ones among them read before they were placed: a read on one of these is no change since. */
  readBefore: string[];
};

/**
 * Books of a list that can't be placed as they were offered (task 5.61, AC-6): each planned in a year or a quarter,
 * started, finished, given up or removed since. Thrown inside the write's transaction, so nothing is written; the
 * route answers `answer()` with a 409.
 */
export class PlacedSince extends Error {
  constructor(readonly books: { id: string; title: string; now: string }[]) {
    super(`${books.map((b) => `${b.title} ${b.now}`).join(". ")}. Nothing was added.`);
  }

  answer() {
    return { error: this.message, reason: "changed" as const, books: this.books };
  }
}

/**
 * Place a list of books, each in its period, in the order given (task 5.61, TASK-300; 5.63 plans a series with it):
 * all of it or none, in one transaction with one undo (`undoPlaceMany`). Each book joins its quarter's end through
 * `planMove`, from On deck or Someday. As one placed from the sheet does (`writeDestination`), an Unlisted or a Parked
 * book moves to `to_read`, and one with no status gets it; a Read one plans a reread and stays Read (5.26).
 *
 * Throws, writing nothing: `PlacedSince` when any of the books is planned in a year or a quarter already, is Reading,
 * Listening or DNF, is Read when it wasn't offered as a reread (or the other way round), or was removed;
 * `ClosedQuarter` when a period is a quarter not open yet (5.34). The books' rows are locked first, in id order, so a
 * status write waits; then the statuses are written and the plan lock taken, the order an add and a park take them. A
 * book refused under the plan lock rolls the statuses back. With `unpark` off (5.63, which never offers a Parked book) a
 * Parked one is refused too, as `PlacedSince`.
 */
export async function placeMany(userId: string, places: readonly Place[], { unpark = true } = {}): Promise<PlacedMany> {
  const ids = places.map((p) => p.bookId);
  if (new Set(ids).size !== ids.length) throw new Error("placeMany: a book is placed once");
  if (ids.length === 0) return { moves: [], statused: [], promoted: [], unparked: [], readBefore: [] };
  return db.transaction(async (tx) => {
    const rows = await tx.select({ id: books.id, title: books.title, deletedAt: books.deletedAt }).from(books)
      .where(inArray(books.id, ids)).orderBy(books.id).for("no key update");
    const statuses = await tx.select({ bookId: bookStatus.bookId, status: bookStatus.status }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, ids))).orderBy(bookStatus.bookId).for("update");
    const live = rows.filter((r) => r.deletedAt === null).map((r) => r.id);
    const { promoted, unparked } = live.length ? await promote(tx, userId, live) : { promoted: [], unparked: [] };
    const bare = live.filter((id) => !statuses.some((s) => s.bookId === id));
    const statused = bare.length ? await toRead(tx, userId, bare) : [];
    const readBefore = promoted.length === 0 ? [] : (await tx.selectDistinct({ bookId: bookStatus.bookId }).from(bookStatus)
      .leftJoin(readEvents, and(eq(readEvents.userId, bookStatus.userId), eq(readEvents.bookId, bookStatus.bookId)))
      .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, promoted),
        or(isNotNull(readEvents.id), isNotNull(bookStatus.finishedOn))))).map((r) => r.bookId);
    return inPlan(userId, tx, async () => {
      const book = new Map(rows.map((r) => [r.id, r]));
      const status = new Map(statuses.map((s) => [s.bookId, s.status]));
      const planned = await tx.select({ bookId: readingPlan.bookId, period: readingPlan.period, reread: readingPlan.reread })
        .from(readingPlan).where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, ids)));
      const since: PlacedSince["books"] = [];
      for (const { bookId, period, reread = false } of places) {
        const row = book.get(bookId);
        const is = status.get(bookId) ?? null;
        // A Read book's rows from reads finished where they were planned aren't a plan (5.26), but in `period` itself.
        const there = planned.find((p) => p.bookId === bookId && p.period !== "on_deck" && (is !== "read" || p.reread || p.period === period));
        const now = !row || row.deletedAt !== null ? "isn't in your library now"
          : is === "reading" || is === "listening" ? "has been started"
          : is === "dnf" ? "is marked DNF"
          : is === "parked" && !unpark ? "is parked"
          : (is === "read") !== reread ? (reread ? "isn't Read now" : "has been read")
          : there ? `is planned in ${quarterName(there.period)} already` : null;
        if (now) since.push({ id: bookId, title: row?.title ?? bookId, now });
      }
      if (since.length) throw new PlacedSince(since);

      // A Read book's On deck row is its reread, or the row of a read finished there, which stays.
      const decked = new Set(planned.filter((p) => p.period === "on_deck" && (status.get(p.bookId) !== "read" || p.reread))
        .map((p) => p.bookId));
      const moves: PlanMove[] = [];
      for (const { bookId, period } of places) {
        const move = await planMove(userId, bookId, decked.has(bookId) ? "on_deck" : "someday", period, tx);
        if (!move) throw new Error(`placeMany: ${bookId} was checked under the plan lock`);
        moves.push(move);
      }
      return { moves, statused, promoted, unparked, readBefore };
    });
  });
}

/**
 * Placing many, undone (task 5.61): every book leaves the period it was placed in, one from On deck goes back to its
 * place there (`undoMoveIn`), and each status written goes back: `unlisted`, `parked` with its day, or no row. All or
 * nothing: false, changing nothing, when any of them has moved on since, by the rules a move's undo and an add's keep
 * (`undoInside`): a book whose status it wrote must be as it was left, `to_read` with no finish and in no other plan
 * row (a status it created, with no rating or note either), with no read since; a Parked one not queued to listen (5.18);
 * and a book already To read not finished or given up, since its row in the quarter is then where it was read.
 */
export async function undoPlaceMany(userId: string, { moves, statused, promoted, unparked, readBefore }: PlacedMany): Promise<boolean> {
  const wrote = [...statused, ...promoted, ...unparked.map((u) => u.bookId)];
  const placed = new Set(moves.map((m) => m.bookId));
  if (placed.size !== moves.length || new Set(wrote).size !== wrote.length || wrote.some((id) => !placed.has(id))) return false;
  const refused = Symbol("refused");
  const mine = (ids: string[]) => and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, ids), eq(bookStatus.status, "to_read"));
  try {
    return await db.transaction(async (tx) => {
      // Locked as placeMany locks them: the books, their statuses, then the plan.
      await tx.select({ id: books.id }).from(books).where(inArray(books.id, [...placed])).orderBy(books.id).for("no key update");
      if (wrote.length) {
        const left = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(mine(wrote)).orderBy(bookStatus.bookId).for("update");
        if (left.length !== wrote.length) throw refused;
      }
      const toReadStill = moves.filter((m) => !m.reread).map((m) => m.bookId);
      const [done] = toReadStill.length === 0 ? [] : await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
        .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, toReadStill), inArray(bookStatus.status, ["read", "dnf"]))).limit(1);
      if (done) throw refused;
      return inPlan(userId, tx, async () => {
        for (const move of [...moves].reverse()) await undoMoveIn(tx, userId, move, refused);
        if (wrote.length === 0) return true;
        const [again] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
          .where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, wrote))).limit(1);
        // An earlier read is no reason to refuse a Parked book, as in an add's undo, nor an Unlisted one.
        const unread = promoted.filter((id) => !readBefore.includes(id));
        const [read] = await tx.select({ id: readEvents.id }).from(readEvents)
          .where(and(eq(readEvents.userId, userId), inArray(readEvents.bookId, [...statused, ...unread]))).limit(1);
        if (again || read) throw refused;
        if (statused.length) {
          const gone = await tx.delete(bookStatus).where(and(mine(statused), isNull(bookStatus.rating), isNull(bookStatus.notes),
            isNull(bookStatus.finishedOn))).returning({ bookId: bookStatus.bookId });
          if (gone.length !== statused.length) throw refused;
        }
        if (promoted.length) {
          const back = await tx.update(bookStatus).set({ status: "unlisted" }).where(and(mine(promoted),
            or(isNull(bookStatus.finishedOn), inArray(bookStatus.bookId, readBefore))))
            .returning({ bookId: bookStatus.bookId });
          if (back.length !== promoted.length) throw refused;
        }
        if (unparked.length) {
          await lockListen(tx);
          const [queued] = await tx.select({ bookId: listenQueue.bookId }).from(listenQueue)
            .where(inArray(listenQueue.bookId, unparked.map((u) => u.bookId))).limit(1);
          if (queued) throw refused;
          for (const { bookId, parkedOn } of unparked) {
            await tx.update(bookStatus).set({ status: "parked", parkedOn }).where(mine([bookId]));
          }
        }
        return true;
      });
    });
  } catch (e) {
    if (e === refused) return false;
    throw e;
  }
}

/** The plan editor's budget for one period (task 2.3): its words after the move, and how far over capacity. */
export type PlanBudget = {
  period: Period;
  plannedWords: number;
  capacity: number;
  /** plannedWords past capacity; null when it fits (amber, never red: the sheet's). */
  over: number | null;
};

/** What a preview is asked: a book's move, or the words of a book not in the library yet (Add books). */
export type PreviewAsk = { bookId: string; from: PlanEnd } | { words: number | null };

/**
 * The preview (task 2.3): `to`'s budget after the move, before it is confirmed.
 * A book's move is made in a transaction, `plan_capacity` read for `to`, and the
 * transaction rolled back, so the figure is 2.1's view's own (the sheet, the
 * rail and the dashboard never disagree) and nothing is written. A book not in
 * the library yet adds its words to `to`'s total. `to` is a year or a quarter:
 * On deck and Someday have no budget. Null when the book isn't at `from`.
 */
export async function previewPlanMove(userId: string, ask: PreviewAsk, to: Period): Promise<PlanBudget | null> {
  const rollback = Symbol("rollback");
  let budget: PlanBudget | null = null;
  try {
    await db.transaction(async (tx) => {
      let extra = 0;
      if ("bookId" in ask) {
        if (!(await movePlanEnd(userId, ask.bookId, ask.from, to, tx, false))) throw rollback;
      } else {
        extra = ask.words ?? 0;
      }
      const year = Number(to.slice(0, 4));
      const day = today();
      const [row] = await tx.execute<{ planned_words: number; capacity: number }>(sql`
        SELECT planned_words, capacity FROM plan_capacity_on(${day}::date)
        WHERE user_id = ${userId} AND year = ${year} AND period = ${to}`);
      let capacity = row ? Number(row.capacity) : null;
      if (capacity === null) {
        const [s] = await tx.select({ minutesPerDay: readingSettings.minutesPerDay, wordsPerMinute: readingSettings.wordsPerMinute })
          .from(readingSettings).where(eq(readingSettings.userId, userId));
        // plan_capacity's rule for a year nothing counts in: the period you're in counts the days left (5.21).
        capacity = periodCapacity(s ?? DEFAULT_SETTINGS, year, isQuarter(to) ? Number(to.slice(-1)) : null, day);
      }
      const plannedWords = Number(row?.planned_words ?? 0) + extra;
      budget = { period: to, plannedWords, capacity, over: plannedWords > capacity ? plannedWords - capacity : null };
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  return budget;
}

/* ------------------------------------------- rebalance and the stretch year */

/** A year accepted as a stretch year (task 2.7, R3-14): when, and the words it held then. */
export type Acceptance = { year: number; acceptedAt: string; acceptedTotal: number };

/**
 * *Accept it as a stretch year* (task 2.7, F-23): the `plan_acceptance` row for `year`, its date
 * now and its figure the year's planned words (`plan_capacity`'s), written over any earlier one,
 * so a year is accepted once. Null, writing nothing, when the year fits its capacity: there is
 * nothing to accept. The year reads settled while it stays at or under the figure (`planDecision`).
 */
export async function acceptStretch(userId: string, year: number): Promise<Acceptance | null> {
  return inPlan(userId, undefined, async (tx) => {
    const [row] = await tx.execute<{ planned_words: number; capacity: number }>(sql`
      SELECT planned_words, capacity FROM plan_capacity_on(${today()}::date)
      WHERE user_id = ${userId} AND year = ${year} AND quarter IS NULL`);
    if (!row || Number(row.planned_words) <= Number(row.capacity)) return null;
    const acceptedTotal = Number(row.planned_words);
    const [saved] = await tx.insert(planAcceptance).values({ year, acceptedTotal })
      .onConflictDoUpdate({ target: planAcceptance.year, set: { acceptedAt: sql`now()`, acceptedTotal } })
      .returning();
    return { year: saved.year, acceptedAt: saved.acceptedAt.toISOString(), acceptedTotal: Number(saved.acceptedTotal) };
  });
}

/** *Undo acceptance* (task 2.7): the year's row goes, and the year reads over again. False when it wasn't accepted. */
export async function undoAcceptance(year: number): Promise<boolean> {
  return (await db.delete(planAcceptance).where(eq(planAcceptance.year, year))
    .returning({ year: planAcceptance.year })).length > 0;
}

/**
 * *Keep it* on the quarter you're in (task 5.27, D-204): its `quarter_keep` row, written once (a second keep
 * leaves the first). The line is grey for the rest of the quarter; nothing else changes.
 */
export async function keepQuarter(period: string): Promise<void> {
  await db.insert(quarterKeep).values({ period }).onConflictDoNothing();
}

/** *Keep it*'s undo (task 5.27): the quarter's row goes, and its line reads amber again if it still won't fit. */
export async function undoKeepQuarter(period: string): Promise<boolean> {
  return (await db.delete(quarterKeep).where(eq(quarterKeep.period, period))
    .returning({ period: quarterKeep.period })).length > 0;
}

/**
 * *Done planning* on a quarter (task 5.34, TASK-210, D-210): its `quarter_planned` row, so *Plan the next
 * quarter* is no longer due for it (`planReminder`); an empty plan is allowed. True when it wrote the row,
 * false when the quarter was already recorded (a second press changes nothing). Throws `ClosedQuarter`,
 * writing nothing, for a quarter not open yet, through the plan writes' one check (`assertOpen`).
 *
 * The row keeps the quarter's books and words as planned then (task 5.62, D-253, D-256), the sheet's own budget
 * (`plan_capacity_on` today), since closing the quarter moves books out of it; `quarterLookBack` reads them. A quarter
 * already over keeps none, for the same reason.
 */
export async function markQuarterPlanned(userId: string, period: Period): Promise<boolean> {
  return inPlan(userId, undefined, async (tx) => {
    await assertOpen(tx, userId, period);
    const [budget] = await tx.execute<{ books: number; planned_words: number }>(sql`
      SELECT books, planned_words FROM plan_capacity_on(${today()}::date)
      WHERE user_id = ${userId} AND year = ${Number(period.slice(0, 4))} AND period = ${period}`);
    // 'YYYY-Qn' sorts by date.
    const figures = period < quarterOf(today()) ? {}
      : { books: Number(budget?.books ?? 0), words: Number(budget?.planned_words ?? 0), carried: 0 };
    return (await tx.insert(quarterPlanned).values({ period, ...figures }).onConflictDoNothing()
      .returning({ period: quarterPlanned.period })).length > 0;
  });
}

/** *Done planning*'s Undo (task 5.34): the quarter's row goes, its figures with it, and the reminder is due again. False when there was none. */
export async function undoQuarterPlanned(period: Period): Promise<boolean> {
  return (await db.delete(quarterPlanned).where(eq(quarterPlanned.period, period))
    .returning({ period: quarterPlanned.period })).length > 0;
}

/* ------------------------------------------------------- the quarter recipe */

/** A recipe's genre that is under no book's genres (task 5.60): the route's 400, and nothing is written. */
export class UnknownGenre extends Error {
  constructor(readonly genre: string) { super(`${genre} is not one of Calibre's genres`); }
}

/** An Undo of the recipe over a later change (task 5.60): the route's 409, and nothing is written. */
export class RecipeChanged extends Error {
  constructor() { super("the recipe has changed since"); }
}

/**
 * Save the quarter recipe (task 5.60, TASK-298, D-253): `slots` replace the whole recipe at once, in their order, at
 * positions 1…N; an empty list removes it. Each genre must be one of Calibre's, at any level (`book_genre_levels`,
 * D-98), and is kept in its spelling there; one that isn't throws `UnknownGenre`, writing nothing. The slots are
 * `parseRecipe`'s, so their shape is already checked; the table's CHECKs hold it too.
 *
 * Answers the recipe it replaced (`before`) and the one it left (`after`). The Undo is `saveRecipe(before, after)`:
 * with `expect`, the save throws `RecipeChanged`, writing nothing, unless the stored recipe is exactly `expect`, so an
 * Undo puts the old recipe back as it was and never over a later change. One writer at a time (the table's lock).
 */
export async function saveRecipe(
  slots: readonly RecipeSlot[], expect?: readonly RecipeSlot[],
): Promise<{ before: RecipeSlot[]; after: RecipeSlot[] }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`LOCK TABLE plan_recipe IN EXCLUSIVE MODE`);
    const before = (await tx.select({ kind: planRecipe.kind, value: planRecipe.value, count: planRecipe.count })
      .from(planRecipe).orderBy(planRecipe.position)) as RecipeSlot[];
    if (expect && !sameRecipe(before, expect)) throw new RecipeChanged();
    const after: RecipeSlot[] = [];
    for (const slot of slots) {
      if (slot.kind !== "genre") { after.push({ ...slot }); continue; }
      const [found] = await tx.execute<{ genre: string | null }>(sql`
        SELECT min(l.genre) AS genre FROM book_genre_levels l
        WHERE lower(l.genre COLLATE "default") = lower(${slot.value})`);
      if (!found?.genre) throw new UnknownGenre(slot.value ?? "");
      after.push({ ...slot, value: found.genre });
    }
    await tx.delete(planRecipe);
    if (after.length > 0) await tx.insert(planRecipe).values(after.map((s, i) => ({ position: i + 1, ...s })));
    return { before, after };
  });
}

/* ------------------------------------------------------- closing a quarter */

/** What a carry did (task 5.35, TASK-213, D-210): the quarter it emptied of books in hand, the one it filled, and each book's move. */
export type QuarterCarry = { quarter: Period; into: Period; moves: PlanMove[] };

/**
 * Add `n` (less than 0 for an undo) to what `quarter`'s close carried into the next one (task 5.62, D-256). A quarter
 * with no recorded figures gains none.
 */
async function countCarried(tx: Tx, quarter: Period, n: number) {
  await tx.update(quarterPlanned).set({ carried: sql`greatest(${quarterPlanned.carried} + ${n}, 0)` })
    .where(and(eq(quarterPlanned.period, quarter), isNotNull(quarterPlanned.carried)));
}

/**
 * The undo of a quarter's close (task 5.35): the carry's moves or a decision's, as `undoPlanMoves`, and each one that had
 * gone into the next quarter is no longer counted as carried (task 5.62). False, changing nothing, when one has moved on since.
 */
export async function undoClose(userId: string, moves: PlanMove[]): Promise<boolean> {
  return undoPlanMoves(userId, moves, async (tx) => {
    for (const { from, to } of moves) if (isQuarter(from) && to === quarterAfter(from)) await countCarried(tx, from, -1);
  });
}

/** The ended quarter's books in hand (Reading or Listening, a planned reread being read included), in plan order. The row
 * of a read finished before you started the book again isn't one: it stays (`plan_finished`, D-280). */
const inHandIn = (reader: Tx, userId: string, period: Period) =>
  reader.select({ bookId: readingPlan.bookId, ordinal: readingPlan.ordinal, reread: readingPlan.reread, addedAt: readingPlan.addedAt })
    .from(readingPlan)
    .innerJoin(bookStatus, and(eq(bookStatus.userId, readingPlan.userId), eq(bookStatus.bookId, readingPlan.bookId)))
    .innerJoin(books, eq(books.id, readingPlan.bookId))
    .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, period), isNotNull(readingPlan.ordinal),
      inArray(bookStatus.status, IN_PROGRESS), isNull(books.deletedAt),
      sql`NOT EXISTS (SELECT 1 FROM plan_finished f WHERE f.user_id = ${readingPlan.userId}
        AND f.book_id = ${readingPlan.bookId} AND f.period = ${readingPlan.period})`))
    .orderBy(readingPlan.ordinal);

/**
 * *Carry what's in hand* (task 5.35, TASK-213, D-210): when a quarter has ended (`endedQuarter(day)`, the one before the
 * quarter `day` is in), its books Reading or Listening, and a planned reread being read (task 5.26), move into the quarter
 * you're in, to its top in their old order, ahead of what was planned there. Read, Stopped and To read books stay, and so
 * does the row of a read finished there, once you start the book again. Run
 * by the books dashboard's first render on or after the quarter's first day, once `endedQuarterInHand` says there is
 * something to carry (one cheap read on every other day); running it again finds nothing in hand in the ended quarter,
 * so it changes nothing (derived, never stored). It reads under the plan lock, so two first requests carry once. A book
 * already in the quarter you're in just leaves the old one and keeps its place there. The quarter you're in is open, so
 * no `ClosedQuarter`. Answers the carry, whose `moves` `undoPlanMoves` undoes in one (each `prior.ordinal` is the place
 * the book had when it left, the earlier ones already gone, so undoing last first restores both quarters exactly); null
 * when nothing was in hand. The undo is for the moment: a book still Reading in the ended quarter carries again on the next run.
 * The books it moves are counted on the ended quarter's record (`countCarried`, task 5.62); `undoClose` takes them off.
 */
export async function carryEndedQuarter(userId: string, day = today()): Promise<QuarterCarry | null> {
  const quarter = endedQuarter(day);
  const into = quarterOf(day);
  return inPlan(userId, undefined, async (tx) => {
    const hand = await inHandIn(tx, userId, quarter);
    if (hand.length === 0) return null;
    const ids = hand.map((r) => r.bookId);
    const already = new Set((await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, into), inArray(readingPlan.bookId, ids))))
      .map((r) => r.bookId));
    const fresh = hand.filter((r) => !already.has(r.bookId));
    const moves: PlanMove[] = hand.map((r, i) => ({
      bookId: r.bookId, from: quarter, to: into, placed: !already.has(r.bookId),
      prior: [{ period: quarter, ordinal: (r.ordinal ?? 0) - i, ...(r.reread && { reread: true }), ...stampOf(r.addedAt) }],
      ...(r.reread && { reread: true }),
    }));
    await tx.delete(readingPlan).where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, quarter), inArray(readingPlan.bookId, ids)));
    await closeGap(tx, userId, quarter);
    if (fresh.length > 0) {
      // The quarter's own books make room at the top (its UNIQUE is deferred to commit), then the carried take 1…k.
      await tx.update(readingPlan).set({ ordinal: sql`${readingPlan.ordinal} + ${fresh.length}` })
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.period, into), isNotNull(readingPlan.ordinal)));
      // Each joins the quarter you're in, so it is stamped (task 5.38c); the undo puts back the ended quarter's.
      await tx.insert(readingPlan).values(fresh.map((r, i) => ({
        userId, bookId: r.bookId, period: into, ordinal: i + 1, reread: r.reread, addedAt: sql`now()`,
      })));
    }
    await countCarried(tx, quarter, moves.length);
    return { quarter, into, moves };
  });
}

/** What the review lets you do with a book left in the ended quarter (task 5.35). */
export const CLOSE_DECISIONS = ["next", "on_deck", "someday", "park"] as const;
export type CloseDecision = (typeof CLOSE_DECISIONS)[number];

/** A decision's answer, and all its undo needs: a plan move (`undoPlanMove`) or a status change (`undoBookStatus`). */
export type Decided = { move: PlanMove } | { change: BookStatusChange };

/**
 * One decision on a book left in the ended quarter (task 5.35, TASK-213, D-210): *Next quarter* joins the end of the quarter
 * you're in (`planMove`), *On deck* its end (task 5.33), *Someday* takes the plan row away and leaves the status (`planMove`
 * to Someday), *Park* is 5.15's park (`saveBookStatus`). The book must be To read, live and in the ended quarter's plan:
 * null, writing nothing, for any other (the route's 404). The undo puts it back at its ordinal in the ended quarter, To read.
 * *Next quarter* counts as carried on the ended quarter's record (task 5.62), and `undoClose` takes it off.
 */
export async function decideLeftover(userId: string, bookId: string, to: CloseDecision, day = today()): Promise<Decided | null> {
  const quarter = endedQuarter(day);
  const [left] = await db.select({ bookId: readingPlan.bookId }).from(readingPlan)
    .innerJoin(bookStatus, and(eq(bookStatus.userId, readingPlan.userId), eq(bookStatus.bookId, readingPlan.bookId)))
    .innerJoin(books, eq(books.id, readingPlan.bookId))
    .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), eq(readingPlan.period, quarter),
      eq(bookStatus.status, "to_read"), isNull(books.deletedAt)));
  if (!left) return null;
  if (to === "park") {
    const saved = await saveBookStatus(userId, { bookId, status: "parked" });
    if (!saved) return null;
    // The change alone is what the undo takes back; the start and the note are the status control's.
    const { start, note, ...change } = saved;
    void start; void note;
    return { change };
  }
  const move = await inPlan(userId, undefined, async (tx) => {
    const moved = await planMove(userId, bookId, quarter, to === "next" ? quarterOf(day) : to, tx);
    if (moved && to === "next") await countCarried(tx, quarter, 1);
    return moved;
  });
  return move ? { move } : null;
}

/** The quarter after `period`: `2027-Q1` after `2026-Q4`. */
export const nextQuarter = (period: string): Period => quarterAfter(period);

/**
 * *Move the rest…* on the quarter you're in (task 5.27, D-37): every `to_read` book past what its days left hold
 * (`quarter_rest_on` at today, the warning's own rule: its last-ranked unread books) moves through `planMove`,
 * into the next quarter's end in their order (`next`) or On deck. A book started or read stays, and so does a
 * planned reread when the move is On deck (task 5.26; skipped here since On deck takes one, task 5.39). Answers the moves, which `undoPlanMoves`
 * undoes in one. Throws `ClosedQuarter`, moving nothing, into a next quarter not open yet (task 5.34).
 */
export async function moveQuarterOverage(userId: string, period: Period, to: OverageTo): Promise<PlanMove[]> {
  return inPlan(userId, undefined, async (tx) => {
    // A planned reread stays out of On deck's moves (5.26's rule, kept since a reread can go On deck: task 5.39).
    const past = await tx.execute<{ book_id: string }>(sql`
      SELECT r.book_id FROM quarter_rest_on(${today()}::date) r
      JOIN reading_plan p ON p.user_id = r.user_id AND p.book_id = r.book_id AND p.period = r.period
      WHERE r.user_id = ${userId} AND r.period = ${period} AND r.past AND r.status = 'to_read'
        AND NOT (p.reread AND ${to === "on_deck"}::boolean)
      ORDER BY r.ordinal`);
    // Into a quarter or On deck (task 5.33) each joins its end, so first first keeps their order.
    const target = to === "next" ? nextQuarter(period) : "on_deck";
    const moves: PlanMove[] = [];
    for (const { book_id } of past) {
      const move = await planMove(userId, book_id, period, target, tx);
      if (move) moves.push(move);
    }
    return moves;
  });
}

/** Where *move the overage* sends it: the next year's bare-year lane (owner, TASK-066's plan gate), or On deck. */
export type OverageTo = "next" | "on_deck";

/**
 * *Move the overage into the next year* and *Move it to On deck* (task 2.7, D-37): every `to_read`
 * book past its quarter's rule (`plan_overage`, the end of each quarter's order) moves through
 * `planMove`, so each quarter closes up and keeps its order: last first into the next year, first first into
 * On deck, which is ranked (task 5.33), so they join its end in the year's order. A book started or read
 * stays where it is, and so does a planned reread when the move is On deck (task 5.26; skipped here since On
 * deck takes one, task 5.39). Into the next year is its bare-year lane, `2028` for 2027, with no ordinal;
 * On deck is out of every year and its capacity. Nothing is deleted: a book leaves one period for
 * another and its `book_status` is untouched. Answers the moves, which `undoPlanMoves` undoes in one.
 */
export async function moveOverage(userId: string, year: number, to: OverageTo): Promise<PlanMove[]> {
  return inPlan(userId, undefined, async (tx) => {
    // A planned reread stays out of On deck's moves (5.26's rule, kept since a reread can go On deck: task 5.39).
    const past = await tx.execute<{ book_id: string; period: string }>(sql`
      SELECT o.book_id, o.period FROM plan_overage_on(${today()}::date) o
      JOIN reading_plan p ON p.user_id = o.user_id AND p.book_id = o.book_id AND p.period = o.period
      WHERE o.user_id = ${userId} AND o.year = ${year} AND o.past_rule AND o.status = 'to_read'
        AND NOT (p.reread AND ${to === "on_deck"}::boolean)
      ORDER BY o.quarter, o.ordinal ${sql.raw(to === "next" ? "DESC" : "ASC")}`);
    const target = to === "next" ? String(year + 1) : "on_deck";
    const moves: PlanMove[] = [];
    for (const { book_id, period } of past) {
      const move = await planMove(userId, book_id, period, target, tx);
      if (move) moves.push(move);
    }
    return moves;
  });
}

/** A year's quarters as they were (task 2.7): each quarter book with its period and place, which an even-out's undo puts back. */
export type QuarterLayout = { year: number; rows: { bookId: string; period: Period; ordinal: number }[] };

/** Every row in `year`'s quarters, Q1 to Q4, each in its order, with the words it counts (0 when it counts none).
 * `done`: its read there is over (Read, a reread's own row aside; DNF; or read there and in hand again, `plan_finished`). */
async function quarterRows(tx: Tx, userId: string, year: number) {
  return (await tx.execute<{ book_id: string; period: string; ordinal: number; words: number | null; done: boolean }>(sql`
    SELECT p.book_id, p.period, p.ordinal, w.words,
           (COALESCE(st.status = 'dnf' OR (st.status = 'read' AND NOT p.reread), false) OR f.book_id IS NOT NULL) AS done
    FROM reading_plan p
    LEFT JOIN book_status st ON st.user_id = p.user_id AND st.book_id = p.book_id
    LEFT JOIN plan_finished f ON f.user_id = p.user_id AND f.book_id = p.book_id AND f.period = p.period
    LEFT JOIN plan_book_words w ON w.user_id = p.user_id AND w.book_id = p.book_id AND w.period = p.period
    WHERE p.user_id = ${userId} AND p.period LIKE ${`${year}-Q%`}
    ORDER BY p.period, p.ordinal`)).map((r) => ({
    bookId: r.book_id, period: r.period, ordinal: Number(r.ordinal), words: Number(r.words ?? 0), done: r.done,
  }));
}

/** Whether a book is in two of `year`'s quarters (read in one, a reread planned in another, 5.26): *Even out* is then off
 * (task 5.68), since `evenOutQuarters` writes nothing. */
export async function inTwoQuarters(userId: string, year: number): Promise<boolean> {
  const rows = await db.execute(sql`
    SELECT 1 FROM reading_plan WHERE user_id = ${userId} AND period LIKE ${`${year}-Q%`}
    GROUP BY book_id HAVING count(*) > 1 LIMIT 1`);
  return rows.length > 0;
}

/**
 * Put each quarter in `wanted` back as listed: books that change quarter move, then each quarter is
 * reordered. Throws, rolling the caller's transaction back, if a move or a reorder is refused:
 * `wanted` is always exactly the year's quarter books, so a refusal is a bug, never a half-done layout.
 * With `check` (an even-out), a book joining a closed quarter throws `ClosedQuarter` (task 5.34); an
 * undo puts books back wherever they were.
 */
async function layOut(
  tx: Tx, userId: string, now: { bookId: string; period: Period }[], wanted: { bookId: string; period: Period }[], check: boolean,
) {
  const was = new Map(now.map((r) => [r.bookId, r.period]));
  for (const { bookId, period } of wanted) {
    const from = was.get(bookId)!;
    // The same books redistributed: each keeps its date added (task 5.38c).
    if (from !== period && !(await shiftPlan(userId, bookId, from, period, tx, check, false))) {
      throw new Error(`layOut: ${bookId} couldn't move from ${from} to ${period}`);
    }
  }
  const quarters = [...new Set(wanted.map((r) => r.period))];
  for (const period of quarters) {
    if (!(await reorderQuarter(userId, period, wanted.filter((r) => r.period === period).map((r) => r.bookId), tx))) {
      throw new Error(`layOut: ${period} refused its order`);
    }
  }
}

/**
 * *Even out the quarters* (task 2.7, D-37): same books, redistributed. The year's quarter books
 * are read Q1 to Q4, each quarter in its order, and the quarters refilled in that sequence, each
 * book going to the quarter its words' midpoint falls in at an even share each, so the
 * year's order never changes and every quarter stays contiguous from 1. In the year you're in only the
 * quarter you're in and the later ones take part; every row in a quarter already over stays, a book left unread there
 * included (5.35's review decides it), and in any quarter a book whose read there is over stays, its words
 * counting towards that quarter's share (task 5.68, D-280, amending D-148 (5)). The bare-year lane is left
 * as it is. A book in hand you didn't plan (`plan_hand_on`, task 5.45b) stays in the quarter you're
 * in and is never written: its words left take room there, and the planned books even out around it.
 * Answers the layout before, for the undo; null, writing nothing, when a book is in two
 * of the year's quarters (the move would merge its rows). Throws `ClosedQuarter`, moving nothing, when
 * the layout would put a book into a quarter not open yet (task 5.34): the whole even-out is refused.
 */
export async function evenOutQuarters(userId: string, year: number): Promise<QuarterLayout | null> {
  return inPlan(userId, undefined, async (tx) => {
    const rows = await quarterRows(tx, userId, year);
    if (new Set(rows.map((r) => r.bookId)).size !== rows.length) return null;
    const before: QuarterLayout = { year, rows: rows.map(({ bookId, period, ordinal }) => ({ bookId, period, ordinal })) };
    // The rule is shared with the rebalance sheet's preview (task 2.7, 2 of 2), so what it shows is what this writes.
    const [held] = await tx.execute<{ quarter: number; words: number }>(sql`
      SELECT quarter, COALESCE(SUM(words), 0)::int AS words FROM plan_hand_on(${today()}::date)
      WHERE user_id = ${userId} AND year = ${year} GROUP BY quarter`);
    const quarters = evenOut(rows.map((r) => ({ words: r.words, quarter: Number(r.period.slice(-1)), done: r.done })),
      firstQuarterOf(year, today()), held ?? null);
    const wanted = rows.map((r, i) => ({ bookId: r.bookId, period: `${year}-Q${quarters[i]}` }));
    await layOut(tx, userId, rows, wanted, true);
    return before;
  });
}

/**
 * An even-out's undo (task 2.7): the year's quarters back as they were. Refuses, changing nothing,
 * when the year's quarter books are no longer the same books, each once. While they are, it puts
 * every one back where it was before the even-out, so a reorder inside the year since is undone
 * with it (last writer wins; no book is added, lost or taken out of the year).
 */
export async function undoEvenOut(userId: string, layout: QuarterLayout): Promise<boolean> {
  return inPlan(userId, undefined, async (tx) => {
    const now = await quarterRows(tx, userId, layout.year);
    const asked = new Set(layout.rows.map((r) => r.bookId));
    if (asked.size !== layout.rows.length || now.length !== asked.size || now.some((r) => !asked.has(r.bookId))) return false;
    if (layout.rows.some((r) => !r.period.startsWith(`${layout.year}-Q`))) return false;
    const wanted = [...layout.rows].sort((a, b) => a.period.localeCompare(b.period) || a.ordinal - b.ordinal);
    await layOut(tx, userId, now, wanted, false);
    return true;
  });
}

/** A book is in a handful of periods at most; past this a `prior` list is not one a move answered. */
const MAX_PRIOR = 20;

/**
 * A move as `planMove` answered it, checked, or undefined when it isn't one (the undo a client
 * sends back). `isEnd` says what a period or Someday is; the route owns that rule.
 */
export function parsePlanMove(raw: unknown, isEnd: (v: unknown) => v is PlanEnd): PlanMove | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { bookId, from, to, placed, prior, reread } = raw as Record<string, unknown>;
  if (typeof bookId !== "string" || bookId.length === 0 || bookId.length > 200) return undefined;
  if (!isEnd(from) || !isEnd(to) || from === to || typeof placed !== "boolean") return undefined;
  if (!Array.isArray(prior) || prior.length > MAX_PRIOR) return undefined;
  // A planned reread's move (task 5.26) says so, and so does each row it took away; a move answered before 5.26 doesn't, and wasn't.
  if (reread !== undefined && typeof reread !== "boolean") return undefined;
  const rows: PlanPrior[] = [];
  for (const p of prior) {
    if (!p || typeof p !== "object") return undefined;
    const { period, ordinal, reread: again, addedAt } = p as Record<string, unknown>;
    if (!isEnd(period) || period === "someday") return undefined;
    if (ordinal !== null && !(Number.isInteger(ordinal) && (ordinal as number) >= 1)) return undefined;
    if (again !== undefined && typeof again !== "boolean") return undefined;
    // The row's date added (task 5.38c); missing from a token answered before it, or for a row that had none.
    if (addedAt !== undefined && !isStamp(addedAt)) return undefined;
    rows.push({ period, ordinal: ordinal as number | null, ...(again === true && { reread: true }), ...(addedAt !== undefined && { addedAt }) });
  }
  return { bookId, from, to, placed, prior: rows, ...(reread === true && { reread: true }) };
}

/**
 * The comics Up next queue (task 1.10, data model 2.16). Every queue write goes
 * through the helpers below: they keep `ordinal` contiguous from 1. Each is one
 * transaction behind one lock per user, so two reorders of one queue never
 * interleave (the order's UNIQUE is deferred to commit, so a renumber may pass
 * through a duplicate). Nothing here reads or writes a run's progress: a queued
 * run's state is `run_queue_state`'s.
 */
async function inQueue<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:queue:${userId}`}))`);
    return fn(tx);
  });
}

const queueRow = (userId: string, runId: string) => and(eq(runQueue.userId, userId), eq(runQueue.runId, runId));

/** A run that can be queued: real and not soft-deleted. A placeholder is a forward-declared prereq target. */
async function queueable(tx: Tx, runId: string) {
  const [run] = await tx.select({ id: runs.id }).from(runs)
    .where(and(eq(runs.id, runId), eq(runs.placeholder, false), isNull(runs.deletedAt)));
  return Boolean(run);
}

async function queueLength(tx: Tx, userId: string) {
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(runQueue).where(eq(runQueue.userId, userId));
  return row.n;
}

/** Shift the ordinals in `from…to` by `by`. */
function shift(tx: Tx, userId: string, from: number, to: number, by: 1 | -1) {
  return tx.update(runQueue).set({ ordinal: sql`${runQueue.ordinal} + ${by}` })
    .where(and(eq(runQueue.userId, userId), between(runQueue.ordinal, from, to)));
}

export type Queued = { ordinal: number; added: boolean };

/**
 * *+ Up next* (`end`) or *Read next* (`top`, everything else moves down one).
 * A run already queued stays where it is and answers its ordinal. Null,
 * writing nothing, for a placeholder, a soft-deleted or a missing run.
 *
 * The queue's length counts every row, a soft-deleted run's included: that row
 * keeps its ordinal (hidden by the views) so a restored run comes back at its
 * place, which is why the visible list may skip a number. Don't filter it here.
 */
export async function queueRun(userId: string, runId: string, at: "end" | "top"): Promise<Queued | null> {
  return inQueue(userId, async (tx) => {
    if (!(await queueable(tx, runId))) return null;
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (there) return { ordinal: there.ordinal, added: false };
    const n = await queueLength(tx, userId);
    if (at === "top") await shift(tx, userId, 1, n, 1);
    const ordinal = at === "top" ? 1 : n + 1;
    await tx.insert(runQueue).values({ userId, runId, ordinal });
    return { ordinal, added: true };
  });
}

/**
 * Move a queued run to `to` (clamped to 1…N), the runs between closing up
 * behind it: *Move to top*, *Move up*, *Move down* and a drop. Answers its new
 * ordinal; null when it isn't queued.
 */
export async function moveQueued(userId: string, runId: string, to: number): Promise<number | null> {
  return inQueue(userId, async (tx) => {
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (!there) return null;
    const target = Math.min(Math.max(1, Math.trunc(to)), await queueLength(tx, userId));
    const from = there.ordinal;
    if (target === from) return from;
    if (target < from) await shift(tx, userId, target, from - 1, 1);
    else await shift(tx, userId, from + 1, target, -1);
    await tx.update(runQueue).set({ ordinal: target }).where(queueRow(userId, runId));
    return target;
  });
}

/**
 * *Remove*: a hard delete of the queue row (data model 2.16; a queue row is a
 * note to yourself), and the runs after it close the gap. Answers the ordinal
 * it had, which its undo sends back; null when it wasn't queued.
 */
export async function removeQueued(userId: string, runId: string): Promise<number | null> {
  return inQueue(userId, async (tx) => {
    const [gone] = await tx.delete(runQueue).where(queueRow(userId, runId)).returning({ ordinal: runQueue.ordinal });
    if (!gone) return null;
    const n = await queueLength(tx, userId);
    await shift(tx, userId, gone.ordinal + 1, n + 1, -1);
    return gone.ordinal;
  });
}

/**
 * *Remove*'s undo: the run comes back at `ordinal` (clamped to 1…N+1) and the
 * runs from there move down one, so the order is exactly what it was. A run
 * queued again in the meantime is moved there instead. Null for a run that
 * can't be queued.
 */
export async function restoreQueued(userId: string, runId: string, ordinal: number): Promise<number | null> {
  const back = await inQueue(userId, async (tx) => {
    if (!(await queueable(tx, runId))) return null;
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (there) return "queued" as const;
    const n = await queueLength(tx, userId);
    const at = Math.min(Math.max(1, Math.trunc(ordinal)), n + 1);
    await shift(tx, userId, at, n, 1);
    await tx.insert(runQueue).values({ userId, runId, ordinal: at });
    return at;
  });
  return back === "queued" ? moveQueued(userId, runId, ordinal) : back;
}

/**
 * The listen queue (task 5.14, F-59): the audiobooks you mean to listen to
 * next, in order, the run queue's shape (data model 2.16) with no user_id
 * (D-91). Every write goes through the helpers below, which keep `position`
 * contiguous from 1, each in one transaction behind one lock (the order's
 * UNIQUE is deferred to commit, so a renumber may pass through a duplicate).
 * A status write that enters Listening, Read or DNF takes the book off in its
 * own transaction (`saveBookStatus`), and its undo puts it back.
 *
 * Lock order: a status write row-locks the book (`lockBook`), then takes this
 * lock. The queue's own writes take this lock and only read `books`, never
 * lock its row, so the two never wait on each other in opposite orders.
 */
async function lockListen(tx: Tx) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ledger:listen-queue'))`);
}

async function inListen<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await lockListen(tx);
    return fn(tx);
  });
}

/** A book that can be queued: real and not soft-deleted. */
async function listenable(tx: Tx, bookId: string) {
  const [book] = await tx.select({ id: books.id }).from(books)
    .where(and(eq(books.id, bookId), isNull(books.deletedAt)));
  return Boolean(book);
}

/** A Parked book is put away (task 5.15, D-105): never queued, never put back on the queue. Read under the queue's
 * lock: a park takes it after its status write, so one that commits first is seen here, and one that waits for it
 * takes the row off again. */
async function parkedNow(tx: Tx, bookId: string) {
  const [parked] = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
    .where(and(eq(bookStatus.bookId, bookId), eq(bookStatus.status, "parked"))).limit(1);
  return Boolean(parked);
}

async function listenPosition(tx: Tx, bookId: string): Promise<number | null> {
  const [row] = await tx.select({ position: listenQueue.position }).from(listenQueue).where(eq(listenQueue.bookId, bookId));
  return row?.position ?? null;
}

/** Every row counts, a soft-deleted book's included: it keeps its position (the
 * reads hide it) so a restored book comes back to its place. Don't filter it. */
async function listenLength(tx: Tx) {
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(listenQueue);
  return row.n;
}

/** Shift the positions in `from…to` by `by`. */
function shiftListen(tx: Tx, from: number, to: number, by: 1 | -1) {
  return tx.update(listenQueue).set({ position: sql`${listenQueue.position} + ${by}` })
    .where(between(listenQueue.position, from, to));
}

async function moveListenIn(tx: Tx, bookId: string, to: number): Promise<{ position: number; from: number } | null> {
  const from = await listenPosition(tx, bookId);
  if (from === null) return null;
  const target = Math.min(Math.max(1, Math.trunc(to)), await listenLength(tx));
  if (target < from) await shiftListen(tx, target, from - 1, 1);
  else if (target > from) await shiftListen(tx, from + 1, target, -1);
  if (target !== from) await tx.update(listenQueue).set({ position: target }).where(eq(listenQueue.bookId, bookId));
  return { position: target, from };
}

/** Take a book off and close the gap; answers the position it had, or null when it wasn't queued. */
async function unqueueListen(tx: Tx, bookId: string): Promise<number | null> {
  const [gone] = await tx.delete(listenQueue).where(eq(listenQueue.bookId, bookId))
    .returning({ position: listenQueue.position });
  if (!gone) return null;
  const n = await listenLength(tx);
  await shiftListen(tx, gone.position + 1, n + 1, -1);
  return gone.position;
}

/** Put a book back at `position` (clamped to 1…N+1), the books from there moving
 * down one; a book queued again in the meantime is moved there instead. */
async function restoreListenIn(tx: Tx, bookId: string, position: number): Promise<number> {
  const moved = await moveListenIn(tx, bookId, position);
  if (moved) return moved.position;
  const n = await listenLength(tx);
  const at = Math.min(Math.max(1, Math.trunc(position)), n + 1);
  await shiftListen(tx, at, n, 1);
  await tx.insert(listenQueue).values({ bookId, position: at });
  return at;
}

/** The statuses that take a queued book off the listen queue on entering them
 * (owner, TASK-106's plan gate): starting the listen, finishing, giving up, and
 * parking it (task 5.15). */
export const LEAVES_LISTEN_QUEUE: readonly string[] = ["listening", "read", "dnf", "parked"];

export type ListenQueued = { position: number; added: boolean };

/**
 * *Queue to listen*: the book joins the end. A book already queued stays where
 * it is and answers its position. Null, writing nothing, for a missing or
 * soft-deleted book. A Parked book (task 5.15, D-105) is put away, so it throws
 * `RefusedStatus` and nothing is written; a park takes the lock after its status
 * write, so one that commits first is seen here, and one that waits for it takes the
 * row off again.
 */
export async function queueListen(bookId: string): Promise<ListenQueued | null> {
  return inListen(async (tx) => {
    if (!(await listenable(tx, bookId))) return null;
    if (await parkedNow(tx, bookId)) throw new RefusedStatus("a parked book can't be queued to listen");
    const there = await listenPosition(tx, bookId);
    if (there !== null) return { position: there, added: false };
    const position = (await listenLength(tx)) + 1;
    await tx.insert(listenQueue).values({ bookId, position });
    return { position, added: true };
  });
}

/** *Move to…*: a queued book to `to` (clamped to 1…N), the books between closing
 * up behind it. Answers its new position and the one it had (the undo moves it
 * back there); null when it isn't queued. */
export async function moveListen(bookId: string, to: number): Promise<{ position: number; from: number } | null> {
  return inListen((tx) => moveListenIn(tx, bookId, to));
}

/** *Remove*: a hard delete of the queue row (a queue row is a note to yourself,
 * data model 2.16), the books after it closing the gap. Answers the position it
 * had, which its undo sends back; null when it wasn't queued. */
export async function removeListen(bookId: string): Promise<number | null> {
  return inListen((tx) => unqueueListen(tx, bookId));
}

/** *Remove*'s undo: the book comes back at `position`, so the order is exactly
 * what it was. Null, writing nothing, for a missing or soft-deleted book. A book
 * parked since (task 5.18) stays off: it throws `RefusedStatus` and nothing is written. */
export async function restoreListen(bookId: string, position: number): Promise<number | null> {
  return inListen(async (tx) => {
    if (!(await listenable(tx, bookId))) return null;
    if (await parkedNow(tx, bookId)) throw new RefusedStatus("the book has been parked since: it stays off the listen queue");
    return restoreListenIn(tx, bookId, position);
  });
}

/** A pasted line to create, unless the library has the same title and author by now. */
export type NewBook = { title: string; author: string; series: string | null; position: number | null };
/** A pasted line, or a library book a line was pointed at (*Use that*, or a match with no status). */
export type BookItem = NewBook | { use: string };

/** Where a release date came from (task 5.57, D-252): Hardcover, or you typed it. */
export type ReleaseSource = "hardcover" | "hand";
/** A release day with where it came from, or *no date yet*, which has no source. */
export type ReleaseDay = { date: string; source: ReleaseSource } | { date: null; source?: undefined };

/**
 * Where an add puts a book (task 1.4c, D-37). Someday is a `to_read` status
 * with no plan row; On deck (task 1.7) is a `to_read` book with an `on_deck`
 * plan row; a shelf is a `shelf_books` row. A year or quarter (task 2.3) is a
 * `to_read` book with that period's plan row, one value (`2027-Q1` or `2027`,
 * D-38), at the end of a quarter. A format you own (task 5.17, D-132; *Paste a
 * list* only) is an unnamed `book_copies` row, and a book the paste created is
 * Unlisted (D-152); it touches no plan and no status a book already had. A copy
 * you want (task 5.54, D-249; every mode) is an unnamed `want` copy of the format, once, and writes no
 * status, not even for a book it created: a book you own or want the format of
 * already is left as it is. A new
 * shelf (task 5.1, *New shelf…*) is a `shelves` row made in the add's own
 * transaction, then a shelf like any other: the entry the add answers names it
 * as `{ kind: "shelf" }` with `newShelf`, so its undo removes the shelf too.
 * *Coming out* (task 5.7; Search and By hand only) is a `releases` row with
 * that date (`YYYY-MM-DD`, or null for *no date yet*) and where it came from
 * (task 5.57) for a book with no status, which a new book is left without, so
 * it is wanted (D-35).
 */
export type Destination =
  | { kind: "someday" } | { kind: "on_deck" } | { kind: "period"; period: Period } | { kind: "shelf"; shelfId: string }
  | { kind: "owned"; format: OwnedFormat } | { kind: "want"; format: OwnedFormat }
  | { kind: "new_shelf"; name: string } | ({ kind: "release" } & ReleaseDay);
/** A destination as an add wrote it: a new shelf is a shelf by then. */
type Placed = Exclude<Destination, { kind: "new_shelf" }>;
export const SOMEDAY: Destination = { kind: "someday" };

/** The plan period an add puts its books in: On deck's, a year's or a quarter's; null for Someday or a shelf. */
const plannedIn = (d: Destination): Period | null => (d.kind === "on_deck" ? "on_deck" : d.kind === "period" ? d.period : null);

/** What an add wrote, and all its undo needs. */
export type AddedEntry = {
  destination: Destination;
  /** `books` rows this add created. */
  created: string[];
  /** Books whose destination row this add wrote: a status, a plan row, a place on the shelf, an owned format's row,
   * or a release. */
  added: string[];
  /** On deck, a year or a quarter: books this add also gave a `to_read` status, because they had none. A format
   * you own (task 5.17): the books it created, each given `unlisted`. */
  statused: string[];
  /** Someday, On deck, a year or a quarter: Unlisted books this add moved to `to_read` (task 1.21), which its undo
   * puts back to `unlisted`. Absent from an entry that promoted none. */
  promoted?: string[];
  /** Someday, On deck, a year or a quarter: Parked books this add moved to `to_read` (task 5.15, D-105), each with
   * the day it was parked; its undo puts back `parked` and the day. Absent from an entry sent before 5.15. */
  unparked?: Unparked[];
  /** The shelf in `destination` is one this add made (task 5.1, *New shelf…*): its undo removes it too. */
  newShelf?: boolean;
  /** A format you own (task 5.54): books whose unnamed wanted copy the add made the one you own, each with whether
   * it gave the book an Unlisted status (`makeOwned`). Their copy is in `added`; the undo makes it wanted again
   * instead of deleting it. Absent from an add that got none. */
  got?: Got[];
  /** *Coming out* (task 5.55): books this add dated apart from `destination.date`, each with the day it gave them
   * (an add of several, each carrying its own). Its undo checks each release against its own day. Absent when every
   * book has the destination's. */
  dates?: Dated[];
  /** *Coming out* (task 5.7c): what each book the add brought back from *Remove* had in its release, which its undo
   * writes back. Absent when the add restored none. */
  restored?: Restored[];
};

/** A release as a removed book kept it (task 5.7c): its date, whose it is, and Hardcover's last move (D-252). */
export type Restored = {
  bookId: string; date: string | null; source: ReleaseSource | null; wasDate: string | null; movedOn: string | null;
};

/** A book an add to *Coming out* gave its own release day (task 5.55): a `YYYY-MM-DD` and its source, or null for *no date yet*. */
export type Dated = { bookId: string } & ReleaseDay;

const sameDay = (a: ReleaseDay, b: ReleaseDay) => a.date === b.date && a.source === b.source;

/** Books grouped by their release day and its source, in first-seen order: one write or one check per group. */
function byDay(ids: string[], dayOf: (id: string) => ReleaseDay): { day: ReleaseDay; ids: string[] }[] {
  const groups: { day: ReleaseDay; ids: string[] }[] = [];
  for (const id of ids) {
    const day = dayOf(id);
    const group = groups.find((g) => sameDay(g.day, day));
    if (group) group.ids.push(id);
    else groups.push({ day, ids: [id] });
  }
  return groups;
}

/** A wanted copy an add to a format you own used up (task 5.54), and whether the book got Unlisted with it. */
export type Got = { bookId: string; unlisted: boolean };

/**
 * An add refused before it wrote anything: the shelf isn't yours, or is a titles shelf (`wrong-kind`, task 8.6: a
 * shelf holds books or titles, never both, 2.5e), or a new shelf's name is in use (`name`: the shelf that has it).
 */
type Refused = { ok: false; reason: "no-shelf" | "wrong-kind" } | { ok: false; reason: "taken"; name: string };

export type AddBooksResult =
  | ({
    ok: true;
    /** Library books a line named by its exact title and author, reused. */
    matched: string[];
  } & AddedEntry)
  | { ok: false; reason: "gone"; missing: string[] }
  | Refused;

/** A book to create, with what Hardcover or the typist said about it. */
export type BookRow = NewBook & {
  hardcoverId?: number | null; coverUrl?: string | null; year?: number | null; pages?: number | null;
  wordCount?: number | null; wordCountSource?: "stated" | "estimated" | null;
  /**
   * The Calibre sync (task 4.4): an author or series it already found by
   * extract's `key()` (whose id may not be the name's slug), and what Calibre
   * owns of the book (D-90). An add leaves them out.
   */
  authorId?: string; seriesId?: string | null;
  /** The series a gap row's link named (task 5.19), as the request sent it: used only when it has `series`' name. */
  seriesHint?: string;
  calibreId?: number | null; bookType?: string;
  universeId?: string | null; universePosition?: number | null;
  subseriesId?: string | null; subseriesPosition?: number | null;
  /** Calibre's comments as plain text and its tags (task 3.5, TASK-078); an add leaves them out. */
  summary?: string | null; subjects?: string[] | null;
  /**
   * A Hardcover result added under a title or author you typed (task 5.56, D-251): which of the two are yours, and
   * what Hardcover calls the book, kept as its `hardcover` row in `book_source_names`. Absent when neither is.
   */
  byHand?: { title: boolean; author: boolean; hardcover: { title: string; author: string } };
};

/**
 * An add whose series is the name of several of yours, with an author that doesn't say which: none of them is theirs,
 * or more than one is (task 5.19, D-276). Thrown inside the add's transaction, so nothing it did is kept, as
 * `ClosedQuarter` is; each route that adds books answers it with a 409, `answer()`.
 */
export class AmbiguousSeries extends Error {
  constructor(readonly series: string, readonly count: number) {
    super(`You have ${count} series called ${series}, and the author doesn't say which. `
      + "Add it from a gap on that series' own page, or by hand with Series empty.");
  }

  answer() {
    return { error: this.message, reason: "series" as const };
  }
}

/**
 * Each row's series, in order, making the ones that are new (task 5.19, D-276). A series is found by its name
 * (`seriesNameKey`: case and spacing aside), never by the slug of it, so *Foo.* is not *Foo*:
 *
 * - `seriesId`, the Calibre sync's own answer, is used as it is;
 * - `seriesHint`, a link's, when a series has that id and the row's name; any other is no error, the name decides;
 * - one series with the name is it, whoever wrote it; of several, the one the row's author has, when exactly one is
 *   theirs, else `AmbiguousSeries` is thrown;
 * - no series with it: one is made, under the name's slug, or the first `-x` id free when another name has that
 *   (as the sync's `freshId`). Rows that name one new series share it.
 */
async function seriesFor(tx: Tx, rows: BookRow[], authorOf: (b: BookRow) => string): Promise<(string | null)[]> {
  const named = rows.some((b) => b.seriesId === undefined && b.series);
  const known = named ? await tx.select({ id: bookSeries.id, name: bookSeries.name, authorId: bookSeries.authorId }).from(bookSeries) : [];
  const byName = new Map<string, typeof known>();
  for (const s of known) byName.set(seriesNameKey(s.name), [...byName.get(seriesNameKey(s.name)) ?? [], s]);
  const taken = new Set(known.map((s) => s.id));
  const made: { id: string; name: string; authorId: string }[] = [];
  const ids = rows.map((b) => {
    if (b.seriesId !== undefined) return b.seriesId;
    if (!b.series) return null;
    const k = seriesNameKey(b.series);
    const same = byName.get(k) ?? [];
    const hinted = same.find((s) => s.id === b.seriesHint);
    if (hinted) return hinted.id;
    if (same.length === 1) return same[0].id;
    if (same.length > 1) {
      const theirs = same.filter((s) => s.authorId === authorOf(b));
      if (theirs.length !== 1) throw new AmbiguousSeries(b.series, same.length);
      return theirs[0].id;
    }
    let id = slug(b.series);
    while (taken.has(id)) id += "-x";
    const row = { id, name: b.series, authorId: authorOf(b) };
    taken.add(id);
    byName.set(k, [row]);
    made.push(row);
    return id;
  });
  if (made.length) await tx.insert(bookSeries).values(made);
  return ids;
}

/** One add at a time: two tabs adding the same new book would both create it. The Calibre sync takes it too. */
export async function addLock(tx: Tx) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ledger:add-books'))`);
}

/** The shelf, when it is this user's, holds books and isn't deleted (task 5.49). */
async function ownShelf(tx: Tx, userId: string, shelfId: string) {
  const [shelf] = await tx.select({ id: shelves.id }).from(shelves)
    .where(and(eq(shelves.id, shelfId), eq(shelves.userId, userId), eq(shelves.kind, "books"), isNull(shelves.deletedAt)));
  return shelf ?? null;
}

/**
 * Refuses an add before it writes anything (called under `addLock`): a shelf
 * that isn't one of your book shelves (one of your titles shelves is `wrong-kind`, task 8.6),
 * or a new shelf's name already in use.
 */
async function refuseDestination(tx: Tx, userId: string, destination: Destination): Promise<Refused | null> {
  if (destination.kind === "shelf" && !(await ownShelf(tx, userId, destination.shelfId))) {
    const [other] = await tx.select({ id: shelves.id }).from(shelves).where(and(
      eq(shelves.id, destination.shelfId), eq(shelves.userId, userId), eq(shelves.kind, "titles"), isNull(shelves.deletedAt)));
    return { ok: false, reason: other ? "wrong-kind" : "no-shelf" };
  }
  if (destination.kind === "new_shelf") {
    const taken = await shelfNamed(tx, userId, shelfName(destination.name));
    if (taken !== null) return { ok: false, reason: "taken", name: taken };
  }
  return null;
}

/**
 * Where an add writes, once its checks have passed: a new shelf (task 5.1) is
 * made now, in the add's transaction, and is a shelf from here on.
 */
async function placeDestination(tx: Tx, userId: string, destination: Destination): Promise<{ destination: Placed; newShelf?: true }> {
  if (destination.kind !== "new_shelf") return { destination };
  const made = await newShelf(tx, userId, destination.name);
  if (!made.ok) throw new Error("placeDestination: the name was checked under the add lock");
  return { destination: { kind: "shelf", shelfId: made.shelf.id }, newShelf: true };
}

/**
 * Create these books, in order, with extract's id for each (D-61), and their
 * authors and series too when they are new: an author by slug, as extract keys
 * them, a series by its name (`seriesFor`, which may throw `AmbiguousSeries`). A
 * series sets `series_position`. Returns the ids. The one path that inserts a
 * book: the adds and the Calibre sync (task 4.4) both come here, under `addLock`.
 */
export async function createBooks(tx: Tx, toCreate: BookRow[]): Promise<string[]> {
  if (toCreate.length === 0) return [];
  const authorOf = (b: BookRow) => b.authorId ?? slug(b.author);
  const authorIds = [...new Set(toCreate.map(authorOf))];
  const knownAuthors = new Set((await tx.select({ id: authors.id }).from(authors)
    .where(inArray(authors.id, authorIds))).map((r) => r.id));
  const newAuthors = new Map<string, string>();
  for (const b of toCreate) {
    const id = authorOf(b);
    if (!knownAuthors.has(id) && !newAuthors.has(id)) newAuthors.set(id, b.author);
  }
  if (newAuthors.size) {
    await tx.insert(authors).values([...newAuthors].map(([id, name]) => ({ id, name }))).onConflictDoNothing();
  }

  const seriesIds = await seriesFor(tx, toCreate, authorOf);

  const bases = [...new Set(toCreate.map((b) => bookId(b.title, b.author)))];
  const taken = new Set((await tx.select({ id: books.id }).from(books)
    .where(or(...bases.map((b) => or(eq(books.id, b), like(books.id, `${b}-x%`)))))).map((r) => r.id));
  const created: string[] = [];
  const rows = toCreate.map((b, i) => {
    const id = bookId(b.title, b.author, taken);
    taken.add(id);
    created.push(id);
    return {
      id, title: b.title, authorId: authorOf(b),
      seriesId: seriesIds[i], seriesPosition: seriesIds[i] ? b.position : null,
      calibreId: b.calibreId ?? null, universeId: b.universeId ?? null, universePosition: b.universePosition ?? null,
      subseriesId: b.subseriesId ?? null, subseriesPosition: b.subseriesPosition ?? null,
      // Undefined is the column's default (`Novel`).
      bookType: b.bookType,
      hardcoverId: b.hardcoverId ?? null, coverUrl: b.coverUrl ?? null,
      publishedYear: b.year ?? null, pageCount: b.pages ?? null,
      wordCount: b.wordCount ?? null, wordCountSource: b.wordCount == null ? null : b.wordCountSource ?? null,
      summary: b.summary ?? null, subjects: b.subjects ?? null,
      // Every add path creates its books here, so this is the one stamp *Recently added* reads (task 2.10b).
      addedAt: sql`now()`,
      titleByHand: b.byHand?.title ?? false, authorByHand: b.byHand?.author ?? false,
    };
  });
  await tx.insert(books).values(rows);
  // What Hardcover calls a book added under a name you typed (task 5.56): the sync finds it by this name too.
  const named = toCreate.flatMap((b, i) => (b.byHand ? [{ bookId: created[i], source: "hardcover", ...b.byHand.hardcover }] : []));
  if (named.length) await tx.insert(bookSourceNames).values(named);
  return created;
}

/** Give each book a `to_read` status unless it has one; returns the books it wrote one for. */
async function toRead(tx: Tx, userId: string, ids: string[]): Promise<string[]> {
  return (await tx.insert(bookStatus)
    .values(ids.map((bookId) => ({ userId, bookId, status: "to_read" })))
    .onConflictDoNothing()
    .returning({ bookId: bookStatus.bookId })).map((r) => r.bookId);
}

/** A Parked book an add moved onto your list (task 5.15), with the day it was parked: its undo puts both back. */
export type Unparked = { bookId: string; parkedOn: string };

/**
 * Move each Unlisted book (task 1.21, D-86) and each Parked book (task 5.15, D-105) onto your list, `to_read`,
 * a Parked one's `parked_on` cleared with its status; returns the Unlisted books it moved and, apart, the Parked
 * ones with their day. The rows are locked in id order first, so the day it answers is the day it cleared.
 */
async function promote(tx: Tx, userId: string, ids: string[]): Promise<{ promoted: string[]; unparked: Unparked[] }> {
  const was = await tx.select({ bookId: bookStatus.bookId, status: bookStatus.status, parkedOn: bookStatus.parkedOn })
    .from(bookStatus)
    .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, ids), inArray(bookStatus.status, ["unlisted", "parked"])))
    .orderBy(bookStatus.bookId).for("update");
  if (was.length === 0) return { promoted: [], unparked: [] };
  await tx.update(bookStatus).set({ status: "to_read", parkedOn: null })
    .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, was.map((r) => r.bookId))));
  return {
    promoted: was.filter((r) => r.status === "unlisted").map((r) => r.bookId),
    unparked: was.filter((r) => r.status === "parked").map((r) => ({ bookId: r.bookId, parkedOn: r.parkedOn! })),
  };
}

/**
 * Write the destination row for each book, unless it is there already: Someday
 * is `book_status = to_read`, and a status the book has is kept (no plan row,
 * D-37), except that an Unlisted book moves to `to_read` (task 1.21) and so does a
 * Parked one (task 5.15, `parked_on` cleared); On deck,
 * a year or a quarter (task 2.3) gives a book with no status, or an Unlisted
 * or Parked one, `to_read` too, then that period's plan row to each book that is
 * `to_read` (read again under the plan lock, so a park that committed meanwhile
 * is kept), at a quarter's end (one read, reading or set aside keeps its
 * status and gets none); a shelf is a `shelf_books` row at the
 * end of the shelf, and leaves an Unlisted book Unlisted. A format you own
 * (task 5.17) is an unnamed `book_copies` row in it, once (a book that owns the
 * format, under any name, keeps what it has, and it isn't counted as this add's;
 * 5.53), and each book in
 * `created` is Unlisted (D-152); no other status, and no plan row. *Coming
 * out* (task 5.7) is a `releases` row for a book with no status at all: a
 * book you have put anywhere is not wanted, so it gets none (owner, at
 * TASK-100's plan gate), and a book with a release keeps the date it has. It
 * writes no status. Returns the books it wrote a destination row for, the
 * statuses On deck (or the owned format's creates) wrote, the Unlisted
 * books it moved and the Parked books it moved, each with its `parked_on`.
 * A copy you want (task 5.54) is an unnamed `want` copy for each book that has
 * no copy of the format, owned or wanted, under any name; it writes no status.
 * An owned add uses up a book's unnamed wanted copy (`makeOwned`, D-260) instead
 * of writing one beside it: the copy is the add's, and `got` names the book.
 * Both lock the books in id order first, as `undoOwned` does.
 */
async function writeDestination(
  tx: Tx, userId: string, destination: Destination, ids: string[], created: string[] = [],
  /** *Coming out* (task 5.55): a book's own release day, where it has one; every other book has the destination's. */
  dates: ReadonlyMap<string, ReleaseDay> = new Map(),
): Promise<Required<Pick<AddedEntry, "added" | "statused" | "promoted" | "unparked">> & Pick<AddedEntry, "got" | "restored">> {
  if (ids.length === 0) return { added: [], statused: [], promoted: [], unparked: [] };
  if (destination.kind === "owned" || destination.kind === "want") {
    const { format } = destination;
    // Each book's lock, as lockBook takes it and in one order: a copy's write or a listen being saved is waited for.
    await tx.select({ id: books.id }).from(books).where(inArray(books.id, [...new Set(ids)])).orderBy(books.id).for("no key update");
    const copies = await tx.select(COPY).from(bookCopies).where(and(inArray(bookCopies.bookId, ids), eq(bookCopies.format, format)));
    const has = new Set(copies.filter((c) => c.state === "own").map((c) => c.bookId));
    if (destination.kind === "want") {
      const wants = new Set(copies.filter((c) => c.state === "want").map((c) => c.bookId));
      const without = ids.filter((id) => !has.has(id) && !wants.has(id));
      const wrote = new Set(without.length === 0 ? [] : (await tx.insert(bookCopies)
        .values(without.map((bookId) => ({ bookId, format, state: "want" })))
        .onConflictDoNothing().returning({ bookId: bookCopies.bookId })).map((r) => r.bookId));
      return { added: ids.filter((id) => wrote.has(id)), statused: [], promoted: [], unparked: [] };
    }
    const without = ids.filter((id) => !has.has(id));
    // A book whose unnamed copy is wanted has that copy made the one you own, not a second one beside it.
    const wanted = copies.filter((c) => c.state === "want" && c.name === null && without.includes(c.bookId))
      .sort((a, b) => (a.bookId < b.bookId ? -1 : a.bookId > b.bookId ? 1 : 0));
    const using = new Set(wanted.map((c) => c.bookId));
    const fresh = without.filter((id) => !using.has(id));
    const wrote = new Set(fresh.length === 0 ? [] : (await tx.insert(bookCopies).values(fresh.map((bookId) => ({ bookId, format })))
      .onConflictDoNothing().returning({ bookId: bookCopies.bookId })).map((r) => r.bookId));
    const statused = created.length === 0 ? [] : (await tx.insert(bookStatus)
      .values(created.map((bookId) => ({ userId, bookId, status: "unlisted" })))
      .onConflictDoNothing().returning({ bookId: bookStatus.bookId })).map((r) => r.bookId);
    const got: Got[] = [];
    for (const copy of wanted) {
      const change = await makeOwned(tx, userId, copy, null);
      got.push({ bookId: copy.bookId, unlisted: change.kind === "add" && change.was?.unlisted === true });
    }
    return {
      added: ids.filter((id) => wrote.has(id) || using.has(id)), statused, promoted: [], unparked: [], ...(got.length && { got }),
    };
  }
  if (destination.kind === "release") {
    const statused = new Set((await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, ids)))).map((r) => r.bookId));
    const wanted = ids.filter((id) => !statused.has(id));
    const dayOf = (id: string): ReleaseDay => dates.get(id) ?? destination;
    const wrote = wanted.length === 0 ? new Set<string>() : new Set((await tx.insert(releases)
      .values(wanted.map((bookId) => ({ bookId, releaseDate: dayOf(bookId).date, source: dayOf(bookId).source ?? null })))
      .onConflictDoNothing().returning({ bookId: releases.bookId })).map((r) => r.bookId));
    // A book the add brought back from *Remove* (task 5.7b, AC-3) still has the release it had: it is the add's
    // book, so the add's date and source replace those, with no move left from the old one (task 5.57), and its undo
    // finds the date it wrote. One update per day and source.
    const revived = wanted.filter((id) => created.includes(id) && !wrote.has(id));
    // Hardcover's cached date may be older than the one just added: forgotten, so the next check asks again (TASK-293).
    if (revived.length) {
      await tx.delete(hardcoverCache).where(inArray(hardcoverCache.key,
        tx.select({ key: sql<string>`'release:' || ${books.hardcoverId}` }).from(books).where(inArray(books.id, revived))));
    }
    // What the updates below replace, read first: the add's undo writes it back (task 5.7c).
    const restored: Restored[] = revived.length === 0 ? [] : (await tx.select({
      bookId: releases.bookId, date: releases.releaseDate, source: releases.source, wasDate: releases.wasDate, movedOn: releases.movedOn,
    }).from(releases).where(inArray(releases.bookId, revived)).for("update"))
      .map((r) => ({ ...r, source: r.source as ReleaseSource | null }));
    for (const { day, ids: group } of byDay(revived, dayOf)) {
      for (const r of await tx.update(releases)
        .set({ releaseDate: day.date, source: day.source ?? null, wasDate: null, movedOn: null })
        .where(inArray(releases.bookId, group)).returning({ bookId: releases.bookId })) wrote.add(r.bookId);
    }
    return {
      added: ids.filter((id) => wrote.has(id)), statused: [], promoted: [], unparked: [], ...(restored.length && { restored }),
    };
  }
  if (destination.kind === "someday") {
    const { promoted, unparked } = await promote(tx, userId, ids);
    const wrote = new Set([...promoted, ...unparked.map((u) => u.bookId), ...await toRead(tx, userId, ids)]);
    return { added: ids.filter((id) => wrote.has(id)), statused: [], promoted, unparked };
  }
  const period = plannedIn(destination);
  if (period !== null) {
    // The status writes come first, in the order a park takes its locks (the book's status row, then the plan).
    const { promoted, unparked } = await promote(tx, userId, ids);
    const statused = await toRead(tx, userId, ids);
    // The status is read again under the plan lock (task 5.15): a park that committed while this add waited for it
    // is Parked now, and a Parked book is in no plan.
    const added = await inPlan(userId, tx, async () => {
      const waiting = new Set((await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
        .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, ids), eq(bookStatus.status, "to_read"))))
        .map((r) => r.bookId));
      const placed: string[] = [];
      for (const id of ids) {
        if (waiting.has(id) && await placeInPlan(userId, id, period, tx)) placed.push(id);
      }
      return placed;
    });
    return { added, statused, promoted, unparked };
  }
  if (destination.kind !== "shelf") throw new Error(`writeDestination: no destination ${destination.kind}`);
  const { shelfId } = destination;
  // As every shelf write (task 5.1): a move reading the order waits for this add, and this add for it.
  if (!(await lockShelf(tx, userId, shelfId))) throw new Error("writeDestination: the shelf was checked under the add lock");
  const there = new Set((await tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks)
    .where(and(eq(shelfBooks.shelfId, shelfId), inArray(shelfBooks.bookId, ids)))).map((r) => r.bookId));
  const [{ top }] = await tx.select({ top: sql<number>`COALESCE(MAX(${shelfBooks.ordinal}), 0)::int` })
    .from(shelfBooks).where(eq(shelfBooks.shelfId, shelfId));
  const fresh = ids.filter((id) => !there.has(id));
  if (fresh.length) {
    await tx.insert(shelfBooks).values(fresh.map((bookId, i) => ({ shelfId, bookId, ordinal: top + 1 + i })));
  }
  return { added: fresh, statused: [], promoted: [], unparked: [] };
}

/**
 * Add books, *Paste a list* (tasks 1.4, 1.4c; 2.15): all of it or none of it,
 * in one transaction. A line whose title and author the library has
 * (case-insensitive, D-61) reuses that book; otherwise the book is created
 * (`createBooks`). Every book the add names then goes to `destination`
 * (`writeDestination`; Someday by default).
 *
 * Refuses, writing nothing, when a book a line was pointed at is gone, the
 * shelf isn't one of this user's book shelves, or a new shelf's name is in use.
 * A new shelf (task 5.1) is made once, for every line.
 */
export async function addBooks(userId: string, items: BookItem[], asked: Destination = SOMEDAY): Promise<AddBooksResult> {
  // *Coming out* is one book and one date (task 5.7; owner, at TASK-100's plan gate): POST /api/books/bulk refuses it.
  if (asked.kind === "release") throw new Error("addBooks: Coming out is Search's and By hand's destination only");
  return db.transaction(async (tx) => {
    await addLock(tx);
    const refused = await refuseDestination(tx, userId, asked);
    if (refused) return refused;

    const uses = [...new Set(items.flatMap((i) => ("use" in i ? [i.use] : [])))];
    if (uses.length) {
      const live = new Set((await tx.select({ id: books.id }).from(books)
        .where(and(inArray(books.id, uses), isNull(books.deletedAt)))).map((r) => r.id));
      const missing = uses.filter((id) => !live.has(id));
      if (missing.length) return { ok: false, reason: "gone", missing } as const;
    }

    const fresh = items.filter((i): i is NewBook => !("use" in i));
    const exact = await sameBooks(tx, fresh);
    // A line with no live book may name one *Remove* took off Coming out: it comes back (task 5.7b, AC-3).
    const misses = [...fresh.keys()].filter((i) => !exact.has(i));
    const removedAt = await removedBooks(tx, misses.map((i) => fresh[i]));
    const removed = new Map([...removedAt].map(([j, id]) => [misses[j], id] as const));

    const matched = new Set<string>();
    const toCreate: NewBook[] = [];
    const creating = new Set<string>(); // a book named twice is created once
    for (const [i, item] of fresh.entries()) {
      const k = bookKey(item.title, item.author);
      const id = exact.get(i);
      if (id) matched.add(id);
      else if (!removed.has(i) && !creating.has(k)) {
        creating.add(k);
        toCreate.push(item);
      }
    }

    // A restored book is the add's as much as a created one: its undo soft-deletes it again.
    const restored = [...new Set(removed.values())];
    await restoreRemoved(tx, restored);
    const created = [...restored, ...await createBooks(tx, toCreate)];
    const createdAs = new Map(toCreate.map((b, i) => [bookKey(b.title, b.author), created[restored.length + i]]));
    // In paste order, so a shelf holds them as they were listed.
    let f = 0;
    const named = [...new Set(items.map((item) => {
      if ("use" in item) return item.use;
      const i = f++;
      return exact.get(i) ?? removed.get(i) ?? createdAs.get(bookKey(item.title, item.author))!;
    }))];
    const placed = await placeDestination(tx, userId, asked);
    const { added, statused, promoted, unparked, got } = await writeDestination(tx, userId, placed.destination, named, created);
    return { ok: true, ...placed, created, matched: [...matched], added, statused, promoted, unparked, ...(got && { got }) } as const;
  });
}

/**
 * The live book with each line's title and author, by position, compared as
 * bookMatches compares them (lower() on both sides, in Postgres), so a confirm
 * never disagrees with the check it follows (D-61).
 */
async function sameBooks(tx: Tx, lines: { title: string; author: string }[]): Promise<Map<number, string>> {
  const exact = new Map<number, string>();
  if (lines.length === 0) return exact;
  const list = (values: string[]) => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`;
  const rows = await tx.execute<{ i: number; id: string }>(sql`
    SELECT q.i::int AS i, m.id
    FROM unnest(${list(lines.map((f) => f.title))}, ${list(lines.map((f) => f.author))}) WITH ORDINALITY AS q(title, author, i)
    CROSS JOIN LATERAL (
      SELECT b.id FROM books b JOIN authors a ON a.id = b.author_id
      WHERE b.deleted_at IS NULL AND lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)
      ORDER BY b.id LIMIT 1
    ) m`);
  for (const r of rows) exact.set(Number(r.i) - 1, r.id);
  return exact;
}

/**
 * The book *Remove* took off Coming out (task 5.7b, D-185) with each line's title and author, by position,
 * compared as `sameBooks` compares them: soft-deleted, its `releases` row kept, no status row. Only *Remove*
 * leaves a book so (an add's undo deletes the release it wrote with the book, and every other soft-deleted book
 * has none), so a later add restores that row instead of creating a second one (AC-3; as a placement is, 0.4).
 * Called under `addLock`, for the lines `sameBooks` found no live book for.
 */
async function removedBooks(tx: Tx, lines: { title: string; author: string }[]): Promise<Map<number, string>> {
  const found = new Map<number, string>();
  if (lines.length === 0) return found;
  const list = (values: string[]) => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`;
  const rows = await tx.execute<{ i: number; id: string }>(sql`
    SELECT q.i::int AS i, m.id
    FROM unnest(${list(lines.map((f) => f.title))}, ${list(lines.map((f) => f.author))}) WITH ORDINALITY AS q(title, author, i)
    CROSS JOIN LATERAL (
      SELECT b.id FROM books b JOIN authors a ON a.id = b.author_id
      WHERE b.deleted_at IS NOT NULL AND lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)
        AND EXISTS (SELECT 1 FROM releases r WHERE r.book_id = b.id)
        AND NOT EXISTS (SELECT 1 FROM book_status st WHERE st.book_id = b.id)
      ORDER BY b.id LIMIT 1
    ) m`);
  for (const r of rows) found.set(Number(r.i) - 1, r.id);
  return found;
}

/**
 * Brings back books *Remove* took off Coming out: the ones `removedBooks` found, which the add then treats as ones it
 * created (task 5.7b, AC-3), and the ones the Calibre sync matched (task 5.7c). Called under `addLock`.
 */
export async function restoreRemoved(tx: Tx, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const back = await tx.update(books).set({ deletedAt: null })
    .where(and(inArray(books.id, ids), isNotNull(books.deletedAt))).returning({ id: books.id });
  if (back.length !== ids.length) throw new Error("restoreRemoved: a removed book changed under the add lock");
}

/**
 * A Hardcover result to add (task 1.4f): what the search showed. `authors` has at least one; the first is saved (D-61).
 * `series` and `position` (task 5.55) are saved with a book the add creates: a series list's, the series opened.
 */
export type HardcoverItem = {
  hardcoverId: number; title: string; authors: string[];
  year: number | null; pages: number | null; coverUrl: string | null;
  series?: string | null; position?: number | null;
  /**
   * Hardcover's own title and first author, when `title` or `authors[0]` is one you typed (task 5.56, D-251). A
   * created book keeps yours, marked as typed, with Hardcover's id and details, and Hardcover's name as its
   * `hardcover` row; a field equal to Hardcover's (or left out) is not yours.
   */
  hardcoverTitle?: string; hardcoverAuthor?: string;
};

/** A book matched to a Hardcover result (D-61): live by its id (`title`, the library's) or its title and author, or one
 * *Remove* took off Coming out (`restored`, task 5.7b), which the add brings back. */
type HardcoverMatch = { id: string; restored: boolean; title?: string };

/**
 * The book each Hardcover result is, by position, in a fixed number of queries however many there are (task 5.55,
 * AC-6): a live book with its `hardcover_id`, else one with its title and any of its authors (the first listed author
 * with a match wins, as the add would have named them), else one *Remove* took off Coming out with them
 * (`removedBooks`). A result with none is created by the add. Called under `addLock`.
 */
async function matchHardcover(tx: Tx, items: HardcoverItem[]): Promise<Map<number, HardcoverMatch>> {
  const found = new Map<number, HardcoverMatch>();
  if (items.length === 0) return found;
  const byId = new Map<number, { id: string; title: string }>();
  for (const r of await tx.select({ id: books.id, title: books.title, hardcoverId: books.hardcoverId }).from(books)
    .where(and(inArray(books.hardcoverId, [...new Set(items.map((i) => i.hardcoverId))]), isNull(books.deletedAt)))
    .orderBy(books.id)) {
    if (!byId.has(r.hardcoverId!)) byId.set(r.hardcoverId!, { id: r.id, title: r.title });
  }
  for (const [i, item] of items.entries()) {
    const live = byId.get(item.hardcoverId);
    if (live) found.set(i, { id: live.id, restored: false, title: live.title });
  }
  // Each result left, once per author, in the authors' order: the first match per result wins.
  const asked = [...items.keys()].filter((i) => !found.has(i))
    .flatMap((i) => items[i].authors.map((author) => ({ i, title: items[i].title, author })));
  const same = await sameBooks(tx, asked);
  for (const [j, a] of asked.entries()) {
    const id = same.get(j);
    if (id && !found.has(a.i)) found.set(a.i, { id, restored: false });
  }
  const left = asked.filter((a) => !found.has(a.i));
  const gone = await removedBooks(tx, left);
  for (const [j, a] of left.entries()) {
    const id = gone.get(j);
    if (id && !found.has(a.i)) found.set(a.i, { id, restored: true });
  }
  return found;
}

/** One result checked for an add of several (task 5.55): a library book or a Hardcover result, with the day *Coming
 * out* gives it when it has its own. */
export type PickedItem = ({ use: string } | { hardcover: HardcoverItem }) & { release?: ReleaseDay };

export type PickedResult =
  | ({
    ok: true;
    /** Each item's book, in the order sent: the library's title for a book you had, and whether it was reused. */
    books: { bookId: string; title: string; reused: boolean }[];
    /** The inbox note this add resolved, into `books[0]` (task 5.55b), or null. */
    note: number | null;
    /** To a format you own or a copy you want: the books left as they were, and which copy of the format each has. */
    has?: { bookId: string; has: "own" | "want" }[];
  } & AddedEntry)
  /** A library book an item named is gone: each with the title it had, null when there is no such row. */
  | { ok: false; reason: "gone"; missing: { id: string; title: string | null }[] }
  | Refused;

/**
 * Add the results checked in Search, and a series' or an author's list, in one step (task 5.55, D-250): all of it
 * or none of it, in one transaction under `addLock`, to any destination *Add to* offers. A library book is used as
 * it is; a Hardcover result is your book when `matchHardcover` finds it (D-61), else created with what the search
 * showed (`createBooks`: its cover, pages and an estimated word count, as a single add saves them, and its series).
 * Two items that are one book (the same id, the same Hardcover id, or the same title and first author) are written
 * once. The books go to `destination` in the order sent (`writeDestination`), so a quarter or a shelf holds them so.
 * *Coming out* gives each book its item's `release`, else the destination's date and source, and the entry's `dates`
 * names those that differ in either, for the undo.
 *
 * Refuses, writing nothing, when a library book an item named is gone (`missing` names it), the shelf isn't one of
 * your book shelves, or a new shelf's name is in use; throws `ClosedQuarter`, writing nothing, for a quarter not
 * open yet. Its undo is `undoAddBooks`, as every add's is. A fixed number of queries whatever the count, except a
 * quarter's places and an owned add's used-up wanted copies, one each.
 *
 * `note` is the inbox note the add came from (task 5.55b): it is resolved, in the same transaction, into the first
 * item's book (a note links one), reused or not. The answer's `note` says it was.
 */
export async function addPicked(
  userId: string, items: PickedItem[], asked: Destination, { note }: { note?: number } = {},
): Promise<PickedResult> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const refused = await refuseDestination(tx, userId, asked);
    if (refused) return refused;

    const uses = [...new Set(items.flatMap((i) => ("use" in i ? [i.use] : [])))];
    const library = new Map<string, string>();
    if (uses.length) {
      const rows = await tx.select({ id: books.id, title: books.title, deletedAt: books.deletedAt }).from(books)
        .where(inArray(books.id, uses));
      for (const r of rows) if (r.deletedAt === null) library.set(r.id, r.title);
      const missing = uses.filter((id) => !library.has(id));
      if (missing.length) {
        const titles = new Map(rows.map((r) => [r.id, r.title] as const));
        return { ok: false, reason: "gone", missing: missing.map((id) => ({ id, title: titles.get(id) ?? null })) } as const;
      }
    }

    const results = items.flatMap((item, i) => ("hardcover" in item ? [{ i, hc: item.hardcover }] : []));
    const matched = await matchHardcover(tx, results.map((r) => r.hc));
    // Each item's book: the library's, or the index of the book to create, one per Hardcover id and per title and author.
    const bookOf = new Map<number, { id: string; title: string; reused: boolean } | number>();
    const toCreate: HardcoverItem[] = [];
    const byHardcover = new Map<number, number>();
    const byKey = new Map<string, number>();
    const restored = new Set<string>();
    for (const [k, { i, hc }] of results.entries()) {
      const m = matched.get(k);
      if (m) {
        if (m.restored) restored.add(m.id);
        bookOf.set(i, { id: m.id, title: m.title ?? hc.title, reused: !m.restored });
        continue;
      }
      const key = bookKey(hc.title, hc.authors[0]);
      const twin = byHardcover.get(hc.hardcoverId) ?? byKey.get(key);
      const n = twin ?? toCreate.push(hc) - 1;
      byHardcover.set(hc.hardcoverId, n);
      byKey.set(key, n);
      bookOf.set(i, n);
    }

    // A restored book is the add's as much as a created one: its undo soft-deletes it again.
    const back = [...restored];
    await restoreRemoved(tx, back);
    // The toast names a restored book as the library spells it, as it does a reused one.
    const backTitles = back.length === 0 ? new Map<string, string>() : new Map((await tx.select({ id: books.id, title: books.title })
      .from(books).where(inArray(books.id, back))).map((r) => [r.id, r.title] as const));
    const made = await createBooks(tx, await newBookRows(tx, userId, toCreate.map((hardcover) => ({ hardcover }))));
    const created = [...back, ...made];

    const answered = items.map((item, i) => {
      if ("use" in item) return { bookId: item.use, title: library.get(item.use)!, reused: true };
      const b = bookOf.get(i)!;
      if (typeof b === "number") return { bookId: made[b], title: toCreate[b].title, reused: false };
      return { bookId: b.id, title: backTitles.get(b.id) ?? b.title, reused: b.reused };
    });
    const named = [...new Set(answered.map((b) => b.bookId))];
    const placed = await placeDestination(tx, userId, asked);
    // *Coming out*: a book's own day, from the first item that names it with one (task 5.55).
    const days = new Map<string, ReleaseDay>();
    if (placed.destination.kind === "release") {
      for (const [i, item] of items.entries()) {
        const { bookId } = answered[i];
        if (item.release && !days.has(bookId)) days.set(bookId, item.release);
      }
    }
    const { added, statused, promoted, unparked, got, restored: replaced } = await writeDestination(
      tx, userId, placed.destination, named, created, days);
    const to = placed.destination;
    const dates = to.kind === "release"
      ? added.filter((id) => days.has(id) && !sameDay(days.get(id)!, to)).map((bookId) => ({ bookId, ...days.get(bookId)! }))
      : [];
    // Books an add to a format you own or a copy you want left as they were: which copy each has (own first).
    const kept = named.filter((id) => !added.includes(id));
    const has = (to.kind === "owned" || to.kind === "want") && kept.length
      ? await copiesHad(tx, kept, to.format) : [];
    const resolved = note === undefined ? null : await resolveNote(tx, userId, note, { bookId: answered[0].bookId });
    return {
      ok: true, ...placed, books: answered, created, added, statused, promoted, unparked, note: resolved,
      ...(got && { got }), ...(has.length && { has }), ...(dates.length && { dates }), ...(replaced && { restored: replaced }),
    } as const;
  });
}

/** What each book has of a format, in the order given: a copy you own, else one you want (task 5.55); a book with
 * neither is left out. One query, as `copyHas` is for one book. */
async function copiesHad(tx: Tx, ids: string[], format: OwnedFormat): Promise<{ bookId: string; has: "own" | "want" }[]> {
  const copies = await tx.select({ bookId: bookCopies.bookId, state: bookCopies.state }).from(bookCopies)
    .where(and(inArray(bookCopies.bookId, ids), eq(bookCopies.format, format)));
  return ids.flatMap((bookId) => {
    const mine = copies.filter((c) => c.bookId === bookId);
    return mine.length === 0 ? [] : [{ bookId, has: mine.some((c) => c.state === "own") ? "own" as const : "want" as const }];
  });
}
/** A book typed by hand: title and author, the rest optional. `seriesId` is a gap row's link's (task 5.19), untrusted. */
export type HandItem = NewBook & { pages: number | null; words: number | null; seriesId?: string };
/** One book to add: a library row the search listed, a Hardcover result, or one typed by hand. */
export type AddBookItem = { use: string } | { hardcover: HardcoverItem } | { hand: HandItem };

export type AddBookResult =
  | ({
    ok: true;
    bookId: string;
    title: string;
    /** The library already had it, so it was reused, not created. */
    reused: boolean;
    /** A reused book's status after the add: one it had is kept. */
    status: string | null;
    /** The inbox note this add resolved (task 1.4b), or null. */
    note: number | null;
    /** To a copy you want (task 5.54), when it wrote nothing: what the book has of that format, a copy you own or one
     * you want, so the toast can say which. */
    has?: "own" | "want";
  } & AddedEntry)
  | { ok: false; reason: "gone" }
  | Refused;

/**
 * Add one book to a destination (task 1.4c; data model 2.15): your library's
 * row when you have it, else a new `books` row, then the destination row, in
 * one transaction. A new shelf (task 5.1) is made in that transaction too.
 *
 * - A Hardcover result (task 1.4f) is your book when a live one has its
 *   `hardcover_id`, or its title and any of its authors (D-61); otherwise it is
 *   created under its first author with the `hardcover_id`, cover, year and
 *   pages, and an estimated word count, pages × your words per page
 *   (architecture § Metadata sources), when it has pages.
 * - A book typed by hand is yours when a live one has its title and author;
 *   otherwise it is created with what you typed: a word count as `stated`,
 *   pages alone estimated as above, neither as no count.
 * - A reused book is left as it is: backfill is 4.2's, and never overwrites.
 * - To a format you own (*Physical copy*, *Audiobook*; task 5.17b) a library
 *   book gets that format's row whatever its status, and a created one is
 *   Unlisted with its row (D-152), as a paste's are (`writeDestination`).
 * - To a copy you want (task 5.54) a book gets an unnamed wanted copy and no
 *   status, a created one included; one that has a copy of the format, owned
 *   or wanted, is left as it is, and the answer's `has` says which it found.
 *
 * Refuses, writing nothing, when the library row is gone, the shelf isn't one
 * of this user's book shelves, or a new shelf's name is in use.
 *
 * `note` is the inbox note the add came from (task 1.4b): it is resolved into
 * the book in the same transaction, the book reused or not.
 */
export async function addBook(
  userId: string, item: AddBookItem, asked: Destination, { note }: { note?: number } = {},
): Promise<AddBookResult> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const refused = await refuseDestination(tx, userId, asked);
    if (refused) return refused;

    let id: string | null = null;
    let title: string;
    let row: BookRow | null = null;
    /** A book *Remove* took off Coming out, brought back by this add (task 5.7b, AC-3). */
    let restored: string | null = null;
    if ("use" in item) {
      const [live] = await tx.select({ id: books.id, title: books.title }).from(books)
        .where(and(eq(books.id, item.use), isNull(books.deletedAt)));
      if (!live) return { ok: false, reason: "gone" } as const;
      ({ id, title } = live);
    } else {
      title = "hardcover" in item ? item.hardcover.title : item.hand.title;
      if ("hardcover" in item) {
        // As an add of several finds its results (task 5.55): one rule for both (D-61).
        const m = (await matchHardcover(tx, [item.hardcover])).get(0);
        if (m) {
          id = m.id;
          if (m.restored) restored = m.id;
          if (m.title) title = m.title;
        }
      } else {
        const same = await sameBooks(tx, [item.hand]);
        id = same.get(0) ?? null;
        if (!id) {
          restored = (await removedBooks(tx, [item.hand])).get(0) ?? null;
          id = restored;
        }
      }
      if (!id) [row] = await newBookRows(tx, userId, [item]);
    }

    if (restored) {
      await restoreRemoved(tx, [restored]);
      // The toast names the book as the library spells it, as it does a reused one.
      [{ title }] = await tx.select({ title: books.title }).from(books).where(eq(books.id, restored));
    }
    // A restored book is the add's as much as a created one: its undo soft-deletes it again.
    const created = row ? await createBooks(tx, [row]) : restored ? [restored] : [];
    const bookIdNow = created[0] ?? id!;
    const placed = await placeDestination(tx, userId, asked);
    // A format you own (task 5.17b) gives a book it created `unlisted` (D-152); every other destination ignores `created`.
    const { added, statused, promoted, unparked, got, restored: replaced } = await writeDestination(
      tx, userId, placed.destination, [bookIdNow], created);
    // An add to a copy you want that wrote nothing: which copy the book has already (own first), for the toast.
    const has = placed.destination.kind === "want" && added.length === 0 ? await copyHas(tx, bookIdNow, placed.destination.format) : null;
    // A reused book's status, so the toast can say what it kept (*Already in your library · read*).
    const [had] = row ? [] : await tx.select({ status: bookStatus.status }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookIdNow)));
    const resolved = note === undefined ? null : await resolveNote(tx, userId, note, { bookId: bookIdNow });
    return {
      ok: true, ...placed, bookId: bookIdNow, title, reused: !row && !restored, status: had?.status ?? null, created, added,
      statused, promoted, unparked, note: resolved, ...(got && { got }), ...(has && { has }), ...(replaced && { restored: replaced }),
    } as const;
  });
}

/** What the book has of a format: a copy you own, else one you want, else null (task 5.54). */
async function copyHas(tx: Tx, bookId: string, format: OwnedFormat): Promise<"own" | "want" | null> {
  const copies = await tx.select({ state: bookCopies.state }).from(bookCopies)
    .where(and(eq(bookCopies.bookId, bookId), eq(bookCopies.format, format)));
  return copies.some((c) => c.state === "own") ? "own" : copies.length ? "want" : null;
}

/**
 * The `books` rows Hardcover results or typed books become, in order. A count is estimated from pages at your words
 * per page, read once for all of them (task 5.55, AC-6), and only when one needs it.
 */
async function newBookRows(tx: Tx, userId: string, items: Exclude<AddBookItem, { use: string }>[]): Promise<BookRow[]> {
  const needs = items.some((i) => ("hardcover" in i ? i.hardcover.pages !== null : i.hand.words === null && i.hand.pages !== null));
  // reading_settings' own default when the user has no row yet (2.0 owns the screen).
  const [s] = needs ? await tx.select({ wpp: readingSettings.wordsPerPage }).from(readingSettings)
    .where(eq(readingSettings.userId, userId)) : [];
  const estimate = (pages: number | null) => (pages === null ? null : pages * (s?.wpp ?? DEFAULT_WORDS_PER_PAGE));
  return items.map((item): BookRow => {
    if ("hardcover" in item) {
      const { hardcoverId, title, authors: [author], year, pages, coverUrl } = item.hardcover;
      // A result's series (task 5.55), with its place in it when it has one.
      const series = item.hardcover.series ?? null;
      const words = estimate(pages);
      // A name you typed over Hardcover's (task 5.56): the book is yours by that name, Hardcover's kept beside it.
      const hardcover = {
        title: normalizeLine(item.hardcover.hardcoverTitle ?? title), author: normalizeLine(item.hardcover.hardcoverAuthor ?? author),
      };
      const byHand = { title: hardcover.title !== normalizeLine(title), author: hardcover.author !== normalizeLine(author), hardcover };
      return {
        title, author, series, position: series ? item.hardcover.position ?? null : null, hardcoverId, coverUrl, year, pages,
        wordCount: words, wordCountSource: words === null ? null : "estimated",
        ...((byHand.title || byHand.author) && { byHand }),
      };
    }
    const { pages, words, seriesId, ...book } = item.hand;
    const guess = words === null ? estimate(pages) : null;
    return {
      ...book, pages, seriesHint: seriesId,
      wordCount: words ?? guess,
      wordCountSource: words !== null ? "stated" : guess !== null ? "estimated" : null,
    };
  });
}

// ---------------------------------------------------------------------------
// your own title or author (task 5.56, D-251)
// ---------------------------------------------------------------------------

/** A book's name as a name write leaves it (task 5.56): its title and author, and which of the two you typed. */
export type BookName = { title: string; authorId: string | null; titleByHand: boolean; authorByHand: boolean };
/** A name write, for its undo: the book's name before it and after it. */
export type NameChange = { bookId: string; prior: BookName; now: BookName };
/** A name write refused, writing nothing: another live book has that title and author (D-61). */
export type NameTaken = { taken: { bookId: string; title: string } };
/** A name write refused, writing nothing: the title or the author typed is empty. */
export type NameEmpty = { empty: "title" | "author" };
/** A name write refused, writing nothing: the author typed is the book's own, spelled another way (one slug, one author). */
export type NameSpelled = { spelled: string };
export type NameSource = "hardcover" | "calibre";

/** The book's name and Calibre id, read under its lock; null when it is missing or soft-deleted. */
async function lockName(tx: Tx, bookId: string) {
  if (!(await lockBook(tx, bookId))) return null;
  const [row] = await tx.select({
    title: books.title, authorId: books.authorId, titleByHand: books.titleByHand, authorByHand: books.authorByHand,
    calibreId: books.calibreId, hardcoverId: books.hardcoverId, author: authors.name,
  }).from(books).leftJoin(authors, eq(authors.id, books.authorId)).where(eq(books.id, bookId));
  return { ...row, author: row.author ?? "" };
}

/** The live book other than this one with the title and author, compared as an add compares them (D-61); null when none. */
async function nameTaken(tx: Tx, bookId: string, title: string, author: string): Promise<NameTaken | null> {
  const [hit] = await tx.execute<{ id: string; title: string }>(sql`
    SELECT b.id, b.title FROM books b JOIN authors a ON a.id = b.author_id
    WHERE b.deleted_at IS NULL AND b.id <> ${bookId} AND lower(b.title) = lower(${title}) AND lower(a.name) = lower(${author})
    ORDER BY b.id LIMIT 1`);
  return hit ? { taken: { bookId: hit.id, title: hit.title } } : null;
}

/** The author an add by this name would reuse (one slug, one author), by the name they have; null when they are new. */
async function authorHad(tx: Tx, name: string): Promise<{ id: string; name: string } | null> {
  const [had] = await tx.select({ id: authors.id, name: authors.name }).from(authors).where(eq(authors.id, slug(name)));
  return had ?? null;
}

/** The author by this name, found or made as an add's is (`createBooks`: the name's slug is its id). */
async function authorNamed(tx: Tx, name: string): Promise<string> {
  const id = slug(name);
  await tx.insert(authors).values({ id, name }).onConflictDoNothing();
  return id;
}

const nameOf = (b: BookName): BookName =>
  ({ title: b.title, authorId: b.authorId, titleByHand: b.titleByHand, authorByHand: b.authorByHand });

/**
 * Your own title or author on a book (task 5.56, D-251, amending D-87): the name is stored as typed (`normalizeLine`),
 * and marked as yours, so no sync, backfill or refresh replaces it. An author is found or made by name, as an add's is.
 * The book keeps its id (D-61) and everything else. On a book Calibre has whose name was all Calibre's until now, that
 * name is kept as its `calibre` row first, so the difference can be shown and taken back before the next sync. On one
 * with a Hardcover id that Calibre doesn't have yet, it is kept as the `hardcover` row (TASK-289), never over one the
 * add wrote: when Calibre has the book, the sync finds it by that name and makes no second one.
 *
 * Refuses, writing nothing: an empty title or author (`empty`), and a title and author another live book has
 * (`taken`, naming it, D-61), and the book's own author spelled another way (`spelled`, the name they have: a book
 * takes an author, it never renames one). `same` when it changes nothing; null when the book is missing or soft-deleted. Takes the
 * add lock, as the adds and the sync do, then the book's.
 */
export async function setBookName(
  bookId: string, input: { title?: string; author?: string },
): Promise<NameChange | NameTaken | NameEmpty | NameSpelled | { same: true } | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const was = await lockName(tx, bookId);
    if (!was) return null;
    const title = input.title === undefined ? was.title : normalizeLine(input.title);
    let author = input.author === undefined ? was.author : normalizeLine(input.author);
    if (!title) return { empty: "title" } as const;
    if (!author) return { empty: "author" } as const;
    const titleTyped = title !== was.title;
    const authorTyped = author !== was.author;
    if (!titleTyped && !authorTyped) return { same: true } as const;
    if (authorTyped) {
      // One author a slug: typed another way, it is the author already here, by the name they have.
      const had = await authorHad(tx, author);
      if (had && had.id === was.authorId) return { spelled: had.name } as const;
      if (had) author = had.name;
    }
    const taken = await nameTaken(tx, bookId, title, author);
    if (taken) return taken;
    if (was.calibreId !== null && !was.titleByHand && !was.authorByHand) {
      const calibre = { title: was.title, author: was.author };
      // A row left from an earlier name of yours is replaced: until now the book's name was Calibre's (D-87).
      await tx.insert(bookSourceNames).values({ bookId, source: "calibre", ...calibre }).onConflictDoUpdate({
        target: [bookSourceNames.bookId, bookSourceNames.source],
        set: {
          ...calibre,
          hidden: sql`${bookSourceNames.hidden} AND ${bookSourceNames.title} = excluded.title AND ${bookSourceNames.author} = excluded.author`,
        },
      });
    } else if (was.hardcoverId !== null && !was.titleByHand && !was.authorByHand) {
      await tx.insert(bookSourceNames).values({ bookId, source: "hardcover", title: was.title, author: was.author }).onConflictDoNothing();
    }
    const now: BookName = {
      title, authorId: authorTyped ? await authorNamed(tx, author) : was.authorId,
      titleByHand: was.titleByHand || titleTyped, authorByHand: was.authorByHand || authorTyped,
    };
    await tx.update(books).set(now).where(eq(books.id, bookId));
    return { bookId, prior: nameOf(was), now };
  });
}

/**
 * *Use Hardcover's* / *Use Calibre's* (task 5.56, D-251): the book takes that source's title, or its author (found or
 * made by name), and the name is no longer yours, so later syncs update it as they do today (D-87). Refuses, writing
 * nothing, a title and author another live book has (`taken`, naming it, D-61). Null, writing nothing, when the book
 * is missing or soft-deleted, has no name from that source (or, for the author, the source has none), or that field
 * isn't yours. `both` takes the title and the author in one write, with one undo (TASK-290), and needs both to be yours.
 */
export async function useSourceName(
  bookId: string, source: NameSource, field: "title" | "author" | "both",
): Promise<NameChange | NameTaken | null> {
  const takes = { title: field !== "author", author: field !== "title" };
  return db.transaction(async (tx) => {
    await addLock(tx);
    const was = await lockName(tx, bookId);
    if (!was || (takes.title && !was.titleByHand) || (takes.author && !was.authorByHand)) return null;
    const [theirs] = await tx.select().from(bookSourceNames)
      .where(and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source)));
    // A source with no author ("") has no author to take.
    if (!theirs || (takes.author && !theirs.author)) return null;
    const title = takes.title ? theirs.title : was.title;
    // By the name that author has here, so the check below sees their books.
    const author = takes.author ? (await authorHad(tx, theirs.author))?.name ?? theirs.author : was.author;
    const taken = await nameTaken(tx, bookId, title, author);
    if (taken) return taken;
    const now: BookName = {
      title, titleByHand: was.titleByHand && !takes.title,
      authorId: author === was.author ? was.authorId : await authorNamed(tx, author), authorByHand: was.authorByHand && !takes.author,
    };
    await tx.update(books).set(now).where(eq(books.id, bookId));
    return { bookId, prior: nameOf(was), now };
  });
}

/**
 * A name write's undo (task 5.56): the book's name before it comes back, marks and all. False, changing nothing, once
 * the book's name has changed since (a sync, another name write) or another live book has taken the old title and
 * author (D-61); null when the book is missing or soft-deleted. A `calibre` or `hardcover` row the write kept
 * stays: it is the name the book has again, so the sync, which matches on it, finds the same book either way.
 */
export async function undoBookName(change: NameChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const is = await lockName(tx, change.bookId);
    if (!is) return null;
    const { now, prior } = change;
    if (is.title !== now.title || is.authorId !== now.authorId || is.titleByHand !== now.titleByHand || is.authorByHand !== now.authorByHand) {
      return false;
    }
    const [had] = prior.authorId === null ? [] : await tx.select({ name: authors.name }).from(authors).where(eq(authors.id, prior.authorId));
    if (prior.authorId !== null && !had) return false;
    if (had && (await nameTaken(tx, change.bookId, prior.title, had.name))) return false;
    await tx.update(books).set(nameOf(prior)).where(eq(books.id, change.bookId));
    return true;
  });
}

/**
 * *Keep mine* (task 5.56, TASK-290, D-251): what this source calls the book is no longer listed, on the sheet or in the
 * Inbox, until the source's name changes (the sync then clears `hidden`). `shown` is the name you were shown, the title,
 * the author or both: false, writing nothing, when the source calls the book something else by now, has no name for it,
 * or differs in a field that wasn't shown, so a press never hides a name you didn't see. True when it was hidden already;
 * null when the book is missing or soft-deleted. Your title and author are left as they are. Takes the add lock, as the
 * sync does, then the book's: the sync writes the source's row before the book's, so the book's alone could deadlock.
 */
export async function keepBookName(
  bookId: string, source: NameSource, shown: { title?: string; author?: string },
): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const book = await lockName(tx, bookId);
    if (!book) return null;
    const at = and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source));
    const [theirs] = await tx.select().from(bookSourceNames).where(at);
    if (!theirs) return false;
    const differs = (mine: boolean, yours: string, name: string) => mine && name !== "" && yours.toLowerCase() !== name.toLowerCase();
    const seen = (was: string | undefined, name: string, differsNow: boolean) => was === undefined ? !differsNow : was === name;
    if (!seen(shown.title, theirs.title, differs(book.titleByHand, book.title, theirs.title))
      || !seen(shown.author, theirs.author, differs(book.authorByHand, book.author, theirs.author))) return false;
    await tx.update(bookSourceNames).set({ hidden: true }).where(at);
    return true;
  });
}

/** *Keep mine*'s undo (TASK-290): the source's name is listed again. False when it has none; null when the book is gone. */
export async function unkeepBookName(bookId: string, source: NameSource): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockBook(tx, bookId))) return null;
    const back = await tx.update(bookSourceNames).set({ hidden: false })
      .where(and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source))).returning({ bookId: bookSourceNames.bookId });
    return back.length > 0;
  });
}

/**
 * An add's undo (task 1.4c, AC-5; R1-09): the destination rows it wrote are
 * removed, and the books it created are soft-deleted (Hard rule 4). A book it
 * reused, and any status or shelf it had before, are left exactly as they
 * were, because only rows the add wrote are named. The authors and series it
 * created stay: catalog, and harmless. On deck (task 1.7), a year or a quarter (task 2.3) take out their
 * plan rows through the plan helpers, and the statuses they wrote with them.
 * An Unlisted book the add promoted (task 1.21) goes back to `unlisted`: an
 * update, never a delete, so the row and anything on it stay. A Parked book it
 * unparked (task 5.15) goes back to `parked` on the day it had, and refuses once
 * it is no longer `to_read`, has a plan row but the add's own, or has been queued
 * to listen since (task 5.18; a finish on its status from an earlier read is no
 * reason to refuse).
 *
 * Refuses, changing nothing, when anything moved in between: a status it wrote
 * is no longer a bare `to_read` (it gained a rating, a note, a finish, or a
 * plan row it didn't write), a book it promoted is no longer `to_read`, or has
 * a read or a plan row it didn't write, a shelf or `on_deck` row is gone, or a book it
 * created has gained another status, shelf or plan row, or a Calibre id (task 5.17b). A `created` book the
 * add didn't also place (and, On deck, give its status) is not one it made,
 * and is refused too.
 */
export async function undoAddBooks(
  userId: string, entry: AddedEntry, { note }: { note?: { id: number; bookId: string } } = {},
): Promise<boolean> {
  const refused = Symbol("refused");
  try {
    return await db.transaction(async (tx) => {
      if (!(await undoInside(tx, userId, entry, refused))) return false;
      // The note the add resolved goes back in the inbox with it (task 1.4b).
      if (note) await reopenNote(tx, userId, note.id, { bookId: note.bookId });
      return true;
    });
  } catch (e) {
    if (e === refused) return false;
    throw e;
  }
}

async function undoInside(tx: Tx, userId: string, entry: AddedEntry, refused: symbol): Promise<boolean> {
  await addLock(tx);
  const { destination, created, added, statused } = entry;
  const promoted = new Set(entry.promoted ?? []);
  // A Parked book the add moved onto your list (task 5.15), with the day it was parked.
  const unparkedDays = new Map((entry.unparked ?? []).map((u) => [u.bookId, u.parkedOn] as const));
  if (unparkedDays.size !== (entry.unparked ?? []).length) return false;
  const unparkedIds = [...unparkedDays.keys()];
  if (added.length === 0 && created.length === 0) return false;
  const placed = new Set(added);
  if (created.some((id) => !placed.has(id))) return false;
  // An add answers a new shelf as the shelf it made (task 5.1): an entry never names one.
  if (destination.kind === "new_shelf") return false;
  // Only *Coming out* dates its books one by one (task 5.55).
  if ((entry.dates?.length || entry.restored?.length) && destination.kind !== "release") return false;
  if (destination.kind === "owned" || destination.kind === "want") return undoCopies(tx, userId, { ...entry, destination }, refused);
  if (destination.kind === "release") return undoRelease(tx, userId, { ...entry, destination }, refused);
  const isShelf = destination.kind === "shelf";
  if (entry.newShelf && !isShelf) return false;
  // On deck, a year or a quarter (task 2.3): the plan period the add wrote its rows in.
  const period = plannedIn(destination);
  const toPlan = period !== null;
  if (toPlan && created.some((id) => !statused.includes(id))) return false;
  // Only Someday and the plan's levels (On deck, a year, a quarter) promote, and only books they placed and didn't create (task 1.21).
  if ([...promoted].some((id) => isShelf || !placed.has(id) || created.includes(id) || statused.includes(id))) return false;
  // So does a Parked book (task 5.15), and a book is one or the other, never both.
  if (unparkedIds.some((id) => isShelf || !placed.has(id) || created.includes(id) || statused.includes(id) || promoted.has(id))) return false;
  // Locked before its rows are read or deleted, in the order a move takes it (task 5.1): never the other way round.
  if (isShelf && !(await lockShelf(tx, userId, destination.shelfId))) return false;

  // The statuses this add wrote: Someday's are its destination rows; a plan level names its own.
  // An Unlisted book it promoted had a status already: that goes back to `unlisted`, not away.
  const statuses = new Set((destination.kind === "someday" ? added : toPlan ? statused : [])
    .filter((id) => !promoted.has(id) && !unparkedDays.has(id)));
  const touched = [...statuses, ...promoted];
  // A Parked book it unparked had a status already: it goes back to `parked` and its day, never away. It is
  // `to_read` still, with no day: a book started, read or given up since is the user's now. Not `promotedRows`:
  // an earlier read leaves a finish on its status, and that is no reason to refuse.
  const unparkedRows = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, unparkedIds),
    eq(bookStatus.status, "to_read"), isNull(bookStatus.parkedOn));
  // A promoted book still on your list as the add left it; a rating or note it had stays with it.
  const promotedRows = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, [...promoted]),
    eq(bookStatus.status, "to_read"), isNull(bookStatus.finishedOn));
  // The rows this add wrote, exactly as it wrote them: a status that has since
  // gained anything is the user's now. The same conditions guard the delete.
  const shelfRows = isShelf
    ? and(eq(shelfBooks.shelfId, destination.shelfId), inArray(shelfBooks.bookId, added)) : undefined;
  const bareStatus = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, [...statuses]), eq(bookStatus.status, "to_read"),
    isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn));
  // A plan row this add didn't write: any, except the add's own period's.
  const notOurs = period !== null ? ne(readingPlan.period, period) : undefined;
  if (isShelf && added.length) {
    const ours = await tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(shelfRows);
    if (ours.length !== placed.size) return false;
  }
  if (period !== null && added.length) {
    const ours = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(and(
      eq(readingPlan.userId, userId), eq(readingPlan.period, period), inArray(readingPlan.bookId, added)));
    if (ours.length !== placed.size) return false;
  }
  if (statuses.size) {
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(bareStatus);
    if (ours.length !== statuses.size) return false;
  }
  if (promoted.size) {
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(promotedRows);
    if (ours.length !== promoted.size) return false;
  }
  if (unparkedIds.length) {
    // Locked in id order, before the plan lock below: a park takes the status row, then the plan lock.
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(unparkedRows)
      .orderBy(bookStatus.bookId).for("update");
    if (ours.length !== unparkedIds.length) return false;
  }
  if (touched.length || unparkedIds.length) {
    // Taking a status away from a book that has been planned since would leave a plan row with no to-read book;
    // and a Parked book is in no plan.
    const planned = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, [...touched, ...unparkedIds]), notOurs)).limit(1);
    if (planned.length) return false;
  }
  if (touched.length) {
    // Nor from one read since and set back to To read: it has history now (task 1.5).
    const read = await tx.select({ id: readEvents.id }).from(readEvents)
      .where(and(eq(readEvents.userId, userId), inArray(readEvents.bookId, touched))).limit(1);
    if (read.length) return false;
  }

  if (created.length) {
    // A book the Calibre sync (4.4) has linked since is Calibre's now: removing it would make the sync skip it for
    // good (task 5.17b), as undoOwned and undoRelease refuse it. The sync takes the add lock, so this check holds.
    // FOR UPDATE, in id order: a copy's write (wantCopy, setOwned) takes the book's lock and not the add lock, so it
    // waits here and then finds the book gone (task 5.54, owner's answer 1).
    const live = await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, created), isNull(books.deletedAt), isNull(books.calibreId))).orderBy(books.id).for("update");
    if (live.length !== new Set(created).size) return false;
    // A new book has nothing but the rows this add wrote: its own status for
    // Someday, that and its plan row (On deck, a year or a quarter), or its place on this shelf. Anything
    // else came later.
    const [others, shelved, planned, copied] = await Promise.all([
      tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(and(inArray(bookStatus.bookId, created),
        isShelf ? undefined : ne(bookStatus.userId, userId))).limit(1),
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(and(inArray(shelfBooks.bookId, created),
        isShelf ? ne(shelfBooks.shelfId, destination.shelfId) : undefined)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(and(inArray(readingPlan.bookId, created),
        toPlan ? or(ne(readingPlan.userId, userId), notOurs) : undefined)).limit(1),
      // Any copy, owned or wanted: it is yours since, and the book goes with this undo (task 5.54, owner's answer 1).
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(inArray(bookCopies.bookId, created)).limit(1),
    ]);
    if (others.length + shelved.length + planned.length + copied.length > 0) return false;
  }

  // Something else wrote between a check and its delete: roll it all back.
  if (isShelf && added.length) {
    const gone = await tx.delete(shelfBooks).where(shelfRows).returning({ bookId: shelfBooks.bookId });
    if (gone.length !== placed.size) throw refused;
  }
  // A shelf this add made (task 5.1) goes with its book, while it is as the add left it.
  if (isShelf && entry.newShelf && !(await dropBareShelf(tx, userId, destination.shelfId))) throw refused;
  if (period !== null) {
    for (const id of placed) if (!(await takeOutOfPlan(userId, id, period, tx))) throw refused;
  }
  if (statuses.size) {
    const gone = await tx.delete(bookStatus).where(bareStatus).returning({ bookId: bookStatus.bookId });
    if (gone.length !== statuses.size) throw refused;
  }
  if (promoted.size) {
    const back = await tx.update(bookStatus).set({ status: "unlisted" }).where(promotedRows)
      .returning({ bookId: bookStatus.bookId });
    if (back.length !== promoted.size) throw refused;
  }
  // Back to Parked on the day it had, after its plan row is out: a Parked book is in no plan (task 5.15). The plan
  // is read again under its lock: a plan write that committed since the check above refuses the whole undo.
  if (unparkedIds.length) {
    const stray = await inPlan(userId, tx, (t) => t.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, unparkedIds))).limit(1));
    if (stray.length) throw refused;
    // Nor on the listen queue (task 5.18): a row written since it was unparked refuses the undo. Read under the
    // queue's lock, after the status rows and the plan lock, the order a park takes them.
    await lockListen(tx);
    const queued = await tx.select({ bookId: listenQueue.bookId }).from(listenQueue)
      .where(inArray(listenQueue.bookId, unparkedIds)).limit(1);
    if (queued.length) throw refused;
  }
  for (const [bookId, parkedOn] of unparkedDays) {
    const back = await tx.update(bookStatus).set({ status: "parked", parkedOn })
      .where(and(unparkedRows, eq(bookStatus.bookId, bookId))).returning({ bookId: bookStatus.bookId });
    if (back.length !== 1) throw refused;
  }
  if (created.length) {
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}

/**
 * An add to *Coming out*, undone (task 5.7): the `releases` row it wrote goes,
 * while it still has the date and the source the add gave it, and a book it created is
 * soft-deleted (Hard rule 4). A book it brought back from *Remove* keeps its row instead, given back the date,
 * source and last move it was removed with (`restored`, task 5.7c), so a later add restores it again. Refuses, changing nothing, when a row it wrote is
 * gone or re-dated, when a book it placed has a status since (*Got it*, or
 * anything else: the book is on your list now), or when a book it created has
 * gained a shelf, a plan row, a read, an owned format or a Calibre id. Called
 * inside `undoInside`'s lock.
 */
async function undoRelease(
  tx: Tx, userId: string, entry: AddedEntry & { destination: { kind: "release" } & ReleaseDay }, refused: symbol,
): Promise<boolean> {
  const { destination, created, added, statused } = entry;
  if (entry.promoted?.length || entry.unparked?.length || statused.length || added.length === 0) return false;
  const placed = new Set(added);
  // A book the add dated on its own day (task 5.55) is checked against that day; every other against the destination's.
  const own = new Map<string, ReleaseDay>((entry.dates ?? []).map((d) => [d.bookId, d]));
  if (own.size !== (entry.dates ?? []).length || [...own.keys()].some((id) => !placed.has(id))) return false;
  // A restored book is one the add placed and counts as created.
  const back = new Map((entry.restored ?? []).map((r) => [r.bookId, r]));
  if (back.size !== (entry.restored ?? []).length || [...back.keys()].some((id) => !placed.has(id) || !created.includes(id))) return false;
  // FOR UPDATE, before anything is read: a status write (*Got it*, saveBookStatus) takes the book FOR NO KEY
  // UPDATE without the add lock, so it waits here, and an undo that waited sees the status it wrote. Its absence
  // can't guard a delete, so the lock is what makes the check hold.
  const live = await tx.select({ id: books.id, calibreId: books.calibreId }).from(books)
    .where(and(inArray(books.id, [...placed].sort()), isNull(books.deletedAt))).orderBy(books.id).for("update");
  if (live.length !== placed.size) return false;
  // A book the Calibre sync (4.4) has linked since is Calibre's now: removing it would make the sync skip it for good.
  const made = new Set(created);
  if (live.some((b) => made.has(b.id) && b.calibreId !== null)) return false;
  const days = byDay([...placed], (id) => own.get(id) ?? destination);
  const rows = or(...days.map(({ day, ids }) => and(inArray(releases.bookId, ids),
    day.date === null ? isNull(releases.releaseDate) : and(eq(releases.releaseDate, day.date), eq(releases.source, day.source)))));
  const ours = await tx.select({ bookId: releases.bookId }).from(releases).where(rows);
  if (ours.length !== placed.size) return false;
  const since = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
    .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, added))).limit(1);
  if (since.length) return false;
  if (created.length) {
    // A new book has nothing but its release: anything else came later.
    const later = await Promise.all([
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(inArray(shelfBooks.bookId, created)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(inArray(readingPlan.bookId, created)).limit(1),
      tx.select({ id: readEvents.id }).from(readEvents).where(inArray(readEvents.bookId, created)).limit(1),
      // Any copy, a wanted one too (task 5.53): it is the owner's since.
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(inArray(bookCopies.bookId, created)).limit(1),
    ]);
    if (later.some((r) => r.length)) return false;
  }
  const inserted = [...placed].filter((id) => !back.has(id));
  if (inserted.length) {
    const gone = await tx.delete(releases).where(and(rows, inArray(releases.bookId, inserted))).returning({ bookId: releases.bookId });
    if (gone.length !== inserted.length) throw refused;
  }
  for (const { bookId, date, source, wasDate, movedOn } of back.values()) {
    const put = await tx.update(releases).set({ releaseDate: date, source, wasDate, movedOn })
      .where(and(rows, eq(releases.bookId, bookId))).returning({ bookId: releases.bookId });
    if (put.length !== 1) throw refused;
  }
  if (created.length) {
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}

/**
 * What *Remove* on Coming out and its undo answer (task 5.7b): done; no such book to act on; a book something holds;
 * or, for *Remove* alone, a book you own or want a copy of (task 5.54).
 */
export type WantedRemoval = "done" | "gone" | "held" | "copies";

/**
 * The book, locked FOR UPDATE, while it has a `releases` row and is live (`deleted: false`) or soft-deleted
 * (`true`); null otherwise. `saveBookStatus` takes the book FOR NO KEY UPDATE, so a status write in flight is
 * waited for and then seen, as `undoRelease` relies on.
 */
async function lockWanted(tx: Tx, bookId: string, deleted: boolean) {
  const [book] = await tx.select({ id: books.id }).from(books)
    .where(and(eq(books.id, bookId), deleted ? isNotNull(books.deletedAt) : isNull(books.deletedAt))).for("update");
  if (!book) return null;
  const [release] = await tx.select({ bookId: releases.bookId }).from(releases).where(eq(releases.bookId, bookId));
  return release ? book : null;
}

/** A status row or a plan row: the book is on your list, not Coming out's to let go (D-185). */
async function wantedHeld(tx: Tx, userId: string, bookId: string): Promise<boolean> {
  const [status, plan] = await Promise.all([
    tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId))).limit(1),
    tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId))).limit(1),
  ]);
  return status.length + plan.length > 0;
}

/**
 * *Remove* on a Coming out row (task 5.7b, D-185): the book is soft-deleted (Hard rule 4), so it leaves every
 * list. It has no status by definition (`wantedReleases`), so nothing else holds it; its `releases` row stays,
 * and is how a later add knows to restore it (`removedBooks`, AC-3). `gone`, writing nothing, for a book that
 * is not live or has no release; `held` for one that has a status or a plan row since the page drew (*Got it* in
 * another tab); `copies` for one you own or want a copy of (task 5.54: its soft delete would take the copy off the
 * Collection too, and the book is not Coming out's alone to let go). Under `addLock`, the lock an add that would
 * restore it takes.
 */
export async function removeWanted(userId: string, bookId: string): Promise<WantedRemoval> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockWanted(tx, bookId, false))) return "gone";
    if (await wantedHeld(tx, userId, bookId)) return "held";
    // A book you own or want a copy of is on the Collection: soft-deleting it would take the copy off too (task 5.54).
    const [copy] = await tx.select({ id: bookCopies.id }).from(bookCopies).where(eq(bookCopies.bookId, bookId)).limit(1);
    if (copy) return "copies";
    await tx.update(books).set({ deletedAt: sql`now()` }).where(eq(books.id, bookId));
    return "done";
  });
}

/**
 * *Remove*'s undo (task 5.7b): the book is live again, back on Coming out with its release. `gone`, writing
 * nothing, when it is not a removed book with a release (live again: an add restored it since, AC-3); `held`
 * when it has a status or a plan row, which nothing in the app writes to a removed book.
 */
export async function undoRemoveWanted(userId: string, bookId: string): Promise<WantedRemoval> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockWanted(tx, bookId, true))) return "gone";
    if (await wantedHeld(tx, userId, bookId)) return "held";
    await tx.update(books).set({ deletedAt: null }).where(eq(books.id, bookId));
    return "done";
  });
}

/** A release date there is, and whose it is. */
export type DatedRelease = Extract<ReleaseDay, { date: string }>;

/**
 * *Use Hardcover's date* on a Coming out row, and its undo (task 5.57, D-252): the book's date goes from yours to
 * Hardcover's (`from` typed, `to` Hardcover's), or back. No move is marked: you chose it. Writes nothing, answering
 * `gone` for a book not on Coming out, `held` for one with a status or a plan row since, and `changed` when the date
 * isn't `from` any more, or when `to` isn't what Hardcover last said (`hardcover_cache`).
 */
export async function swapReleaseDate(
  userId: string, bookId: string, from: DatedRelease, to: DatedRelease,
): Promise<"done" | "gone" | "held" | "changed"> {
  return db.transaction(async (tx) => {
    if (!(await lockWanted(tx, bookId, false))) return "gone";
    if (await wantedHeld(tx, userId, bookId)) return "held";
    if (to.source === "hardcover") {
      const [said] = await tx.select({ date: sql<string | null>`${hardcoverCache.body}->>'date'` }).from(hardcoverCache)
        .innerJoin(books, eq(hardcoverCache.key, sql`'release:' || ${books.hardcoverId}`)).where(eq(books.id, bookId));
      if (said?.date !== to.date) return "changed";
    }
    const wrote = await tx.update(releases)
      .set({ releaseDate: to.date, source: to.source, wasDate: null, movedOn: null })
      // A date with no source counts as typed.
      .where(and(eq(releases.bookId, bookId), eq(releases.releaseDate, from.date), sql`coalesce(${releases.source}, 'hand') = ${from.source}`))
      .returning({ bookId: releases.bookId });
    return wrote.length ? "done" : "changed";
  });
}

/**
 * An add to a format you own or a copy you want, undone (tasks 5.17, 5.17b, 5.54, D-132): the unnamed copies it
 * wrote go, and the books it created lose the Unlisted status an owned add gave them (a wanted add gave none) and
 * are soft-deleted (Hard rule 4). A row a book had before the add was never in `added`, so it stays. A copy you
 * wanted that the add made the one you own (`got`, D-260) is wanted again, as `wantAgain` has it: its Unlisted
 * status goes with it when the add gave it. Refuses, changing nothing, when a row it wrote is gone, has a name
 * now or is the copy a read names (task 5.53), when a book it created has any status beyond the bare Unlisted an
 * owned add wrote (a status, a rating, a note, a finish, a start or a place since) or has gained anything else:
 * another copy (a wanted one too), a shelf, a plan row, a read or a Calibre id, or when a copy it got can't be
 * wanted again. Called inside `undoInside`'s lock.
 */
async function undoCopies(
  tx: Tx, userId: string, entry: AddedEntry & { destination: { kind: "owned" | "want"; format: OwnedFormat } }, refused: symbol,
): Promise<boolean> {
  const { destination: { kind, format }, created, added, statused } = entry;
  const want = kind === "want";
  const made = new Set(created);
  const placed = new Set(added);
  const got = new Map((entry.got ?? []).map((g) => [g.bookId, g.unlisted] as const));
  if (entry.promoted?.length || entry.unparked?.length || got.size !== (entry.got ?? []).length) return false;
  // An owned add's statuses are exactly the books it created; a wanted add writes none and gets nothing.
  if (want ? statused.length > 0 || got.size > 0 : statused.length !== made.size || statused.some((id) => !made.has(id))) return false;
  // A copy it got is a book you had, never one the add made, and the add placed it.
  if ([...got.keys()].some((id) => !placed.has(id) || made.has(id))) return false;
  const written = and(eq(bookCopies.format, format), isNull(bookCopies.name), eq(bookCopies.state, want ? "want" : "own"));
  const rows = and(written, inArray(bookCopies.bookId, added));
  const dropping = added.filter((id) => !got.has(id));
  const unlisted = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, created), eq(bookStatus.status, "unlisted"),
    isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn),
    isNull(bookStatus.startedOn), isNull(bookStatus.positionPercent));
  let ours: { id: number; bookId: string }[] = [];
  if (added.length) {
    // Each book's lock, as lockBook takes it and in one order: a listen being saved with one of these copies
    // (saveBookStatus, setReadCopy) is waited for, and then seen below (task 5.53).
    await tx.select({ id: books.id }).from(books).where(inArray(books.id, added)).orderBy(books.id).for("no key update");
    ours = await tx.select({ id: bookCopies.id, bookId: bookCopies.bookId }).from(bookCopies).where(rows);
    if (ours.length !== new Set(added).size) return false;
    const listened = await tx.select({ id: readEvents.id }).from(readEvents)
      .where(inArray(readEvents.copyId, ours.map((r) => r.id))).limit(1);
    if (listened.length) return false;
  }
  if (made.size) {
    // FOR UPDATE, in id order: a copy's write locks the book (lockBook) without the add lock, so it waits here and
    // then finds it gone. A book Calibre has linked since (4.4's sync, by title and author) is Calibre's now:
    // removing it would make the sync skip it for good.
    const live = await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, created), isNull(books.deletedAt), isNull(books.calibreId))).orderBy(books.id).for("update");
    if (live.length !== made.size) return false;
    if (!want) {
      const bare = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(unlisted);
      if (bare.length !== made.size) return false;
    }
    // A new book has nothing but its row (and, to a format you own, its Unlisted status): anything else came later.
    const later = await Promise.all([
      tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
        .where(and(inArray(bookStatus.bookId, created), want ? undefined : ne(bookStatus.userId, userId))).limit(1),
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies)
        .where(and(inArray(bookCopies.bookId, created), not(written!))).limit(1),
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(inArray(shelfBooks.bookId, created)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(inArray(readingPlan.bookId, created)).limit(1),
      tx.select({ id: readEvents.id }).from(readEvents).where(inArray(readEvents.bookId, created)).limit(1),
    ]);
    if (later.some((r) => r.length > 0)) return false;
  }

  // Something else wrote between a check and its delete: roll it all back.
  if (dropping.length) {
    const gone = await tx.delete(bookCopies).where(and(written, inArray(bookCopies.bookId, dropping))).returning({ bookId: bookCopies.bookId });
    if (gone.length !== new Set(dropping).size) throw refused;
  }
  for (const [bookId, wasUnlisted] of got) {
    const copy = ours.find((c) => c.bookId === bookId);
    if (!copy) throw refused;
    if (!(await wantAgain(tx, userId, { id: copy.id, bookId, format, name: null, state: "own" }, { name: null, unlisted: wasUnlisted }))) throw refused;
  }
  if (made.size) {
    if (!want) {
      const gone = await tx.delete(bookStatus).where(unlisted).returning({ bookId: bookStatus.bookId });
      if (gone.length !== made.size) throw refused;
    }
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}

/**
 * Shelves (task 5.1, TASK-095; data model 2.5e). Every write to one shelf locks
 * its `shelves` row first (`lockShelf`), so two writes to a shelf never
 * interleave; a shelf is made under `addLock`, the lock every add takes, so a
 * name is checked and taken in one step. The order is authored and stored,
 * `ordinal` 1…N as the queue's (2.16); a note is the placement's, so the same
 * book on two shelves keeps two notes. What is read on a shelf is derived
 * (`shelf_progress`, `shelfList`), never written here.
 */

/** A shelf's name as stored and compared (task 5.1): NFKC, trimmed, its spaces collapsed. */
export function shelfName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ");
}

/** A new shelf, or the refusal: `name` is the shelf of yours that has the name already. */
export type NewShelf = { ok: true; shelf: { id: string; name: string } } | { ok: false; reason: "taken"; name: string };

/**
 * Your live book shelf already called `name` (as `shelfName` writes it), case and spacing aside;
 * null when none is. A deleted shelf's name is free (task 5.49, D-227); `except` is the shelf a
 * rename is renaming, which may keep its own name in another case.
 */
async function shelfNamed(tx: Tx, userId: string, name: string, except?: string): Promise<string | null> {
  const [row] = await tx.select({ name: shelves.name }).from(shelves).where(and(
    eq(shelves.userId, userId), eq(shelves.kind, "books"), isNull(shelves.deletedAt),
    except === undefined ? undefined : ne(shelves.id, except),
    sql`lower(regexp_replace(btrim(${shelves.name}), '\\s+', ' ', 'g')) = lower(${name})`,
  )).orderBy(shelves.id).limit(1);
  return row?.name ?? null;
}

/**
 * Make an empty book shelf (called under `addLock`): refused when the name is
 * in use (owner, 2026-11-16: in the write, no index). Its id is the name's
 * slug, `-2`, `-3` while another shelf has it; never regenerated (as run ids).
 */
async function newShelf(tx: Tx, userId: string, raw: string): Promise<NewShelf> {
  const name = shelfName(raw);
  if (!name) throw new Error("newShelf: a shelf needs a name");
  const taken = await shelfNamed(tx, userId, name);
  if (taken !== null) return { ok: false, reason: "taken", name: taken };
  const base = slug(name);
  const used = new Set((await tx.select({ id: shelves.id }).from(shelves)
    .where(or(eq(shelves.id, base), like(shelves.id, `${base}-%`)))).map((r) => r.id));
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  await tx.insert(shelves).values({ id, name, userId, kind: "books" });
  return { ok: true, shelf: { id, name } };
}

/** *+ New shelf* (task 5.1): an empty book shelf, or the refusal when the name is in use, writing nothing. */
export async function createShelf(userId: string, name: string): Promise<NewShelf> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    return newShelf(tx, userId, name);
  });
}

/**
 * One of your book shelves, locked for this write; null when it is missing, another reader's, a
 * titles shelf or deleted (task 5.49: a deleted shelf takes no write). `deleted` locks a deleted
 * one instead, for the delete's undo alone. `deletedAt` is the stamp as Postgres prints it, so
 * comparing it is exact (a JS Date would drop the microseconds).
 */
async function lockShelf(tx: Tx, userId: string, shelfId: string, { deleted = false } = {}) {
  const [shelf] = await tx.select({
    id: shelves.id, name: shelves.name, description: shelves.description,
    deletedAt: sql<string | null>`${shelves.deletedAt}::text`,
  }).from(shelves)
    .where(and(eq(shelves.id, shelfId), eq(shelves.userId, userId), eq(shelves.kind, "books"),
      deleted ? isNotNull(shelves.deletedAt) : isNull(shelves.deletedAt))).for("update");
  return shelf ?? null;
}

/**
 * Delete a shelf a write made, while it is still bare: no book on it (a
 * removed one included), no description and no follow. False, deleting
 * nothing, otherwise: those are the user's since.
 */
async function dropBareShelf(tx: Tx, userId: string, shelfId: string): Promise<boolean> {
  const shelf = await lockShelf(tx, userId, shelfId);
  if (!shelf || shelf.description !== null) return false;
  const [held, followed] = await Promise.all([
    tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(eq(shelfBooks.shelfId, shelfId)).limit(1),
    tx.select({ shelfId: shelfFollows.shelfId }).from(shelfFollows).where(eq(shelfFollows.shelfId, shelfId)).limit(1),
  ]);
  if (held.length + followed.length > 0) return false;
  await tx.delete(shelves).where(eq(shelves.id, shelfId));
  return true;
}

/**
 * *+ New shelf*'s undo: the shelf goes while it is bare (`dropBareShelf`).
 * Null when it isn't one of your book shelves; false, changing nothing, when
 * it has gained a book, a description or a follow.
 */
export async function undoCreateShelf(userId: string, shelfId: string): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    return dropBareShelf(tx, userId, shelfId);
  });
}

const placementRow = (shelfId: string, bookId: string) => and(eq(shelfBooks.shelfId, shelfId), eq(shelfBooks.bookId, bookId));

/** A move on a shelf: its whole order before and after (removed books' rows too), which its undo puts back. */
export type ShelfMove = { shelfId: string; bookId: string; before: string[]; after: string[] };

/** Every row on the shelf in order, a removed book's included. */
async function shelfOrder(tx: Tx, shelfId: string): Promise<string[]> {
  return (await tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(eq(shelfBooks.shelfId, shelfId))
    .orderBy(shelfBooks.ordinal, shelfBooks.bookId)).map((r) => r.bookId);
}

/** Number the shelf 1…N in `order`, which names each of its rows once. */
async function setShelfOrder(tx: Tx, shelfId: string, order: string[]) {
  const list = sql`ARRAY[${sql.join(order.map((id) => sql`${id}`), sql`, `)}]::text[]`;
  await tx.update(shelfBooks).set({ ordinal: sql`array_position(${list}, ${shelfBooks.bookId})` })
    .where(eq(shelfBooks.shelfId, shelfId));
}

/**
 * Move a book to place `to` among the shelf's live books (clamped to 1…N),
 * the books between closing up behind it: *Move to…*, *Move up*, *Move down*
 * and a drop. A removed book's row keeps its place among its neighbours (it
 * comes back there if the book does), and every row is renumbered 1…N. Null,
 * writing nothing, when the shelf isn't one of your book shelves or the book
 * isn't a live book on it.
 */
export async function moveOnShelf(userId: string, shelfId: string, bookId: string, to: number): Promise<ShelfMove | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const before = await shelfOrder(tx, shelfId);
    if (before.length === 0) return null;
    const live = new Set((await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, before), isNull(books.deletedAt)))).map((r) => r.id));
    if (!live.has(bookId)) return null;
    const others = before.filter((id) => id !== bookId);
    const shown = others.filter((id) => live.has(id));
    const after = [...others];
    if (shown.length === 0) after.splice(before.indexOf(bookId), 0, bookId);
    else {
      const place = Math.min(Math.max(1, Math.trunc(to)), shown.length + 1);
      // Before the live book now at that place, or just after the last live book.
      const at = place <= shown.length ? after.indexOf(shown[place - 1]) : after.indexOf(shown[shown.length - 1]) + 1;
      after.splice(at, 0, bookId);
    }
    await setShelfOrder(tx, shelfId, after);
    return { shelfId, bookId, before, after };
  });
}

/**
 * A move's undo: the order before it, exactly, while the shelf is still in
 * the order the move left. Null when the shelf isn't one of yours; false,
 * changing nothing, when anything has moved, joined or left since.
 */
export async function undoShelfMove(userId: string, move: ShelfMove): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, move.shelfId))) return null;
    const now = await shelfOrder(tx, move.shelfId);
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
    if (!same(now, move.after) || !same([...move.before].sort(), [...now].sort())) return false;
    await setShelfOrder(tx, move.shelfId, move.before);
    return true;
  });
}

/**
 * A book taken off a shelf (task 5.1b, TASK-124): its note, and the shelf's
 * whole order before and after (removed books' rows too), which its undo puts back.
 */
export type ShelfRemoval = { shelfId: string; bookId: string; note: string | null; before: string[]; after: string[] };

/**
 * *Remove from shelf* (task 5.1b, TASK-124): the book's `shelf_books` row is
 * deleted and the rows after it close up, so the shelf stays 1…N. A
 * placement is the owner's opinion, not a catalog row (as `book_copies` and
 * a plan row), so it goes rather than being soft-deleted; the book, its
 * status, its plan and its place on any other shelf are untouched. Null,
 * writing nothing, when the shelf isn't one of your book shelves or the book
 * isn't a live book on it.
 */
export async function takeOffShelf(userId: string, shelfId: string, bookId: string): Promise<ShelfRemoval | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row) return null;
    const before = await shelfOrder(tx, shelfId);
    const after = before.filter((id) => id !== bookId);
    await tx.delete(shelfBooks).where(placementRow(shelfId, bookId));
    if (after.length > 0) await setShelfOrder(tx, shelfId, after);
    return { shelfId, bookId, note: row.note, before, after };
  });
}

/**
 * A removal's undo: the row comes back with its note at its old place, and
 * every other row where it was, while the shelf is still in the order the
 * removal left and the book is still live. Null when the shelf isn't one of
 * yours; false, changing nothing, when anything has moved, joined or left since.
 */
export async function undoTakeOffShelf(userId: string, removal: ShelfRemoval): Promise<boolean | null> {
  const { shelfId, bookId, note, before, after } = removal;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const now = await shelfOrder(tx, shelfId);
    if (now.length !== after.length || !now.every((id, i) => id === after[i])) return false;
    const [live] = await tx.select({ id: books.id }).from(books).where(and(eq(books.id, bookId), isNull(books.deletedAt)));
    if (!live) return false;
    await tx.insert(shelfBooks).values({ shelfId, bookId, ordinal: now.length + 1, note });
    await setShelfOrder(tx, shelfId, before);
    return true;
  });
}

/** A note write on a shelf, as `saveShelfNote` made it: the note before and the note written. */
export type ShelfNoteChange = { shelfId: string; bookId: string; prior: string | null; note: string | null };

/** The book's place on the shelf, while the book is live. */
async function placementNote(tx: Tx, shelfId: string, bookId: string) {
  const [row] = await tx.select({ note: shelfBooks.note }).from(shelfBooks)
    .innerJoin(books, and(eq(books.id, shelfBooks.bookId), isNull(books.deletedAt)))
    .where(and(eq(shelfBooks.shelfId, shelfId), eq(shelfBooks.bookId, bookId)));
  return row ?? null;
}

/**
 * Why a book is on a shelf (task 5.1): trimmed, and an empty note clears it
 * (NULL). The note is this placement's alone; the same book on another shelf
 * keeps its own. Null, writing nothing, when the shelf isn't one of your book
 * shelves or the book isn't a live book on it.
 */
export async function saveShelfNote(userId: string, shelfId: string, bookId: string, text: string): Promise<ShelfNoteChange | null> {
  const note = text.trim() || null;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row) return null;
    await tx.update(shelfBooks).set({ note }).where(placementRow(shelfId, bookId));
    return { shelfId, bookId, prior: row.note, note };
  });
}

/** Undo one note write: the note before comes back, unless the note has changed since. Null when the shelf isn't yours. */
export async function undoShelfNote(userId: string, change: ShelfNoteChange): Promise<boolean | null> {
  const { shelfId, bookId, prior, note } = change;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row || row.note !== note) return false;
    await tx.update(shelfBooks).set({ note: prior }).where(placementRow(shelfId, bookId));
    return true;
  });
}

/** A description write, as `saveShelfDescription` made it. */
export type ShelfDescriptionChange = { shelfId: string; prior: string | null; description: string | null };

/** What a shelf is for (task 5.1): trimmed, an empty one NULL. Null, writing nothing, when the shelf isn't one of your book shelves. */
export async function saveShelfDescription(userId: string, shelfId: string, text: string): Promise<ShelfDescriptionChange | null> {
  const description = text.trim() || null;
  return db.transaction(async (tx) => {
    const shelf = await lockShelf(tx, userId, shelfId);
    if (!shelf) return null;
    await tx.update(shelves).set({ description }).where(eq(shelves.id, shelfId));
    return { shelfId, prior: shelf.description, description };
  });
}

/** Undo one description write, unless it has changed since. Null when the shelf isn't yours. */
export async function undoShelfDescription(userId: string, change: ShelfDescriptionChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    const shelf = await lockShelf(tx, userId, change.shelfId);
    if (!shelf) return null;
    if (shelf.description !== change.description) return false;
    await tx.update(shelves).set({ description: change.prior }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

/** A rename, as `renameShelf` made it: the name before and the name written (both as `shelfName` stores them). */
export type ShelfRename = { shelfId: string; prior: string; name: string };

/** A rename refused: `name` is your live shelf that has the name already (5.1's rule). */
export type RenameRefused = { taken: string };

/**
 * *Rename* (task 5.49, D-227): the shelf's name, stored as `shelfName` writes it. The id stays:
 * it is the slug made at creation, never regenerated. Under `addLock`, as `newShelf`, so a name
 * is checked and taken in one step. Refused, writing nothing, when another live shelf of yours
 * has the name, case and spacing aside; the shelf may keep its own name in another case. Null,
 * writing nothing, when the shelf isn't one of your live book shelves. `raw` must not be empty
 * once stored (the route answers that 400).
 */
export async function renameShelf(userId: string, shelfId: string, raw: string): Promise<ShelfRename | RenameRefused | null> {
  const name = shelfName(raw);
  if (!name) throw new Error("renameShelf: a shelf needs a name");
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, shelfId);
    if (!shelf) return null;
    const taken = await shelfNamed(tx, userId, name, shelfId);
    if (taken !== null) return { taken };
    await tx.update(shelves).set({ name }).where(eq(shelves.id, shelfId));
    return { shelfId, prior: shelf.name, name };
  });
}

/**
 * A rename's undo: the name before comes back, unless the name has changed since, or another live
 * shelf of yours has taken the old name meanwhile (false, changing nothing). Null when the shelf
 * isn't one of your live book shelves.
 */
export async function undoShelfRename(userId: string, change: ShelfRename): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, change.shelfId);
    if (!shelf) return null;
    if (shelf.name !== change.name) return false;
    if ((await shelfNamed(tx, userId, change.prior, change.shelfId)) !== null) return false;
    await tx.update(shelves).set({ name: change.prior }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

/** A delete, as `deleteShelf` made it: the stamp it wrote, as Postgres prints it, so its undo knows it is this delete. */
export type ShelfDelete = { shelfId: string; deletedAt: string };

/**
 * *Delete shelf* (task 5.49, D-227): a soft delete (hard rule 4). `deleted_at` is set and nothing
 * else: its `shelf_books` rows (order and notes) and its follow stay, so the undo brings the shelf
 * back exactly as it was, and every read leaves it out meanwhile. Its name is free from now on.
 * Null, writing nothing, when the shelf isn't one of your live book shelves.
 */
export async function deleteShelf(userId: string, shelfId: string): Promise<ShelfDelete | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const [row] = await tx.update(shelves).set({ deletedAt: sql`now()` }).where(eq(shelves.id, shelfId))
      .returning({ deletedAt: sql<string>`${shelves.deletedAt}::text` });
    return { shelfId, deletedAt: row.deletedAt };
  });
}

/**
 * A delete's undo: `deleted_at` is cleared, while the shelf is still deleted by this delete and no
 * live shelf of yours has taken its name meanwhile (false, changing nothing: a new shelf may take a
 * deleted shelf's name). Under `addLock`, so the name is checked and taken back in one step. Null
 * when it isn't one of your book shelves.
 */
export async function undoDeleteShelf(userId: string, change: ShelfDelete): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, change.shelfId, { deleted: true });
    if (!shelf) return (await lockShelf(tx, userId, change.shelfId)) ? false : null;
    if (shelf.deletedAt !== change.deletedAt) return false;
    if ((await shelfNamed(tx, userId, shelf.name, change.shelfId)) !== null) return false;
    await tx.update(shelves).set({ deletedAt: null }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

/**
 * Saves the settings you changed (task 2.0). The first edit inserts your row, every later one
 * changes only the fields it names, and the answer is the row as stored, so a client can put its
 * steppers back to it. The parked review's cadence (task 5.15, TASK-110) is written the same way.
 */
export async function saveReadingSettings(userId: string, patch: SettingsPatch): Promise<SavedSettings> {
  if (Object.keys(patch).length === 0) throw new Error("saveReadingSettings: name at least one setting");
  const [row] = await db.insert(readingSettings).values({ userId, ...patch })
    .onConflictDoUpdate({ target: readingSettings.userId, set: patch })
    .returning({
      minutesPerDay: readingSettings.minutesPerDay, wordsPerMinute: readingSettings.wordsPerMinute,
      wordsPerPage: readingSettings.wordsPerPage, parkedReview: readingSettings.parkedReview,
      planOpensWeeks: readingSettings.planOpensWeeks, suggestAuthorYears: readingSettings.suggestAuthorYears,
      planView: readingSettings.planView,
    });
  return { ...row, parkedReview: row.parkedReview as ParkedCadence, planView: row.planView as PlanView };
}

/** A *Done reviewing* as `markParkedReviewed` made it: the last review before and the day written. */
export type ParkedReviewChange = { prior: string | null; reviewedOn: string };

/**
 * *Done reviewing* (task 5.15, TASK-110, D-105): records the parked review on the Eastern day
 * (D-67), whatever is left parked, inserting your settings row if you have none. Answers the change,
 * which `undoParkedReviewed` takes to put the last review before back.
 */
export async function markParkedReviewed(userId: string, now = new Date()): Promise<ParkedReviewChange> {
  const reviewedOn = today(now);
  return db.transaction(async (tx) => {
    const [before] = await tx.select({ on: readingSettings.parkedReviewedOn }).from(readingSettings)
      .where(eq(readingSettings.userId, userId)).for("update");
    await tx.insert(readingSettings).values({ userId, parkedReviewedOn: reviewedOn })
      .onConflictDoUpdate({ target: readingSettings.userId, set: { parkedReviewedOn: reviewedOn } });
    return { prior: before?.on ?? null, reviewedOn };
  });
}

/**
 * Undo one *Done reviewing*: the last review before comes back, NULL included. False, writing
 * nothing, when the review date is no longer the one this change wrote (another review since).
 */
export async function undoParkedReviewed(userId: string, change: ParkedReviewChange): Promise<boolean> {
  const done = await db.update(readingSettings).set({ parkedReviewedOn: change.prior })
    .where(and(eq(readingSettings.userId, userId), eq(readingSettings.parkedReviewedOn, change.reviewedOn)))
    .returning({ userId: readingSettings.userId });
  return done.length === 1;
}

/** The formats you can own a copy in (task 5.17, D-132). The ebook is `books.calibre_id`, never a row. */
export const OWNED_FORMATS = ["physical", "audio"] as const;
export type OwnedFormat = (typeof OWNED_FORMATS)[number];

/** A copy is one you own or one you want (task 5.54, D-249). */
export type CopyState = "own" | "want";

/** One copy of a book (task 5.53, D-249, D-255); `name` is null when it has none. */
export type BookCopy = { id: number; bookId: string; format: OwnedFormat; name: string | null; state: CopyState };

/**
 * What a copy's write changed, which its undo (`undoCopyChange`) takes back. A
 * remove carries the reads that named the copy, so they can name it again. An
 * add with `was` is a copy you wanted until then (`gotCopy`, task 5.54): its
 * undo makes it wanted again, under the name it had, takes away the Unlisted
 * status when the write gave the book one (`unlisted`), and puts back the
 * wanted copy with no name that getting a named one used up (`any`, its id).
 */
export type CopyChange =
  | { kind: "add"; copy: BookCopy; was?: CopyWas }
  | { kind: "rename"; copyId: number; prior: string | null; name: string | null }
  | { kind: "remove"; copy: BookCopy; reads: number[] };

export type CopyWas = { name: string | null; unlisted: boolean; any?: number };

/** A copy's write refused: the book has a copy of that format called `name` (null: one with no name) already, owned or
 * wanted as its `state` says. */
export type CopyTaken = { taken: Pick<BookCopy, "format" | "name" | "state"> };
/** Wanting a copy with no name refused: you own the format, so it has to say which one (task 5.54). */
export type CopyUnnamed = { unnamed: OwnedFormat };

const COPY = {
  id: bookCopies.id, bookId: bookCopies.bookId, format: sql<OwnedFormat>`${bookCopies.format}`, name: bookCopies.name,
  state: sql<CopyState>`${bookCopies.state}`,
};

/** A copy's name as stored (task 5.53): a shelf's form (`shelfName`), and none when that leaves nothing. */
export const copyName = (raw: string | null): string | null => (raw === null ? null : shelfName(raw) || null);

/** The book's copy of this format with this name, case aside and no name counting as one, wanted or owned; null when
 * none has it. The unique index holds the same rule. `except` is the copy a rename is renaming. */
async function copyNamed(tx: Tx, bookId: string, format: OwnedFormat, name: string | null, except?: number) {
  const [row] = await tx.select(COPY).from(bookCopies).where(and(
    eq(bookCopies.bookId, bookId), eq(bookCopies.format, format),
    sql`lower(coalesce(${bookCopies.name}, '')) = lower(coalesce(${name}::text, ''))`,
    except === undefined ? undefined : ne(bookCopies.id, except))).limit(1);
  return row ?? null;
}

/** A copy, owned or wanted, read under its book's lock; null when it is gone or the book is soft-deleted. */
async function lockCopy(tx: Tx, copyId: number): Promise<BookCopy | null> {
  const [at] = await tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(eq(bookCopies.id, copyId));
  if (!at || !(await lockBook(tx, at.bookId))) return null;
  const [copy] = await tx.select(COPY).from(bookCopies).where(eq(bookCopies.id, copyId));
  return copy ?? null;
}

/** The copies you own of a book in one format, under any name. */
const ownedOf = (tx: Tx, bookId: string, format: OwnedFormat) => tx.select(COPY).from(bookCopies)
  .where(and(eq(bookCopies.bookId, bookId), eq(bookCopies.format, format), eq(bookCopies.state, "own")));

/**
 * Whether the book having this copy would leave a wanted copy with no name beside one you own in the format (task
 * 5.54): no name means any copy will do, so owning one is having got it. Each undo that would is refused.
 */
async function besideAny(tx: Tx, copy: Omit<BookCopy, "id">): Promise<boolean> {
  if (copy.state === "own") return (await copyNamed(tx, copy.bookId, copy.format, null))?.state === "want";
  return copy.name === null && (await ownedOf(tx, copy.bookId, copy.format)).length > 0;
}

/**
 * A wanted copy made one you own (task 5.54), called `name`: the one write behind *Got it*, the toggle and *Add a
 * copy*. A book with no status becomes Unlisted with it (D-152), which takes it off *Coming out* (D-185); any
 * status it has is kept. Another copy wanted in the format with no name goes (`besideAny`): no read names a wanted
 * copy, so its id is all its undo needs. Under the book's lock.
 */
async function makeOwned(tx: Tx, userId: string, copy: BookCopy, name: string | null): Promise<CopyChange> {
  await tx.update(bookCopies).set({ state: "own", name }).where(eq(bookCopies.id, copy.id));
  const [any] = await tx.delete(bookCopies).where(and(
    eq(bookCopies.bookId, copy.bookId), eq(bookCopies.format, copy.format), eq(bookCopies.state, "want"), isNull(bookCopies.name),
  )).returning({ id: bookCopies.id });
  const unlisted = await tx.insert(bookStatus).values({ userId, bookId: copy.bookId, status: "unlisted" })
    .onConflictDoNothing().returning({ bookId: bookStatus.bookId });
  return {
    kind: "add", copy: { ...copy, state: "own", name },
    was: { name: copy.name, unlisted: unlisted.length > 0, ...(any && { any: any.id }) },
  };
}

/** Delete the copy's row: it is no catalog row (D-152). Every read that named it stays, naming none. */
async function dropCopy(tx: Tx, copy: BookCopy): Promise<CopyChange & { kind: "remove" }> {
  const reads = (await tx.select({ id: readEvents.id }).from(readEvents).where(eq(readEvents.copyId, copy.id))
    .orderBy(readEvents.id)).map((r) => r.id);
  await tx.delete(bookCopies).where(eq(bookCopies.id, copy.id));
  return { kind: "remove", copy, reads };
}

/**
 * I own it on paper / I own the audiobook (task 5.17, D-132): one toggle is one
 * write. `owned` true adds an unnamed copy unless you own the format already,
 * under any name (5.53), so a second add changes nothing; false deletes the
 * format's one copy, leaving the other format alone. `prior` is whether the
 * book had the format before, which the undo sends back as `owned`. Where that
 * would take back more or less than the toggle did, it answers its `change`
 * too, for `undoCopyChange`: an add, whose copy may have been named since, and
 * a drop of one that had a name or a read naming it. With several
 * copies a toggle can't say which to drop: `copies` is how many, and nothing
 * is written. A copy you wanted with no name becomes the one you own
 * (`makeOwned`, 5.54). `null`, writing nothing, when the book is missing or
 * soft-deleted. Under the book's lock, as every copy write. Touches no plan or
 * capacity, and no status but as `makeOwned` does.
 */
export async function setOwned(
  userId: string, bookId: string, format: OwnedFormat, owned: boolean,
): Promise<{ prior: boolean; change?: CopyChange } | { copies: number } | null> {
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const have = await ownedOf(tx, bookId, format);
    const prior = have.length > 0;
    if (owned) {
      if (prior) return { prior };
      const wanted = await copyNamed(tx, bookId, format, null);
      if (wanted) return { prior, change: await makeOwned(tx, userId, wanted, null) };
      const [copy] = await tx.insert(bookCopies).values({ bookId, format }).onConflictDoNothing().returning(COPY);
      return copy ? { prior, change: { kind: "add", copy } } : { prior };
    }
    if (have.length > 1) return { copies: have.length };
    if (!prior) return { prior };
    const change = await dropCopy(tx, have[0]);
    return change.copy.name === null && change.reads.length === 0 ? { prior } : { prior, change };
  });
}

/**
 * *Add a copy* (task 5.53, D-249): a copy you own of one format, its name
 * stored as `copyName` writes it. Refused, writing nothing, when the book has a
 * copy of that format with the name, owned or wanted; one with no name may sit
 * beside a named one. A copy you wanted with no name becomes this one, whatever
 * its name (`makeOwned`, 5.54). Null, writing nothing, when the book is missing
 * or soft-deleted.
 */
export async function addCopy(
  userId: string, bookId: string, format: OwnedFormat, raw: string | null,
): Promise<CopyChange | CopyTaken | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const any = await copyNamed(tx, bookId, format, null);
    const taken = name === null ? any : await copyNamed(tx, bookId, format, name);
    if (taken && !(taken.state === "want" && taken.name === null)) return { taken };
    if (any?.state === "want") return makeOwned(tx, userId, any, name);
    const [copy] = await tx.insert(bookCopies).values({ bookId, format, name }).returning(COPY);
    return { kind: "add" as const, copy };
  });
}

/**
 * *Want it* (task 5.54, D-249): a copy you'd like, its name stored as `copyName`
 * writes it. Wanting one isn't wanting to read it: no status, plan or count
 * changes. Refused, writing nothing, when the book has a copy of that format
 * with the name, owned or wanted, or when it has no name and you own the format
 * under any: a nicer edition says which. Null, writing nothing, when the book is
 * missing or soft-deleted.
 */
export async function wantCopy(
  bookId: string, format: OwnedFormat, raw: string | null,
): Promise<CopyChange | CopyTaken | CopyUnnamed | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    if (await besideAny(tx, { bookId, format, name, state: "want" })) return { unnamed: format };
    const taken = await copyNamed(tx, bookId, format, name);
    if (taken) return { taken };
    const [copy] = await tx.insert(bookCopies).values({ bookId, format, name, state: "want" }).returning(COPY);
    return { kind: "add" as const, copy };
  });
}

/** *Got it* (task 5.54): `makeOwned`, keeping its name. Null, writing nothing, when it isn't a copy you want of a live book. */
export async function gotCopy(userId: string, copyId: number): Promise<CopyChange | null> {
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    return copy?.state === "want" ? makeOwned(tx, userId, copy, copy.name) : null;
  });
}

/**
 * Rename a copy you own (task 5.53), or take its name off (null): refused,
 * writing nothing, when another copy of the format has the name; it may keep
 * its own in another case. Its id stays, so a read that names it still does.
 * Null, writing nothing, when it isn't a copy you own of a live book.
 */
export async function renameCopy(copyId: number, raw: string | null): Promise<CopyChange | CopyTaken | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    if (copy?.state !== "own") return null;
    const taken = await copyNamed(tx, copy.bookId, copy.format, name, copyId);
    if (taken) return { taken };
    await tx.update(bookCopies).set({ name }).where(eq(bookCopies.id, copyId));
    return { kind: "rename" as const, copyId, prior: copy.name, name };
  });
}

/** Remove a copy you own (task 5.53) or want (5.54): `dropCopy`. Null, writing nothing, when it isn't a copy of a live book. */
export async function removeCopy(copyId: number): Promise<CopyChange | null> {
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    return copy && dropCopy(tx, copy);
  });
}

/**
 * Undo one copy's write (task 5.53). Null when there is nothing to put back (a
 * renamed copy has gone, or a removed one's book has); false, changing nothing,
 * when something moved on:
 * - an add's copy goes, unless it is gone, renamed, got or named by a read since;
 * - a copy you wanted until you got it (`was`, task 5.54) is wanted again, under
 *   the name it had, with the one with no name it used up, and an Unlisted status
 *   the write gave the book goes. Refused as an add's is, or when that name has
 *   been taken, that status has changed or the book has a read;
 * - a rename's earlier name comes back, unless the copy has been renamed again
 *   or another has taken the name;
 * - a removed copy comes back with its id, and each read that named it names it
 *   again unless it names another copy now or has gone. Refused when the copy
 *   is there already, its name has been taken, or no copy has had that id yet
 *   (it would collide with a later one).
 * None leaves a wanted copy with no name beside one you own (`besideAny`).
 */
export async function undoCopyChange(userId: string, change: CopyChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    if (change.kind === "remove") {
      const { copy, reads } = change;
      if (!(await lockBook(tx, copy.bookId))) return null;
      if (!(await idWasACopys(tx, copy.id)) || (await copyNamed(tx, copy.bookId, copy.format, copy.name)) || (await besideAny(tx, copy))) return false;
      const back = await tx.insert(bookCopies).values(copy).onConflictDoNothing().returning({ id: bookCopies.id });
      if (back.length === 0) return false;
      if (reads.length) {
        await tx.update(readEvents).set({ copyId: copy.id }).where(and(
          inArray(readEvents.id, reads), eq(readEvents.userId, userId), eq(readEvents.bookId, copy.bookId), isNull(readEvents.copyId)));
      }
      return true;
    }
    const copy = await lockCopy(tx, change.kind === "add" ? change.copy.id : change.copyId);
    if (change.kind === "add") {
      if (!copy || copy.name !== change.copy.name || copy.state !== change.copy.state) return false;
      const listened = await tx.select({ id: readEvents.id }).from(readEvents).where(eq(readEvents.copyId, copy.id)).limit(1);
      if (listened.length) return false;
      return change.was ? wantAgain(tx, userId, copy, change.was) : Boolean(await dropCopy(tx, copy));
    }
    if (copy?.state !== "own") return null;
    if (copy.name !== change.name) return false;
    if (await copyNamed(tx, copy.bookId, copy.format, change.prior, copy.id)) return false;
    await tx.update(bookCopies).set({ name: change.prior }).where(eq(bookCopies.id, copy.id));
    return true;
  });
}

/** Whether a copy has had this id: one past the sequence would collide with a copy added later. */
async function idWasACopys(tx: Tx, id: number): Promise<boolean> {
  const [{ last }] = await tx.execute<{ last: number }>(
    sql`SELECT coalesce(pg_sequence_last_value(pg_get_serial_sequence('book_copies', 'id')::regclass), 0)::int AS last`);
  return id <= last;
}

/** `makeOwned` taken back (task 5.54); false, changing nothing, when the name, the format or the status has moved on. */
async function wantAgain(tx: Tx, userId: string, copy: BookCopy, was: CopyWas): Promise<boolean> {
  const { bookId, format } = copy;
  if (await copyNamed(tx, bookId, format, was.name, copy.id)) return false;
  // A copy with no name comes back only where this one, going back to wanted, is all you own of the format.
  if ((was.name === null || was.any !== undefined) && (await ownedOf(tx, bookId, format)).some((c) => c.id !== copy.id)) return false;
  if (was.any !== undefined) {
    if (was.name === null || !(await idWasACopys(tx, was.any)) || (await copyNamed(tx, bookId, format, null, copy.id))) return false;
    const [there] = await tx.select({ id: bookCopies.id }).from(bookCopies).where(eq(bookCopies.id, was.any));
    if (there) return false;
  }
  if (was.unlisted) {
    // The status as the write left it, and no read: anything on it since is yours. The conditions are its delete's, and
    // nothing is written yet.
    const gone = await tx.delete(bookStatus).where(and(
      eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId), eq(bookStatus.status, "unlisted"),
      isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn), isNull(bookStatus.startedOn),
      isNull(bookStatus.positionPercent),
      sql`NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = ${bookId})`,
    )).returning({ bookId: bookStatus.bookId });
    if (gone.length === 0) return false;
  }
  await tx.update(bookCopies).set({ state: "want", name: was.name }).where(eq(bookCopies.id, copy.id));
  if (was.any !== undefined) await tx.insert(bookCopies).values({ id: was.any, bookId, format, state: "want" });
  return true;
}

export const CALIBRE_DECISIONS = ["merge", "separate"] as const;
export type CalibreDecision = (typeof CALIBRE_DECISIONS)[number];

/**
 * Decide a Calibre near spelling the sync held (task 4.4, D-89, D-133): `merge`
 * makes Calibre's book `bookId` (the next sync renames it to Calibre's spelling
 * and gives it the id, D-87), `separate` makes it a book of its own. Keyed on
 * the Calibre id, so a second decision replaces the first, and the same
 * decision again leaves the row (its `decided_at` too) as it was (task 4.6).
 * False, writing nothing, for a merge into a missing or soft-deleted book.
 */
export async function decideCalibrePair(calibreId: number, decision: CalibreDecision, bookId: string | null): Promise<boolean> {
  return db.transaction(async (tx) => {
    const target = decision === "merge" ? bookId : null;
    if (decision === "merge") {
      if (!bookId) return false;
      const [book] = await tx.select({ id: books.id }).from(books)
        .where(and(eq(books.id, bookId), isNull(books.deletedAt))).for("share");
      if (!book) return false;
    }
    await tx.insert(calibreDecisions).values({ calibreId, decision, bookId: target })
      .onConflictDoUpdate({
        target: calibreDecisions.calibreId,
        set: { decision, bookId: target, decidedAt: sql`now()` },
        setWhere: sql`${calibreDecisions.decision} IS DISTINCT FROM ${decision} OR ${calibreDecisions.bookId} IS DISTINCT FROM ${target}`,
      });
    return true;
  });
}

/** What can be followed (task 2.2c, D-108; the subseries, 2.2h): one narrow table each (data model 2.5e). */
export const FOLLOW_KINDS = ["series", "subseries", "author", "universe", "shelf"] as const;
export type FollowKind = (typeof FOLLOW_KINDS)[number];
/** What a finish follows for you (task 2.2h, D-117). *Not following* on one is a stored `off`,
 * so no later finish follows it again. An author or a shelf has no `off`: its *Not following*
 * deletes the row. */
export const AUTO_KINDS = ["series", "subseries", "universe"] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];
export const isAutoKind = (k: string): k is AutoKind => (AUTO_KINDS as readonly string[]).includes(k);
/** A follow's state as a person chooses it. Only `reading` means reading. */
export const FOLLOW_STATES = ["tracking", "reading"] as const;
export type FollowState = (typeof FOLLOW_STATES)[number];
/** A follow as stored: a chosen state, or `off` on an `AUTO_KINDS` kind (2.2h). No row is `null`. */
export type FollowValue = FollowState | "off";

/** A reread pass's day as a follow write sets it (task 5.50): `start` is today (Eastern, D-67); `{ from }` is
 * an exact day, or none, which is how an undo puts back the one it had. Left out, the day stays as it is. */
export type FollowPass = "start" | { from: string | null };

type FollowRow = {
  get: () => Promise<{ state: string; rereadFrom: string | null }[]>;
  /** Writes the state; `rereadFrom` too when given (an author or a shelf has no pass and ignores it). */
  put: (state: FollowValue, rereadFrom?: string | null) => Promise<unknown>;
  drop: () => Promise<unknown>;
};

/** The columns a write sets: the state, and the pass's day only when the write names one. */
const followSet = (state: FollowValue, rereadFrom: string | null | undefined) =>
  (rereadFrom === undefined ? { state } : { state, rereadFrom });

/** The row a follow of `kind` lives in, and how to find, write and remove it. */
function followRow(tx: Tx, userId: string, kind: FollowKind, id: string): FollowRow {
  switch (kind) {
    case "series": {
      const where = and(eq(seriesFollows.userId, userId), eq(seriesFollows.seriesId, id));
      return {
        get: () => tx.select({ state: seriesFollows.state, rereadFrom: seriesFollows.rereadFrom })
          .from(seriesFollows).where(where).for("update"),
        put: (state, rereadFrom) => tx.insert(seriesFollows).values({ userId, seriesId: id, ...followSet(state, rereadFrom) })
          .onConflictDoUpdate({ target: [seriesFollows.userId, seriesFollows.seriesId], set: followSet(state, rereadFrom) }),
        drop: () => tx.delete(seriesFollows).where(where),
      };
    }
    case "author": {
      const where = and(eq(authorFollows.userId, userId), eq(authorFollows.authorId, id));
      return {
        get: () => tx.select({ state: authorFollows.state, rereadFrom: sql<string | null>`NULL` })
          .from(authorFollows).where(where).for("update"),
        put: (state: FollowValue) => tx.insert(authorFollows).values({ userId, authorId: id, state })
          .onConflictDoUpdate({ target: [authorFollows.userId, authorFollows.authorId], set: { state } }),
        drop: () => tx.delete(authorFollows).where(where),
      };
    }
    case "universe": {
      const where = and(eq(universeFollows.userId, userId), eq(universeFollows.universeId, id));
      return {
        get: () => tx.select({ state: universeFollows.state, rereadFrom: universeFollows.rereadFrom })
          .from(universeFollows).where(where).for("update"),
        put: (state, rereadFrom) => tx.insert(universeFollows).values({ userId, universeId: id, ...followSet(state, rereadFrom) })
          .onConflictDoUpdate({ target: [universeFollows.userId, universeFollows.universeId], set: followSet(state, rereadFrom) }),
        drop: () => tx.delete(universeFollows).where(where),
      };
    }
    case "shelf": {
      // No user_id (D-91): the route has already checked the shelf is yours.
      const where = eq(shelfFollows.shelfId, id);
      return {
        get: () => tx.select({ state: shelfFollows.state, rereadFrom: sql<string | null>`NULL` })
          .from(shelfFollows).where(where).for("update"),
        put: (state: FollowValue) => tx.insert(shelfFollows).values({ shelfId: id, state })
          .onConflictDoUpdate({ target: shelfFollows.shelfId, set: { state } }),
        drop: () => tx.delete(shelfFollows).where(where),
      };
    }
    case "subseries": {
      // No user_id (D-91), as a shelf's: the Ledger has one reader.
      const where = eq(subseriesFollows.subseriesId, id);
      return {
        get: () => tx.select({ state: subseriesFollows.state, rereadFrom: subseriesFollows.rereadFrom })
          .from(subseriesFollows).where(where).for("update"),
        put: (state, rereadFrom) => tx.insert(subseriesFollows).values({ subseriesId: id, ...followSet(state, rereadFrom) })
          .onConflictDoUpdate({ target: subseriesFollows.subseriesId, set: followSet(state, rereadFrom) }),
        drop: () => tx.delete(subseriesFollows).where(where),
      };
    }
  }
}

/**
 * Sets how you follow a series, a subseries, an author, a universe or a shelf
 * (task 2.2c, D-108; 2.2h): `reading`, `tracking` or `off` (*Not following* on
 * an `AUTO_KINDS` kind, D-117) writes its row; `null` deletes it (*Not
 * following* on an author or a shelf, and the undo of a first `off`). Answers
 * the state it had, `null` for no row, which is the undo: `setFollow(…, prior)`
 * puts back exactly what was there, row or no row. One transaction. Whether the
 * thing may be followed, and whether `off` fits its kind, are the caller's
 * (`followable`, the route; the tables' CHECKs refuse `off` on an author or a
 * shelf); nothing here infers *Reading* from reads.
 */
export async function setFollow(
  userId: string, kind: FollowKind, id: string, state: FollowValue | null,
): Promise<FollowValue | null> {
  return (await setFollowPass(userId, kind, id, state)).prior;
}

/** What a follow was before a write: its state (`null` for no row) and its reread pass's day (`null` for none). */
export type FollowPrior = { prior: FollowValue | null; priorFrom: string | null };

/**
 * `setFollow` with a reread pass (task 5.50, D-227 (4)): as `setFollow`, and `pass` sets the pass's day on a
 * series, subseries or universe follow: `start` stores today (Eastern, D-67), which *Reread* writes with
 * `reading`; `{ from }` stores that day or none, which is how an undo puts back the one it had. Left out, the
 * day stays as it is: *Reading* keeps it, and *On hold* (`tracking`) keeps it too, a paused pass. `off` (*Not
 * following*) always clears it, ending the pass; `null` drops the row and its day with it. Answers the state
 * and the day it had, the undo's `setFollowPass(…, prior, { from: priorFrom })`, in one transaction. A pass on
 * an author or a shelf is the caller's to refuse (the route); here it is ignored, as those tables have none.
 */
export async function setFollowPass(
  userId: string, kind: FollowKind, id: string, state: FollowValue | null, pass?: FollowPass,
): Promise<FollowPrior> {
  return db.transaction(async (tx) => {
    const row = followRow(tx, userId, kind, id);
    const [had] = await row.get();
    if (state === null) await row.drop();
    else {
      const from = state === "off" ? null
        : pass === "start" ? today()
          : pass === undefined ? undefined : pass.from;
      await row.put(state, isAutoKind(kind) ? from : undefined);
    }
    return { prior: (had?.state as FollowValue | undefined) ?? null, priorFrom: had?.rereadFrom ?? null };
  });
}

/** The book's column naming each level a finish follows. */
const LEVEL = { series: books.seriesId, subseries: books.subseriesId, universe: books.universeId } as const;

/** The levels a finish walks, the narrowest first (task 5.41, D-224): a subseries is inside its series, a series
 * inside its universe. */
const FINISH_LEVELS = ["subseries", "series", "universe"] as const satisfies readonly AutoKind[];

/**
 * What a finish follows (task 2.2h, D-117; task 5.41, D-224), inside `saveBookStatus`'s transaction, after the
 * book is saved as read: only the narrowest level its book is in that still has a live book neither read nor DNF
 * (2.2d's `follow_next` skips a DNF too), walking its subseries, then its series, then its universe (a standalone
 * has only the last). A level with nothing left is skipped, whatever its follow. At the first with a book left
 * the walk stops: no row, or `tracking`, is raised to `reading` (owner, at 2.2h's plan gate), `reading` is left,
 * and `off` (*Not following*) stays off with nothing wider followed in its place (D-226: stepping away from the
 * narrowest is no reason to follow what holds it); `deckNext` stops there too (task 5.46). A wider level is
 * followed only by hand, and a follow set by hand is never lowered. Authors and shelves are never followed here.
 * Answers the follow it set and what it was, for the undo: at most one.
 */
async function followFinish(tx: Tx, userId: string, bookId: string): Promise<FinishFollow[]> {
  const [book] = await tx.select({ series: books.seriesId, subseries: books.subseriesId, universe: books.universeId })
    .from(books).where(eq(books.id, bookId));
  for (const kind of FINISH_LEVELS) {
    const id = book?.[kind];
    if (!id) continue;
    const [left] = await tx.select({ id: books.id }).from(books)
      .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
      .where(and(
        eq(LEVEL[kind], id), isNull(books.deletedAt),
        or(isNull(bookStatus.status), notInArray(bookStatus.status, ["read", "dnf"])),
      ))
      .limit(1);
    if (!left) continue;
    const row = followRow(tx, userId, kind, id);
    const [had] = await row.get();
    if (had?.state === "off" || had?.state === "reading") return [];
    await row.put("reading");
    return [{ kind, id, prior: had ? "tracking" : null }];
  }
  return [];
}

/** The narrowest first: a finish puts the next book of a subseries before its series' (task 5.36). Never a universe's
 * (2.10c: a universe's later series start fresh). Each with the book's position in it. */
const DECK_LEVELS = [
  { kind: "subseries", position: books.subseriesPosition },
  { kind: "series", position: books.seriesPosition },
] as const;

/**
 * The next book a finish puts On deck (task 5.36, D-218), inside `saveBookStatusIn`'s transaction, once the book
 * is saved as read: of the book's subseries, then its series, the first that still has a live book neither read
 * nor DNF; its first such book in position order (`follow_queue`'s order: the position, NULLS last, then title
 * and id). A subseries with nothing left falls through to the series, whatever its follow; one with a book left
 * that is `off` (*Not following*) places nothing, and the series' next book isn't placed instead (task 5.46,
 * D-226). That book is placed (`placeDecked`) only when nobody has placed it and it is out (`books_not_out`, D-280:
 * one still to come stays on Coming out, where its date is checked); anything else places nothing, and never the
 * book after it. Answers the placement and the book's title, or null.
 *
 * It runs before `followFinish`, which takes the follow rows after the plan lock as every undo does, so it reads
 * the follow without its lock and judges what `followFinish` will leave: the first of these levels with a book
 * left is `reading` afterwards unless it is `off` (no row and `tracking` are raised, `reading` stays), where both stop.
 */
async function deckNext(tx: Tx, userId: string, bookId: string): Promise<{ decked: Decked; onDeck: OnDeck } | null> {
  const [book] = await tx.select({ series: books.seriesId, subseries: books.subseriesId }).from(books).where(eq(books.id, bookId));
  for (const { kind, position } of DECK_LEVELS) {
    const id = book?.[kind];
    if (!id) continue;
    const [next] = await tx.select({ id: books.id, title: books.title }).from(books)
      .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
      .where(and(
        eq(LEVEL[kind], id), isNull(books.deletedAt),
        or(isNull(bookStatus.status), notInArray(bookStatus.status, ["read", "dnf"])),
      ))
      .orderBy(sql`${position} NULLS LAST`, books.title, books.id).limit(1);
    if (!next) continue;
    const [follow] = kind === "series"
      ? await tx.select({ state: seriesFollows.state }).from(seriesFollows)
        .where(and(eq(seriesFollows.userId, userId), eq(seriesFollows.seriesId, id)))
      : await tx.select({ state: subseriesFollows.state }).from(subseriesFollows).where(eq(subseriesFollows.subseriesId, id));
    if (follow?.state === "off") return null;
    const notOut = await tx.execute(sql`SELECT 1 FROM books_not_out(${userId}, ${today()}::date) WHERE book_id = ${next.id}`);
    if (notOut.length > 0) return null;
    const decked = await placeDecked(tx, userId, next.id);
    return decked && { decked, onDeck: { id: next.id, title: next.title } };
  }
  return null;
}

/** A status a book nobody has placed has (task 5.36): To read, Unlisted, or no row. */
const placeable = (status: string | null): status is DeckedPrior => status === null || status === "to_read" || status === "unlisted";

/**
 * Put a book nobody has placed at the end of On deck (task 5.36): To read with no plan row (Someday), Unlisted,
 * or no status row; the last two become To read, as an add to On deck moves them (1.21). A book in a quarter, a
 * year or On deck, in hand, read, DNF or Parked is left as it is: null.
 *
 * Locks in the order a park takes them, before the finish takes the plan lock (`saveBookStatusIn`): the book, its
 * status row, then the plan. Its status is read once without a lock first, so a book another write has in hand
 * (most often another finish's own book, which would lock the two books the other way round) is passed by
 * without waiting on it. Unlisted or no row becomes To read before the plan lock, as an add's `promote` and
 * `toRead` do, so an add inserting the same status row waits on this one, never under the plan lock.
 */
async function placeDecked(tx: Tx, userId: string, bookId: string): Promise<Decked | null> {
  const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
  const [seen] = await tx.select({ status: bookStatus.status }).from(bookStatus).where(mine);
  if (!placeable(seen?.status ?? null)) return null;
  if (!(await lockBook(tx, bookId))) return null;
  const [row] = await tx.select({ status: bookStatus.status }).from(bookStatus).where(mine).for("update");
  const prior = row ? row.status : null;
  if (!placeable(prior)) return null;
  const planned = async () => (await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
    .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId))).limit(1)).length > 0;
  if (prior !== "to_read") {
    // Off your list, so in no plan (a plan row is a listed book's, 1.21); this row, held, is what a planner moves first.
    if (await planned()) return null;
    if (!row) {
      const made = await tx.insert(bookStatus).values({ userId, bookId, status: "to_read" })
        .onConflictDoNothing().returning({ bookId: bookStatus.bookId });
      // An add wrote its status meanwhile and has placed it, or will: it is somebody's now.
      if (made.length === 0) return null;
    } else {
      await tx.update(bookStatus).set({ status: "to_read" }).where(mine);
    }
  }
  return inPlan(userId, tx, async () => {
    // A To read book may have been planned (2.3's move from Someday) while this waited for the plan lock.
    if (await planned()) {
      if (prior !== "to_read") throw new Error("placeDecked: a book off your list was planned under its status row's lock");
      return null;
    }
    await placeInPlan(userId, bookId, "on_deck", tx);
    const [{ ordinal }] = await tx.select({ ordinal: readingPlan.ordinal }).from(readingPlan).where(planRow(userId, bookId, "on_deck"));
    return { bookId, ordinal: ordinal!, prior };
  });
}

/**
 * Is a book a finish put On deck still where it left it (task 5.36): To read, and its one plan row On deck (not a
 * reread's)? Started, parked, read, off On deck or planned somewhere too, it has moved on. Takes the book's lock,
 * its status row and the plan lock, in a status write's order. Answers its place On deck now and the row's date added
 * (task 5.38c), or null.
 */
async function stillDecked(tx: Tx, userId: string, bookId: string): Promise<{ ordinal: number; addedAt: Date | null } | null> {
  if (!(await lockBook(tx, bookId))) return null;
  const [row] = await tx.select({ status: bookStatus.status }).from(bookStatus)
    .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId))).for("update");
  if (row?.status !== "to_read") return null;
  return inPlan(userId, tx, async () => {
    const rows = await tx.select(PRIOR_FIELDS)
      .from(readingPlan).where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId)));
    return rows.length === 1 && rows[0].period === "on_deck" && !rows[0].reread
      ? { ordinal: rows[0].ordinal!, addedAt: rows[0].addedAt } : null;
  });
}

/**
 * Take a placed book back off On deck (On deck closes up) and give it back the status it had (task 5.36), under the
 * locks `stillDecked` took. A book that had no row loses the one the placement wrote, unless it has a rating or a
 * note since: then it stays To read at Someday. Answers the status it left, which a take-back's undo checks.
 */
async function undeck(tx: Tx, userId: string, bookId: string, prior: DeckedPrior): Promise<DeckedPrior> {
  await takeOutOfPlan(userId, bookId, "on_deck", tx);
  const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
  if (prior === "unlisted") await tx.update(bookStatus).set({ status: "unlisted" }).where(mine);
  if (prior !== null) return prior;
  const gone = await tx.delete(bookStatus).where(and(mine, isNull(bookStatus.rating), isNull(bookStatus.notes)))
    .returning({ bookId: bookStatus.bookId });
  return gone.length > 0 ? null : "to_read";
}

/**
 * The toast's *On deck* chip (task 5.36, TASK-216): take the book a finish put On deck back off, On deck closing
 * up, with the status it had (`decked.prior`). Every follow stays as it is. Answers what the take-back's undo
 * needs: the place it was taken from (it may have moved within On deck since) and the status it left. Null,
 * changing nothing, once the book has moved on (`stillDecked`).
 */
export async function takeBackDecked(userId: string, decked: Decked): Promise<Decked | null> {
  return db.transaction(async (tx) => {
    const still = await stillDecked(tx, userId, decked.bookId);
    if (still === null) return null;
    const prior = await undeck(tx, userId, decked.bookId, decked.prior);
    // The row's date added goes with the answer (task 5.38c), so the undo puts it back as it was.
    return { bookId: decked.bookId, ordinal: still.ordinal, prior, ...stampOf(still.addedAt) };
  });
}

/**
 * A take-back's undo (task 5.36): the book To read again, back On deck at its place (`restoreToPlan`, the books
 * from there on moving down one). Refuses, changing nothing, once the book has moved on since: its status is not
 * the one the take-back left (`decked.prior`, `null` for no row), or it has a plan row again.
 */
export async function undoTakeBack(userId: string, decked: Decked): Promise<boolean> {
  const { bookId } = decked;
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return false;
    const mine = and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId));
    const [row] = await tx.select({ status: bookStatus.status }).from(bookStatus).where(mine).for("update");
    if ((row?.status ?? null) !== decked.prior) return false;
    return inPlan(userId, tx, async () => {
      const [planned] = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
        .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId))).limit(1);
      if (planned) return false;
      if (!row) await tx.insert(bookStatus).values({ userId, bookId, status: "to_read" });
      else if (row.status !== "to_read") await tx.update(bookStatus).set({ status: "to_read" }).where(mine);
      // It has no plan row (read above, under the plan lock), so this can't refuse; if it ever did, the status written
      // above must not commit without it.
      if (!(await restoreToPlan(userId, bookId, "on_deck", decked.ordinal, tx, false, decked.addedAt ?? null))) throw new Error("undoTakeBack: the book is planned");
      return true;
    });
  });
}

/** The two answers the started-series review takes (task 5.37, D-218). */
export const STARTED_DECISIONS = ["on_deck", "skip"] as const;
export type StartedDecision = (typeof STARTED_DECISIONS)[number];

/**
 * A started-series decision as it was written (task 5.37), which its Undo sends back. *On deck* carries the placement
 * (`Decked`, as a finish's) and the follow the series had before it was set `reading` (`null` for no row); *Skip*
 * wrote the reviewed row alone.
 */
export type StartedReview =
  | { seriesId: string; decision: "on_deck"; decked: Decked; follow: FollowState | null }
  | { seriesId: string; decision: "skip" };

/** A `StartedReview` as a route was sent it. */
export function isStartedReview(u: unknown): u is StartedReview {
  if (typeof u !== "object" || u === null) return false;
  const { seriesId, decision, decked, follow } = u as Record<string, unknown>;
  if (typeof seriesId !== "string" || seriesId.length === 0 || seriesId.length > 200) return false;
  if (decision === "skip") return true;
  return decision === "on_deck" && isDecked(decked) && (follow === null || follow === "tracking" || follow === "reading");
}

/** Thrown inside a started-series write to roll it back: the decision was refused, and nothing is written. */
class StaleReview extends Error {}

/** Is the series still listed for review on `day` with `bookId` as its next book (task 5.37)? Read through
 * `started_series` itself, so a decision is judged by the rule that listed it: not yet reviewed, not `off`, and
 * the same next book, still unplaced. */
async function stillStarted(tx: Tx, userId: string, seriesId: string, bookId: string, day: string): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM started_series(${day}::date) s
    WHERE s.user_id = ${userId} AND s.series_id = ${seriesId} AND s.book_id = ${bookId}`);
  return rows.length > 0;
}

/** The reviewed row, written once (task 5.37): a second decision meanwhile refuses this one. */
async function markReviewed(tx: Tx, seriesId: string, decision: StartedDecision, day: string) {
  const made = await tx.insert(seriesReviewed).values({ seriesId, decision, reviewedOn: day })
    .onConflictDoNothing().returning({ seriesId: seriesReviewed.seriesId });
  if (made.length === 0) throw new StaleReview();
}

/** Run a started-series write, answering null for a refusal (`StaleReview`, rolled back). */
async function review<T>(fn: (tx: Tx) => Promise<T>): Promise<T | null> {
  try {
    return await db.transaction(fn);
  } catch (e) {
    if (e instanceof StaleReview) return null;
    throw e;
  }
}

/**
 * *On deck* on a series you were partway through (task 5.37, D-218): its next book (`bookId`, as the list showed it)
 * goes to the end of On deck as a finish puts it there (`placeDecked`: an Unlisted or status-less book becomes To
 * read), the series is followed `reading`, and it is recorded as reviewed on `day`, all in one transaction. Null,
 * writing nothing, when the series isn't listed with that next book any more (placed, started, read, a different
 * book first, followed `off`, or reviewed already).
 *
 * Locks in a park's order, as a finish's placement does: the book, its status row and the plan (`placeDecked`),
 * then the follow row, then the reviewed row.
 */
export async function deckStartedSeries(userId: string, seriesId: string, bookId: string, day: string): Promise<StartedReview | null> {
  return review(async (tx) => {
    if (!(await stillStarted(tx, userId, seriesId, bookId, day))) throw new StaleReview();
    const decked = await placeDecked(tx, userId, bookId);
    if (!decked) throw new StaleReview();
    const row = followRow(tx, userId, "series", seriesId);
    const [had] = await row.get();
    if (had?.state === "off") throw new StaleReview();
    if (had?.state !== "reading") await row.put("reading");
    await markReviewed(tx, seriesId, "on_deck", day);
    return { seriesId, decision: "on_deck" as const, decked, follow: (had?.state as FollowState | undefined) ?? null };
  });
}

/**
 * *Skip* on a series you were partway through (task 5.37, D-218): recorded as reviewed on `day`, and nothing else; no
 * plan, status or follow row is written. Null, writing nothing, on the same refusals as *On deck*.
 */
export async function skipStartedSeries(userId: string, seriesId: string, bookId: string, day: string): Promise<StartedReview | null> {
  return review(async (tx) => {
    if (!(await stillStarted(tx, userId, seriesId, bookId, day))) throw new StaleReview();
    await markReviewed(tx, seriesId, "skip", day);
    return { seriesId, decision: "skip" as const };
  });
}

/**
 * A started-series decision's Undo (task 5.37): the series back on the list, with exactly what the decision changed
 * put back. *Skip*'s deletes its reviewed row. *On deck*'s takes the book back off On deck (On deck closing up) with
 * the status it had (`undeck`, as a finish's take-back), puts the follow back as it was (no row, `tracking`, or
 * `reading`), and deletes the reviewed row. Each answers false, writing nothing, once the decision has moved on: the
 * reviewed row isn't this decision's, the book has moved (started, parked, off On deck or planned too), or the
 * follow isn't `reading` any more. Locks in the decision's order.
 */
export async function undoStartedSeries(userId: string, undo: StartedReview): Promise<boolean> {
  const mine = and(eq(seriesReviewed.seriesId, undo.seriesId), eq(seriesReviewed.decision, undo.decision));
  if (undo.decision === "skip") {
    const gone = await db.delete(seriesReviewed).where(mine).returning({ seriesId: seriesReviewed.seriesId });
    return gone.length > 0;
  }
  return db.transaction(async (tx) => {
    // The book the undo names is the series' own, so an undo can only take back what its decision placed.
    const [book] = await tx.select({ seriesId: books.seriesId }).from(books).where(eq(books.id, undo.decked.bookId));
    if (book?.seriesId !== undo.seriesId) return false;
    if ((await stillDecked(tx, userId, undo.decked.bookId)) === null) return false;
    const row = followRow(tx, userId, "series", undo.seriesId);
    const [had] = await row.get();
    if (had?.state !== "reading") return false;
    const [reviewed] = await tx.select({ seriesId: seriesReviewed.seriesId }).from(seriesReviewed).where(mine).for("update");
    if (!reviewed) return false;
    await undeck(tx, userId, undo.decked.bookId, undo.decked.prior);
    if (undo.follow === null) await row.drop();
    else if (undo.follow !== "reading") await row.put(undo.follow);
    await tx.delete(seriesReviewed).where(mine);
    return true;
  });
}
