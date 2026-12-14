/**
 * Watch's title shelves, their words (task 8.6, TASK-202; frames B18, B30 in design/MR-B2-Watch-screens-*.dc.html).
 * Plain functions, so the server pages and the client picker share them.
 */

/** A title shelf's routes (task 8.6, TASK-201; D-229): the book shelves' bodies on `titleId`. */
export const TITLE_SHELVES_API = "/api/watch/shelves";

/** Where a title shelf's page is. */
export const titleShelfHref = (id: string) => `/watch/shelves/${encodeURIComponent(id)}`;

export const TITLE_SHELVES_LEDE = "Films and shows together, in your order.";

/** What a shelf is, beside what a saved view is (the roadmap's *A shelf or a view*). */
export const TITLE_SHELVES_ABOUT =
  "A shelf is yours: it changes only when you change it. A saved view on the list keeps itself current instead.";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A count of titles: *1 title*, *3 titles*. */
export const titlesWord = (n: number) => plural(n, "title", "titles");

/** B30's line under a shelf's name: *6 titles · 4 films, 2 shows*, a kind left out when it has none. */
export function shelfCounts(s: { titles: number; films: number; shows: number }): string {
  if (s.titles === 0) return "Nothing on it yet";
  const kinds = [s.films > 0 ? plural(s.films, "film", "films") : null, s.shows > 0 ? plural(s.shows, "show", "shows") : null]
    .filter(Boolean).join(", ");
  return `${titlesWord(s.titles)} · ${kinds}`;
}

/** B30's grey line under a title on a shelf: what it is and its year, *film · 2016*, *show · 2012*. */
export function titleKindLine(row: { kind: "movie" | "tv"; release_year: number | null }): string {
  return [row.kind === "tv" ? "show" : "film", row.release_year?.toString()].filter(Boolean).join(" · ");
}
