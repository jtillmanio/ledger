/**
 * The watch list's filters (task 8.3, TASK-188; F-51; D-110): the one place `?kind=…&genre=…` is read and
 * written, as `src/lib/library-sort.ts` is for the Library. The read is SQL in `watchList`
 * (`src/db/watch-queries.ts`); nothing here touches a row.
 *
 * The shape is `WatchFilter`, and TASK-189 stores exactly that as a saved view's `filters`. Every key is
 * optional and combinable:
 *
 * - `kind=movie|tv`: films or shows.
 * - `genre=<name>`, repeatable: a title must carry every genre named (`genres @> …`).
 * - `network=<name>`, `studio=<name>`: a title lists it (`networks @> …`, `studios @> …`).
 * - `provider=<name>`: a title streams there in its latest US snapshot (task 8.9, TASK-205; flatrate, free or
 *   ads, never rent or buy).
 * - `person=<people.id>` with an optional `role=director|creator|cast`: a title credits that person, in that
 *   role when one is given (cast is TMDB's top ten, `CAST_LIMIT`).
 * - `length=<band>`: a band that belongs to the kind, so it needs a `kind`.
 *
 * A value this file doesn't know is dropped, never an error: a stale or hand-edited link still opens the list.
 */

import type { UpNextFilter, UpNextRow } from "@/db/watch-queries";

/** Where the list is: /watch/list, since 8.7 (TASK-196) made /watch the dashboard. Every list link reads it. */
export const WATCH_LIST_PATH = "/watch/list";

export type WatchKind = "movie" | "tv";
export const WATCH_ROLES = ["director", "creator", "cast"] as const;
export type WatchRole = (typeof WATCH_ROLES)[number];

/** A film's runtime in minutes, a show's seasons in `show_progress.total_seasons`: each band is `[min, max]`, inclusive, `null` open. */
export const WATCH_BANDS = {
  movie: {
    "under-2h": { words: "Under 2h", min: null, max: 119 },
    "2-3h": { words: "2–3h", min: 120, max: 180 },
    "over-3h": { words: "Over 3h", min: 181, max: null },
  },
  tv: {
    "1": { words: "One season", min: 1, max: 1 },
    "2-4": { words: "2–4 seasons", min: 2, max: 4 },
    "5-plus": { words: "5+ seasons", min: 5, max: null },
  },
} as const;

export type FilmBand = keyof (typeof WATCH_BANDS)["movie"];
export type ShowBand = keyof (typeof WATCH_BANDS)["tv"];
export type LengthBand = FilmBand | ShowBand;

export type WatchFilter = {
  kind?: WatchKind;
  /** Every one a title must carry. */
  genres?: string[];
  network?: string;
  studio?: string;
  /** A service where to watch says it streams on: *Netflix*. */
  provider?: string;
  /** A `people.id`, `person-525`. */
  person?: string;
  role?: WatchRole;
  length?: LengthBand;
};

/** The person field asks from this many characters: our own catalog, so two, as the plan sheet's search (D-189). */
export const PERSON_QUERY_MIN = 2;

/** What a hand-written link can't make the query do: a name longer than this, or more genres than this, is dropped. */
const MAX_NAME = 80;
const MAX_GENRES = 8;
const PERSON_ID = /^person-\d+$/;

type ParamsLike = URLSearchParams | Record<string, string | string[] | undefined>;

function all(params: ParamsLike, key: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key);
  const v = params[key];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

/** The first non-empty value of `key`, trimmed, within the name cap; else undefined. */
function name(params: ParamsLike, key: string): string | undefined {
  const v = all(params, key).map((s) => s.trim()).find((s) => s !== "");
  return v && v.length <= MAX_NAME ? v : undefined;
}

/** The bands a kind offers, in order, with their words. */
export function lengthBands(kind: WatchKind): { band: LengthBand; words: string }[] {
  return Object.entries(WATCH_BANDS[kind]).map(([band, b]) => ({ band: band as LengthBand, words: b.words }));
}

/** The band's `[min, max]` for a kind, or null when the band isn't one of that kind's. */
export function bandRange(kind: WatchKind, band: LengthBand): { min: number | null; max: number | null } | null {
  const bands = WATCH_BANDS[kind] as Record<string, { min: number | null; max: number | null }>;
  const b = Object.hasOwn(bands, band) ? bands[band] : undefined;
  return b ? { min: b.min, max: b.max } : null;
}

