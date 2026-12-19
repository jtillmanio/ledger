import { NextResponse } from "next/server";
import {
  RefusedAlbum, albumParam, isMusicChange, isTrackMark, saveAlbumStatus, saveTrackMark, trackParam, undoMusicStatus,
  type AlbumInput,
} from "@/db/music-writes";
import { isRating } from "@/db/watch-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isDay } from "@/lib/finish-date";

export const runtime = "nodejs";

/**
 * Set an album's status or a track's mark (task 9.3, TASK-232; F-55; data model 2.21).
 *
 * - POST `{ albumId, status?, listenedOn?, rating?, notes? }`. Only the fields sent are written. `status` is
 *   `to_listen | listened | skipped`. `listened` logs a listen (a relisten linked to the one before it) and
 *   marks the album's unmarked tracks listened; `listenedOn` goes only with it: a day (Eastern, D-67) not
 *   after today, `null` when unknown, today when left out. `rating` is 0.5 to 5 in half steps, `null` clears
 *   it; `notes` is text or `null`.
 * - POST `{ trackId, status }`: one track `listened`, `skipped`, or `null` to unmark it. Its album's status
 *   stays as it is.
 * - DELETE `{ change }`: either write's undo. 409, changing nothing, once the album's row, its listens or
 *   its tracks' marks have changed since.
 *
 * A POST answers `{ ok, change }`, which the undo sends back. 400 for a malformed or refused write (an album
 * *Not for me* takes no status), 404 for an album or a track that isn't there; neither writes anything.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  if (typeof body !== "object" || body === null) return bad("the body is a JSON object");
  const { albumId: album, trackId: track, status, listenedOn, rating, notes } = body as Record<string, unknown>;
  if ((album === undefined) === (track === undefined)) return bad("send one of albumId or trackId");
  if (track !== undefined) return markTrack(track, body as Record<string, unknown>);

  const albumId = albumParam(album);
  if (!albumId) return bad("albumId is an album's id");
  if (!(status === undefined || typeof status === "string")) return bad("status is text");
  if (!(listenedOn === undefined || listenedOn === null || isDay(listenedOn))) return bad("listenedOn is a day or null");
  if (!(rating === undefined || rating === null || isRating(rating))) return bad("rating is 0.5 to 5 in half steps");
  if (!(notes === undefined || notes === null || typeof notes === "string")) return bad("notes is text or null");
  if (status === undefined && rating === undefined && notes === undefined) return bad("nothing to write");

  let change;
  try {
    // Each field's type is checked above; which statuses may be set is the write's to refuse.
    change = await saveAlbumStatus({ albumId, status, listenedOn, rating, notes } as AlbumInput);
  } catch (e) {
    if (e instanceof RefusedAlbum) return bad(e.message);
    throw e;
  }
  if (!change) return NextResponse.json({ error: "No such album." }, { status: 404 });
  return NextResponse.json({ ok: true, change });
}

async function markTrack(track: unknown, body: Record<string, unknown>) {
  const trackId = trackParam(track);
  if (!trackId) return bad("trackId is a track's id");
  if (!isTrackMark(body.status)) return bad("a track's status is listened, skipped or null");
  if (["listenedOn", "rating", "notes"].some((k) => body[k] !== undefined)) return bad("a track takes only a status");
  const change = await saveTrackMark(trackId, body.status);
  if (!change) return NextResponse.json({ error: "No such track." }, { status: 404 });
  return NextResponse.json({ ok: true, change });
}

export async function DELETE(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!isMusicChange(change)) return bad("change is a music status write's answer");
  if (!(await undoMusicStatus(change))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
