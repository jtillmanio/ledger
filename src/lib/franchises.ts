/**
 * Watch's franchises, their routes and words (task 8.5, TASK-194; F-52; frames B28 and B29,
 * design/MR-B2-Watch-screens-2.dc.html). Plain functions, so the server pages and the client pieces share them.
 */

/** The franchise routes (task 8.5, TASK-193): `POST` makes one or accepts an add's offer, `GET` lists them,
 * `/<id>` writes one. */
export const FRANCHISES_API = "/api/watch/franchises";

/** The index, and the franchise's page under it (not `/watch/franchises/[id]`: D-157, the index stays one segment). */
export const FRANCHISES_PATH = "/watch/franchises";
export const franchiseHref = (id: string) => `/watch/franchise/${encodeURIComponent(id)}`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** *9 films and 5 shows*, a kind left out when it has none; *nothing in it yet* for neither. */
export function filmsAndShows(films: number, shows: number): string {
  const parts = [films > 0 ? plural(films, "film", "films") : null, shows > 0 ? plural(shows, "show", "shows") : null]
    .filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(" and ") : "nothing in it yet";
}

/** The index's grey line under a franchise: *3 series · 9 films, 5 shows*. */
export function franchiseCounts(f: { series: number; films: number; shows: number }): string {
  const kinds = [f.films > 0 ? plural(f.films, "film", "films") : null, f.shows > 0 ? plural(f.shows, "show", "shows") : null]
    .filter((p): p is string => p !== null).join(", ");
  const parts = [f.series > 0 ? `${f.series} series` : null, kinds || null].filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(" · ") : "Nothing in it yet";
}

/** A franchise's meter: its share watched, a whole percent; 0 of 0 is empty, never NaN. */
export const percent = (watched: number, total: number) => (total > 0 ? Math.round((watched / total) * 100) : 0);

/** B28's row meta: *film · 1999*, *show · 2022 · 1 / 2* (seasons watched of all, from `show_progress`). */
export function franchiseTitleMeta(t: { kind: "movie" | "tv"; year: number | null; seasons: { watched: number; total: number } | null }): string {
  const parts: string[] = [t.kind === "tv" ? "show" : "film"];
  if (t.year) parts.push(String(t.year));
  if (t.kind === "tv" && t.seasons && t.seasons.total > 0) parts.push(`${t.seasons.watched} / ${t.seasons.total}`);
  return parts.join(" · ");
}

export const FRANCHISES_LEDE = "Films and shows that belong together.";

/** What a franchise is, beside what a shelf is (the mockup's note: *Franchises are not shelves*). */
export const FRANCHISES_ABOUT =
  "A franchise is a fact about the work: Andor is Star Wars whether or not you'd file it there. A film in a TMDB "
  + "collection offers one when you add it; a cross-media franchise you make yourself, since TMDB links films to films, "
  + "never to shows.";
