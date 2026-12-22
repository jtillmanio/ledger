import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { NO_PLAN_FILTERS, parsePlanFilters, PLAN_TEXT_MAX } from "@/lib/plan-filters";
import { planFilterChoices } from "@/db/queries";

export const runtime = "nodejs";

/**
 * The planning sheet's filter choices (task 5.58, F-65, D-253): GET `?target=2027-Q2` with any of `genre`, `tag`,
 * `length`, `own`, `series` and `slot` (5.60) answers `planFilterChoices`: each choice of each filter with the books the sheet
 * would list, given the other filters as they are. `&tags=hei` looks for tags holding the text, in place of the 30
 * with the most books. Read when the panel opens and when a filter changes, and never cached (hard rule 2: derived,
 * never stored). 400 for a target that is not a year or a quarter, an unknown filter or choice, or a blank tag search.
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
  const parsed = parsePlanFilters(params, ["target", "tags"]);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const tags = params.get("tags")?.trim();
  if (tags !== undefined && (tags === "" || tags.length > PLAN_TEXT_MAX)) {
    return NextResponse.json({ error: `tags is 1 to ${PLAN_TEXT_MAX} characters` }, { status: 400 });
  }
  const choices = await planFilterChoices(userId, target, today(), parsed.filters ?? NO_PLAN_FILTERS, tags);
  return NextResponse.json(choices, { headers: { "cache-control": "no-store" } });
}
