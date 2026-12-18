import { NextResponse } from "next/server";
import { followedArtists } from "@/db/music-writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { failureStatus, searchArtists } from "@/lib/musicbrainz";

export const runtime = "nodejs";

const MAX_QUERY = 200;

export type MusicSearchResult = {
  /** The artist's MusicBrainz id: what the follow (`POST /api/music/artists`) takes. */
  mbid: string;
  name: string;
  /** MusicBrainz's note that tells same-named artists apart (*UK rock band*), or null. */
  disambiguation: string | null;
  area: string | null;
  beginYear: number | null;
  /** An artist you already follow: its id and the follow's state, so the screen shows *Open*, not *Add*. */
  followed: { artistId: string; state: string } | null;
};

export type MusicSearchAnswer = { query: string; status: "ok"; artists: MusicSearchResult[] };

/**
 * Search MusicBrainz's artists (task 9.2, TASK-230; F-55; D-28, D-75): POST `{ q }`, sent when the user
 * submits, never while a page loads (task 0.9). Each artist comes with its disambiguation, area and begin
 * year, so the four Genesises are told apart (frame C17), and a followed one with its follow.
 *
 * Writes nothing but MusicBrainz's cache and pace row (`src/lib/musicbrainz.ts`). Rate-limited answers 429
 * `{ status: 'rate_limited', retryIn }` with `Retry-After`; MusicBrainz failing 502 and no contact set 503,
 * `{ status: 'error', reason }`. There is no freeform path (D-28): the screen offers *Save to inbox*.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const body = await req.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (!q || q.length > MAX_QUERY) {
    return NextResponse.json({ error: `q is a search of 1 to ${MAX_QUERY} characters` }, { status: 400 });
  }

  const found = await searchArtists(q);
  if (found.status !== "ok") {
    const headers = found.status === "rate_limited" ? { "Retry-After": String(found.retryIn) } : undefined;
    return NextResponse.json(found, { status: failureStatus(found), headers });
  }
  const followed = await followedArtists(found.artists.map((a) => a.mbid));
  const answer: MusicSearchAnswer = {
    query: q, status: "ok",
    artists: found.artists.map((a) => ({
      mbid: a.mbid, name: a.name, disambiguation: a.disambiguation, area: a.area, beginYear: a.beginYear,
      followed: followed.get(a.mbid) ?? null,
    })),
  };
  return NextResponse.json(answer);
}
