/**
 * MusicBrainz, live, for Music (task 9.1, F-55; data model 2.15, 2.21; D-53, D-75, D-215). Called from a
 * route when the user submits (9.2's search, add and an album's first open), never from a page render.
 * Server-only: a client component importing this module fails the build (`server-only`) and
 * `test/musicbrainz.test.ts`.
 *
 * It reads `/artist?query=` (a search), `/artist/{mbid}` (one artist), `/release-group?artist=` (an
 * artist's albums, paged), `/release?release-group=` (an album's releases, paged, to pick the canonical one)
 * and `/release/{mbid}?inc=recordings` (that release's tracks). Each answer is parsed into the rows
 * `src/db/music-catalog.ts` writes. Covers are the Cover Art Archive's release-group front image, named
 * by URL and never fetched here.
 *
 * MusicBrainz asks for a real User-Agent with a contact, `MUSICBRAINZ_CONTACT`; without it the client
 * answers `unconfigured` and asks nothing. Every answer is kept in `musicbrainz_cache`, one row per
 * request, and a row younger than 7 days is served without a call (D-53's window). The same table paces
 * MusicBrainz's one request a second across every serverless instance: its `pace` row holds the last
 * slot handed out, each request claims the next one a second later in one statement, so no two
 * instances get the same slot, and then waits for it. A slot more than 10 seconds off answers
 * `rate_limited` instead. MusicBrainz's 503 stays the real guard: it answers `rate_limited` and moves
 * the pace row past its `Retry-After`. A failure writes nothing.
 */
import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, musicbrainzCache } from "@/db";

export const MB_API = "https://musicbrainz.org/ws/2/";
export const COVER_ART = "https://coverartarchive.org/release-group/";
/** The least time between two requests, across every instance (D-75). */
export const PACE_MS = 1_000;
/** The longest a request waits for its slot before answering `rate_limited`. */
export const MAX_WAIT_MS = 10_000;
/** A cached answer is served this long, then asked again (D-53's window). */
export const FRESH_DAYS = 7;
/** The pace row's key. Every request key starts with `artist` or `release`. */
export const PACE_KEY = "pace";
/** Release groups asked per page (MusicBrainz's most). */
export const PAGE = 100;
/** Pages read for one artist or one album at most: 2,000 release groups or releases. */
const MAX_PAGES = 20;
/** Artists one search lists. */
export const SEARCH_LIMIT = 10;
const TIMEOUT_MS = 10_000;
/** Seconds to hold off after a 503 that names none. */
const DEFAULT_RETRY = 1;

/** The clock the pace reads and waits on; the test swaps it (`setClock`). */
export type Clock = { now(): number; sleep(ms: number): Promise<void> };
const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((done) => setTimeout(done, ms)) };
let clock: Clock = realClock;
/** Use this clock, or the real one again with `null`. */
export function setClock(c: Clock | null) {
  clock = c ?? realClock;
}

export type MbFailure =
  | { status: "rate_limited"; retryIn: number }
  /** `unconfigured`: no `MUSICBRAINZ_CONTACT`, nothing was asked. `not_found`: MusicBrainz has no such id. */
  | { status: "error"; reason: "unconfigured" | "failed" | "not_found" };

/**
 * The HTTP status a route answers a failure with (task 9.2, TASK-230), as 1.3b's and 8.2's (D-217): 429 rate
 * limited (with `Retry-After`), 404 no such id, 503 no contact set, 502 MusicBrainz failed.
 */
export function failureStatus(f: MbFailure): number {
  if (f.status === "rate_limited") return 429;
  return f.reason === "not_found" ? 404 : f.reason === "unconfigured" ? 503 : 502;
}

/** An artist as the catalog write takes it; the id is the write's. */
export type MbArtist = {
  mbid: string; name: string; sortName: string; disambiguation: string | null;
  area: string | null; beginYear: number | null;
};
/** A release group: one album. `firstReleaseDate` is MusicBrainz's partial date or null. */
export type MbAlbum = {
  mbid: string; title: string; primaryType: string | null; secondaryTypes: string[];
  firstReleaseDate: string | null; coverUrl: string;
};
/** One track of the canonical release, numbered 1…n across its media. */
export type MbTrack = { position: number; recordingMbid: string; title: string; lengthMs: number | null };

