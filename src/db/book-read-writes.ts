// The writes of the read log, and of the year's ranking (6.79, D-282).
import { and, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { db, books, bookStatus, readEvents, bookCopies } from "./index";
import { IN_PROGRESS, RefusedStatus, type Tx, lockBook } from "./write-base";
import type { AutoKind } from "./follow-writes";
import type { ReadDates, BookRedateInput, BookRedate } from "./book-status-writes";
import { START_AFTER_FINISH, isFinish, startAfterFinish, type Finish } from "@/lib/finish-date";
import type { Precision } from "@/lib/format";
import { isRowId } from "@/lib/row-id";

/** A start after its finish (task 1.17). */
export class StartAfterFinish extends RefusedStatus {
  constructor() {
    super(START_AFTER_FINISH);
  }
}

/** One follow a finish set to `reading`, and what it was before (task 2.2h). */
export type FinishFollow = { kind: AutoKind; id: string; prior: "tracking" | null };

/**
 * Refuses a copy a read can't name (task 5.53, D-249): only a listen says one, null being *Not sure*, and only
 * an audiobook copy you own of that book will do.
 * Called under the book's lock, which every write that removes a copy takes, so the copy is still there at the write.
 */
export async function checkListenCopy(tx: Tx, bookId: string, format: string | null, copyId: number | null) {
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
 * oldest read. Every reader of the latest read sorts the same way (`LATEST_READ`
 * in `query-parts.ts`, which the joins hold; `readBefore` and `readSortsAfter`
 * below; `bookReads`; `latestReadId` in the Calibre sync).
 */
export async function latestRead(tx: Tx, userId: string, bookId: string) {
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
export const NO_START = { startedOn: null, startedOnPrecision: "none" } as const;
export const asStart = (f: Finish) => ({ startedOn: f.on, startedOnPrecision: f.precision });
/** A read's finish, as `book_status` holds it in step (task 1.17b). */
const asFinish = (d: { finishedOn: string | null; precision: Precision }) =>
  ({ finishedOn: d.finishedOn, finishedOnPrecision: d.precision });

/** The id of a book's newest `read_events` row, the last logged, whatever its finish; null with none. */
export async function newestRead(tx: Tx, userId: string, bookId: string): Promise<number | null> {
  const [row] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId)))
    .orderBy(desc(readEvents.id)).limit(1);
  return row?.id ?? null;
}

/** Does another of the book's reads sort after `read` (its id, with this finish) in `latestRead`'s order:
 * a later finish, a dated read after an undated one, or the same finish logged later? */
export async function readSortsAfter(tx: Tx, userId: string, bookId: string, read: { id: number; finishedOn: string | null }) {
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
export async function readBefore(tx: Tx, userId: string, bookId: string, on: string | null): Promise<number | null> {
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
export async function keepFinishInStep(tx: Tx, userId: string, bookId: string) {
  const last = await latestRead(tx, userId, bookId);
  if (last) {
    await tx.update(bookStatus).set(asFinish(last))
      .where(and(eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId)));
  }
}

const readOf = (userId: string, bookId: string, readId: number) =>
  and(eq(readEvents.id, readId), eq(readEvents.userId, userId), eq(readEvents.bookId, bookId));

export async function readDates(tx: Tx, userId: string, bookId: string, readId: number): Promise<ReadDates | null> {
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

/** A copy's id, or null for *Not sure*. */
export const isCopyId = (n: unknown): n is number | null => n === null || isRowId(n);

export function isReadCopyChange(c: unknown): c is ReadCopyChange {
  if (typeof c !== "object" || c === null) return false;
  const { bookId, readId, before, after } = c as Record<string, unknown>;
  return typeof bookId === "string" && bookId !== "" && isRowId(readId) && isCopyId(before) && isCopyId(after);
}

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

/** Longer than any book's status and reads, as `bookLogState` writes them: not an add's answer. */
const MAX_STATE = 200_000;

export function isPastRead(l: unknown): l is PastRead {
  if (typeof l !== "object" || l === null) return false;
  const { bookId, readId, backfilled, prior, reads } = l as Record<string, unknown>;
  if (typeof bookId !== "string" || bookId === "" || !isRowId(readId)) return false;
  if (backfilled !== null && !isRowId(backfilled)) return false;
  if (typeof prior !== "object" || prior === null) return false;
  const p = prior as Record<string, unknown>;
  if (!isFinish({ on: p.finishedOn, precision: p.precision })) return false;
  return typeof reads === "string" && reads !== "" && reads.length <= MAX_STATE;
}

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
export function inTx<T>(userId: string, ranks: boolean, fn: (tx: Tx) => Promise<T>): Promise<T> {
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

export async function setRanks(tx: Tx, userId: string, rows: RankRow[]) {
  for (const { readId, rank } of rows) {
    await tx.update(readEvents).set({ yearRank: rank })
      .where(and(eq(readEvents.userId, userId), eq(readEvents.id, readId)));
  }
}

/** One book read of this user's, by its id: its book, its rank and its finish year. */
export async function rankedRead(tx: Tx, userId: string, readId: number) {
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
export async function leaveYear(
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
export async function asLeft(tx: Tx, userId: string, change: { year: number | null; after: RankRow[]; left: number[] }) {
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
export async function rankedAcross(tx: Tx, userId: string, readId: number, on: string | null) {
  const now = await rankedRead(tx, userId, readId);
  return now !== null && now.rank !== null && now.year !== (on === null ? null : Number(on.slice(0, 4)));
}

/** More rows than any year's ranked reads: a rank change bigger than this isn't one a write answered. */
const MAX_RANK_ROWS = 1000;

function isRankRows(rows: unknown): rows is RankRow[] {
  return Array.isArray(rows) && rows.length <= MAX_RANK_ROWS && rows.every((r) => {
    if (typeof r !== "object" || r === null) return false;
    const { readId, rank } = r as Record<string, unknown>;
    return isRowId(readId) && (rank === null || isRowId(rank));
  });
}

export function isRankChange(c: unknown): c is RankChange {
  if (typeof c !== "object" || c === null) return false;
  const { readId, bookId, year, before, after, left, backfilled } = c as Record<string, unknown>;
  if (!isRowId(readId) || typeof bookId !== "string" || bookId === "") return false;
  if (year !== null && !Number.isInteger(year)) return false;
  if (backfilled !== null && backfilled !== readId) return false;
  if (!Array.isArray(left) || left.length > MAX_RANK_ROWS || !left.every(isRowId)) return false;
  if (year === null && left.length > 0) return false;
  if (!isRankRows(before) || !isRankRows(after) || before.length !== after.length) return false;
  if (!before.every((r, i) => r.readId === after[i].readId)) return false;
  // A read the write logged was ranked by it, from no rank: the undo deletes only that read.
  if (backfilled !== null) {
    const i = after.findIndex((r) => r.readId === backfilled);
    if (i < 0 || after[i].rank === null || before[i].rank !== null) return false;
  }
  return true;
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
