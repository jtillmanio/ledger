/**
 * The group lists' sorts (task 5.47, D-227 (2)): `/progress`, `/books/series`, `/books/universes` and
 * `/books/shelves` each get a *Sort* dropdown in the Library's pattern (2.2e, D-110), its own order first. The
 * names, each one's natural direction, the words for each direction, each list's choices and the URL they live
 * in. The order itself is SQL in the list's query (`listOrder` in `src/db/library-queries.ts`); nothing here touches a
 * row, and nothing is stored (hard rule 2): the URL is the only memory. The lists of books sort through
 * `src/lib/library-sort.ts` (task 5.48).
 *
 * `dir` is the direction of the sort's key, as the Library's: *Most read* opens `desc` (highest share first) and
 * `dir=asc` reverses it. A row with no value for the key (never read, nothing on it) comes last either way.
 */
import { midSentence, type Choice, type Dir } from "@/lib/library-sort";

export type { Dir };

export const LIST_SORTS = ["in-progress", "recent", "name", "most-read", "fewest-left"] as const;
export type ListSort = (typeof LIST_SORTS)[number];

type SortInfo = { name: string; dir: Dir; words: Record<Dir, string> };

export const LIST_SORT_INFO: Record<ListSort, SortInfo> = {
  "in-progress": { name: "In progress first", dir: "asc", words: { asc: "In progress first", desc: "Completed first" } },
  recent: { name: "Recently read", dir: "desc", words: { desc: "Most recent first", asc: "Oldest first" } },
  name: { name: "Name", dir: "asc", words: { asc: "A to Z", desc: "Z to A" } },
  "most-read": { name: "Most read", dir: "desc", words: { desc: "Most read first", asc: "Least read first" } },
  "fewest-left": { name: "Fewest left", dir: "asc", words: { asc: "Fewest left first", desc: "Most left first" } },
};

/** The four group lists. */
export type GroupList = "progress" | "series" | "universes" | "shelves";

/** Each list's choices, its own order today first (its default): Progress the latest read, Series and Universes in
 * progress first, Shelves by name. */
export const LIST_CHOICES: Record<GroupList, readonly ListSort[]> = {
  progress: ["recent", "name", "most-read", "fewest-left"],
  series: ["in-progress", "recent", "name", "most-read", "fewest-left"],
  universes: ["in-progress", "recent", "name", "most-read", "fewest-left"],
  shelves: ["name", "recent", "most-read", "fewest-left"],
};

export const listDefault = (list: GroupList): ListSort => LIST_CHOICES[list][0];

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);

/**
 * `?sort=` and `?dir=` as a list reads them. A missing `dir` is the sort's own; a sort the list doesn't offer (a
 * hand-edited link, another list's sort) or an unknown `dir` is the list's default, never an error, as the
 * Library's `parseSort`. An array (a repeated parameter) reads its first value.
 */
export function parseListSort(list: GroupList, sort?: unknown, dir?: unknown): { sort: ListSort; dir: Dir } {
  const s = first(sort);
  const d = first(dir);
  const fallback = { sort: listDefault(list), dir: LIST_SORT_INFO[listDefault(list)].dir };
  const known = LIST_CHOICES[list].find((k) => k === s);
  if (s !== undefined && !known) return fallback;
  if (d !== undefined && d !== "asc" && d !== "desc") return fallback;
  const chosen = known ?? fallback.sort;
  return { sort: chosen, dir: (d as Dir | undefined) ?? LIST_SORT_INFO[chosen].dir };
}

/** What each list keeps beside the order: Progress its tab and medium, Series and Universes their cut. */
export type ListParams = { tab?: string; medium?: string; show?: string };

const PATH: Record<GroupList, string> = {
  progress: "/progress", series: "/books/series", universes: "/books/universes", shelves: "/books/shelves",
};

/**
 * A link to a list: its own parameters (`?tab=` and `?medium=` on Progress, `?show=` on Series and Universes,
 * each only when set and not its default), then the sort and direction, each left out when it is the list's
 * default, so a plain link stays the bare path. Every chip and tab of the list builds its link here, so none drops
 * the order. `named` keeps the sort even when it is the default: a choice in the dropdown names the sort chosen
 * (`?sort=name` on Shelves, whose default it is), so the URL says what was picked.
 */
export function listHref(list: GroupList, params: ListParams, sort?: ListSort, dir?: Dir, named = false): string {
  const qs = new URLSearchParams();
  if (list === "progress") {
    if (params.tab && params.tab !== "middle") qs.set("tab", params.tab);
    if (params.medium && params.medium !== "all") qs.set("medium", params.medium);
  } else if (list !== "shelves" && params.show === "all") {
    qs.set("show", "all");
  }
  const order = parseListSort(list, sort, dir);
  if (named || order.sort !== listDefault(list)) qs.set("sort", order.sort);
  if (order.dir !== LIST_SORT_INFO[order.sort].dir) qs.set("dir", order.dir);
  const search = qs.toString();
  return search ? `${PATH[list]}?${search}` : PATH[list];
}

/** The sort's name for a direction: *Most recent first*. */
export const listDirWords = (sort: ListSort, dir: Dir) => LIST_SORT_INFO[sort].words[dir];

/**
 * The *Sort* dropdown's choices: the list's sorts, each opening in its own direction, then the two directions of
 * the sort now chosen, as the Library's dropdown has them. Each names its sort in the URL, the default too. A
 * direction whose words are a sort's name (*In progress first*) isn't listed twice: the sort's own line is it.
 */
export function listSortChoices(list: GroupList, params: ListParams, sort: ListSort, dir: Dir): Choice[] {
  const sorts = LIST_CHOICES[list].map((s) => ({
    label: LIST_SORT_INFO[s].name, href: listHref(list, params, s, LIST_SORT_INFO[s].dir, true), current: s === sort,
  }));
  const natural = LIST_SORT_INFO[sort].dir;
  const dirs = ([natural, natural === "asc" ? "desc" : "asc"] as Dir[])
    .map((d) => ({ label: listDirWords(sort, d), href: listHref(list, params, sort, d, true), current: d === dir }))
    .filter((c) => !sorts.some((s) => s.label === c.label))
    .map((c, n) => (n === 0 ? { ...c, divider: true } : c));
  return [...sorts, ...dirs];
}

/** A sort whose name is its own direction's words (*In progress first*): its chip names the direction instead. */
const namedByWords = (sort: ListSort) => LIST_SORT_INFO[sort].name === LIST_SORT_INFO[sort].words[LIST_SORT_INFO[sort].dir];

/** The *Sort* chip's text: *Sort: Name*; *Sort: Completed first* for *In progress first* reversed. */
export const listSortChipText = (sort: ListSort, dir: Dir = LIST_SORT_INFO[sort].dir) =>
  `Sort: ${namedByWords(sort) ? listDirWords(sort, dir) : LIST_SORT_INFO[sort].name}`;

/** The chip's name for assistive tech: its text and the way the list runs, *Sort: Name, A to Z*; a sort named by
 * its direction says it once (*Sort: In progress first*). */
export const listSortChipName = (sort: ListSort, dir: Dir) =>
  namedByWords(sort) ? listSortChipText(sort, dir) : `${listSortChipText(sort, dir)}, ${midSentence(listDirWords(sort, dir))}`;
