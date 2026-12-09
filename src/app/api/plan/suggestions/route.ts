import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { planSuggestionViews, readingSettings } from "@/db/queries";

export const runtime = "nodejs";

/**
 * The planning sheet's suggestions (task 2.10b, F-65, D-104, D-108): GET `?target=2027-Q2` or
 * `?target=2027` answers `{ suggestions, recommended, view }` for the Eastern day: `suggestions`,
 * `planSuggestions` in the groups' order (*By reason*); `recommended`, the same call's ranked list of the
 * first five groups, each book once (task 5.38c, D-220); and `view`, your `reading_settings.plan_view`, so
 * the sheet opens on the view you last chose. Read when the sheet opens and never cached (hard rule 2:
 * derived, never stored). 400 for a target that is not a year or a quarter. Placing one is `POST /api/plan`
 * or `POST /api/books`; choosing the view is `PATCH /api/settings` `{ planView }`.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const target = new URL(req.url).searchParams.get("target");
  // A year from 1900 to 2999: make_date has no year 0, and no plan reaches further.
  if (target === null || !/^(19|2\d)\d\d(-Q[1-4])?$/.test(target)) {
    return NextResponse.json({ error: "target is a year or a quarter, like 2027 or 2027-Q2" }, { status: 400 });
  }
  const [{ byReason, recommended }, { planView }] = await Promise.all([
    planSuggestionViews(userId, target, today()), readingSettings(userId),
  ]);
  return NextResponse.json(
    { suggestions: byReason, recommended, view: planView }, { headers: { "cache-control": "no-store" } },
  );
}
