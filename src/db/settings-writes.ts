// The writes of the reading settings and of the Parked review's day (6.79, D-282).
import { and, eq } from "drizzle-orm";
import { db, readingSettings } from "./index";
import { isDay, today } from "@/lib/finish-date";
import type { ParkedCadence } from "@/lib/parked";
import type { PlanView, SavedSettings, SettingsPatch } from "@/lib/settings";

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

export function isParkedReviewChange(c: unknown): c is ParkedReviewChange {
  if (typeof c !== "object" || c === null) return false;
  const { prior, reviewedOn } = c as Record<string, unknown>;
  return isDay(reviewedOn) && (prior === null || isDay(prior));
}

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
