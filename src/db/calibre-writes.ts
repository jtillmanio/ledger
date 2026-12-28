// What you decide about a pair the Calibre sync isn't sure of (6.79, D-282).
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, books, calibreDecisions } from "./index";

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
