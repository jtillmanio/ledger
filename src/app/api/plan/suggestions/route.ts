import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { parsePlanFilters, PLAN_TEXT_MAX } from "@/lib/plan-filters";
import { FOLLOW_REF, planEverything, planNext, planSuggestionViews, readingSettings } from "@/db/queries";

export const runtime = "nodejs";

/**
 * The planning sheet's suggestions (task 2.10b, F-65, D-104, D-108): GET `?target=2027-Q2` or
 * `?target=2027` answers `{ suggestions, recommended, view }` for the Eastern day: `suggestions`,
 * `planSuggestions` in the groups' order (*By reason*); `recommended`, the same call's ranked list of the
 * first five groups, each book once (task 5.38c, D-220); and `view`, your `reading_settings.plan_view`, so
 * the sheet opens on the view you last chose. Read when the sheet opens and never cached (hard rule 2:
 * derived, never stored). 400 for a target that is not a year or a quarter. Placing one is `POST /api/plan`
 * or `POST /api/books`; choosing the view is `PATCH /api/settings` `{ planView }`.
 *
 * `&next=series:<id>,universe:<id>` (task 5.51, D-227 (5)), asked once a *Next in series* or *Next on shelf* book is
 * placed with the follows its row named, answers `{ next }`: `planNext`, the suggestions for the target that are the
 * next book of those follows now, each with its reason line (none when they have nothing more). The server works
 * out the order; the sheet only lists them beneath the placed row. 400 for a follow not named so.
 *
 * `genre`, `tag`, `length`, `own`, `series` (task 5.58, `parsePlanFilters`) and `slot` (5.60, `reread` lists Read
 * books) narrow every list above, `next`
 * too, and add `everything`: `{ books, total }`, `planEverything`, the rest of your To read and Unlisted books that
 * match, the first 20. `&after=<book id>`, the last one shown, answers the next 20 as `{ everything }` alone. 400 for
 * an unknown filter or choice, and for `after` with no filter or beside `next`.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const target = params.get("target");
  // A year from 1900 to 2999: make_date has no year 0, and no plan reaches further.
  if (target === null || !/^(19|2\d)\d\d(-Q[1-4])?$/.test(target)) {
    return NextResponse.json({ error: "target is a year or a quarter, like 2027 or 2027-Q2" }, { status: 400 });
  }
  const parsed = parsePlanFilters(params, ["target", "next", "after"]);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { filters } = parsed;
  const asked = params.get("next");
  const after = params.get("after");
  if (after !== null) {
    if (filters === null || asked !== null || after === "" || after.length > PLAN_TEXT_MAX) {
      return NextResponse.json({ error: "after is the last book shown, with a filter" }, { status: 400 });
    }
    const everything = await planEverything(userId, target, today(), filters, after);
    return NextResponse.json({ everything }, { headers: { "cache-control": "no-store" } });
  }
  if (asked !== null) {
    const follows = asked.split(",");
    if (follows.length > 20 || !follows.every((f) => FOLLOW_REF.test(f))) {
      return NextResponse.json({ error: "next is follows like series:<id>, comma-separated" }, { status: 400 });
    }
    const next = await planNext(userId, target, today(), follows, filters);
    return NextResponse.json({ next }, { headers: { "cache-control": "no-store" } });
  }
  const [{ byReason, recommended }, { planView }, everything] = await Promise.all([
    planSuggestionViews(userId, target, today(), filters), readingSettings(userId),
    filters && planEverything(userId, target, today(), filters),
  ]);
  return NextResponse.json(
    { suggestions: byReason, recommended, view: planView, ...(everything && { everything }) },
    { headers: { "cache-control": "no-store" } },
  );
}
