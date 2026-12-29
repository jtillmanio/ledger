// The writes of what you follow, and what a follow puts On deck (6.79, D-282).
import { and, eq, isNull, notInArray, or, sql } from "drizzle-orm";
import {
  db, books, bookStatus, readingPlan, seriesFollows, seriesReviewed, authorFollows, universeFollows, shelfFollows,
  subseriesFollows,
} from "./index";
import { isStamp, type Tx, stampOf, lockBook } from "./write-base";
import type { FinishFollow } from "./book-read-writes";
import { inPlan, planRow, PRIOR_FIELDS, placeInPlan, takeOutOfPlan, restoreToPlan } from "./plan-writes";
import { today } from "@/lib/finish-date";
import { isRowId } from "@/lib/row-id";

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
    && isRowId(ordinal)
    && (prior === null || prior === "to_read" || prior === "unlisted")
    && (addedAt === undefined || isStamp(addedAt));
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
export function followRow(tx: Tx, userId: string, kind: FollowKind, id: string): FollowRow {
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

/** What a follow was before a write: its state (`null` for no row) and its reread pass's day (`null` for none). */
export type FollowPrior = { prior: FollowValue | null; priorFrom: string | null };

/**
 * Sets how you follow a series, a subseries, an author, a universe or a shelf
 * (task 2.2c, D-108; 2.2h): `reading`, `tracking` or `off` (*Not following* on
 * an `AUTO_KINDS` kind, D-117) writes its row; `null` deletes it (*Not
 * following* on an author or a shelf, and the undo of a first `off`). Whether the
 * thing may be followed, and whether `off` fits its kind, are the caller's
 * (`followable`, the route; the tables' CHECKs refuse `off` on an author or a
 * shelf); nothing here infers *Reading* from reads.
 *
 * `pass` sets the reread pass's day (task 5.50, D-227 (4)) on a
 * series, subseries or universe follow: `start` stores today (Eastern, D-67), which *Reread* writes with
 * `reading`; `{ from }` stores that day or none, which is how an undo puts back the one it had. Left out, the
 * day stays as it is: *Reading* keeps it, and *On hold* (`tracking`) keeps it too, a paused pass. `off` (*Not
 * following*) always clears it, ending the pass; `null` drops the row and its day with it. Answers the state
 * (`null` for no row) and the day it had, the undo's `setFollowPass(…, prior, { from: priorFrom })`, in one
 * transaction. A pass on an author or a shelf is the caller's to refuse (the route); here it is ignored, as
 * those tables have none.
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

/**
 * A book left at a level: live, in it, and neither read nor DNF, over `books` with your `book_status` joined.
 * `deckNext` runs before `followFinish` and judges what it will leave, so both ask this.
 */
const leftAt = (kind: AutoKind, id: string) => and(
  eq(LEVEL[kind], id), isNull(books.deletedAt),
  or(isNull(bookStatus.status), notInArray(bookStatus.status, ["read", "dnf"])),
);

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
export async function followFinish(tx: Tx, userId: string, bookId: string): Promise<FinishFollow[]> {
  const [book] = await tx.select({ series: books.seriesId, subseries: books.subseriesId, universe: books.universeId })
    .from(books).where(eq(books.id, bookId));
  for (const kind of FINISH_LEVELS) {
    const id = book?.[kind];
    if (!id) continue;
    const [left] = await tx.select({ id: books.id }).from(books)
      .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
      .where(leftAt(kind, id)).limit(1);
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
export async function deckNext(tx: Tx, userId: string, bookId: string): Promise<{ decked: Decked; onDeck: OnDeck } | null> {
  const [book] = await tx.select({ series: books.seriesId, subseries: books.subseriesId }).from(books).where(eq(books.id, bookId));
  for (const { kind, position } of DECK_LEVELS) {
    const id = book?.[kind];
    if (!id) continue;
    const [next] = await tx.select({ id: books.id, title: books.title }).from(books)
      .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
      .where(leftAt(kind, id))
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
export async function stillDecked(tx: Tx, userId: string, bookId: string): Promise<{ ordinal: number; addedAt: Date | null } | null> {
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
export async function undeck(tx: Tx, userId: string, bookId: string, prior: DeckedPrior): Promise<DeckedPrior> {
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
