// The writes of a book's status, its notes and its place (6.79, D-282).
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { db, bookStatus, readEvents, readingPlan } from "./index";
import {
  BOOK_STATUSES, PARKS_FROM, IN_PROGRESS, RefusedStatus, SETTABLE_STATUSES, type Tx, UNLISTS_FROM, isStamp, lockBook,
} from "./write-base";
import { lockListen, listenPosition, unqueueListen, restoreListenIn, LEAVES_LISTEN_QUEUE } from "./listen-writes";
import {
  StartAfterFinish, type FinishFollow, checkListenCopy, latestRead, NO_START, asStart, newestRead, readSortsAfter,
  readBefore, keepFinishInStep, readDates, type RankExit, inTx, isRankExit, setRanks, rankedRead, leaveYear, asLeft, rankedAcross,
} from "./book-read-writes";
import { inPlan, takeFromPlan, restoreToPlan, type PlanPrior } from "./plan-writes";
import {
  type Decked, type OnDeck, followRow, followFinish, deckNext, isAutoKind, isDecked, stillDecked, undeck,
} from "./follow-writes";
import { isDay, isFinish, startAfterFinish, today, type Finish } from "@/lib/finish-date";
import type { Precision } from "@/lib/format";
import { isPlanPeriod } from "@/lib/quarter";
import { isRowId } from "@/lib/row-id";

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

/** What a request may set. `parked` (task 5.15) is set only on a book To read, Reading or Listening, and `unlisted`
 * (the parked review's *Unlisted*, D-86, D-105) only on a Parked one: `saveBookStatus` refuses the rest. */
export const WRITABLE_STATUSES: readonly string[] = [...SETTABLE_STATUSES, "unlisted"];
const STORED: readonly string[] = BOOK_STATUSES;

const finishIn = (o: Record<string, unknown>) => ({ on: o.finishedOn, precision: o.precision });
const startIn = (o: Record<string, unknown>) => ({ on: o.startedOn, precision: o.startPrecision });

/** A follow a finish set (task 2.2h): its kind is one a finish follows, its prior no row or `tracking`. */
function isFinishFollow(f: unknown): f is FinishFollow {
  if (typeof f !== "object" || f === null) return false;
  const { kind, id, prior } = f as Record<string, unknown>;
  return typeof kind === "string" && isAutoKind(kind) && typeof id === "string" && id !== ""
    && (prior === null || prior === "tracking");
}

/** A plan row a park took the book out of (task 5.15), or a finished reread's (task 5.26): a plan period and its
 * place, a positive ordinal or none, and whether it was a planned reread (missing before 5.26: it wasn't). */
function isPlanRow(p: unknown): p is PlanPrior {
  if (typeof p !== "object" || p === null) return false;
  const { period, ordinal, reread, addedAt } = p as Record<string, unknown>;
  // `addedAt`: the row's date added (task 5.38c), which the undo puts back; missing for a row that had none.
  return isPlanPeriod(period) && (ordinal === null || isRowId(ordinal))
    && (reread === undefined || typeof reread === "boolean") && (addedAt === undefined || isStamp(addedAt));
}

