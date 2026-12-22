import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { restYear, splitProblem } from "@/lib/finish-series";
import { closedUntil } from "@/lib/plan-open";
import { readingSettings, seriesFinish, seriesToFinish } from "@/db/queries";
import { ClosedQuarter, placeMany, PlacedSince } from "@/db/writes";

export const runtime = "nodejs";

/** A quarter from 1900 to 2999: make_date has no year 0, and no plan reaches further. */
const QUARTER = /^(19|2\d)\d\d-Q[1-4]$/;
/** The most books one request plans, as the draft's undo takes them (`DELETE /api/plan/draft`). */
const MAX_BOOKS = 200;

/**
 * Finish a series (task 5.63, TASK-304, F-65, D-253).
 *
 * - GET `?series=<id>&period=2027-Q1` answers `seriesFinish`: the books left, their words, how many quarters they take,
 *   and the split offered, `{ quarter, year }`. Writes nothing, nor is cached (hard rule 2).
 * - POST `{ series, period, quarter: [ids], year: [ids] }` plans the split sent, which may not be the one offered:
 *   `quarter` at the period's end, `year` in the bare year (`restYear`), in one transaction (`placeMany`). Together they
 *   are every book left to plan. Answers `{ ok, undo }`; `DELETE /api/plan/draft` takes it back, as any batch. 400 when
 *   the books aren't in series order; 409 `{ error, reason: 'changed', books }` when any isn't as it was offered. Both
 *   write nothing.
 *
 * No such series is a 404. A quarter not open yet (5.34) is a 409 `{ error, reason: 'closed', period, opensOn }` to both.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const [series, period] = [params.get("series"), params.get("period")];
  if (!series) return bad("series is a series id");
  if (period === null || !QUARTER.test(period)) return bad("period is a quarter, like 2027-Q1");
  const day = today();
  const opensOn = closedUntil(period, day, (await readingSettings(userId)).planOpensWeeks);
  if (opensOn !== null) return NextResponse.json(new ClosedQuarter(period, opensOn).answer(), { status: 409 });
  const answer = await seriesFinish(userId, series, period, day);
  return answer ? NextResponse.json(answer, { headers: { "cache-control": "no-store" } }) : missing();
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { series, period, quarter, year } = await body(req);
  if (typeof series !== "string" || !series) return bad("series is a series id");
  if (typeof period !== "string" || !QUARTER.test(period)) return bad("period is a quarter, like 2027-Q1");
  if (!isIds(quarter) || !isIds(year) || !isIds([...quarter, ...year]) || quarter.length + year.length === 0) {
    return bad(`quarter and year are lists of book ids, each once, 1 to ${MAX_BOOKS} between them`);
  }
  const day = today();
  const [now, settings] = await Promise.all([seriesToFinish(userId, series, day), readingSettings(userId)]);
  if (!now) return missing();
  // Asked here too: with every book in the bare year, `placeMany` never sees the quarter.
  const opensOn = closedUntil(period, day, settings.planOpensWeeks);
  if (opensOn !== null) return NextResponse.json(new ClosedQuarter(period, opensOn).answer(), { status: 409 });
  const problem = splitProblem(now.books, { quarter, year });
  if (problem && "order" in problem) return bad("The books aren't in series order.");
  try {
    if (problem) throw new PlacedSince(problem.changed);
    const rest = restYear(period);
    return NextResponse.json({
      ok: true,
      undo: await placeMany(userId, [
        ...quarter.map((bookId) => ({ bookId, period })), ...year.map((bookId) => ({ bookId, period: rest })),
      ], { unpark: false }),
    });
  } catch (e) {
    if (e instanceof ClosedQuarter || e instanceof PlacedSince) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
}

/** A list of book ids, none twice. */
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_BOOKS && new Set(v).size === v.length
  && v.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200);

const missing = () => NextResponse.json({ error: "No such series." }, { status: 404 });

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
