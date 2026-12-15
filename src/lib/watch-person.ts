/**
 * The person page's words and counts (task 8.10, TASK-206; F-54, frame B31): pure, so the page, its links and the
 * tests share them. Nothing here is stored: the counts are worked out from the rows `watchPerson` reads (hard
 * rule 2).
 */

export type PersonRole = "director" | "creator" | "cast";

/** A person's page: every director, creator and cast member has one (`people.id`, e.g. `person-525`). */
export const personHref = (id: string) => `/watch/person/${encodeURIComponent(id)}`;

/** The roles in the page's order, each with its group heading and its words in the lede. */
export const ROLES: { role: PersonRole; heading: string; noun: string }[] = [
  { role: "director", heading: "Director", noun: "a director" },
  { role: "creator", heading: "Creator", noun: "a creator" },
  { role: "cast", heading: "Cast", noun: "cast" },
];

/** Watched, as `franchise_progress` counts it: a film `watched`, a show `watched` or `caught_up` (everything out so
 * far seen). */
export const isWatched = (status: string) => status === "watched" || status === "caught_up";

type Row = { role: PersonRole; id: string; status: string };

/** One role's group: its rows in the order read, and `watched / listed` over them. */
export type RoleGroup<T extends Row> = { role: PersonRole; heading: string; rows: T[]; watched: number; listed: number };

/** The rows by role, in `ROLES` order, a role with no title left out. */
export function personGroups<T extends Row>(rows: T[]): RoleGroup<T>[] {
  return ROLES.flatMap(({ role, heading }) => {
    const mine = rows.filter((r) => r.role === role);
    if (mine.length === 0) return [];
    return [{ role, heading, rows: mine, watched: mine.filter((r) => isWatched(r.status)).length, listed: mine.length }];
  });
}

/** The page's own figure: `watched / listed` over the distinct titles, so a title in two roles counts once. */
export function personTotals(rows: Row[]): { watched: number; listed: number } {
  const titles = new Map(rows.map((r) => [r.id, r.status]));
  return { watched: [...titles.values()].filter(isWatched).length, listed: titles.size };
}

/** The ids of the titles in page order, each once (its first role's place): what *Add these to a shelf…* sends. */
export const pageOrder = (rows: Row[]) => [...new Set(rows.map((r) => r.id))];

/** The lede under the name: *In your watchlist as a director and cast.* (B31), or the empty state's words. */
export function personLede(groups: { role: PersonRole }[]): string {
  if (groups.length === 0) return "Nothing in your watchlist credits them now.";
  const nouns = ROLES.filter((r) => groups.some((g) => g.role === r.role)).map((r) => r.noun);
  const words = nouns.length === 1 ? nouns[0] : `${nouns.slice(0, -1).join(", ")} and ${nouns[nouns.length - 1]}`;
  return `In your watchlist as ${words}.`;
}

/** A row's grey line under its title: `2021 · film` (B31). */
export const personRowLine = (r: { kind: "movie" | "tv"; release_year: number | null }) =>
  [r.release_year?.toString(), r.kind === "tv" ? "show" : "film"].filter(Boolean).join(" · ");
