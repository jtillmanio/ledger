import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { parseRecipe } from "@/lib/plan-recipe";
import { planRecipe, recipeFill, recipeGenreNames } from "@/db/queries";
import { RecipeChanged, saveRecipe, UnknownGenre } from "@/db/writes";

export const runtime = "nodejs";

/** A quarter from 1900 to 2999: make_date has no year 0, and no plan reaches further. */
const QUARTER = /^(19|2\d)\d\d-Q[1-4]$/;

/**
 * The quarter recipe (task 5.60, TASK-298, F-65, D-253): the mix you want in a quarter, one recipe for every quarter.
 *
 * - GET `?period=2027-Q1` answers `{ slots, fill, names }`: the recipe's slots in order, `recipeFill`'s slots for that
 *   quarter, each with the planned books filling it and how many places are open, and each genre slot's name by its
 *   path (task 5.60, TASK-299). All empty with no recipe. Derived
 *   on every read, never cached (hard rule 2). 400 for a period that isn't a quarter.
 * - PUT `{ slots, expect? }` replaces the whole recipe (`saveRecipe`); `[]` removes it. Answers `{ ok, before, after }`:
 *   the Undo is a PUT of `before` with `expect: after`. 400, changing nothing, for a slot `parseRecipe` refuses (a count
 *   of 0, an unknown kind, more than 12 books, …) or a genre that isn't one of Calibre's; 409, changing nothing, when
 *   `expect` is given and the recipe is no longer it.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const period = new URL(req.url).searchParams.get("period");
  if (period === null || !QUARTER.test(period)) {
    return NextResponse.json({ error: "period is a quarter, like 2027-Q1" }, { status: 400 });
  }
  const [slots, fill] = await Promise.all([planRecipe(), recipeFill(userId, period)]);
  const names = await recipeGenreNames(slots);
  return NextResponse.json({ slots, fill, names }, { headers: { "cache-control": "no-store" } });
}

export async function PUT(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return bad("the body is JSON: { slots, expect? }");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return bad("the body is { slots, expect? }");
  const { slots, expect, ...rest } = body as Record<string, unknown>;
  const extra = Object.keys(rest)[0];
  if (extra !== undefined) return bad(`${extra} is not part of a recipe write`);
  const parsed = parseRecipe(slots);
  if ("error" in parsed) return bad(parsed.error);
  let expected;
  if (expect !== undefined) {
    const was = parseRecipe(expect);
    if ("error" in was) return bad(`expect: ${was.error}`);
    expected = was.slots;
  }
  try {
    const { before, after } = await saveRecipe(parsed.slots, expected);
    return NextResponse.json({ ok: true, before, after });
  } catch (e) {
    if (e instanceof UnknownGenre) return bad(e.message);
    if (e instanceof RecipeChanged) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
