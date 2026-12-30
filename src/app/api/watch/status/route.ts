import { NextResponse } from "next/server";
import {
  RefusedWatch, isWatchChange, saveWatchStatus, undoWatchStatus, watchTarget, type WatchInput,
} from "@/db/watch-writes";
import { bad, jsonBody, jsonValue } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isDay, isFuture } from "@/lib/finish-date";
import { isRating } from "@/lib/rating";

export const runtime = "nodejs";

/**
 * Set a film's, a show's or a season's status (task 8.3, TASK-186):
 * `{ titleId | seasonId, status?, watchedOn?, rewatch?, rating?, notes? }`. Only the fields sent are written.
 *
 * - A film takes `to_watch | watching | watched | dropped`, a season `to_watch | watching | watched`, and
 *   a show's own row only `dropped`, or `null` to clear it: its other states are derived from its seasons
 *   (`show_progress`, 2.20), so `watching` or `watched` on a show is a 400.
 * - `watched` appends a `watch_events` row: the log. On something already watched, `rewatch: true` (*Watched
 *   again*) appends one whose `rewatch_of` is the previous watch, and the status row stays as it is; without it
 *   nothing is logged, so a mark sent twice is one watch (`change.appended` is null). `watchedOn` goes only with
 *   `watched`: a day (Eastern, D-67) not after today, `null` when unknown, today when left out.
 * - `rating` is 0.5 to 5 in half steps, `null` clears it; `notes` is text or `null`.
 *
 * Answers `{ ok, change }`, which the undo sends back to DELETE. 400 for a malformed or refused write,
 * 404 for a missing or soft-deleted title or season; neither writes anything.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await jsonValue(req);
  if (typeof body !== "object" || body === null) return bad("the body is a JSON object");
  const { titleId, seasonId, status, watchedOn, rewatch, rating, notes } = body as Record<string, unknown>;

  const target = watchTarget(titleId, seasonId);
  if (!target) return bad("send one of titleId or seasonId");
  if (!(status === undefined || status === null || typeof status === "string")) return bad("status is text or null");
  if (!(watchedOn === undefined || watchedOn === null || (isDay(watchedOn) && !isFuture(watchedOn)))) {
    return bad("watchedOn is a day, not after today, or null");
  }
  if (!(rewatch === undefined || typeof rewatch === "boolean")) return bad("rewatch is true or false");
  if (!(rating === undefined || rating === null || isRating(rating))) return bad("rating is 0.5 to 5 in half steps");
  if (!(notes === undefined || notes === null || typeof notes === "string")) return bad("notes is text or null");
  if (status === undefined && rating === undefined && notes === undefined) return bad("nothing to write");

  let change;
  try {
    // Each field is checked above: its type is what WatchInput says.
    change = await saveWatchStatus({ target, status, watchedOn, rewatch, rating, notes } as WatchInput);
  } catch (e) {
    if (e instanceof RefusedWatch) return bad(e.message);
    throw e;
  }
  if (!change) return NextResponse.json({ error: "no such title or season" }, { status: 404 });
  return NextResponse.json({ ok: true, change });
}

/** A watch write's undo: `{ change }` as the POST answered it. 409, changing nothing, once the row or the
 * item's log has moved on since. */
export async function DELETE(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const { change } = await jsonBody(req);
  if (!isWatchChange(change)) return bad("change is a watch write's answer");
  if (!(await undoWatchStatus(change))) {
    return NextResponse.json({ error: "This title has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