/**
 * `searchParams` (the page's) or `URLSearchParams` (the browser's) as a filter. Unknown values are dropped; a
 * length band with no kind, or one of the other kind's, is ignored; a role with no person is ignored.
 */
export function parseWatchFilter(params: ParamsLike): WatchFilter {
  const filter: WatchFilter = {};
  const kind = all(params, "kind").find((k) => k === "movie" || k === "tv") as WatchKind | undefined;
  if (kind) filter.kind = kind;

  const genres = [...new Set(all(params, "genre").map((g) => g.trim()).filter((g) => g !== "" && g.length <= MAX_NAME))];
  if (genres.length) filter.genres = genres.slice(0, MAX_GENRES);

  const network = name(params, "network");
  if (network) filter.network = network;
  const studio = name(params, "studio");
  if (studio) filter.studio = studio;
  const provider = name(params, "provider");
  if (provider) filter.provider = provider;

  const person = all(params, "person").find((p) => PERSON_ID.test(p));
  if (person) {
    filter.person = person;
    const role = all(params, "role").find((r) => (WATCH_ROLES as readonly string[]).includes(r)) as WatchRole | undefined;
    if (role) filter.role = role;
  }

  const length = all(params, "length")[0] as LengthBand | undefined;
  if (kind && length && bandRange(kind, length)) filter.length = length;
  return filter;
}

/**
 * A link to the list with `filter`: only what is set, in one fixed order, so the same filter is always the same
 * link and an empty one is the bare path. A band with no kind, or the other kind's, is left out as the parser
 * would drop it.
 */
export function watchFilterHref(filter: WatchFilter): string {
  const qs = new URLSearchParams();
  if (filter.kind) qs.set("kind", filter.kind);
  for (const g of filter.genres ?? []) qs.append("genre", g);
  if (filter.network) qs.set("network", filter.network);
  if (filter.studio) qs.set("studio", filter.studio);
  if (filter.provider) qs.set("provider", filter.provider);
  if (filter.person) {
    qs.set("person", filter.person);
    if (filter.role) qs.set("role", filter.role);
  }
  if (filter.kind && filter.length && bandRange(filter.kind, filter.length)) qs.set("length", filter.length);
  const search = qs.toString();
  return search ? `${WATCH_LIST_PATH}?${search}` : WATCH_LIST_PATH;
}

/** Whether anything narrows the list. */
export const isFiltered = (filter: WatchFilter): boolean => watchFilterHref(filter) !== WATCH_LIST_PATH;

/**
 * A saved view's link (task 8.3, TASK-190): `?view=<id>` and nothing else, since the view holds its own filters
 * (TASK-189). A filter chip changed inside a view links to the plain list with that filter (`watchFilterHref`):
 * a view's filters change only by saving another view.
 */
export const watchViewHref = (id: string) => `${WATCH_LIST_PATH}?view=${encodeURIComponent(id)}`;

/**
 * A view's filters in words, for its count line (frame B16: *9 in Sunday films: Film · Drama, Thriller · under
 * 2 h, plus 2 added by hand.*): the kind, the genres, the network, the studio, the service, the person (by `personName`, the
 * facets' read of the id) and the length band, in the link's order; null when nothing filters.
 */
export function filterWords(filter: WatchFilter, personName?: string | null): string | null {
  const parts = [
    filter.kind === "movie" ? "Film" : filter.kind === "tv" ? "TV" : null,
    filter.genres?.length ? filter.genres.join(", ") : null,
    filter.network ?? null,
    filter.studio ?? null,
    filter.provider ?? null,
    filter.person ? (personName ?? null) : null,
    filter.kind && filter.length ? (lengthBands(filter.kind).find((b) => b.band === filter.length)?.words ?? null) : null,
  ].filter((p): p is string => Boolean(p));
  return parts.length ? parts.join(" · ") : null;
}

/** The id `?view=` names, or undefined: the first non-empty value, within the id's cap (`MAX_ID`'s 300). */
export function parseViewId(params: ParamsLike): string | undefined {
  const v = all(params, "view").map((s) => s.trim()).find((s) => s !== "");
  return v && v.length <= 300 ? v : undefined;
}

/** The filter with `genre` added when it isn't on, taken off when it is. */
export function toggleGenre(filter: WatchFilter, genre: string): WatchFilter {
  const on = filter.genres ?? [];
  const genres = on.includes(genre) ? on.filter((g) => g !== genre) : [...on, genre];
  const { genres: _drop, ...rest } = filter;
  void _drop;
  return genres.length ? { ...rest, genres } : rest;
}