export function isBookStatusChange(c: unknown): c is BookStatusChange {
  if (typeof c !== "object" || c === null) return false;
  const {
    bookId, status, prior, appended, edited, backfilled, unranked, follows, unqueued, unplanned, decked,
  } = c as Record<string, unknown>;
  // The book a finish from Reading or Listening put On deck (task 5.36): another book than the one finished, and only
  // on a change that appended a read from a read in progress. Missing from a change answered before 5.36.
  if (decked !== undefined && decked !== null) {
    if (!isDecked(decked) || decked.bookId === bookId || status !== "read" || appended === null) return false;
    if (!(IN_PROGRESS as readonly string[]).includes((prior as Record<string, unknown> | null)?.status as string)) return false;
  }
  // The plan rows a park took the book out of (task 5.15); missing from a change answered before 5.15. A read
  // appended takes out the book's planned reread (task 5.26): one row, a reread's. *Read again* takes out a
  // reread On deck (task 5.39): one row, a reread's at `on_deck`, from a Read book. To read or DNF from Read takes
  // the reread out of any period (task 5.32).
  if (unplanned !== undefined && !(Array.isArray(unplanned) && unplanned.every(isPlanRow))) return false;
  if (Array.isArray(unplanned) && unplanned.length > 0 && status !== "parked") {
    const row = unplanned[0] as Record<string, unknown>;
    const one = unplanned.length === 1 && row.reread === true;
    const finished = one && status === "read" && appended !== null;
    const offRead = one && appended === null && (prior as Record<string, unknown> | null)?.status === "read";
    const again = offRead && (IN_PROGRESS as readonly string[]).includes(status as string) && row.period === "on_deck";
    const calledOff = offRead && (status === "to_read" || status === "dnf");
    if (!finished && !again && !calledOff) return false;
  }
  // The listen-queue position the write took the book off (task 5.14); missing from a change answered before 5.14.
  if (unqueued !== undefined && unqueued !== null && !isRowId(unqueued)) return false;
  // Missing from a change answered before 2.2h, which followed nothing.
  if (follows !== undefined && !(Array.isArray(follows) && follows.every(isFinishFollow))) return false;
  if (Array.isArray(follows) && follows.length > 0 && appended === null) return false;
  if (typeof bookId !== "string" || !WRITABLE_STATUSES.includes(status as string)) return false;
  if (appended !== null && !isRowId(appended)) return false;
  if (backfilled !== null && !(isRowId(backfilled) && appended === null && edited === null)) return false;
  if (prior !== null) {
    if (typeof prior !== "object") return false;
    const p = prior as Record<string, unknown>;
    if (!STORED.includes(p.status as string) || !isFinish(finishIn(p)) || !isFinish(startIn(p))) return false;
    // The day it was parked (task 5.15): there exactly when the prior status is Parked.
    if (p.status === "parked" ? !isDay(p.parkedOn) : !(p.parkedOn === undefined || p.parkedOn === null)) return false;
    // Where the book was (task 1.9b): a whole percent from 0 to 100, or none; missing from a change answered before 1.9b.
    const at = p.positionPercent;
    if (!(at === undefined || at === null || (Number.isInteger(at) && (at as number) >= 0 && (at as number) <= 100))) return false;
  }
  // The one write that sets `unlisted` comes from Parked (task 5.15): any other change claiming it is forged.
  if (status === "unlisted" && (prior === null || (prior as Record<string, unknown>).status !== "parked")) return false;
  if (edited !== null) {
    if (typeof edited !== "object" || appended !== null) return false;
    const e = edited as Record<string, unknown>;
    if (!isRowId(e.id) || !isFinish(finishIn(e)) || !isFinish(startIn(e))) return false;
  }
  // The old year's ranks a re-date out of it changed (task 3.4c): only a write that re-dated a read; missing before 3.4c.
  if (unranked !== undefined && unranked !== null) {
    if (edited === null || !isRankExit(unranked, (edited as Record<string, unknown>).id as number)) return false;
  }
  return true;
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
  // What this write takes out of the plan, each quarter closing up, kept for the undo. One of these at most:
  // a park is never from Read, and a finish and a move off Read start from different sides of it.
  let unplanned: PlanPrior[] = [];
  if (status === "parked") {
    // Parking takes the book out of its plan (task 5.15): every row.
    unplanned = await takeFromPlan(tx, userId, bookId);
  } else if (appended !== null && before?.status !== "read") {
    // The read that finishes a planned reread takes it out of the plan (task 5.26). A read appended, never a
    // re-date, and never the workbook's read logged by *Started* on a book already Read: the reread is the read
    // this write finished.
    unplanned = await takeFromPlan(tx, userId, bookId, eq(readingPlan.reread, true));
  } else if (before?.status === "read" && status !== "read") {
    // *Read again* takes a reread On deck out of it (task 5.39, D-218): On deck is a queue, and a book in hand has
    // left it, so the books after it close up. A reread planned in a year or a quarter keeps its row when started
    // (5.26): that is where the read is planned to happen. Any other move off Read (To read, DNF) calls the reread
    // off, so its row goes from whichever period holds it (task 5.32): one row at most (D-206).
    unplanned = await takeFromPlan(tx, userId, bookId,
      and(eq(readingPlan.reread, true), inProgress ? eq(readingPlan.period, "on_deck") : undefined));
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

/** A read's dates as a write could store them: each pair valid, the start not
 * after the finish; the read in progress's carry no finish. */
function isReadDates(d: unknown, inProgress: boolean): d is ReadDates {
  if (typeof d !== "object" || d === null) return false;
  const o = d as Record<string, unknown>;
  const start = startIn(o);
  const finish = finishIn(o);
  if (!isFinish(start) || !isFinish(finish) || startAfterFinish(start, finish)) return false;
  return !inProgress || finish.precision === "none";
}

export function isBookRedate(r: unknown): r is BookRedate {
  if (typeof r !== "object" || r === null) return false;
  const { bookId, readId, before, after, unranked } = r as Record<string, unknown>;
  if (typeof bookId !== "string" || bookId === "") return false;
  if (readId !== null && !isRowId(readId)) return false;
  // The old year's ranks a re-date out of it changed (task 3.4c): a finished read's only; missing before 3.4c.
  if (unranked !== undefined && unranked !== null && !(readId !== null && isRankExit(unranked, readId as number))) {
    return false;
  }
  return isReadDates(before, readId === null) && isReadDates(after, readId === null);
}

export type BookRedateInput = { bookId: string; readId: number | null; start?: Finish; finish?: Finish };

/** A note write as `saveBookNote` made it: the note before and the note written. */
export type NoteChange = { bookId: string; prior: string | null; note: string | null };

/** Longer than any note worth keeping; a cap so a runaway paste is refused, not stored. */
export const MAX_NOTE = 10000;

const isNote = (n: unknown) => n === null || typeof n === "string";

/** The note written is capped; the note it replaced may be anything stored (a longer one loaded earlier). */
export function isNoteChange(c: unknown): c is NoteChange {
  if (typeof c !== "object" || c === null) return false;
  const { bookId, prior, note } = c as Record<string, unknown>;
  return typeof bookId === "string" && bookId !== "" && isNote(prior) && isNote(note)
    && (note === null || (note as string).length <= MAX_NOTE);
}

/** A note write's answer for this book, undone with its status (the DNF's reason, task 5.5): neither note is capped. */
export function isNoteChangeOf(n: unknown, bookId: string): n is NoteChange {
  if (typeof n !== "object" || n === null) return false;
  const { bookId: of, prior, note } = n as Record<string, unknown>;
  return of === bookId && isNote(prior) && isNote(note);
}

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

/** A position: a whole percent from 0 to 100. */
const isPercent = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 100;
export const isPosition = (n: unknown): n is number | null => n === null || isPercent(n);

export function isPositionChange(c: unknown): c is PositionChange {
  if (typeof c !== "object" || c === null) return false;
  const { bookId, prior, percent } = c as Record<string, unknown>;
  return typeof bookId === "string" && bookId !== "" && isPosition(prior) && isPosition(percent);
}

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