export type SearchAnswer = { status: "ok"; artists: MbArtist[] } | MbFailure;
export type ArtistAnswer = { status: "ok"; artist: MbArtist; albums: MbAlbum[] } | MbFailure;
export type TracksAnswer = { status: "ok"; releaseMbid: string; tracks: MbTrack[] } | MbFailure;

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PARTIAL_DATE = /^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$/;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const whole = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 2_147_483_647 ? v : null);
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as T[] : []);
const mbid = (v: unknown) => (typeof v === "string" && MBID.test(v) ? v : null);
const partialDate = (v: unknown) => (typeof v === "string" && PARTIAL_DATE.test(v) ? v : null);

/** The User-Agent MusicBrainz requires: the app and a contact, or null when no contact is set. */
export function userAgent(): string | null {
  const contact = process.env.MUSICBRAINZ_CONTACT?.trim();
  return contact ? `Ledger/1.0 ( ${contact} )` : null;
}

/* ------------------------------------------------------------------ *
 * Parsing: MusicBrainz's JSON into the catalog's rows
 * ------------------------------------------------------------------ */

type RawArtist = {
  id?: unknown; name?: unknown; "sort-name"?: unknown; disambiguation?: unknown;
  area?: { name?: unknown } | null; "life-span"?: { begin?: unknown } | null;
};

/** One artist from a search hit or a lookup, or null without an mbid or a name. */
export function toArtist(raw: unknown): MbArtist | null {
  const r = (raw ?? {}) as RawArtist;
  const id = mbid(r.id);
  const name = str(r.name);
  if (!id || !name) return null;
  const begin = /^(\d{4})/.exec(typeof r["life-span"]?.begin === "string" ? r["life-span"].begin : "");
  return {
    mbid: id, name, sortName: str(r["sort-name"]) ?? name, disambiguation: str(r.disambiguation),
    area: str(r.area?.name), beginYear: begin ? Number(begin[1]) : null,
  };
}

/** A search answer's artists, in MusicBrainz's order (best match first), each once. */
export function toArtists(body: unknown): MbArtist[] {
  const seen = new Set<string>();
  return list<RawArtist>((body as { artists?: unknown } | null)?.artists).flatMap((r) => {
    const a = toArtist(r);
    if (!a || seen.has(a.mbid)) return [];
    seen.add(a.mbid);
    return [a];
  });
}

type RawGroup = {
  id?: unknown; title?: unknown; "primary-type"?: unknown; "secondary-types"?: unknown; "first-release-date"?: unknown;
};

/** The albums of release-group browse pages, in their order, each once; types as MusicBrainz gives them. */
export function toAlbums(pages: unknown[]): MbAlbum[] {
  const seen = new Set<string>();
  return pages.flatMap((page) => list<RawGroup>((page as { "release-groups"?: unknown } | null)?.["release-groups"]))
    .flatMap((g) => {
      const id = mbid(g.id);
      const title = str(g.title);
      if (!id || !title || seen.has(id)) return [];
      seen.add(id);
      const secondary = Array.isArray(g["secondary-types"]) ? g["secondary-types"].flatMap((t) => str(t) ?? []) : [];
      return [{
        mbid: id, title, primaryType: str(g["primary-type"]), secondaryTypes: [...new Set(secondary)],
        firstReleaseDate: partialDate(g["first-release-date"]), coverUrl: `${COVER_ART}${id}/front-500`,
      }];
    });
}

type RawRelease = { id?: unknown; status?: unknown; date?: unknown; media?: unknown };

/**
 * The canonical release of a release-group browse (data model 2.21): the earliest official one, else the
 * earliest of any status when none is official. Dates compare as MusicBrainz writes them, so a year alone
 * comes before a day in it, and an undated release comes last. Releases out the same day go to the one
 * with the fewest tracks (the plain edition, not the one with a bonus disc), then the lowest mbid. A release
 * listed with no tracks counts only when every one is: it could never give the album its tracks.
 */
export function pickRelease(body: unknown): string | null {
  const all = list<RawRelease>((body as { releases?: unknown } | null)?.releases).flatMap((r) => {
    const id = mbid(r.id);
    if (!id) return [];
    const tracks = list<{ "track-count"?: unknown }>(r.media)
      .reduce((n, m) => n + (typeof m["track-count"] === "number" ? m["track-count"] : 0), 0);
    return [{ id, official: r.status === "Official", date: partialDate(r.date), tracks }];
  });
  const listed = all.some((r) => r.tracks > 0) ? all.filter((r) => r.tracks > 0) : all;
  const pool = listed.some((r) => r.official) ? listed.filter((r) => r.official) : listed;
  pool.sort((a, b) => (a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : a.date < b.date ? -1 : 1)
    || a.tracks - b.tracks || (a.id < b.id ? -1 : 1));
  return pool[0]?.id ?? null;
}

