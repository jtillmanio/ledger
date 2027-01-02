// The plan's writes (6.79, D-282).
import { and, eq, gte, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db, books, bookStatus, listenQueue, readEvents, readingPlan, readingSettings } from "./index";
import { isStamp, type Tx, type Period, textArray, stampOf } from "./write-base";
import { lockListen } from "./listen-writes";
import type { OwnedFormat } from "./book-copy-writes";
import type { ReleaseDay } from "./book-release-writes";
import { MAX_LINES } from "@/lib/book-parse";
import { isId } from "@/lib/field-checks";
import { isDay, today } from "@/lib/finish-date";
import { quarterName } from "@/lib/format";
import { moveTo } from "@/lib/order";
import { closedReason, DEFAULT_PLAN_OPENS_WEEKS, isQuarterOpen, quarterOpensOn } from "@/lib/plan-open";
import { isPlanEnd } from "@/lib/quarter";
import { DEFAULT_SETTINGS, periodCapacity } from "@/lib/settings";

/* ---------------------------------------------------------------- the plan */

/**
 * Every plan write goes through the helpers below (task 1.7): they keep each
 * quarter's `ordinal`, and On deck's (task 5.33, D-210), contiguous from 1 and
 * a bare year's NULL. Each
 * runs in a transaction, `outer` when the caller has one, behind one lock per
 * user, so two moves of one plan never interleave (the quarter order's UNIQUE
 * is deferred to commit, so a renumber may pass through a duplicate).
 */
export async function inPlan<T>(userId: string, outer: Tx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const run = async (tx: Tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:plan:${userId}`}))`);
    return fn(tx);
  };
  return outer ? run(outer) : db.transaction(run);
}

export const planRow = (userId: string, bookId: string, period: Period) =>
  and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), eq(readingPlan.period, period));

/** What an undo needs of a plan row it takes away: its period, place, kind and date added (task 5.38c). */
export const PRIOR_FIELDS = {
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
export async function assertOpen(tx: Tx, userId: string, period: Period) {
  const day = today();
  if (isQuarterOpen(period, day, 0)) return;
  const [row] = await tx.select({ weeks: readingSettings.planOpensWeeks }).from(readingSettings)
    .where(eq(readingSettings.userId, userId));
  const weeks = row?.weeks ?? DEFAULT_PLAN_OPENS_WEEKS;
  if (!isQuarterOpen(period, day, weeks)) throw new ClosedQuarter(period, quarterOpensOn(period, weeks));
}

/** Renumber `period` 1…N in its current order; a level with no ordinals is left alone. */
export async function closeGap(tx: Tx, userId: string, period: Period) {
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
 * book would join a quarter not open yet (task 5.34); leaving one is always allowed. An undo putting a book
 * back, and the preview's rolled-back move, pass `check` false and are never refused.
 *
 * A book joining `to` is stamped (`stamp`, task 5.38c), unless the move is *Even out*'s or its undo's, which redistribute the
 * same books and keep each row's date added; a book already in `to` keeps that row's.
 */
export async function movePlan(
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
    await tx.update(readingPlan).set({ ordinal: sql`array_position(${textArray(bookIds)}, ${readingPlan.bookId})` })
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
    const after = moveTo(order, bookId, to);
    if (!after) return null;
    await reorderQuarter(userId, period, after, tx);
    return after.indexOf(bookId) + 1;
  });
}

/** Take a book's plan rows out, all of them or those `which` allows, each gap closed, and answer them for an undo. */
export async function takeFromPlan(tx: Tx, userId: string, bookId: string, which?: SQL): Promise<PlanPrior[]> {
  return inPlan(userId, tx, async () => {
    const rows = await tx.select(PRIOR_FIELDS).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), eq(readingPlan.bookId, bookId), which)).orderBy(readingPlan.period);
    for (const r of rows) await takeOutOfPlan(userId, bookId, r.period, tx);
    return rows.map(asPrior);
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

export const isQuarter = (period: Period) => period.includes("-Q");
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
    await movePlan(userId, bookId, from, to, tx, check);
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

/** The most books one request names in a list: far past any quarter's draft. */
export const MAX_BOOKS = 200;
/** A list of book ids, none twice. */
export const isBookIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_BOOKS && new Set(v).size === v.length
  && v.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200);

/** The books to place in `period`, `{ id, reread? }` each and one or more, or undefined when malformed. */
export function parsePlaces(raw: unknown, period: Period): Place[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const places: Place[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object") return undefined;
    const { id, reread } = b as Record<string, unknown>;
    if (typeof id !== "string" || (reread !== undefined && typeof reread !== "boolean")) return undefined;
    places.push({ bookId: id, period, reread: reread === true });
  }
  return isBookIds(places.map((p) => p.bookId)) ? places : undefined;
}

