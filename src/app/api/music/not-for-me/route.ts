import { NextResponse } from "next/server";
import { NoSuchAlbum, NotToListen, albumParam, hideAlbums, isHideChange, undoHide } from "@/db/music-writes";
import { apiUserId, unauthorized } from "@/lib/auth";

export const runtime = "nodejs";

/** More albums than one trim lists. */
const MAX_ALBUMS = 2_000;

/**
 * *Not for me* (task 9.2, TASK-230; F-55; data model 2.21): hides albums from an artist's to-listen list and
 * leaves them out of its count (`artist_progress`), with an Undo. Frame C18's trim on follow sends several,
 * C9's ⋯ menu (later) one.
 *
 * - POST `{ albumIds }`: each a live album still to listen. All or nothing: 404 when one isn't there, 409
 *   when one is anything but to listen (listened, skipped, parked, hidden already). Answers `{ ok, change }`.
 * - DELETE `{ change }`: the undo, each album back to listen as it was. 409, changing nothing, once one of
 *   them has changed since.
 *
 * A re-follow never brings a hidden album back (`src/db/music-writes.ts`); bringing one back by hand is
 * 9.9's (D-247).
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const raw = typeof body === "object" && body !== null ? (body as Record<string, unknown>).albumIds : undefined;
  const ids = Array.isArray(raw) && raw.length > 0 && raw.length <= MAX_ALBUMS ? raw.map(albumParam) : [];
  if (ids.length === 0 || ids.some((id) => id === undefined)) return bad("send { albumIds }: one or more album ids");
  try {
    return NextResponse.json({ ok: true, change: await hideAlbums(ids as string[]) });
  } catch (e) {
    if (e instanceof NoSuchAlbum) return NextResponse.json({ error: e.message }, { status: 404 });
    if (e instanceof NotToListen) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

export async function DELETE(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!isHideChange(change)) return bad("change is a Not for me answer");
  if (!(await undoHide(change))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
