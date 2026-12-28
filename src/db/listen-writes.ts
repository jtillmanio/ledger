// The listen queue's writes (6.79, D-282).
import { and, between, eq, isNull, sql } from "drizzle-orm";
import { db, books, bookStatus, listenQueue } from "./index";
import { RefusedStatus, type Tx } from "./write-base";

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
export async function lockListen(tx: Tx) {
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

export async function listenPosition(tx: Tx, bookId: string): Promise<number | null> {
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
export async function unqueueListen(tx: Tx, bookId: string): Promise<number | null> {
  const [gone] = await tx.delete(listenQueue).where(eq(listenQueue.bookId, bookId))
    .returning({ position: listenQueue.position });
  if (!gone) return null;
  const n = await listenLength(tx);
  await shiftListen(tx, gone.position + 1, n + 1, -1);
  return gone.position;
}

/** Put a book back at `position` (clamped to 1…N+1), the books from there moving
 * down one; a book queued again in the meantime is moved there instead. */
export async function restoreListenIn(tx: Tx, bookId: string, position: number): Promise<number> {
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
    if (await parkedNow(tx, bookId)) throw new RefusedStatus("The book has been parked since.");
    return restoreListenIn(tx, bookId, position);
  });
}
