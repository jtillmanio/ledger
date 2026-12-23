import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { periodCapacity } from "@/lib/settings";
import { quarterClose, quarterLookBack, readingSettings, type QuarterLookBack } from "@/db/queries";

export const runtime = "nodejs";

/** A quarter from 1900 to 2999, as the planning sheet's other reads take. */
const QUARTER = /^(19|2\d)\d\d-Q[1-4]$/;

/** What the card draws: how the quarter before went, and what choosing its pace would do to the one being planned. */
export type LookBackAnswer = QuarterLookBack & {
  /** The books *Left from Q4* still asks about, by title; none while that quarter is running. */
  decide: string[];
  /** The words the planned quarter's days hold at your setting and at the pace offered; null with no pace. */
  holds: { now: number; offer: number } | null;
};

/**
 * Look back before you plan (task 5.62, TASK-303, D-253, D-256): GET `?period=2027-Q1`, the quarter being planned,
 * answers `quarterLookBack` for the Eastern day with `decide` and `holds`. Writes nothing and is never cached (hard rule
 * 2). Choosing the pace is `PATCH /api/settings` `{ minutesPerDay }`. 400 for anything but a quarter.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const period = new URL(req.url).searchParams.get("period");
  if (period === null || !QUARTER.test(period)) {
    return NextResponse.json({ error: "period is a quarter, like 2027-Q1" }, { status: 400 });
  }
  const day = today();
  const [back, close, settings] = await Promise.all([
    quarterLookBack(userId, period, day), quarterClose(userId, day), readingSettings(userId),
  ]);
  const holds = (minutesPerDay: number) =>
    periodCapacity({ ...settings, minutesPerDay }, Number(period.slice(0, 4)), Number(period.slice(-1)), day);
  const answer: LookBackAnswer = {
    ...back,
    decide: close.quarter === back.quarter ? close.decide.map((b) => b.title) : [],
    holds: back.pace && { now: holds(back.pace.setting), offer: holds(back.pace.offer) },
  };
  return NextResponse.json(answer, { headers: { "cache-control": "no-store" } });
}
