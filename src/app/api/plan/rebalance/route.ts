import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { PLAN_PERIOD } from "@/lib/book-add";
import { closedUntil, type Opens } from "@/lib/plan-open";
import {
  planDecision, planOverage, planRail, planYears, quarterOverage, quarterPace, readingPlanCount, readingSettings, unplannedInHand,
  type OverageBook, type PeriodCapacity, type PlanDecision, type QuarterPace,
} from "@/db/queries";
import { evenOut, firstQuarterOf } from "@/lib/plan-rail";
import {
  ClosedQuarter, acceptStretch, evenOutQuarters, inTwoQuarters, keepQuarter, moveOverage, moveQuarterOverage, nextQuarter, parsePlanMove, undoAcceptance,
  undoEvenOut, undoKeepQuarter, undoPlanMoves, type PlanEnd, type PlanMove, type QuarterLayout,
} from "@/db/writes";

export const runtime = "nodejs";

/**
 * Rebalancing an over-full year, and accepting it as a stretch year (task 2.7, F-23, D-37; the
 * sheet is TASK-067's). Four peers, none of which deletes a book:
 *
 * - POST `{ action, year }`: `accept` (*Accept it as a stretch year*: one `plan_acceptance` row
 *   with the date and the year's planned words; 409 when the year fits), `next` (*Move the overage
 *   into the next year*: its bare-year lane), `on_deck` (*Move it to On deck*) or `even` (*Even out
 *   the quarters*; 409 when a book is in two of its quarters). Answers `{ ok, undo }`, and what
 *   the action did (`acceptance`, `moves`, `layout`); `undo` is what DELETE takes back.
 * - DELETE `{ undo }`: that action's one undo. `{ kind: "accept", year }` is also *Undo acceptance*:
 *   it deletes the year's row. 409 when the plan has moved on since, and then nothing is changed.
 * - GET `?year=2027`: `{ decision, overage, quarters, next, even }`, the year's state (`fits`,
 *   `over` or `settled`) against its capacity and acceptance (`planDecision`), the books past each
 *   quarter's rule (`planOverage`), the year's quarters, the next year's book count, and each
 *   quarter's words after *Even out* (`evenOut`, the write's own rule), a book in hand you didn't
 *   plan counted where it is, in the quarter you're in (task 5.45b): the sheet's four deltas (TASK-067).
 *   Each of `quarters` carries `opensOn`, the day it opens while it is closed (task 5.34b), and `twice` says a
 *   book is in two of them (task 5.68), so the sheet offers no *Even out* the write would refuse. Nothing is written.
 *
 * *Into the next quarter* and *Even out* that would put a book into a quarter not open yet answer 409
 * `{ error, reason: 'closed', period, opensOn }` and move nothing (task 5.34, D-210).
 *
 * The quarter you're in (task 5.27, D-204), the same sheet on a quarter: POST `{ action, period }`
 * with `next` (*Move the rest into* the next quarter's end), `on_deck` or `keep` (*Keep it*: its
 * `quarter_keep` row, only for the quarter you're in, else 409; undone by `{ kind: "keep", period }`); GET `?period=2026-Q4` answers
 * `{ pace, overage, next }`: the quarter against its days left (`quarterPace`), the books past what
 * fits (`quarterOverage`) and the next quarter's book count, with the day it opens while it is closed (`opensOn`, task 5.34b).
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  try {
    return await rebalanceWrite(userId, await body(req));
  } catch (e) {
    if (e instanceof ClosedQuarter) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
}

async function rebalanceWrite(userId: string, { action, year, period }: Record<string, unknown>) {
  if (period !== undefined) {
    if (!isQuarter(period)) return bad("period is a quarter, like 2026-Q4");
    switch (action) {
      case "keep":
        // Only the quarter you're in has a line to settle; a keep for any other would wait unseen.
        if (period !== thisQuarter()) return NextResponse.json({ error: `${period} isn't the quarter you're in` }, { status: 409 });
        await keepQuarter(period);
        return NextResponse.json({ ok: true, undo: { kind: "keep", period } satisfies Undo });
      case "next":
      case "on_deck": {
        const moves = await moveQuarterOverage(userId, period, action);
        return NextResponse.json({ ok: true, moves, undo: { kind: "moves", moves } satisfies Undo });
      }
      default:
        return bad("action is keep, next or on_deck");
    }
  }
  if (!isYear(year)) return bad("year is a year, like 2027");
  switch (action) {
    case "accept": {
      const acceptance = await acceptStretch(userId, year);
      return acceptance
        ? NextResponse.json({ ok: true, acceptance, undo: { kind: "accept", year } satisfies Undo })
        : NextResponse.json({ error: `${year} fits. No action is needed` }, { status: 409 });
    }
    case "next":
    case "on_deck": {
      const moves = await moveOverage(userId, year, action);
      return NextResponse.json({ ok: true, moves, undo: { kind: "moves", moves } satisfies Undo });
    }
    case "even": {
      const layout = await evenOutQuarters(userId, year);
      return layout
        ? NextResponse.json({ ok: true, layout, undo: { kind: "even", layout } satisfies Undo })
        : NextResponse.json({ error: `A book is in two of ${year}'s quarters. Nothing was moved.` }, { status: 409 });
    }
    default:
      return bad("action is accept, next, on_deck or even");
  }
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const undo = parseUndo((await body(req)).undo);
  if (!undo) return bad("undo is what POST answered");
  const done = undo.kind === "accept" ? await undoAcceptance(undo.year)
    : undo.kind === "keep" ? await undoKeepQuarter(undo.period)
    : undo.kind === "moves" ? await undoPlanMoves(userId, undo.moves)
      : await undoEvenOut(userId, undo.layout);
  return done
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
}

export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const period = params.get("period");
  if (period !== null) {
    if (!isQuarter(period)) return bad("period is a quarter, like 2026-Q4");
    const next = nextQuarter(period);
    const [pace, overage, books, { planOpensWeeks }] = await Promise.all([
      quarterPace(userId), quarterOverage(userId, period), readingPlanCount(userId, next), readingSettings(userId),
    ]);
    return NextResponse.json({
      pace: pace?.period === period ? pace : null, overage,
      next: { period: next, books, opensOn: closedUntil(next, today(), planOpensWeeks) },
    } satisfies QuarterRebalance);
  }
  const raw = params.get("year");
  if (raw === null || !/^\d{4}$/.test(raw)) return bad("year is a year, like 2027");
  const year = Number(raw);
  const [decision, overage, [now, next], rail, inHand, { planOpensWeeks }, twice] = await Promise.all([
    planDecision(userId, year), planOverage(userId, year), planYears(userId, year, 2), planRail(userId, year),
    unplannedInHand(userId, String(year)), readingSettings(userId), inTwoQuarters(userId, year),
  ]);
  const day = today();
  // What *Even out* would leave in each quarter: the rail's quarter books in order, through the write's own rule.
  const inQuarters = rail.filter((b) => b.period.includes("-Q"));
  // The books in hand you didn't plan stay in the quarter you're in, and the planned ones even out around them.
  const held = inHand.length
    ? { quarter: Number(inHand[0].period.slice(-1)), words: inHand.reduce((n, b) => n + (b.words ?? 0), 0) } : null;
  const even = [0, 0, 0, 0];
  if (held) even[held.quarter - 1] = held.words;
  evenOut(inQuarters.map((b) => ({ words: b.words, quarter: Number(b.period.slice(-1)), done: b.status === "read" })), firstQuarterOf(year, day), held)
    .forEach((q, i) => { even[q - 1] += inQuarters[i].words; });
  return NextResponse.json({
    decision, overage, quarters: now.quarters.map((q) => ({ ...q, opensOn: closedUntil(q.period, day, planOpensWeeks) })),
    next: { year: year + 1, books: next.year.books },
    even: inQuarters.length ? even : now.quarters.map((q) => q.plannedWords), twice,
  } satisfies Rebalance);
}

/** What GET answers: everything the rebalance sheet's four deltas are worked out from (TASK-067). */
export type Rebalance = {
  decision: PlanDecision;
  overage: { books: OverageBook[]; longestFirst: string[] };
  /** The year's four quarters, as `plan_capacity` holds them, each with the day it opens while it is closed (task 5.34b). */
  quarters: (PeriodCapacity & Opens)[];
  /** The next year's books now: *Move the overage into 2028* adds the overage's to them. */
  next: { year: number; books: number };
  /** Each quarter's words after *Even out the quarters*, Q1 to Q4. */
  even: number[];
  /** A book is in two of the year's quarters, so *Even out* would write nothing (task 5.68). */
  twice: boolean;
};