export function parsePlacedMany(raw: unknown): PlacedMany | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { moves, statused, promoted, unparked, readBefore } = raw as Record<string, unknown>;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_BOOKS) return undefined;
  const parsed = moves.map((m) => parsePlanMove(m, isPlanEnd));
  if (!parsed.every((m): m is PlanMove => m !== undefined)) return undefined;
  if (!isBookIds(statused) || !isBookIds(promoted) || !isBookIds(readBefore) || !Array.isArray(unparked)) return undefined;
  const parked: PlacedMany["unparked"] = [];
  for (const u of unparked) {
    if (!u || typeof u !== "object") return undefined;
    const { bookId, parkedOn } = u as Record<string, unknown>;
    if (typeof bookId !== "string" || typeof parkedOn !== "string" || !isDay(parkedOn)) return undefined;
    parked.push({ bookId, parkedOn });
  }
  return isBookIds(parked.map((u) => u.bookId)) ? { moves: parsed, statused, promoted, unparked: parked, readBefore } : undefined;
}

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

/** A year accepted as a stretch year (task 2.7, R3-14): when, and the words it held then. */
export type Acceptance = { year: number; acceptedAt: string; acceptedTotal: number };

/** A book is in a handful of periods at most; past this a `prior` list is not one a move answered. */
const MAX_PRIOR = 20;

/** The plan rows a move or an add took a book out of, checked, or undefined when malformed. `isEnd` as `parsePlanMove`'s. */
export function parsePriors(raw: unknown, isEnd: (v: unknown) => v is PlanEnd): PlanPrior[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_PRIOR) return undefined;
  const rows: PlanPrior[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") return undefined;
    const { period, ordinal, reread, addedAt } = p as Record<string, unknown>;
    if (!isEnd(period) || period === "someday") return undefined;
    if (ordinal !== null && !(Number.isInteger(ordinal) && (ordinal as number) >= 1)) return undefined;
    if (reread !== undefined && typeof reread !== "boolean") return undefined;
    // The row's date added (task 5.38c); missing from a token answered before it, or for a row that had none.
    if (addedAt !== undefined && !isStamp(addedAt)) return undefined;
    rows.push({ period, ordinal: ordinal as number | null, ...(reread === true && { reread: true }), ...(addedAt !== undefined && { addedAt }) });
  }
  return rows;
}

/**
 * A move as `planMove` answered it, checked, or undefined when it isn't one (the undo a client
 * sends back). `isEnd` says what a period or Someday is; the route owns that rule.
 */
export function parsePlanMove(raw: unknown, isEnd: (v: unknown) => v is PlanEnd): PlanMove | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { bookId, from, to, placed, prior, reread } = raw as Record<string, unknown>;
  if (typeof bookId !== "string" || bookId.length === 0 || bookId.length > 200) return undefined;
  if (!isEnd(from) || !isEnd(to) || from === to || typeof placed !== "boolean") return undefined;
  // A planned reread's move (task 5.26) says so, and so does each row it took away; a move answered before 5.26 doesn't, and wasn't.
  if (reread !== undefined && typeof reread !== "boolean") return undefined;
  const rows = parsePriors(prior, isEnd);
  if (!rows) return undefined;
  return { bookId, from, to, placed, prior: rows, ...(reread === true && { reread: true }) };
}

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

export const SOMEDAY: Destination = { kind: "someday" };

/** Give each book a `to_read` status unless it has one; returns the books it wrote one for. */
export async function toRead(tx: Tx, userId: string, ids: string[]): Promise<string[]> {
  return (await tx.insert(bookStatus)
    .values(ids.map((bookId) => ({ userId, bookId, status: "to_read" })))
    .onConflictDoNothing()
    .returning({ bookId: bookStatus.bookId })).map((r) => r.bookId);
}

/** A Parked book an add moved onto your list (task 5.15), with the day it was parked: its undo puts both back. */
export type Unparked = { bookId: string; parkedOn: string };

/** The Parked books an add unparked (task 5.15): `{ bookId, parkedOn }` each, a real day, or undefined when malformed. */
export function parseUnparked(raw: unknown): Unparked[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  const out: Unparked[] = [];
  for (const v of raw) {
    if (typeof v !== "object" || v === null) return undefined;
    const { bookId, parkedOn } = v as Record<string, unknown>;
    if (!isId(bookId) || !isDay(parkedOn)) return undefined;
    out.push({ bookId, parkedOn });
  }
  return out;
}

/**
 * Move each Unlisted book (task 1.21, D-86) and each Parked book (task 5.15, D-105) onto your list, `to_read`,
 * a Parked one's `parked_on` cleared with its status; returns the Unlisted books it moved and, apart, the Parked
 * ones with their day. The rows are locked in id order first, so the day it answers is the day it cleared.
 */
export async function promote(tx: Tx, userId: string, ids: string[]): Promise<{ promoted: string[]; unparked: Unparked[] }> {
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
