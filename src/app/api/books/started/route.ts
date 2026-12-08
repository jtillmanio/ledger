import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { startedSeries } from "@/db/queries";
import {
  deckStartedSeries, isStartedReview, skipStartedSeries, STARTED_DECISIONS, undoStartedSeries,
  type StartedDecision, type StartedReview,
} from "@/db/writes";

export const runtime = "nodejs";

/**
 * The series you were partway through, reviewed once (task 5.37, D-218, F-68); TASK-218 draws the review.
 *
 * - GET: `{ series, count }`, every series `started_series` lists today (Eastern, D-67), grouped *This year*, *Last
 *   year*, *Earlier*, *No date* (`group`), each the latest finish first (`startedSeries`).
 * - POST `{ seriesId, bookId, decision }`, `bookId` the next book the list showed and `decision` `on_deck` or `skip`.
 *   *On deck* puts that book at the end of On deck (an Unlisted or status-less book becomes To read) and follows the
 *   series `reading`; *Skip* writes no plan, status or follow row. Either records the series as reviewed, so it leaves
 *   the list. Answers `{ ok, undo }`, what DELETE sends back. 409, writing nothing, when the series isn't listed with
 *   that next book any more (placed, started, read, another book first, followed `off`) or was reviewed already.
 * - DELETE `{ undo }`, as POST answered it: the decision's Undo, the series back on the list and exactly what the
 *   decision changed put back. 409, writing nothing, once it has moved on since.
 *
 * 400 for a body that isn't one.
 */
export async function GET() {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const series = await startedSeries(userId, today());
  return NextResponse.json({ series, count: series.length });
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await json(req);
  const { seriesId, bookId, decision } = (body ?? {}) as Record<string, unknown>;
  if (!isId(seriesId) || !isId(bookId) || !STARTED_DECISIONS.includes(decision as StartedDecision)) {
    return NextResponse.json({ error: "Send { seriesId, bookId, decision }, decision on_deck or skip" }, { status: 400 });
  }
  const write = decision === "on_deck" ? deckStartedSeries : skipStartedSeries;
  const undo = await write(userId, seriesId, bookId, today());
  return undo
    ? NextResponse.json({ ok: true, undo })
    : NextResponse.json({ error: "Couldn't save that. The series has changed since the list was read." }, { status: 409 });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await json(req);
  const undo = (body as { undo?: unknown } | null)?.undo;
  if (!isStartedReview(undo)) {
    return NextResponse.json({ error: "undo is the decision as POST answered it" }, { status: 400 });
  }
  return (await undoStartedSeries(userId, clean(undo)))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
}

const isId = (u: unknown): u is string => typeof u === "string" && u.length > 0 && u.length <= 200;

async function json(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Only the fields the undo reads, whatever else the body carried. */
function clean(u: StartedReview): StartedReview {
  if (u.decision === "skip") return { seriesId: u.seriesId, decision: "skip" };
  const { bookId, ordinal, prior } = u.decked;
  return { seriesId: u.seriesId, decision: "on_deck", decked: { bookId, ordinal, prior }, follow: u.follow };
}
