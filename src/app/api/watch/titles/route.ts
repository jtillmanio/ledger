import { NextResponse } from "next/server";
import { trackedTitles } from "@/db/queries";
import { ADD_FILM_STATUSES, RefusedWatch, addTitle, undoAddTitle, type AddChange, type AddInput } from "@/db/watch-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { noteId } from "@/lib/inbox";
import { failureStatus } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Postgres' integer: `titles.tmdb_id`, a serial id. */
const INT_MAX = 2_147_483_647;
/** More seasons than any show has: a bound on what an undo may name. */
const MAX_SEASONS = 500;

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
 *   was, or it was resolved already), `change` what the undo sends back.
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
  const { added } = answer;
  const status = (await trackedTitles([added.titleId])).get(added.titleId) ?? null;
  return NextResponse.json({ ok: true, ...added, status });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = typeof body === "object" && body !== null ? (body as Record<string, unknown>).change : undefined;
  if (!validChange(change)) return bad("change is a watch add's answer");
  if (!(await undoAddTitle(userId, change))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

const isId = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= INT_MAX;
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= INT_MAX;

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

/**
 * An add's answer as the add could have written it, so a forged undo is a 400, never a 500: a film's row
 * is one of the rows an add writes (a status it takes, every other field empty), with its watch exactly
 * when it is `watched`; seasons are the title's own, a show's alone.
 */
function validChange(c: unknown): c is AddChange {
  if (typeof c !== "object" || c === null) return false;
  const { titleId, kind, created, had, film, seasons, note } = c as Record<string, unknown>;
  if (kind !== "movie" && kind !== "tv") return false;
  if (typeof titleId !== "string" || !new RegExp(`^${kind}-\\d{1,10}$`).test(titleId)) return false;
  if (typeof created !== "boolean" || !(note === null || noteId(note) !== undefined)) return false;
  if (typeof had !== "object" || had === null) return false;
  const { rows, events } = had as Record<string, unknown>;
  if (!isCount(rows) || !isCount(events)) return false;

  if (film !== null) {
    if (kind !== "movie" || typeof film !== "object") return false;
    const { row, event } = film as Record<string, unknown>;
    if (typeof row !== "object" || row === null) return false;
    const { status, watchedOn, startedOn, rating, notes, parkedOn } = row as Record<string, unknown>;
    if (typeof status !== "string" || !ADD_FILM_STATUSES.includes(status)) return false;
    if ([watchedOn, startedOn, rating, notes, parkedOn].some((v) => v !== null)) return false;
    if (status === "watched" ? !isId(event) : event !== null) return false;
  }
  if (!Array.isArray(seasons) || seasons.length > MAX_SEASONS || (kind === "movie" && seasons.length > 0)) return false;
  return seasons.every((s) => {
    if (typeof s !== "object" || s === null) return false;
    const { seasonId, event } = s as Record<string, unknown>;
    return typeof seasonId === "string" && new RegExp(`^${titleId}-s\\d{1,4}$`).test(seasonId) && isId(event);
  });
}