/** What GET `?period` answers (task 5.27): the quarter sheet's figures. */
export type QuarterRebalance = {
  /** The quarter you're in against its days left; null when the year counts no book, or when the quarter asked is not the one you are in. */
  pace: QuarterPace | null;
  overage: { books: OverageBook[]; longestFirst: string[] };
  /** The next quarter, the books it holds now (*Move the rest* adds the overage's to its end) and the day it opens while it is closed. */
  next: { period: string; books: number } & Opens;
};

/** What DELETE takes back: one POST's undo. */
type Undo = { kind: "accept"; year: number } | { kind: "keep"; period: string } | { kind: "moves"; moves: PlanMove[] } | { kind: "even"; layout: QuarterLayout };

/** A year's overage is a few dozen books at most; past this a list is not one POST answered. */
const MAX_ROWS = 500;

function parseUndo(raw: unknown): Undo | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const u = raw as Record<string, unknown>;
  if (u.kind === "accept") return isYear(u.year) ? { kind: "accept", year: u.year } : undefined;
  if (u.kind === "keep") return isQuarter(u.period) ? { kind: "keep", period: u.period } : undefined;
  if (u.kind === "moves") {
    if (!Array.isArray(u.moves) || u.moves.length > MAX_ROWS) return undefined;
    const moves = u.moves.map((m) => parsePlanMove(m, isEnd));
    return moves.every((m): m is PlanMove => m !== undefined) ? { kind: "moves", moves } : undefined;
  }
  if (u.kind === "even") {
    const layout = u.layout as Record<string, unknown> | null;
    if (!layout || typeof layout !== "object" || !isYear(layout.year)) return undefined;
    if (!Array.isArray(layout.rows) || layout.rows.length > MAX_ROWS) return undefined;
    const rows: QuarterLayout["rows"] = [];
    for (const r of layout.rows) {
      if (!r || typeof r !== "object") return undefined;
      const { bookId, period, ordinal } = r as Record<string, unknown>;
      if (!isText(bookId) || typeof period !== "string" || !/^\d{4}-Q[1-4]$/.test(period)) return undefined;
      if (!Number.isInteger(ordinal) || (ordinal as number) < 1) return undefined;
      rows.push({ bookId, period, ordinal: ordinal as number });
    }
    return { kind: "even", layout: { year: layout.year, rows } };
  }
  return undefined;
}

/** The quarter the Eastern day is in: `2026-Q4`. */
const thisQuarter = () => { const d = today(); return `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`; };
const isQuarter = (v: unknown): v is string => typeof v === "string" && /^\d{4}-Q[1-4]$/.test(v);
const isYear = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1000 && (v as number) <= 9999;
const isEnd = (v: unknown): v is PlanEnd => v === "someday" || (typeof v === "string" && PLAN_PERIOD.test(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await req.json();
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
