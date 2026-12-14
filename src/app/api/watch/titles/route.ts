import { NextResponse } from "next/server";
import { trackedTitles } from "@/db/queries";
import { franchiseOffer } from "@/db/franchise-writes";
import { ADD_FILM_STATUSES, RefusedWatch, addTitle, isAddChange, undoAddTitle, type AddInput } from "@/db/watch-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { noteId } from "@/lib/inbox";
import { failureStatus } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Postgres' integer: `titles.tmdb_id`. */
const INT_MAX = 2_147_483_647;

/**
 * Add a film or a show from a TMDB result (task 8.2, TASK-184; F-51; data model 2.15, 2.20; D-28, D-64):
 * a tap on *Add*, never a page render (task 0.9).
 *
 * - POST `{ kind: 'movie' | 'tv', tmdbId, status?, watchedThrough?, note? }`. One TMDB read, then one
 *   transaction: the title, its seasons and credits, the status chosen (a film's `to_watch`, the default,
 *   `watching` or `watched`; a show's *Watched through S{n}*, seasons 1…n watched, each logged with its
 *   day unknown), and the inbox note it came from, resolved and linked to the title. A re-add updates
 *   the title and fills only what is empty (D-217). Answers `{ ok, titleId, kind, name, created, status,
 *   note, change }`: `status` where the title stands now, `note` the note it resolved (null when none
 *   was, or it was resolved already), `change` what the undo sends back, and `offer` (task 8.5): for a film in a
 *   TMDB collection, `{ kind: 'create', collectionId, name }` when the collection has no franchise yet, `{ kind:
 *   'join', collectionId, franchiseId, name }` when it has one the film isn't in, else null. `POST
 *   /api/watch/franchises { fromTitle }` accepts it.
 * - DELETE `{ change }`: the add's undo. Takes out the watches and status rows it wrote, removes a title
 *   it made (a soft delete) and reopens the note. 409, changing nothing, once something has changed since.
 *
 * 400 for a malformed or refused add (a season past the show's last); TMDB's failures as the search
 * answers them: 429 `{ status: 'rate_limited', retryIn }` with `Retry-After`, 404 no such title, 502
 * TMDB failed, 503 no key set. None writes anything, and no answer carries the key.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const input = parseAdd(body);
  if (!input) {
    return bad("send { kind: 'movie' | 'tv', tmdbId, status?, watchedThrough?, note? }: status is a film's "
      + `${ADD_FILM_STATUSES.join(", ")}; watchedThrough a show's season number; note an inbox note's id`);
  }
  let answer;
  try {
    answer = await addTitle(userId, input);
  } catch (e) {
    if (e instanceof RefusedWatch) return bad(e.message);
    throw e;
  }
  if (answer.status !== "ok") {
    const headers = answer.status === "rate_limited" ? { "Retry-After": String(answer.retryIn) } : undefined;
    return NextResponse.json(answer, { status: failureStatus(answer), headers });
  }
  const { collection, ...added } = answer.added;
  const status = (await trackedTitles([added.titleId])).get(added.titleId) ?? null;
  const offer = await franchiseOffer(added.titleId, collection);
  return NextResponse.json({ ok: true, ...added, status, offer });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!isAddChange(change)) return bad("change is a watch add's answer");
  if (!(await undoAddTitle(userId, change))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

const isId = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= INT_MAX;

function parseAdd(raw: unknown): AddInput | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { kind, tmdbId, status, watchedThrough, note } = raw as Record<string, unknown>;
  if ((kind !== "movie" && kind !== "tv") || !isId(tmdbId)) return null;
  if (!(status === undefined || typeof status === "string")) return null;
  if (!(watchedThrough === undefined || Number.isInteger(watchedThrough))) return null;
  const n = note == null ? null : noteId(note);
  if (n === undefined) return null;
  return {
    kind, tmdbId,
    ...(status !== undefined && { status }),
    ...(watchedThrough !== undefined && { watchedThrough: watchedThrough as number }),
    ...(n !== null && { note: n }),
  };
}
