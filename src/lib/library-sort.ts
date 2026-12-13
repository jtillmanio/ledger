/**
 * The Library's sorts (task 2.2e, D-110): the names, each one's natural
 * direction, the words for each direction, and the URL they live in. The order
 * itself is SQL in `listBooks`; nothing here touches a row.
 *
 * `dir` is the direction of the sort's key, so `length` is `desc` by default
 * (longest first) and `dir=asc` reverses it. A book with no value for the key
 * comes last in either direction (`.claude/rules/schema.md`).
 */
export const SORTS = ["series", "title", "author", "length", "published", "finished", "plan"] as const;
export type Sort = (typeof SORTS)[number];
export type Dir = "asc" | "desc";

type SortInfo = {
  /** The option's name in the Sort select. */
  name: string;
  /** The direction a sort opens in. */
  dir: Dir;
  /** What each direction reads as, in the link that reverses it. */
  words: Record<Dir, string>;
};

export const SORT_INFO: Record<Sort, SortInfo> = {
  series: { name: "Series", dir: "asc", words: { asc: "A–Z", desc: "Z–A" } },
  title: { name: "Title", dir: "asc", words: { asc: "A–Z", desc: "Z–A" } },
  author: { name: "Author", dir: "asc", words: { asc: "A–Z", desc: "Z–A" } },
  length: { name: "Length", dir: "desc", words: { desc: "Longest first", asc: "Shortest first" } },
  published: { name: "Published", dir: "desc", words: { desc: "Newest first", asc: "Oldest first" } },
  finished: { name: "Finished", dir: "desc", words: { desc: "Most recent first", asc: "Oldest first" } },
  plan: { name: "Plan order", dir: "asc", words: { asc: "First to last", desc: "Last to first" } },
};

export const DEFAULT_SORT: { sort: Sort; dir: Dir } = { sort: "series", dir: "asc" };

/**
 * `?sort=` and `?dir=` as the Library reads them. A missing `dir` is the
 * sort's own; an unknown `sort` or `dir` is the default order, never an error
 * (a hand-edited or stale link still opens the list).
 */
export function parseSort(sort?: unknown, dir?: unknown): { sort: Sort; dir: Dir } {
  const known = SORTS.find((s) => s === sort);
  if (sort !== undefined && !known) return DEFAULT_SORT;
  if (dir !== undefined && dir !== "asc" && dir !== "desc") return DEFAULT_SORT;
  const chosen = known ?? DEFAULT_SORT.sort;
  return { sort: chosen, dir: dir ?? SORT_INFO[chosen].dir };
}

export const otherDir = (dir: Dir): Dir => (dir === "asc" ? "desc" : "asc");

/** The sort's name for a direction: *Longest first*. */
export const dirWords = (sort: Sort, dir: Dir) => SORT_INFO[sort].words[dir];

/** "Shortest first" reads mid-sentence in lower case; "A–Z" keeps its capitals. */
export const midSentence = (words: string) => (/^[A-Z][a-z]/.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words);

/** The reverse link's name: it says which way the list runs now and where it would go. */
export function reverseName(sort: Sort, dir: Dir): string {
  return `${dirWords(sort, dir)}; reverse to ${midSentence(dirWords(sort, otherDir(dir)))}`;
}

export type LibraryParams = {
  /** `owned` is the *Owned* filter (task 5.17, D-132): `physical`, `audio`, `ebook` or `none`. */
  status?: string; level?: string; genre?: string; owned?: string; q?: string;
  /** The filters a search replaced (task 5.24), as their own query string; clearing the search puts them back. */
  was?: string;
  series?: string;
  sort?: Sort; dir?: Dir;
};

/** The filters a search replaces and clearing it puts back (task 5.24): the order and the search itself stay. */
const FILTERS = ["status", "level", "genre", "owned"] as const;
type Filters = Pick<LibraryParams, (typeof FILTERS)[number]>;

/** `was` back into the filters it holds: only the four it can hold, whatever else a hand-edited link put in it. */
export function parseWas(was: string | undefined): Filters {
  return pick(Object.fromEntries(new URLSearchParams(was ?? "")));
}

/**
 * Where the Library's search box goes (task 5.24): a search runs over the whole Library, whatever was chosen.
 * Starting one (a query where the URL had none) moves the chosen filters into `was` and drops them, so every
 * status is searched; a chip tapped then narrows the matches. Typing on keeps `was` and those chips. Clearing
 * it (an empty query) drops the search and puts back the filters `was` holds, in place of the chips tapped
 * since. The order stays throughout. In the URL, so a reload and Back show the same list.
 */
