import { NextResponse } from "next/server";
import { isRankExit } from "@/db/book-read-writes";
import { saveBookStatus, undoBookStatus, type BookStatusChange, type NoteChange } from "@/db/book-status-writes";
import { isAutoKind, isDecked } from "@/db/follow-writes";
import { BOOK_STATUSES, IN_PROGRESS, RefusedStatus, SETTABLE_STATUSES, isStamp } from "@/db/write-base";
import { finishOffer } from "@/db/queries";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isRowId } from "@/lib/row-id";
import { isDay, isFinish, resolveFinish, resolveStart } from "@/lib/finish-date";
import { isPlanPeriod } from "@/lib/quarter";

export const runtime = "nodejs";

/** What a POST may set. `parked` (task 5.15) is set only on a book To read, Reading or Listening, and `unlisted`
 * (the parked review's *Unlisted*, D-86, D-105) only on a Parked one: `saveBookStatus` refuses the rest. */
const ALLOWED: readonly string[] = [...SETTABLE_STATUSES, "unlisted"];
const STORED: readonly string[] = BOOK_STATUSES;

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

  if (typeof bookId !== "string" || !ALLOWED.includes(status)) {
    return bad(`status must be one of ${ALLOWED.join(", ")}`);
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
  if (!validChange(change)) return bad("change is a status write's answer");
  if (note !== undefined && !validNote(note, change.bookId)) return bad("note is the same book's note write's answer");
  if (!(await undoBookStatus(userId, change, note))) {
    return NextResponse.json({ error: "The book has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

const asFinish = (o: Record<string, unknown>) => ({ on: o.finishedOn, precision: o.precision });
const asStart = (o: Record<string, unknown>) => ({ on: o.startedOn, precision: o.startPrecision });

const isText = (n: unknown) => n === null || typeof n === "string";

/** A note write's answer (`/api/progress/book/note`) for this book: the note before and the note written. */
function validNote(n: unknown, bookId: string): n is NoteChange {
  if (typeof n !== "object" || n === null) return false;
  const { bookId: of, prior, note } = n as Record<string, unknown>;
  return of === bookId && isText(prior) && isText(note);
}

/** A follow a finish set (task 2.2h): its kind is one a finish follows, its prior no row or `tracking`. */
function validFollow(f: unknown): boolean {
  if (typeof f !== "object" || f === null) return false;
  const { kind, id, prior } = f as Record<string, unknown>;
  return typeof kind === "string" && isAutoKind(kind) && typeof id === "string" && id !== ""
    && (prior === null || prior === "tracking");
}

/** A plan row a park took the book out of (task 5.15), or a finished reread's (task 5.26): a plan period and its
 * place, a positive ordinal or none, and whether it was a planned reread (missing before 5.26: it wasn't). */
function validPlanRow(p: unknown): boolean {
  if (typeof p !== "object" || p === null) return false;
  const { period, ordinal, reread, addedAt } = p as Record<string, unknown>;
  // `addedAt`: the row's date added (task 5.38c), which the undo puts back; missing for a row that had none.
  return isPlanPeriod(period) && (ordinal === null || isRowId(ordinal))
    && (reread === undefined || typeof reread === "boolean") && (addedAt === undefined || isStamp(addedAt));
}

function validChange(c: unknown): c is BookStatusChange {
  if (typeof c !== "object" || c === null) return false;
  const {
    bookId, status, prior, appended, edited, backfilled, unranked, follows, unqueued, unplanned, decked,
  } = c as Record<string, unknown>;
  // The book a finish from Reading or Listening put On deck (task 5.36): another book than the one finished, and only
  // on a change that appended a read from a read in progress. Missing from a change answered before 5.36.
  if (decked !== undefined && decked !== null) {
    if (!isDecked(decked) || decked.bookId === bookId || status !== "read" || appended === null) return false;
    if (!(IN_PROGRESS as readonly string[]).includes((prior as Record<string, unknown> | null)?.status as string)) return false;
  }
  // The plan rows a park took the book out of (task 5.15); missing from a change answered before 5.15. A read
  // appended takes out the book's planned reread (task 5.26): one row, a reread's. *Read again* takes out a
  // reread On deck (task 5.39): one row, a reread's at `on_deck`, from a Read book. To read or DNF from Read takes
  // the reread out of any period (task 5.32).
  if (unplanned !== undefined && !(Array.isArray(unplanned) && unplanned.every(validPlanRow))) return false;
  if (Array.isArray(unplanned) && unplanned.length > 0 && status !== "parked") {
    const row = unplanned[0] as Record<string, unknown>;
    const one = unplanned.length === 1 && row.reread === true;
    const finished = one && status === "read" && appended !== null;
    const offRead = one && appended === null && (prior as Record<string, unknown> | null)?.status === "read";
    const again = offRead && (IN_PROGRESS as readonly string[]).includes(status as string) && row.period === "on_deck";
    const calledOff = offRead && (status === "to_read" || status === "dnf");
    if (!finished && !again && !calledOff) return false;
  }
  // The listen-queue position the write took the book off (task 5.14); missing from a change answered before 5.14.
  if (unqueued !== undefined && unqueued !== null && !isRowId(unqueued)) return false;
  // Missing from a change answered before 2.2h, which followed nothing.
  if (follows !== undefined && !(Array.isArray(follows) && follows.every(validFollow))) return false;
  if (Array.isArray(follows) && follows.length > 0 && appended === null) return false;
  if (typeof bookId !== "string" || !ALLOWED.includes(status as string)) return false;
  if (appended !== null && !isRowId(appended)) return false;
  if (backfilled !== null && !(isRowId(backfilled) && appended === null && edited === null)) return false;
  if (prior !== null) {
    if (typeof prior !== "object") return false;
    const p = prior as Record<string, unknown>;
    if (!STORED.includes(p.status as string) || !isFinish(asFinish(p)) || !isFinish(asStart(p))) return false;
    // The day it was parked (task 5.15): there exactly when the prior status is Parked.
    if (p.status === "parked" ? !isDay(p.parkedOn) : !(p.parkedOn === undefined || p.parkedOn === null)) return false;
    // Where the book was (task 1.9b): a whole percent from 0 to 100, or none; missing from a change answered before 1.9b.
    const at = p.positionPercent;
    if (!(at === undefined || at === null || (Number.isInteger(at) && (at as number) >= 0 && (at as number) <= 100))) return false;
  }
  // The one write that sets `unlisted` comes from Parked (task 5.15): any other change claiming it is forged.
  if (status === "unlisted" && (prior === null || (prior as Record<string, unknown>).status !== "parked")) return false;
  if (edited !== null) {
    if (typeof edited !== "object" || appended !== null) return false;
    const e = edited as Record<string, unknown>;
    if (!isRowId(e.id) || !isFinish(asFinish(e)) || !isFinish(asStart(e))) return false;
  }
  // The old year's ranks a re-date out of it changed (task 3.4c): only a write that re-dated a read; missing before 3.4c.
  if (unranked !== undefined && unranked !== null) {
    if (edited === null || !isRankExit(unranked, (edited as Record<string, unknown>).id as number)) return false;
  }
  return true;
}

