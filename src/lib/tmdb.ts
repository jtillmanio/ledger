/**
 * TMDB, live, for Watch (task 8.1, F-51; data model 2.15, 2.20; D-28, D-74, D-213). Called from a
 * route when the user submits (8.2's search and add, 8.5, 8.9, 8.10), never from a page render.
 * Server-only: it alone reads `TMDB_API_KEY`, which never leaves the server; a client component
 * importing this module fails the build (`server-only`) and `test/tmdb.test.ts`.
 *
 * It reads `/search/multi` (films and shows; people are dropped), `/collection/{id}` (a franchise's films, 8.5),
 * `/person/{id}/combined_credits` (a person's other work, 8.10) and `/movie/{id}` or `/tv/{id}`
 * with credits appended, so a show's seasons, networks, companies, status, runtimes and credits
 * come from one call. Each answer is parsed into the rows `src/db/watch-catalog.ts` writes:
 * `titles`, `seasons`, and the credits (cast capped at the top ten billed; a film's directors from
 * its crew; a show's creators from `created_by`). Nothing is cached in the database (D-213 (4)):
 * a title is read once, on the add or a refresh, and then lives in `titles`. Where to watch is
 * `/{movie|tv}/{id}/watch/providers` (8.9), written by `src/db/watch-providers.ts`. TMDB allows about 50
 * requests a second; its 429 answers `rate_limited` with its `Retry-After`.
 *
 * `/configuration` is read once per server instance for the image base URL, kept in memory, and
 * TMDB's documented base stands in while it can't be read.
 */
import "server-only";
import type { seasons, titles } from "@/db/schema";

export const TMDB_API = "https://api.themoviedb.org/3/";
/** TMDB's documented image base, used until `/configuration` answers. */
export const DEFAULT_IMAGE_BASE = "https://image.tmdb.org/t/p/";
/** Cast credits kept per title: the top ten billed (data model 2.20). */
export const CAST_LIMIT = 10;
const TIMEOUT_MS = 10_000;
/** Seconds to wait after a 429 that names none. */
const DEFAULT_RETRY = 10;

export type TitleKind = "movie" | "tv";
/** A `titles` row as TMDB gives it; `added_at`, `fetched_at` and `deleted_at` are the write's. */
export type TitleRow = Omit<typeof titles.$inferInsert, "addedAt" | "fetchedAt" | "deletedAt">;
export type SeasonRow = typeof seasons.$inferInsert;
/** One credit: the person by TMDB id, written to `people` and `title_credits`. */
export type CreditRow = { tmdbId: number; name: string; role: "director" | "creator" | "cast"; ordinal: number };
/** A film's TMDB collection as `belongs_to_collection` names it (task 8.5): the franchise the add offers. */
export type CollectionRef = { id: number; name: string };
/** One `/movie/{id}` or `/tv/{id}` answer, parsed. A film has no seasons; a show has no collection. */
export type TmdbTitle = { title: TitleRow; seasons: SeasonRow[]; credits: CreditRow[]; collection: CollectionRef | null };

type Failure =
  | { status: "rate_limited"; retryIn: number }
  /** `unconfigured`: no `TMDB_API_KEY`, nothing was asked. `not_found`: TMDB has no such title. */
  | { status: "error"; reason: "unconfigured" | "failed" | "not_found" };
/** A search hit: its row, and the genre ids `/search/multi` gives in place of names (`genreNames` reads them). */
export type SearchRow = TitleRow & { genreIds: number[] };
export type SearchAnswer = { status: "ok"; titles: SearchRow[] } | Failure;
export type TitleAnswer = { status: "ok"; title: TmdbTitle } | Failure;
export type TmdbFailure = Failure;

/**
 * The HTTP status a route answers a TMDB failure with (task 8.2): 429 rate-limited (with `Retry-After`),
 * 404 no such title, 503 no key set, 502 TMDB failed. The body is the failure itself, which carries no key.
 */
