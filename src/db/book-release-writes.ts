// The writes of Coming out: a wanted book removed, and its release date (6.79, D-282).
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db, books, bookStatus, readingPlan, bookCopies, hardcoverCache, releases } from "./index";
import { type Tx, addLock } from "./write-base";
import { parseReleaseDay } from "@/lib/book-add";

/** Where a release date came from (task 5.57, D-252): Hardcover, or you typed it. */
export type ReleaseSource = "hardcover" | "hand";
/** A release day with where it came from, or *no date yet*, which has no source. */
export type ReleaseDay = { date: string; source: ReleaseSource } | { date: null; source?: undefined };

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

/** A day and its source, or undefined for anything else, no date included. */
export function parseDatedRelease(raw: unknown): DatedRelease | undefined {
  const { date, source } = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const day = parseReleaseDay(date, source);
  return day && day.date !== null ? day : undefined;
}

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
