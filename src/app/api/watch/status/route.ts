import { NextResponse } from "next/server";
import {
  RefusedWatch, STORED_STATUSES, saveWatchStatus, undoWatchStatus,
  type WatchChange, type WatchInput, type WatchKind, type WatchRow, type WatchTarget,
} from "@/db/watch-writes";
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
  const body = await req.json().catch(() => null);
  if (typeof body !== "object" || body === null) return bad("the body is a JSON object");
  const { titleId, seasonId, status, watchedOn, rewatch, rating, notes } = body as Record<string, unknown>;

  const target = asTarget(titleId, seasonId);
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
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!validChange(change)) return bad("change is a watch write's answer");
  if (!(await undoWatchStatus(change))) {
    return NextResponse.json({ error: "This title has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "";

function asTarget(titleId: unknown, seasonId: unknown): WatchTarget | null {
  if (titleId !== undefined && seasonId !== undefined) return null;
  if (isKey(titleId)) return { titleId };
  if (isKey(seasonId)) return { seasonId };
  return null;
}

const isId = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 2147483647;
const dayOrNull = (v: unknown) => v === null || isDay(v);
const textOrNull = (v: unknown) => v === null || typeof v === "string";

/** A stored row of this kind: a status it may hold, days or NULL, a rating on the scale or NULL, and the
 * parked day exactly while parked (title_status_parked_on_check), so a forged undo is a 400, never a 500. */
function validRow(r: unknown, kind: WatchKind): r is WatchRow {
  if (typeof r !== "object" || r === null) return false;
  const { status, watchedOn, startedOn, rating, notes, parkedOn } = r as Record<string, unknown>;
  return STORED_STATUSES[kind].includes(status as string | null)
    && dayOrNull(watchedOn) && dayOrNull(startedOn) && dayOrNull(parkedOn) && textOrNull(notes)
    && (rating === null || isRating(rating))
    && (parkedOn !== null) === (status === "parked")
    && (kind === "season" ? parkedOn === null : startedOn === null);
}

function validChange(c: unknown): c is WatchChange {
  if (typeof c !== "object" || c === null) return false;
  const { target, kind, prior, after, appended } = c as Record<string, unknown>;
  if (kind !== "movie" && kind !== "tv" && kind !== "season") return false;
  if (typeof target !== "object" || target === null) return false;
  const { titleId, seasonId } = target as Record<string, unknown>;
  const aimed = asTarget(titleId, seasonId);
  if (!aimed || ("seasonId" in aimed) !== (kind === "season")) return false;
  if (!(prior === null || validRow(prior, kind)) || !validRow(after, kind)) return false;
  return appended === null || isId(appended);
}