/**
 * The filter with a kind chosen. Changing the kind drops a length band, which belongs to the one kind; the
 * other filters stay (a genre or a studio means the same to a film and a show).
 */
export function withKind(filter: WatchFilter, kind: WatchKind | undefined): WatchFilter {
  const { kind: _k, length: _l, ...rest } = filter;
  void _k;
  void _l;
  return kind ? { ...rest, kind } : rest;
}

/** The filter with one key set, or taken off when `value` is undefined. */
export function withValue<K extends "network" | "studio" | "provider" | "length">(filter: WatchFilter, key: K, value: WatchFilter[K] | undefined): WatchFilter {
  const { [key]: _gone, ...rest } = filter;
  void _gone;
  return value === undefined ? rest : { ...rest, [key]: value };
}

/** The filter with a person (and the role they were chosen in) set, or taken off when `person` is undefined. */
export function withPerson(filter: WatchFilter, person?: { id: string; role: WatchRole }): WatchFilter {
  const { person: _p, role: _r, ...rest } = filter;
  void _p;
  void _r;
  return person ? { ...rest, person: person.id, role: person.role } : rest;
}

/** A chip's text with its count: *Genre · 2* when two are on, the bare label when none. */
export const countedLabel = (label: string, n: number): string => (n > 0 ? `${label} · ${n}` : label);

// --- The dashboard's Up next (task 8.7, TASK-196): its own two keys on /watch, and where its verbs go. ---

/** Where a title's sheet is (D-223). */
export const titleHref = (id: string) => `/watch/title/${encodeURIComponent(id)}`;

/** The dashboard's own link for a filter of Up next: `/watch?kind=tv&genre=Drama`, the bare `/watch` for none. */
export function upNextHref(filter: UpNextFilter): string {
  const qs = new URLSearchParams();
  if (filter.kind) qs.set("kind", filter.kind);
  if (filter.genre) qs.set("genre", filter.genre);
  const search = qs.toString();
  return search ? `/watch?${search}` : "/watch";
}

/** The watch status screen (task 8.8, TASK-198): its three tabs are `?tab=`, as comics' and books' are. */
export const WATCH_STATUS_PATH = "/watch/status";

/**
 * The status screen's Up next with a filter (task 8.8, TASK-198): `/watch/status?tab=next&kind=tv&genre=Drama`,
 * the same two keys as the dashboard's (`upNextHref`), so `parseUpNext` reads both.
 */
export function statusNextHref(filter: UpNextFilter): string {
  const qs = new URLSearchParams({ tab: "next" });
  if (filter.kind) qs.set("kind", filter.kind);
  if (filter.genre) qs.set("genre", filter.genre);
  return `${WATCH_STATUS_PATH}?${qs}`;
}

/** Reads `?kind=&genre=` as Up next takes them; anything else is dropped, never an error. */
export function parseUpNext(params: Record<string, string | string[] | undefined>): UpNextFilter {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  const kind = one(params.kind);
  const genre = one(params.genre);
  return {
    ...(kind === "movie" || kind === "tv" ? { kind } : {}),
    ...(genre && genre.length <= 80 ? { genre } : {}),
  };
}

/** A show's season on its own sheet or page (task 8.4, TASK-192), under the title's (D-223). */
export const seasonHref = (id: string, n: number | string) => `${titleHref(id)}/season/${n}`;

/** A season number from a route's `[n]`: a whole number from 1 (no sign, no leading zero, no fraction), else null. */
export function parseSeasonNumber(raw: string): number | null {
  return /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : null;
}

/** *Start S3* opens the show's season 3 on its own sheet (task 8.4, TASK-192); a film's *Start* its sheet. */
export const startHref = (row: Pick<UpNextRow, "kind" | "id" | "next_season">) =>
  row.kind === "tv" && row.next_season !== null ? seasonHref(row.id, row.next_season) : titleHref(row.id);

/** The verb's words and its name, which holds them and the title (axe's label-content-name-mismatch). */
export function startVerb(row: Pick<UpNextRow, "kind" | "name" | "next_season">) {
  const label = row.kind === "tv" && row.next_season !== null ? `Start S${row.next_season}` : "Start";
  return { label, name: `${label}, ${row.name}` };
}
