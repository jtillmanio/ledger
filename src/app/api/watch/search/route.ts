import { NextResponse } from "next/server";
import { trackedTitles } from "@/db/queries";
import { apiUserId, unauthorized } from "@/lib/auth";
import { failureStatus, genreNames, imageBase, searchTmdb, showSeasons, type TitleKind } from "@/lib/tmdb";

export const runtime = "nodejs";

const MAX_QUERY = 200;

export type WatchSearchResult = {
  /** The title's id as the add will key it, `movie-438631` or `tv-90228`. */
  id: string;
  tmdbId: number;
  kind: TitleKind;
  name: string;
  year: number | null;
  /** TMDB's image path: a poster is `${imageBase}${size}${posterPath}`. */
  posterPath: string | null;
  /** Genre names, for the neutral grey chips; none while TMDB's genre lists can't be read. */
  genres: string[];
  /** A show's numbered seasons (Specials aside), one choice each on *Watched through*; null for a film, and for a
   * show whose details TMDB wouldn't answer, which then adds with *none* (task 8.2, TASK-185). */
  seasons: number | null;
  /** A title you already track (a live `titles` row): its id and where it stands, so the screen shows
   * *Open*, not *Add*. A film's `title_status`, a show's `show_progress` state. */
  tracked: { titleId: string; status: string | null } | null;
};

export type WatchSearchAnswer = { query: string; status: "ok"; imageBase: string; results: WatchSearchResult[] };

/**
 * Search films and shows together (task 8.2, TASK-184; F-51; D-28): POST `{ q }`, sent when the user
 * submits, never while a page loads (task 0.9). TMDB's `/search/multi` (people dropped), each result
 * with its kind, year, poster and genres, so *Dune* (1984), *Dune* (2021) and *Dune: Prophecy* are told
 * apart; a title already tracked carries its status and id.
 *
 * Writes nothing (D-215: no cache). TMDB rate-limited answers 429 `{ status: 'rate_limited', retryIn }`
 * with `Retry-After`; TMDB failing 502 and no key set 503, `{ status: 'error', reason }`. The key stays
 * on the server: no answer carries it.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (!q || q.length > MAX_QUERY) {
    return NextResponse.json({ error: `q is a search of 1 to ${MAX_QUERY} characters` }, { status: 400 });
  }

  const found = await searchTmdb(q);
  if (found.status !== "ok") {
    const headers = found.status === "rate_limited" ? { "Retry-After": String(found.retryIn) } : undefined;
    return NextResponse.json(found, { status: failureStatus(found), headers });
  }
  const [genres, base, tracked, seasons] = await Promise.all([
    genreNames(), imageBase(), trackedTitles(found.titles.map((t) => t.id)),
    showSeasons(found.titles.filter((t) => t.kind === "tv").map((t) => t.tmdbId)),
  ]);
  const answer: WatchSearchAnswer = {
    query: q, status: "ok", imageBase: base,
    results: found.titles.map((t) => ({
      id: t.id, tmdbId: t.tmdbId, kind: t.kind as TitleKind, name: t.name, year: t.releaseYear ?? null,
      posterPath: t.posterPath ?? null,
      genres: t.genreIds.flatMap((g) => genres.get(g) ?? []),
      seasons: t.kind === "tv" ? seasons.get(t.tmdbId) ?? null : null,
      tracked: tracked.has(t.id) ? { titleId: t.id, status: tracked.get(t.id) ?? null } : null,
    })),
  };
  return NextResponse.json(answer);
}