export function searchHref(current: LibraryParams, query: string): string {
  const { sort, dir, series } = current;
  // A search started with nothing chosen left no `was`: clearing it drops the chips tapped since, too.
  if (!query) return libraryHref({ ...(current.q ? parseWas(current.was) : pick(current)), series, sort, dir });
  if (current.q) return libraryHref({ ...current, q: query });
  const chosen = new URLSearchParams(Object.entries(pick(current)) as [string, string][]).toString();
  return libraryHref({ q: query, was: chosen || undefined, series, sort, dir });
}

/** The filters set in `params`, and only those. */
function pick(params: LibraryParams): Filters {
  return Object.fromEntries(FILTERS.flatMap((k) => (params[k] ? [[k, params[k]!]] : []))) as Filters;
}

/**
 * A link into the Library: only what is set, in one fixed order, with the
 * sort and direction left out when they are the defaults, so a plain link
 * stays `/books/list`. Every filter link and the search box build theirs here,
 * so none drops the sort.
 */
export function libraryHref(params: LibraryParams): string {
  const qs = new URLSearchParams();
  for (const k of ["status", "level", "genre", "owned", "q", "was", "series"] as const) {
    if (params[k]) qs.set(k, params[k]);
  }
  const { sort, dir } = parseSort(params.sort, params.dir);
  if (sort !== DEFAULT_SORT.sort) qs.set("sort", sort);
  if (dir !== SORT_INFO[sort].dir) qs.set("dir", dir);
  const search = qs.toString();
  return search ? `/books/list?${search}` : "/books/list";
}

/**
 * A genre chip's link (task 4.5b, D-124): the genre on top of the status and
 * the To read level already chosen, so *To read · On deck* then *Fantasy*
 * lists Fantasy's On deck books instead of the whole Library. The sort and
 * the *Owned* filter (task 5.17) ride along as on every chip, and so does a
 * search with what it replaced (task 5.24): a genre tapped while searching
 * narrows the matches. (Before 5.24 a genre chip dropped the search.)
 */
export function genreChipHref(current: Pick<LibraryParams, "status" | "level" | "owned" | "q" | "was" | "sort" | "dir">, genre: string): string {
  const { status, level, owned, q, was, sort, dir } = current;
  return libraryHref({ status, level, genre, owned, q, was: q ? was : undefined, sort, dir });
}

/** One line in a dropdown chip's list (task 6.24, MR-D20): a link into the Library, and whether it is the choice made. */
export type Choice = { label: string; href: string; current: boolean; divider?: boolean };

/** The *Owned* values (task 5.17, D-132) with their words; `undefined` is no filter, *Any*. */
const OWNED_WORDS: [string | undefined, string][] = [
  [undefined, "Any"], ["physical", "Physical"], ["audio", "Audiobook"], ["ebook", "Ebook"], ["none", "Not owned"],
];

/**
 * The *Owned* dropdown's choices: every other filter, the search and the order ride along, as on every chip.
 * Built where the list is drawn, in the browser, so they are not in the page's HTML or its payload until the
 * dropdown opens (the route's byte budget, D-175). A value the page doesn't know is no filter: *Any*.
 */
export function ownedChoices(params: LibraryParams): Choice[] {
  const now = OWNED_WORDS.some(([o]) => o === params.owned) ? params.owned : undefined;
  return OWNED_WORDS.map(([o, label]) => ({ label, href: libraryHref({ ...params, owned: o }), current: o === now }));
}

/** The *Owned* chip's text: *Owned: Any*, *Owned: Not owned*. */
export const ownedChipText = (owned?: string) => `Owned: ${OWNED_WORDS.find(([o]) => o === owned)?.[1] ?? "Any"}`;

/**
 * The *Sort* dropdown's choices: the seven sorts, each opening in its own direction, then the two directions of the
 * sort now chosen (the old reverse link's two ends: the chip row has no room for a third chip).
 */
export function sortChoices(params: LibraryParams, sort: Sort, dir: Dir): Choice[] {
  const sorts = SORTS.map((s) => ({
    label: SORT_INFO[s].name, href: libraryHref({ ...params, sort: s, dir: SORT_INFO[s].dir }), current: s === sort,
  }));
  const dirs = ([SORT_INFO[sort].dir, otherDir(SORT_INFO[sort].dir)] as Dir[]).map((d, n) => ({
    label: dirWords(sort, d), href: libraryHref({ ...params, sort, dir: d }), current: d === dir, ...(n === 0 && { divider: true }),
  }));
  return [...sorts, ...dirs];
}

/** The *Sort* chip's text: *Sort: Length*. */
export const sortChipText = (sort: Sort) => `Sort: ${SORT_INFO[sort].name}`;

/** The *Sort* chip's name for assistive tech: its text and the way the list runs, *Sort: Length, longest first*. */
export const sortChipName = (sort: Sort, dir: Dir) => `${sortChipText(sort)}, ${midSentence(dirWords(sort, dir))}`;
