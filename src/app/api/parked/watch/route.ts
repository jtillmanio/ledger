import { NextResponse } from "next/server";
import { RefusedWatch, isRemoveChange, removeParkedTitle, undoRemoveParkedTitle } from "@/db/watch-writes";
import { apiUserId, unauthorized } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * The parked review's *Off the watchlist* (task 8.8, TASK-200, D-182; frame F4): a tap, never a page render.
 *
 * - POST `{ titleId }`: a parked film or show is removed (a soft delete; its status row, ratings and watches
 *   kept). Answers `{ ok, change }`; 400 for a title that isn't parked, 404 for one missing or removed.
 * - DELETE `{ change }`: the undo. The title is live again, still parked; 409, changing nothing, once it has
 *   changed since (an add brought it back, or it is no longer parked).
 *
 * *Keep parked* writes nothing, and *To watch* is a status write (`POST /api/watch/status`).
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const titleId = typeof body === "object" && body !== null ? (body as Record<string, unknown>).titleId : undefined;
  if (typeof titleId !== "string" || titleId === "") return bad("titleId names a title");
  let change;
  try {
    change = await removeParkedTitle(titleId);
  } catch (e) {
    if (e instanceof RefusedWatch) return bad(e.message);
    throw e;
  }
  if (!change) return NextResponse.json({ error: "no such title" }, { status: 404 });
  return NextResponse.json({ ok: true, change });
}

export async function DELETE(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!isRemoveChange(change)) return bad("change is an Off the watchlist answer");
  if (!(await undoRemoveParkedTitle(change))) {
    return NextResponse.json({ error: "This title has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
