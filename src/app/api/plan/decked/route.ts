import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isDecked, takeBackDecked, undoTakeBack, type Decked } from "@/db/writes";

export const runtime = "nodejs";

/**
 * The book a finish put On deck (task 5.36, D-218), taken back: the finish toast's *On deck* chip (TASK-216).
 *
 * - POST `{ decked }`, the finish's `change.decked` as `/api/progress/book` answered it: the book comes off On
 *   deck, On deck closing up, and gets back the status it had (To read at Someday, Unlisted, or no status row).
 *   Every follow the finish set stays. Answers `{ ok, decked }`, what the undo sends back: the place it was
 *   taken from and the status it left. 409 when the book has moved since (started, parked, off On deck or
 *   planned somewhere too), and nothing is written.
 * - DELETE `{ decked }`, as POST answered it: the take-back's Undo, the book To read again, back On deck at
 *   that place. 409 when it has moved since (another status, or planned again), and nothing is written.
 *
 * 400 for a body that isn't one.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const decked = await parse(req);
  if (!decked) return bad();
  const taken = await takeBackDecked(userId, decked);
  return taken
    ? NextResponse.json({ ok: true, decked: taken })
    : NextResponse.json({ error: "Couldn't take it back. Something has changed since." }, { status: 409 });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const decked = await parse(req);
  if (!decked) return bad();
  return (await undoTakeBack(userId, decked))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
}

async function parse(req: Request): Promise<Decked | null> {
  try {
    const { decked } = await req.json();
    // The row's date added rides with a take-back's answer (task 5.38c), so its undo puts it back.
    return isDecked(decked)
      ? { bookId: decked.bookId, ordinal: decked.ordinal, prior: decked.prior, ...(decked.addedAt !== undefined && { addedAt: decked.addedAt }) }
      : null;
  } catch {
    return null;
  }
}

function bad() {
  return NextResponse.json({ error: "decked is { bookId, ordinal, prior }, as the finish answered it" }, { status: 400 });
}