export function failureStatus(f: Failure): number {
  if (f.status === "rate_limited") return 429;
  return f.reason === "not_found" ? 404 : f.reason === "unconfigured" ? 503 : 502;
}

type Named = { id?: unknown; name?: unknown };
type Person = Named & { order?: unknown; job?: unknown };
type Raw = {
  id?: unknown; media_type?: unknown; title?: unknown; name?: unknown; overview?: unknown;
  release_date?: unknown; first_air_date?: unknown; poster_path?: unknown; backdrop_path?: unknown;
  runtime?: unknown; episode_run_time?: unknown; last_episode_to_air?: { runtime?: unknown } | null;
  status?: unknown; genres?: unknown; networks?: unknown; production_companies?: unknown;
  imdb_id?: unknown; belongs_to_collection?: { id?: unknown; name?: unknown } | null; genre_ids?: unknown;
  seasons?: unknown; created_by?: unknown; credits?: { cast?: unknown; crew?: unknown } | null;
};

const whole = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 2_147_483_647 ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const year = (v: unknown) => {
  const m = typeof v === "string" ? /^(\d{4})-/.exec(v) : null;
  return m ? Number(m[1]) : null;
};
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as T[] : []);
/** The names of TMDB's `{ id, name }` list, once each, in its order. */
const names = (v: unknown) => [...new Set(list<Named>(v).flatMap((x) => str(x.name) ?? []))];

/** The fields a search hit and a full read share, or null when the answer has no id or name. */
function baseRow(kind: TitleKind, r: Raw): TitleRow | null {
  const tmdbId = whole(r.id);
  const name = str(kind === "movie" ? r.title : r.name);
  if (!tmdbId || !name) return null;
  return {
    id: `${kind}-${tmdbId}`, tmdbId, kind, name, overview: str(r.overview),
    releaseYear: year(kind === "movie" ? r.release_date : r.first_air_date),
    posterPath: str(r.poster_path), backdropPath: str(r.backdrop_path),
  };
}

/** The films and shows a `/search/multi` answer lists, in TMDB's order; people and repeats dropped. */
export function toSearchRows(body: unknown): SearchRow[] {
  const seen = new Set<string>();
  return list<Raw>((body as { results?: unknown } | null)?.results).flatMap((r) => {
    const kind = r.media_type === "movie" || r.media_type === "tv" ? r.media_type : null;
    const row = kind && baseRow(kind, r);
    if (!row || seen.has(row.id)) return [];
    seen.add(row.id);
    const genreIds = Array.isArray(r.genre_ids) ? [...new Set(r.genre_ids.flatMap((g) => whole(g) ?? []))] : [];
    return [{ ...row, genreIds }];
  });
}

/** Each person once, in the order given, numbered from 1. */
function credited(people: Person[], role: CreditRow["role"], limit = Infinity): CreditRow[] {
  const seen = new Set<number>();
  const out: CreditRow[] = [];
  for (const p of people) {
    const tmdbId = whole(p.id);
    const name = str(p.name);
    if (!tmdbId || !name || seen.has(tmdbId) || out.length >= limit) continue;
    seen.add(tmdbId);
    out.push({ tmdbId, name, role, ordinal: out.length + 1 });
  }
  return out;
}

/**
 * One `/movie/{id}` or `/tv/{id}` answer (credits appended) as the rows the catalog write takes,
 * or null when it has no id or name. A show's runtime is its typical episode, else its last
 * episode's (data model 2.20).
 */
