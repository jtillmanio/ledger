import { NextResponse } from "next/server";
import { isPosition, isPositionChange, setBookPosition, undoBookPosition } from "@/db/book-status-writes";
import { RefusedStatus } from "@/db/write-base";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * Where you are in a book (task 1.9b, TASK-167): `{ bookId, percent }`, a whole
 * percent from 0 to 100, or `null` to clear it. Stored on `book_status`, and
 * only for a book Reading or Listening: any other is refused with a 400 and
 * nothing is written; a missing book is a 404. In flight shows the words left,
 * derived in `book_position`. Answers `{ change }`, which `DELETE` sends back to
 * put the position before back.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, percent } = await jsonBody(req);
  if (typeof bookId !== "string" || bookId === "") return bad("bookId is required");
  if (!isPosition(percent)) return bad("percent is a whole number from 0 to 100, or null");
  let change;
  try {
    change = await setBookPosition(userId, bookId, percent);
  } catch (e) {
    if (e instanceof RefusedStatus) return bad(e.message);
    throw e;
  }
  if (!change) return NextResponse.json({ error: "no such book" }, { status: 404 });
  return NextResponse.json({ ok: true, change });
}

/** A position write's undo: `{ change }` as the POST answered it. 409 when the position has changed since. */
export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { change } = await jsonBody(req);
  if (!isPositionChange(change)) return bad("change is a position write's answer");
  if (!(await undoBookPosition(userId, change))) {
    return NextResponse.json({ error: "The position has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