type RawTrack = {
  position?: unknown; title?: unknown; length?: unknown;
  recording?: { id?: unknown; title?: unknown; length?: unknown } | null;
};

/** A release's tracks in order, disc by disc, numbered 1…n; a track with no recording is left out. */
export function toTracks(body: unknown): MbTrack[] {
  const order = (x: { position?: unknown }) => (typeof x.position === "number" ? x.position : Infinity);
  const media = [...list<{ position?: unknown; tracks?: unknown }>((body as { media?: unknown } | null)?.media)]
    .sort((a, b) => order(a) - order(b));
  const out: MbTrack[] = [];
  for (const m of media) {
    for (const t of [...list<RawTrack>(m.tracks)].sort((a, b) => order(a) - order(b))) {
      const recordingMbid = mbid(t.recording?.id);
      const title = str(t.title) ?? str(t.recording?.title);
      if (!recordingMbid || !title) continue;
      out.push({ position: out.length + 1, recordingMbid, title, lengthMs: whole(t.length) ?? whole(t.recording?.length) });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * The request: cache, pace, fetch
 * ------------------------------------------------------------------ */

/**
 * Claim the next send slot: a second after the last one handed out, or now when that has passed, in one
 * statement, so two instances never share a slot. Answers the milliseconds to wait for it, or the
 * seconds until one is free when it would be more than `MAX_WAIT_MS` off (and then claims nothing).
 */
async function reserve(): Promise<{ waitMs: number } | { retryIn: number }> {
  const now = clock.now();
  const at = new Date(now).toISOString();
  const claimed = await db.execute<{ slot: Date | string }>(sql`
    INSERT INTO musicbrainz_cache (key, body, fetched_at) VALUES (${PACE_KEY}, '{}'::jsonb, ${at}::timestamptz)
    ON CONFLICT (key) DO UPDATE
      SET fetched_at = greatest(musicbrainz_cache.fetched_at + ${PACE_MS} * interval '1 millisecond', excluded.fetched_at)
      WHERE musicbrainz_cache.fetched_at + ${PACE_MS} * interval '1 millisecond'
        <= excluded.fetched_at + ${MAX_WAIT_MS} * interval '1 millisecond'
    RETURNING fetched_at AS slot`);
  if (claimed.length > 0) return { waitMs: Math.max(0, new Date(claimed[0].slot).getTime() - now) };
  const [row] = await db.select({ slot: musicbrainzCache.fetchedAt }).from(musicbrainzCache)
    .where(eq(musicbrainzCache.key, PACE_KEY));
  return { retryIn: Math.max(1, Math.ceil(((row?.slot.getTime() ?? now) + PACE_MS - now) / 1000)) };
}

/** After a 503, no slot is handed out before its `Retry-After` has passed. */
async function holdFor(seconds: number) {
  const until = new Date(clock.now() + seconds * 1000).toISOString();
  await db.execute(sql`UPDATE musicbrainz_cache SET fetched_at = greatest(fetched_at, ${until}::timestamptz)
    WHERE key = ${PACE_KEY}`);
}

async function keep(key: string, body: unknown) {
  await db.insert(musicbrainzCache).values({ key, body })
    .onConflictDoUpdate({ target: musicbrainzCache.key, set: { body, fetchedAt: sql`now()` } });
}

/** One request by its cache key (the path after `/ws/2/`): from the cache when fresh, else paced and fetched. */
async function get(key: string): Promise<{ status: "ok"; body: unknown } | MbFailure> {
  const ua = userAgent();
  if (!ua) return { status: "error", reason: "unconfigured" };
  const [hit] = await db.select({ body: musicbrainzCache.body }).from(musicbrainzCache)
    .where(and(eq(musicbrainzCache.key, key),
      gt(musicbrainzCache.fetchedAt, sql`now() - make_interval(days => ${FRESH_DAYS})`)));
  if (hit) return { status: "ok", body: hit.body };

  const slot = await reserve();
  if ("retryIn" in slot) return { status: "rate_limited", retryIn: slot.retryIn };
  if (slot.waitMs > 0) await clock.sleep(slot.waitMs);

  let res: Response;
  try {
    res = await fetch(`${MB_API}${key}${key.includes("?") ? "&" : "?"}fmt=json`, {
      headers: { "User-Agent": ua, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { status: "error", reason: "failed" };
  }
  if (res.status === 503 || res.status === 429) {
    const retryIn = Math.max(1, Math.ceil(Number(res.headers.get("Retry-After")) || DEFAULT_RETRY));
    await holdFor(retryIn);
    return { status: "rate_limited", retryIn };
  }
  if (res.status === 404) return { status: "error", reason: "not_found" };
  const body: unknown = res.ok ? await res.json().catch(() => undefined) : undefined;
  if (body === undefined || body === null || typeof body !== "object") return { status: "error", reason: "failed" };
  await keep(key, body);
  return { status: "ok", body };
}

/** Lucene's special characters, escaped, so what the user typed is searched as text. */
const lucene = (q: string) => q.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, "\\$&");

/** MusicBrainz's artists for what the user typed, best match first. An empty query asks nothing. */
export async function searchArtists(q: string): Promise<SearchAnswer> {
  const query = q.trim().replace(/\s+/g, " ").toLowerCase();
  if (!userAgent()) return { status: "error", reason: "unconfigured" };
  if (!query) return { status: "ok", artists: [] };
  const a = await get(`artist?query=${encodeURIComponent(lucene(query))}&limit=${SEARCH_LIMIT}`);
  if (a.status !== "ok") return a;
  if (!Array.isArray((a.body as { artists?: unknown }).artists)) return { status: "error", reason: "failed" };
  return { status: "ok", artists: toArtists(a.body) };
}

/** One artist and every release group they have: a lookup, then the browse a page at a time. No recording is asked. */
export async function readArtist(artistMbid: string): Promise<ArtistAnswer> {
  if (!mbid(artistMbid)) return { status: "error", reason: "not_found" };
  const lookup = await get(`artist/${artistMbid}`);
  if (lookup.status !== "ok") return lookup;
  const artist = toArtist(lookup.body);
  if (!artist) return { status: "error", reason: "failed" };

  const pages: unknown[] = [];
  for (let offset = 0, n = 0; n < MAX_PAGES; n++) {
    const page = await get(`release-group?artist=${artistMbid}&release-group-status=website-default&limit=${PAGE}&offset=${offset}`);
    if (page.status !== "ok") return page;
    const groups = (page.body as { "release-groups"?: unknown })["release-groups"];
    if (!Array.isArray(groups)) return { status: "error", reason: "failed" };
    pages.push(page.body);
    offset += groups.length;
    const total = (page.body as { "release-group-count"?: unknown })["release-group-count"];
    if (groups.length === 0 || typeof total !== "number" || offset >= total) break;
  }
  return { status: "ok", artist, albums: toAlbums(pages) };
}

/**
 * An album's tracks, from its canonical release: the one already chosen (`albums.release_mbid`) when there
 * is one, else picked now from the release group's releases (`pickRelease`), so a re-read keeps the pick.
 */
export async function readAlbumTracks(releaseGroupMbid: string, releaseMbid: string | null = null): Promise<TracksAnswer> {
  if (!mbid(releaseGroupMbid) || (releaseMbid !== null && !mbid(releaseMbid))) return { status: "error", reason: "not_found" };
  let release = releaseMbid;
  if (!release) {
    // Every page: a popular album has hundreds of releases, and the earliest can be on any of them.
    const releases: unknown[] = [];
    for (let offset = 0, n = 0; n < MAX_PAGES; n++) {
      const page = await get(`release?release-group=${releaseGroupMbid}&inc=media&limit=${PAGE}&offset=${offset}`);
      if (page.status !== "ok") return page;
      const found = (page.body as { releases?: unknown }).releases;
      if (!Array.isArray(found)) return { status: "error", reason: "failed" };
      releases.push(...found);
      offset += found.length;
      const total = (page.body as { "release-count"?: unknown })["release-count"];
      if (found.length === 0 || typeof total !== "number" || offset >= total) break;
    }
    release = pickRelease({ releases });
    if (!release) return { status: "error", reason: "not_found" };
  }
  const read = await get(`release/${release}?inc=recordings`);
  if (read.status !== "ok") return read;
  const tracks = toTracks(read.body);
  return tracks.length ? { status: "ok", releaseMbid: release, tracks } : { status: "error", reason: "failed" };
}