export function toTitle(kind: TitleKind, body: unknown): TmdbTitle | null {
  const r = (body ?? {}) as Raw;
  const base = baseRow(kind, r);
  if (!base) return null;
  const runtime = kind === "movie" ? whole(r.runtime)
    : (Array.isArray(r.episode_run_time) ? r.episode_run_time.map(whole).find(Boolean) : null)
      ?? whole(r.last_episode_to_air?.runtime);
  const title: TitleRow = {
    ...base,
    runtime: runtime ?? null,
    tmdbStatus: str(r.status),
    genres: names(r.genres),
    networks: kind === "tv" ? names(r.networks) : null,
    studios: names(r.production_companies),
    imdbId: kind === "movie" ? str(r.imdb_id) : null,
    tmdbCollectionId: kind === "movie" ? whole(r.belongs_to_collection?.id) : null,
  };

  const numbers = new Set<number>();
  const seasonRows: SeasonRow[] = kind === "tv" ? list<Raw & { season_number?: unknown; episode_count?: unknown; air_date?: unknown }>(r.seasons)
    .flatMap((s) => {
      const n = s.season_number;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || numbers.has(n)) return [];
      numbers.add(n);
      return [{
        id: `${base.id}-s${n}`, titleId: base.id, seasonNumber: n, name: str(s.name),
        episodeCount: typeof s.episode_count === "number" && Number.isInteger(s.episode_count) && s.episode_count >= 0
          ? s.episode_count : null,
        airYear: year(s.air_date), overview: str(s.overview), posterPath: str(s.poster_path),
      }];
    }) : [];

  const crew = list<Person>(r.credits?.crew);
  // Array.prototype.sort is stable: equal or missing billing keeps TMDB's order.
  const cast = [...list<Person>(r.credits?.cast)]
    .sort((a, b) => (typeof a.order === "number" ? a.order : Infinity) - (typeof b.order === "number" ? b.order : Infinity));
  const credits = [
    ...(kind === "movie" ? credited(crew.filter((p) => p.job === "Director"), "director")
      : credited(list<Person>(r.created_by), "creator")),
    ...credited(cast, "cast", CAST_LIMIT),
  ];
  const collectionName = str(r.belongs_to_collection?.name);
  const collection = title.tmdbCollectionId && collectionName ? { id: title.tmdbCollectionId, name: collectionName } : null;
  return { title, seasons: seasonRows, credits, collection };
}

/** Films a collection's *Create* reads at most (task 8.5): more than any TMDB collection holds. */
export const COLLECTION_PARTS = 50;

/** One film of a collection, as `/collection/{id}` lists it. `releaseDate` is TMDB's `YYYY-MM-DD`, null when unknown. */
export type CollectionPart = { tmdbId: number; name: string; releaseDate: string | null };
/** A `/collection/{id}` answer, parsed: its films in release order. */
export type TmdbCollection = { id: number; name: string; posterPath: string | null; parts: CollectionPart[] };
export type CollectionAnswer = { status: "ok"; collection: TmdbCollection } | Failure;

/**
 * One `/collection/{id}` answer (task 8.5, TASK-193) as its name, poster and films, or null when it has no id
 * or name. The films are in release order: by `release_date`, an undated film last, a tie in TMDB's order
 * (the sort is stable); each film once, at most `COLLECTION_PARTS`.
 */
export function toCollection(body: unknown): TmdbCollection | null {
  const r = (body ?? {}) as { id?: unknown; name?: unknown; poster_path?: unknown; parts?: unknown };
  const id = whole(r.id);
  const name = str(r.name);
  if (!id || !name) return null;
  const seen = new Set<number>();
  const parts = list<{ id?: unknown; title?: unknown; release_date?: unknown }>(r.parts).flatMap((p) => {
    const tmdbId = whole(p.id);
    const title = str(p.title);
    if (!tmdbId || !title || seen.has(tmdbId)) return [];
    seen.add(tmdbId);
    const date = typeof p.release_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.release_date) ? p.release_date : null;
    return [{ tmdbId, name: title, releaseDate: date }];
  });
  // Stable: ISO dates compare as text, and an undated film sorts after every dated one.
  parts.sort((a, b) => (a.releaseDate === b.releaseDate ? 0 : a.releaseDate === null ? 1 : b.releaseDate === null ? -1
    : a.releaseDate < b.releaseDate ? -1 : 1));
  return { id, name, posterPath: str(r.poster_path), parts: parts.slice(0, COLLECTION_PARTS) };
}

