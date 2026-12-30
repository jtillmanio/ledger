// The writes of a quarter and a year of the plan: accepting, the recipe, closing, evening out (6.79, D-282).
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db, books, bookStatus, readingPlan, planAcceptance, planRecipe, quarterKeep, quarterPlanned } from "./index";
import { IN_PROGRESS, type Tx, type Period, stampOf } from "./write-base";
import {
  inPlan, assertOpen, closeGap, movePlan, reorderQuarter, isQuarter, parsePlanMove, type PlanMove, planMove, undoPlanMoves,
  type Acceptance,
} from "./plan-writes";
import { type BookStatusChange, saveBookStatus } from "./book-status-writes";
import { today } from "@/lib/finish-date";
import { evenOut, firstQuarterOf } from "@/lib/plan-rail";
import { quarterAfter, quarterOf } from "@/lib/plan-open";
// `isQuarter` above asks a period already known to be one whether it is a quarter; this one checks what a request sent.
import { isPlanEnd, isPlanYear, isQuarter as isQuarterPeriod } from "@/lib/quarter";
import { endedQuarter } from "@/lib/quarter-close";
import { sameRecipe, type RecipeSlot } from "@/lib/plan-recipe";

/* ------------------------------------------- rebalance and the stretch year */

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
  constructor() { super("The recipe has changed since."); }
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

/** What a rebalance's one undo takes back: the action it did, and what that needs. */
export type RebalanceUndo =
  | { kind: "accept"; year: number } | { kind: "keep"; period: string } | { kind: "moves"; moves: PlanMove[] }
  | { kind: "even"; layout: QuarterLayout };

/** A year's overage is a few dozen books at most; past this a list is not one a rebalance answered. */
const MAX_ROWS = 500;

export function parseRebalanceUndo(raw: unknown): RebalanceUndo | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const u = raw as Record<string, unknown>;
  if (u.kind === "accept") return isPlanYear(u.year) ? { kind: "accept", year: u.year } : undefined;
  if (u.kind === "keep") return isQuarterPeriod(u.period) ? { kind: "keep", period: u.period } : undefined;
  if (u.kind === "moves") {
    if (!Array.isArray(u.moves) || u.moves.length > MAX_ROWS) return undefined;
    const moves = u.moves.map((m) => parsePlanMove(m, isPlanEnd));
    return moves.every((m): m is PlanMove => m !== undefined) ? { kind: "moves", moves } : undefined;
  }
  if (u.kind === "even") {
    const layout = u.layout as Record<string, unknown> | null;
    if (!layout || typeof layout !== "object" || !isPlanYear(layout.year)) return undefined;
    if (!Array.isArray(layout.rows) || layout.rows.length > MAX_ROWS) return undefined;
    const rows: QuarterLayout["rows"] = [];
    for (const r of layout.rows) {
      if (!r || typeof r !== "object") return undefined;
      const { bookId, period, ordinal } = r as Record<string, unknown>;
      if (typeof bookId !== "string" || bookId.length === 0 || bookId.length > 200 || !isQuarterPeriod(period)) return undefined;
      if (!Number.isInteger(ordinal) || (ordinal as number) < 1) return undefined;
      rows.push({ bookId, period, ordinal: ordinal as number });
    }
    return { kind: "even", layout: { year: layout.year, rows } };
  }
  return undefined;
}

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
    if (from !== period && !(await movePlan(userId, bookId, from, period, tx, check, false))) {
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
