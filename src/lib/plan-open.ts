// Which quarters take books (task 5.34, TASK-209, D-210): only the quarter today is in and, from N
// weeks before it starts, the next. A bare year, On deck and Someday are always open, and so is a
// quarter already over (5.35 owns a quarter's end). Whether a quarter is open is derived from today
// and N, never stored (hard rule 2). Pure (bar `refusal`, which reads a response), as `planSuggestionViews` is: today is an argument (the
// Eastern day, D-67), and N is `reading_settings.plan_opens_weeks`. The writes check it through
// `assertOpen` in src/db/plan-writes.ts.
import { quarterName } from "@/lib/format";
import { isQuarter } from "@/lib/quarter";

/** *Open the next quarter: N weeks before*, when nothing was set: `reading_settings.plan_opens_weeks`' default. */
export const DEFAULT_PLAN_OPENS_WEEKS = 2;

/**
 * The weeks the setting takes (its CHECK), and one press of its stepper (`PlanOpensSetting`). 12 weeks
 * (84 days) is under the shortest quarter (90 days), so the quarter after next is never open.
 */
export const PLAN_OPENS_BOUNDS = { min: 0, max: 12, step: 1 } as const;

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `YYYY-MM-DD` for a UTC midnight. */
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * The day `period` (a quarter, `2027-Q1`) opens: its first day less N weeks. `2027-Q1` with N = 2
 * opens `2026-12-18`; with N = 0, `2027-01-01`. Date.UTC counts whole days with no clock change.
 */
export function quarterOpensOn(period: string, weeks: number): string {
  if (!isQuarter(period)) throw new Error(`quarterOpensOn: ${period} is not a quarter`);
  return isoDay(Date.UTC(Number(period.slice(0, 4)), (Number(period.slice(-1)) - 1) * 3, 1) - weeks * 7 * DAY_MS);
}

/**
 * Whether `period` takes a book on `today` (`YYYY-MM-DD`): a quarter once its opening day has come
 * (the quarter today is in, and any already over, always has); a bare year or On deck always.
 */
export function isQuarterOpen(period: string, today: string, weeks: number): boolean {
  return !isQuarter(period) || quarterOpensOn(period, weeks) <= today;
}

/** The quarter a day (`YYYY-MM-DD`, the Eastern day) is in: `2026-12-18` is in `2026-Q4`. */
export function quarterOf(day: string): string {
  return `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;
}

/** The quarter after `period`: `2027-Q1` after `2026-Q4`. */
export function quarterAfter(period: string): string {
  const year = Number(period.slice(0, 4));
  const q = Number(period.slice(-1));
  return q === 4 ? `${year + 1}-Q1` : `${year}-Q${q + 1}`;
}

/** The quarter you plan on `today`: the next once it is open, else the one you're in. A series' page plans into it (5.63). */
export function openQuarter(today: string, weeks: number): string {
  const current = quarterOf(today);
  const next = quarterAfter(current);
  return isQuarterOpen(next, today, weeks) ? next : current;
}

/**
 * The quarter *Plan the next quarter* is due for on `today` (task 5.34, TASK-210, D-210, D-212), or null.
 * Once the next quarter is open (N weeks before it starts) it alone can be due, while `planned` (the
 * `quarter_planned` rows) lacks it; before that, the quarter you're in is due while unplanned, so a quarter
 * that starts unplanned stays due. Derived, never stored (hard rule 2), as 5.15's `reviewDue` is.
 */
export function reminderQuarter(today: string, weeks: number, planned: ReadonlySet<string>): string | null {
  const due = openQuarter(today, weeks);
  return planned.has(due) ? null : due;
}

/**
 * What the screens that place a book draw (TASK-211): the day `period` opens while it is closed on
 * `today`, null once it takes books (a bare year, On deck, Someday, a quarter open or over). The routes
 * and the plan page answer it, so no client works the rule out for itself.
 */
export function closedUntil(period: string, today: string, weeks: number): string | null {
  return isQuarterOpen(period, today, weeks) ? null : quarterOpensOn(period, weeks);
}

/** A quarter as a screen that places a book draws it: `opensOn` is `closedUntil`'s answer. */
export type Opens = { opensOn: string | null };

/** The day a quarter opens as the chip says it (TASK-211's *Opens 18 Mar*): `18 Mar`, `1 Jan`. */
export function opensLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/**
 * What a screen says when a plan write is refused (TASK-211): the server's reason for a quarter not open
 * yet (409 `reason: 'closed'`, *Q2 2027 opens 18 Mar.*), else `fallback`. The picker, *Place them* and the
 * rail's drag share it.
 */
export async function refusal(res: Response, fallback: string): Promise<string> {
  if (res.status !== 409) return fallback;
  try {
    const body = await res.json() as { reason?: string; error?: string };
    return body.reason === "closed" && body.error ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/** What a refused write answers: *Q2 2027 opens 18 Mar.* */
export function closedReason(period: string, opensOn: string): string {
  return `${quarterName(period)} opens ${opensLabel(opensOn)}.`;
}
