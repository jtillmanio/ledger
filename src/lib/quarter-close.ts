// Closing a quarter (task 5.35, TASK-213, D-210): which quarter has just ended on a given day, and when a quarter
// starts. Pure, as `plan-open.ts` is: today is an argument (the Eastern day, D-67), nothing is stored (hard rule 2).

import { quarterOf } from "@/lib/plan-open";

/** The quarter before `period`: `2026-Q4` before `2027-Q1`. */
export function quarterBefore(period: string): string {
  const year = Number(period.slice(0, 4));
  const q = Number(period.slice(-1));
  return q === 1 ? `${year - 1}-Q4` : `${year}-Q${q - 1}`;
}

/**
 * The quarter that has just ended on `day` (`YYYY-MM-DD`, the Eastern day): the one before the quarter `day` is in.
 * On 2027-01-01 it is `2026-Q4`, and it stays so until 2027-04-01. Only this quarter is closed (the carry and the review).
 */
export function endedQuarter(day: string): string {
  return quarterBefore(quarterOf(day));
}

/** The first day of a quarter: `2027-Q1` starts `2027-01-01`. */
export function quarterStart(period: string): string {
  const q = Number(period.slice(-1));
  return `${period.slice(0, 4)}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`;
}
