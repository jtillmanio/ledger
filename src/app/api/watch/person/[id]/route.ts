import { NextResponse } from "next/server";
import { trackedTitles } from "@/db/queries";
import { personTmdbId } from "@/db/watch-queries";
import { apiUserId, unauthorized } from "@/lib/auth";
import { DEFAULT_IMAGE_BASE, failureStatus, readPersonCredits, type CreditRole, type TitleKind } from "@/lib/tmdb";

export const runtime = "nodejs";

/** One title of a person's other work: a search hit, in the role TMDB credits them, that the watchlist lacks. */
export type OtherWork = {
  /** The id the add will key it by, `movie-438631` or `tv-90228`. */
  id: string;
  role: CreditRole;
  kind: TitleKind;
  tmdbId: number;
  name: string;
  year: number | null;
  /** TMDB's image path: a poster is `${imageBase}${size}${posterPath}`. */
  posterPath: string | null;
};

export type OtherWorkAnswer = { status: "ok"; imageBase: string; results: OtherWork[] };

/**
 * *Their other work* (task 8.10, TASK-206; F-54, frame B31): GET for a stored person (`people.id`), asked only when
 * the owner taps *Find their other work*, never while the page loads (ui.md). Exactly one TMDB call,
 * `/person/{id}/combined_credits` (`readPersonCredits`): the image base is TMDB's documented one, so
 * `/configuration` isn't asked. It lists the films and shows TMDB credits them on in the roles the add stores,
 * newest first, leaving out every title live in your watchlist; each is added through TASK-184's add (`POST
 * /api/watch/titles`), and lands on the page under its role.
 *
 * Writes nothing. 404 for no such person; TMDB's failures as the search answers them: 429 `{ status:
 * 'rate_limited', retryIn }` with `Retry-After`, 502 TMDB failed, 503 no key set. No answer carries the key.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await apiUserId())) return unauthorized();
  const { id } = await params;
  const tmdbId = await personTmdbId(id);
  if (tmdbId === null) return NextResponse.json({ error: "No such person" }, { status: 404 });

  const found = await readPersonCredits(tmdbId);
  if (found.status !== "ok") {
    const headers = found.status === "rate_limited" ? { "Retry-After": String(found.retryIn) } : undefined;
    return NextResponse.json(found, { status: failureStatus(found), headers });
  }
  const results = found.credits.map((c) => ({ id: `${c.kind}-${c.tmdbId}`, ...c }));
  const listed = await trackedTitles([...new Set(results.map((r) => r.id))]);
  const answer: OtherWorkAnswer = {
    status: "ok", imageBase: DEFAULT_IMAGE_BASE, results: results.filter((r) => !listed.has(r.id)),
  };
  return NextResponse.json(answer);
}
