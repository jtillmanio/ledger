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

/** What the review's line and rows read of `quarterClose`: no database, so the client imports it too. */
export type CloseFigures = { quarter: string; into: string; due: boolean; left: number };

/** The ended quarter as a short name: `2026-Q4` is *Q4*. */
const short = (period: string) => period.slice(5);

/** The review's grey line (task 5.35, TASK-214, D-210): *Close Q4 2026: 3 books left*, a plain fact with no nudge copy. */
export function closeLine(c: Pick<CloseFigures, "quarter" | "left">): string {
  const [year, q] = [c.quarter.slice(0, 4), short(c.quarter)];
  return `Close ${q} ${year}: ${c.left.toLocaleString("en-US")} ${c.left === 1 ? "book" : "books"} left`;
}

/** *2 left from Q4*: how the folded plan line and the Inbox's Plan row carry the review. */
export function leftFrom(c: Pick<CloseFigures, "quarter" | "left">): string {
  return `${c.left.toLocaleString("en-US")} left from ${short(c.quarter)}`;
}

/**
 * Whether the review is one step with *Plan Q1 2027* (task 5.35, TASK-214): the plan is due for the quarter the books move
 * into, so one line and one sheet (*Left from Q4* first) do both. A plan due for another quarter (the next one opening
 * early) leaves the two lines apart, because the four verbs move books into the quarter you're in.
 */
export function folds(planDue: string | null, c: Pick<CloseFigures, "into" | "due">): boolean {
  return c.due && planDue !== null && planDue === c.into;
}

/** *2 books carried into Q1 2027*: the carried toast's first line. */
export function carriedLine(count: number, into: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "book" : "books"} carried into Q${into.slice(-1)} ${into.slice(0, 4)}`;
}