/** A TMDB collection's films in release order (task 8.5): read when the owner accepts a *Create* offer, never on a render. */
export async function readCollection(collectionId: number): Promise<CollectionAnswer> {
  if (!whole(collectionId)) return { status: "error", reason: "not_found" };
  const a = await get(`collection/${collectionId}`, { language: "en-US" });
  if (a.status !== "ok") return a;
  const collection = toCollection(a.body);
  return collection ? { status: "ok", collection } : { status: "error", reason: "failed" };
}

/** `TMDB_API_KEY` as TMDB takes it: a v4 read token (a JWT) as a Bearer header, a v3 key as `api_key`. */
function credentials(): { header: string | null; apiKey: string | null } | null {
  const key = process.env.TMDB_API_KEY?.trim().replace(/^bearer\s+/i, "");
  if (!key) return null;
  return key.split(".").length === 3 ? { header: `Bearer ${key}`, apiKey: null } : { header: null, apiKey: key };
}

/** Whether `TMDB_API_KEY` is set: without it nothing is asked. */
export function tmdbConfigured(): boolean {
  return credentials() !== null;
}

/** One GET, answered as its JSON body or a failure. Nothing it returns carries the key. */
async function get(path: string, params: Record<string, string>): Promise<{ status: "ok"; body: unknown } | Failure> {
  const auth = credentials();
  if (!auth) return { status: "error", reason: "unconfigured" };
  const url = new URL(path, TMDB_API);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (auth.apiKey) url.searchParams.set("api_key", auth.apiKey);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { accept: "application/json", ...(auth.header ? { authorization: auth.header } : {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { status: "error", reason: "failed" };
  }
  if (res.status === 429) {
    return { status: "rate_limited", retryIn: Math.max(1, Math.ceil(Number(res.headers.get("Retry-After")) || DEFAULT_RETRY)) };
  }
  if (res.status === 404) return { status: "error", reason: "not_found" };
  const body: unknown = res.ok ? await res.json().catch(() => undefined) : undefined;
  return body === undefined ? { status: "error", reason: "failed" } : { status: "ok", body };
}

/** TMDB's films and shows for a query, people dropped. An empty query asks nothing. */
export async function searchTmdb(q: string): Promise<SearchAnswer> {
  const query = q.trim().replace(/\s+/g, " ");
  if (!tmdbConfigured()) return { status: "error", reason: "unconfigured" };
  if (!query) return { status: "ok", titles: [] };
  const a = await get("search/multi", { query, include_adult: "false", language: "en-US", page: "1" });
  if (a.status !== "ok") return a;
  if (!Array.isArray((a.body as { results?: unknown } | null)?.results)) return { status: "error", reason: "failed" };
  return { status: "ok", titles: toSearchRows(a.body) };
}

/** A film or a show in full, with its seasons and credits, in one call. */
export async function readTitle(kind: TitleKind, tmdbId: number): Promise<TitleAnswer> {
  if (!whole(tmdbId)) return { status: "error", reason: "not_found" };
  const a = await get(`${kind}/${tmdbId}`, { append_to_response: "credits", language: "en-US" });
  if (a.status !== "ok") return a;
  const title = toTitle(kind, a.body);
  return title ? { status: "ok", title } : { status: "error", reason: "failed" };
}

/** A person's role as `title_credits` keeps it (2.20): a film's director, a show's creator, or cast. */
export type CreditRole = CreditRow["role"];

/** One title of a person's other work (task 8.10): the title as a search hit, in the role TMDB credits them. */
export type PersonCredit = { role: CreditRole; kind: TitleKind; tmdbId: number; name: string; year: number | null; posterPath: string | null };
export type PersonCreditsAnswer = { status: "ok"; credits: PersonCredit[] } | Failure;

type RawCredit = Raw & { job?: unknown; order?: unknown };

/**
 * A `/person/{id}/combined_credits` answer (task 8.10, TASK-206) as the titles it credits the person on, in the
 * roles the add stores (`toTitle`), so each one added lands on their page: a film's crew job *Director*, a show's
 * *Creator*, and a film's cast billed in the top ten (`CAST_LIMIT`). A show's cast is left out: the add stores the
 * cast `/tv/{id}` bills now (its latest season's), which this answer can't tell, so an actor's guest spot would be
 * added and credit them nowhere. Every other job (writer, producer) is left out for the same reason. Each (role,
 * title) once, newest first, an undated title last, a tie in TMDB's order (the sort is stable).
 */
export function toPersonCredits(body: unknown): PersonCredit[] {
  const r = (body ?? {}) as { cast?: unknown; crew?: unknown };
  const seen = new Set<string>();
  const out: PersonCredit[] = [];
  const take = (role: CreditRole, c: RawCredit) => {
    const kind = c.media_type === "movie" || c.media_type === "tv" ? c.media_type : null;
    const row = kind && baseRow(kind, c);
    if (!kind || !row) return;
    const key = `${role}\u0000${row.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ role, kind, tmdbId: row.tmdbId, name: row.name, year: row.releaseYear ?? null, posterPath: row.posterPath ?? null });
  };
  for (const c of list<RawCredit>(r.crew)) {
    if (c.media_type === "movie" && c.job === "Director") take("director", c);
    else if (c.media_type === "tv" && c.job === "Creator") take("creator", c);
  }
  for (const c of list<RawCredit>(r.cast)) {
    if (c.media_type === "movie" && typeof c.order === "number" && c.order < CAST_LIMIT) take("cast", c);
  }
  return out.sort((a, b) => (a.year === b.year ? 0 : a.year === null ? 1 : b.year === null ? -1 : b.year - a.year));
}

/**
 * A person's films and shows on TMDB (task 8.10, TASK-206): one `/person/{id}/combined_credits` call, asked only
 * when the owner taps *Find their other work*, never on a render.
 */
export async function readPersonCredits(tmdbId: number): Promise<PersonCreditsAnswer> {
  if (!whole(tmdbId)) return { status: "error", reason: "not_found" };
  const a = await get(`person/${tmdbId}/combined_credits`, { language: "en-US" });
  if (a.status !== "ok") return a;
  const body = a.body as { cast?: unknown; crew?: unknown } | null;
  if (!body || (!Array.isArray(body.cast) && !Array.isArray(body.crew))) return { status: "error", reason: "failed" };
  return { status: "ok", credits: toPersonCredits(body) };
}

/** The kinds of availability `title_providers` keeps, in the order TMDB's answer lists them (8.9, D-74). */
export const PROVIDER_KINDS = ["flatrate", "free", "ads", "rent", "buy"] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];
/** One `title_providers` row as TMDB gives it: the provider by name, and how it offers the title. */
export type ProviderRow = { provider: string; kind: ProviderKind };
export type ProvidersAnswer = { status: "ok"; providers: ProviderRow[] } | Failure;
/** The one region where to watch is kept for (8.9): the US. */
export const PROVIDER_REGION = "US";

/**
 * Where a `/{movie|tv}/{id}/watch/providers` answer says the title is offered in one region (task 8.9,
 * TASK-204): its five kinds' providers, each provider and kind once, in the kinds' order and TMDB's order
 * within each. An answer without the region lists nothing: the title is offered nowhere there.
 */
export function toProviders(body: unknown, region: string): ProviderRow[] {
  const results = (body as { results?: unknown } | null)?.results;
  const r = results && typeof results === "object" ? (results as Record<string, unknown>)[region] : null;
  if (!r || typeof r !== "object") return [];
  const seen = new Set<string>();
  return PROVIDER_KINDS.flatMap((kind) => list<{ provider_name?: unknown }>((r as Record<string, unknown>)[kind])
    .flatMap((p) => {
      const provider = str(p.provider_name);
      const key = `${kind}\u0000${provider}`;
      if (!provider || seen.has(key)) return [];
      seen.add(key);
      return [{ provider, kind }];
    }));
}

/**
 * Where a film or a show is offered in a region, from TMDB's `/watch/providers` (JustWatch's data;
 * task 8.9, TASK-204). Asked only on a refresh the owner starts, never on a render.
 */
export async function readProviders(kind: TitleKind, tmdbId: number, region = PROVIDER_REGION): Promise<ProvidersAnswer> {
  if (!whole(tmdbId)) return { status: "error", reason: "not_found" };
  const a = await get(`${kind}/${tmdbId}/watch/providers`, {});
  if (a.status !== "ok") return a;
  // An answer with no results object is a broken one, not "offered nowhere": it must not empty a snapshot.
  const results = (a.body as { results?: unknown } | null)?.results;
  if (!results || typeof results !== "object" || Array.isArray(results)) return { status: "error", reason: "failed" };
  return { status: "ok", providers: toProviders(a.body, region) };
}

/** Shows whose season count one search asks for: TMDB allows about 50 requests a second, and a search lists at most 20 hits. */
export const SEASON_LOOKUPS = 10;

/**
 * How many numbered seasons each of these shows has, for Search's *Watched through* (task 8.2, TASK-185):
 * one `/tv/{id}` read each, in parallel, the first ten only (`SEASON_LOOKUPS`), because `/search/multi`
 * carries no count. It counts the seasons the add itself accepts a *Watched through* up to (Specials,
 * season 0, are never one), so the highest numbered season of the `seasons` list. Nothing is kept
 * (D-215). Never a failure: a show whose read failed, was rate-limited or has no numbered season is left
 * out of the map, and its row adds with *none*.
 */
export async function showSeasons(tmdbIds: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const ids = [...new Set(tmdbIds.filter((id) => whole(id)))].slice(0, SEASON_LOOKUPS);
  await Promise.all(ids.map(async (id) => {
    const a = await get(`tv/${id}`, { language: "en-US" });
    if (a.status !== "ok") return;
    const numbers = list<{ season_number?: unknown }>((a.body as { seasons?: unknown } | null)?.seasons)
      .flatMap((s) => (typeof s.season_number === "number" && Number.isInteger(s.season_number) && s.season_number >= 1 ? s.season_number : []));
    if (numbers.length > 0) out.set(id, Math.max(...numbers));
  }));
  return out;
}

let imageBaseUrl: string | null = null;

/**
 * The image base URL from `/configuration`, read once per server instance and kept; TMDB's
 * documented base while it can't be read (a failure isn't kept, so the next call asks again).
 * A poster is `${base}${size}${poster_path}`, e.g. `w342`.
 */
export async function imageBase(): Promise<string> {
  if (imageBaseUrl) return imageBaseUrl;
  const a = await get("configuration", {});
  const base = a.status === "ok" ? str((a.body as { images?: { secure_base_url?: unknown } } | null)?.images?.secure_base_url) : null;
  if (base?.startsWith("https://")) imageBaseUrl = base.endsWith("/") ? base : `${base}/`;
  return imageBaseUrl ?? DEFAULT_IMAGE_BASE;
}

let genreMap: Map<number, string> | null = null;

/**
 * TMDB's genre names by id, films' and shows' together (`/genre/movie/list`, `/genre/tv/list`), for a
 * search hit's `genreIds` (task 8.2, TASK-184). Read once per server instance and kept, as `imageBase`
 * is (D-215 (2)); while either list can't be read, the names that did answer stand in and nothing is
 * kept, so the next search asks again. Never a failure: a hit whose genre has no name shows none.
 */
export async function genreNames(): Promise<Map<number, string>> {
  if (genreMap) return genreMap;
  const lists = await Promise.all(["genre/movie/list", "genre/tv/list"].map((path) => get(path, { language: "en-US" })));
  const map = new Map<number, string>();
  for (const a of lists) {
    if (a.status !== "ok") continue;
    for (const g of list<Named>((a.body as { genres?: unknown } | null)?.genres)) {
      const id = whole(g.id);
      const name = str(g.name);
      if (id && name && !map.has(id)) map.set(id, name);
    }
  }
  if (lists.every((a) => a.status === "ok")) genreMap = map;
  return map;
}
