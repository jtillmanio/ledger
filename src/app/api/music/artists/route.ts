import { NextResponse } from "next/server";
import {
  RELEASE_TYPES, RefusedFollow, followArtist, isFollowChange, releaseTypes, undoFollow, type FollowInput,
} from "@/db/music-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { noteId } from "@/lib/inbox";
import { failureStatus } from "@/lib/musicbrainz";

export const runtime = "nodejs";

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Follow an artist from a MusicBrainz result (task 9.2, TASK-230; F-55; data model 2.15, 2.21; D-43, D-64,
 * D-75, D-217): a tap on *Add*, never a page render (task 0.9).
 *
 * - POST `{ mbid, types?, note? }`. One artist read (the artist and their release groups; no recording is
 *   asked), then one transaction: the artist and their albums, a `want` follow keeping `types` (studio albums
 *   alone by default; any of `studio, ep, single, live, compilation`), a to-listen row for each album of a
 *   kept type, and the inbox note it came from, resolved and linked to the artist. A re-follow updates the
 *   catalog, keeps the follow's state (and its types unless sent) and fills only what is empty. Answers
 *   `{ ok, artistId, name, disambiguation, created, state, releaseTypes, albums, note, change }`: `albums`
 *   every album of the artist's (id, title, releaseType, releaseYear, status) for the trim (frame C18),
 *   `note` the note it resolved (null when none was), `change` what the undo sends back.
 * - DELETE `{ change }`: the follow's undo. Takes out the to-listen rows it wrote, puts the follow back as it
 *   was (or takes it away) and reopens the note; the catalog stays. 409, changing nothing, once something
 *   has changed since.
 *
 * 400 for a malformed follow (an empty type list among them); MusicBrainz's failures as the search answers
 * them: 429 `{ status: 'rate_limited', retryIn }` with `Retry-After`, 404 no such artist, 502 failed, 503 no
 * contact set. None writes anything.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const input = parseFollow(await req.json().catch(() => null));
  if (!input) {
    return bad(`send { mbid, types?, note? }: mbid an artist's MusicBrainz id; types one or more of ${RELEASE_TYPES.join(", ")}, `
      + "each once; note an inbox note's id");
  }
  let answer;
  try {
    answer = await followArtist(userId, input);
  } catch (e) {
    if (e instanceof RefusedFollow) return bad(e.message);
    throw e;
  }
  if (answer.status !== "ok") {
    const headers = answer.status === "rate_limited" ? { "Retry-After": String(answer.retryIn) } : undefined;
    return NextResponse.json(answer, { status: failureStatus(answer), headers });
  }
  return NextResponse.json({ ok: true, ...answer.followed });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!isFollowChange(change)) return bad("change is a follow's answer");
  if (!(await undoFollow(userId, change))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

function parseFollow(raw: unknown): FollowInput | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { mbid, types, note } = raw as Record<string, unknown>;
  if (typeof mbid !== "string" || !MBID.test(mbid)) return null;
  const kept = types === undefined ? undefined : releaseTypes(types);
  if (types !== undefined && !kept) return null;
  const n = note == null ? null : noteId(note);
  if (n === undefined) return null;
  return { mbid, ...(kept && { types: kept }), ...(n !== null && { note: n }) };
}
