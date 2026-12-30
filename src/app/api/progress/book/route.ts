import { NextResponse } from "next/server";
import {
  WRITABLE_STATUSES, isBookStatusChange, isNoteChangeOf, saveBookStatus, undoBookStatus,
} from "@/db/book-status-writes";
import { IN_PROGRESS, RefusedStatus } from "@/db/write-base";
import { finishOffer } from "@/db/follow-queries";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isRowId } from "@/lib/row-id";
import { resolveFinish, resolveStart } from "@/lib/finish-date";

export const runtime = "nodejs";

/**
 * Set a book's status (task 1.5): `{ bookId, status, finish?, start?, rating?, copyId? }`.
 * `read` needs `finish`, the finish-date control's choice (Today · Pick a date ·
 * Year only · No date); a day after today is refused. Only the fields sent are
 * written: a bare status change keeps the rating and the finish (R0-C1).
 *
 * `start` (task 1.17) is the same control's choice for when the read began, sent
 * only with `reading`, `listening` or `read`; without it, entering Reading or
 * Listening stamps today. `listening` (task 1.23, D-85) is Reading by ear, and
 * a finish from it is a listen: the read it appends is `audio`. On a
 * book already read, `read` with a `start` and no `finish` edits the latest
 * read's start alone. A start after today, or after the finish, is refused with
 * a 400 and nothing is written.
 *
 * `copyId` (task 5.53, D-249) says which of your audiobook copies a finish from
 * Listening was, null or left out for *Not sure*. Anything but an audiobook copy
 * you own of this book, or a write that logs no listen, is a 400.
 *
 * Answers `{ change, finish, start, format }`: what the write changed, which the
 * undo sends back to DELETE; for `read` the finish it stored; the start the read
 * now holds; and how the read it appended was read, `text` or `audio` (null
 * when it appended none).
 *
 * A finish (the write appended a read: entering `read`, a listen's included)
 * also answers `offer`, what the toast's *Keep going?* offers to follow (task
 * 2.2c, `finishOffer`); any other write answers `offer: null`. It is read after
 * the finish is saved, so it never holds the finish up. A finish from Reading or
 * Listening has already followed the narrowest of the book's subseries, series
 * and universe with a book left (task 2.2h, D-117; task 5.41, D-224):
 * `change.follows` says which, and `offer.now` names it for the toast's *Now
 * reading*. The undo puts it back with the finish.
 *
 * A finish from Reading or Listening also puts the next book of the series it
 * follows On deck, when nobody has placed it (task 5.36, D-218): `change.decked`
 * holds it for the undo, and `onDeck` names it, `{ id, title }`, for the toast's
 * chip (TASK-216); null when the write placed none. The chip's take-back is
 * `/api/plan/decked`.
 *
 * It also answers `note`, the book's note, which a status write leaves alone:
 * a DNF's closing card opens on it (task 5.5).
 *
 * `parked` (task 5.15, D-105) puts a book To read, Reading or Listening away:
 * out of every plan row and off the listen queue, which `change.unplanned` and
 * `change.unqueued` hold for the undo. Any other book is refused with a 400.
 * A read appended finishes the book's planned reread (task 5.26): `change.unplanned`
 * holds its plan row, which the undo puts back. So does a Read book set to To read or
 * DNF (task 5.32), which calls its planned reread off.
 * `unlisted` (task 5.15) lets a Parked book go: from Parked only, any other book is
 * a 400; its undo puts back `parked` and the day.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, status, finish: choice, start: startChoice, rating, copyId } = await jsonBody(req);

  if (typeof bookId !== "string" || !WRITABLE_STATUSES.includes(status)) {
    return bad(`status must be one of ${WRITABLE_STATUSES.join(", ")}`);
  }
  if (rating !== undefined && rating !== null && typeof rating !== "number") return bad("rating is a number");
  if (copyId !== undefined && copyId !== null && !isRowId(copyId)) return bad("copyId is a copy's id, or null");
  let finish;
  // *Started* on a Read book may leave the finish as stored (saveBookStatus checks it is Read).
  if (status === "read" && !(choice === undefined && startChoice !== undefined)) {
    const resolved = resolveFinish(choice);
    if (!resolved.ok) return bad(resolved.error);
    finish = resolved.finish;
  }
  let start;
  if (startChoice !== undefined) {
    if (!IN_PROGRESS.includes(status) && status !== "read") return bad("start goes with reading, listening or read");
    const resolved = resolveStart(startChoice);
    if (!resolved.ok) return bad(resolved.error);
    start = resolved.start;
  }

  let saved;
  try {
    saved = await saveBookStatus(userId, { bookId, status, finish, start, rating, copyId });
  } catch (e) {
    if (e instanceof RefusedStatus) return bad(e.message);
    throw e;
  }
  if (!saved) return NextResponse.json({ error: "no such book" }, { status: 404 });
  const { start: stored, note, onDeck = null, ...change } = saved;
  // The finish is saved: an offer that can't be read is no offer, never a failed finish.
  const offer = change.appended !== null ? await finishOffer(userId, bookId, change.follows).catch(() => null) : null;
  return NextResponse.json({
    ok: true, change, finish: finish ?? null, start: stored, format: change.format ?? null, offer, onDeck, note,
  });
}

/** A status change's undo: `{ change }` as the POST answered it. 409 when the
 * book's reading log has moved on since, and nothing is changed. A *Finished*
 * correction that took a ranked read out of its year (`change.unranked`, task
 * 3.4c) puts that year's ranks back, and is a 409 once they have moved since. With `note`, a
 * note write's answer for the same book (the DNF's reason, task 5.5), the note
 * before comes back in the same transaction, and a note changed since is a 409 too. */
export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { change, note } = await jsonBody(req);
  if (!isBookStatusChange(change)) return bad("change is a status write's answer");
  if (note !== undefined && !isNoteChangeOf(note, change.bookId)) return bad("note is the same book's note write's answer");
  if (!(await undoBookStatus(userId, change, note))) {
    return NextResponse.json({ error: "The book has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

