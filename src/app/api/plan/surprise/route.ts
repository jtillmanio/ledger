import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { parsePlanFilters } from "@/lib/plan-filters";
import { closedUntil } from "@/lib/plan-open";
import { quarterSurprise, readingSettings } from "@/db/queries";
import { ClosedQuarter } from "@/db/writes";

export const runtime = "nodejs";

/** A quarter from 1900 to 2999, as the draft's route takes. */
const QUARTER = /^(19|2\d)\d\d-Q[1-4]$/;
/** The most books one sitting names as shown; the sheet sends the latest. */
const MAX_SHOWN = 200;

/**
 * Surprise me (task 5.64, TASK-306, F-65, D-253).
 *
 * - GET `?period=2027-Q1&seed=7` answers one book that fits the quarter's room (`quarterSurprise`): `{ room, book,
 *   startedOver, fitting }`, the book with its cover and up to three reasons (`why`). `seed` is a whole number, 1 when
 *   missing: the same one over the same books draws the same book. `shown=<book id>`, once a book in the order they were
 *   drawn, are the ones not to draw until every fitting book has been; then `startedOver` is true. 5.58's filters narrow
 *   it as they do the suggestions.
 *   With nothing that fits, `book` is null and it says why: how many are too `long`, of `unknown` length or `waits` for
 *   an earlier book, and which filters to `loosen` (`clear`: only taking off all of them helps).
 *
 * It writes nothing and is never cached (hard rule 2). Placing the book is POST /api/plan/draft with that one book.
 * A quarter not open yet (5.34) is a 409 `{ error, reason: 'closed', period, opensOn }`.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const parsed = parsePlanFilters(params, ["period", "seed", "shown"]);
  if ("error" in parsed) return bad(parsed.error);
  const once = ["period", "seed"].find((name) => params.getAll(name).length > 1);
  if (once) return bad(`${once} is given once`);
  const period = params.get("period");
  if (period === null || !QUARTER.test(period)) return bad("period is a quarter, like 2027-Q1");
  const seed = params.get("seed") ?? "1";
  if (!/^\d{1,9}$/.test(seed)) return bad("seed is a whole number");
  const shown = params.getAll("shown");
  if (shown.length > MAX_SHOWN || new Set(shown).size !== shown.length || !shown.every((id) => id.length > 0 && id.length <= 200)) {
    return bad(`shown is book ids, each once, at most ${MAX_SHOWN}`);
  }

  const day = today();
  const opensOn = closedUntil(period, day, (await readingSettings(userId)).planOpensWeeks);
  if (opensOn !== null) return NextResponse.json(new ClosedQuarter(period, opensOn).answer(), { status: 409 });
  return NextResponse.json(await quarterSurprise(userId, period, day, { seed: Number(seed), shown, filters: parsed.filters }),
    { headers: { "cache-control": "no-store" } });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
