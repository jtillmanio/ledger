import { NextResponse } from "next/server";
import { albumParam, loadAlbumTracks } from "@/db/music-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { failureStatus } from "@/lib/musicbrainz";

export const runtime = "nodejs";

/**
 * An album's tracks on first open (task 9.2, TASK-230; F-55; data model 2.21; D-75): POST `{ albumId }`, sent
 * when 9.3's album sheet opens or 9.4's ranker needs the album, never while a page loads (task 0.9), and one
 * album at a time, never the whole discography.
 *
 * The first request reads the album's canonical release from MusicBrainz and writes its tracks; every later
 * one answers them from the database with no call. Answers `{ ok, albumId, releaseMbid, tracks, loaded }`:
 * each track's `id`, `position`, `title`, `lengthMs` and `recordingMbid`, and `loaded` true when MusicBrainz
 * was asked. 404 for an album that isn't there; MusicBrainz's failures as the search answers them (429 with
 * `Retry-After`, 502, 503), writing nothing.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const albumId = albumParam(typeof body === "object" && body !== null ? (body as Record<string, unknown>).albumId : undefined);
  if (!albumId) return NextResponse.json({ error: "send { albumId }" }, { status: 400 });

  const answer = await loadAlbumTracks(albumId);
  if (!answer) return NextResponse.json({ error: "No such album." }, { status: 404 });
  if (answer.status !== "ok") {
    const headers = answer.status === "rate_limited" ? { "Retry-After": String(answer.retryIn) } : undefined;
    return NextResponse.json(answer, { status: failureStatus(answer), headers });
  }
  const { albumId: id, releaseMbid, tracks, loaded } = answer;
  return NextResponse.json({ ok: true, albumId: id, releaseMbid, tracks, loaded });
}
