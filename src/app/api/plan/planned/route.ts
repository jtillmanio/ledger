import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { ClosedQuarter, markQuarterPlanned, undoQuarterPlanned } from "@/db/writes";

export const runtime = "nodejs";

/**
 * *Done planning* (task 5.34, TASK-210, D-210): records a quarter's plan as made, so *Plan the next
 * quarter* is no longer due for it (`planReminder`). TASK-212's plan sheet draws the button.
 *
 * - POST `{ period }`: a quarter (`2027-Q1`) that is open (the quarter you're in, or the next from N weeks
 *   before it starts). Answers `{ ok, period, recorded }`; `recorded` is false when it was already
 *   recorded, and nothing changes. A bare year, On deck or anything not a quarter answers 400, and so
 *   does a quarter not open yet, with `{ error, reason: 'closed', period, opensOn }`: *Q2 2027 opens 18 Mar.*
 * - DELETE `{ period }`: its Undo; the row goes and the reminder is due again. 409 when there was none.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const period = await quarter(req);
  if (!period) return bad();
  try {
    return NextResponse.json({ ok: true, period, recorded: await markQuarterPlanned(userId, period) });
  } catch (e) {
    if (e instanceof ClosedQuarter) return NextResponse.json(e.answer(), { status: 400 });
    throw e;
  }
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const period = await quarter(req);
  if (!period) return bad();
  if (!(await undoQuarterPlanned(period))) {
    return NextResponse.json({ error: `${period} isn't recorded as planned` }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

const QUARTER = /^\d{4}-Q[1-4]$/;

/** The body's `period` when it is a quarter, else null. */
async function quarter(req: Request): Promise<string | null> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return null;
  }
  const period = (body as { period?: unknown } | null)?.period;
  return typeof period === "string" && QUARTER.test(period) ? period : null;
}

function bad() {
  return NextResponse.json({ error: "period is a quarter, like 2027-Q1" }, { status: 400 });
}
