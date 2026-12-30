// The planning sheet's filters (task 5.58, F-65, D-253): genre, tag, length, what you own, and standalone or series,
// and since 5.60 the recipe slot no other filter says (*A reread*, *A new author*). One choice each; they combine, so a book must meet every one in force. None is stored. This is the one place their
// shape, their words in a URL and the length bands are said: the routes parse with it, the reads (`filterTests` in src/db/query-parts.ts)
// filter by it, and the sheet builds its query from it. No database import, so a component can use it.

/**
 * The length bands, in words, each end included: *Short* is under 80k, *Medium* to 150k, *Long* above. The recipe
 * (5.60) and the draft (5.61) read these too. A book whose length isn't known is in none.
 */
export const PLAN_LENGTHS = {
  short: { from: 0, to: 79_999 },
  medium: { from: 80_000, to: 150_000 },
  long: { from: 150_001, to: null },
} as const satisfies Record<string, { from: number; to: number | null }>;
export type PlanLength = keyof typeof PLAN_LENGTHS;
const LENGTH_NAMES = Object.keys(PLAN_LENGTHS) as PlanLength[];

/** The band `words` is in, or null when the length isn't known. */
export function planLengthOf(words: number | null): PlanLength | null {
  if (words === null) return null;
  return LENGTH_NAMES.find((l) => PLAN_LENGTHS[l].to === null || words <= PLAN_LENGTHS[l].to) ?? null;
}

/** *Own it*: on paper, as an audiobook, or Calibre's ebook (D-132), the Library's words for them. */
export const PLAN_OWNED = ["physical", "audio", "ebook"] as const;
export type PlanOwned = (typeof PLAN_OWNED)[number];

export const PLAN_SERIES = ["standalone", "series"] as const;
export type PlanSeries = (typeof PLAN_SERIES)[number];

/**
 * The recipe's slots (5.60) that none of 5.58's filters says, set only by an open slot, never drawn in the Filter
 * panel: `reread` lists Read books, `new_author` books whose author you had read nothing by before the target.
 */
export const PLAN_SLOTS = ["reread", "new_author"] as const;
export type PlanSlot = (typeof PLAN_SLOTS)[number];
export const PLAN_SLOT_WORDS: Record<PlanSlot, string> = { reread: "A reread", new_author: "A new author" };

/** What is in force; null is *any*. */
export type PlanFilters = {
  /** A whole path, at any level and in any case: `Fantasy` finds `Fantasy.Epic Fantasy` (D-98). */
  genre: string | null;
  /** One of Calibre's tags (`books.subjects`), in any case. */
  tag: string | null;
  length: PlanLength | null;
  own: PlanOwned | null;
  series: PlanSeries | null;
  slot: PlanSlot | null;
};

export const NO_PLAN_FILTERS: PlanFilters = { genre: null, tag: null, length: null, own: null, series: null, slot: null };

/** The longest text a filter, a tag search or a page's book id may be. */
export const PLAN_TEXT_MAX = 200;

/** A filter's choices, in words: *short, medium or long*. */
const either = (choices: readonly string[]) => `${choices.slice(0, -1).join(", ")} or ${choices.at(-1)}`;

/**
 * The filters a request's query names: `genre`, `tag`, `length`, `own`, `series` and `slot`, or null with none. `others` are
 * the route's own parameters; any name in neither, a filter given twice, a blank or overlong one, or a choice that
 * isn't one of its words is an `error`, the route's 400, so a misspelt filter is never an unfiltered answer.
 */
export function parsePlanFilters(
  params: URLSearchParams, others: readonly string[],
): { filters: PlanFilters | null } | { error: string } {
  const filters: PlanFilters = { ...NO_PLAN_FILTERS };
  let any = false;
  for (const name of new Set(params.keys())) {
    if (others.includes(name)) continue;
    if (!Object.hasOwn(filters, name)) return { error: `${name} is not a filter` };
    const given = params.getAll(name);
    if (given.length > 1) return { error: `${name} is given once` };
    const value = given[0].trim();
    if (value === "" || value.length > PLAN_TEXT_MAX) return { error: `${name} is 1 to ${PLAN_TEXT_MAX} characters` };
    const choices: readonly string[] | null =
      name === "length" ? LENGTH_NAMES : name === "own" ? PLAN_OWNED : name === "series" ? PLAN_SERIES
        : name === "slot" ? PLAN_SLOTS : null;
    if (choices && !choices.includes(value)) return { error: `${name} is ${either(choices)}` };
    Object.assign(filters, { [name]: value });
    any = true;
  }
  return { filters: any ? filters : null };
}

/** The filters in the order the sheet draws them, and the order they are named in. */
export const PLAN_FILTER_KEYS = ["genre", "tag", "length", "own", "series", "slot"] as const;
export type PlanFilterKey = (typeof PLAN_FILTER_KEYS)[number];

/** The choices' words as the sheet says them (task 5.58, TASK-296): *Paper* for `physical`, never *Physical* here. */
export const PLAN_LENGTH_WORDS: Record<PlanLength, string> = { short: "Short", medium: "Medium", long: "Long" };
export const PLAN_OWN_WORDS: Record<PlanOwned, string> = { physical: "Paper", audio: "Audiobook", ebook: "Ebook" };
export const PLAN_SERIES_WORDS: Record<PlanSeries, string> = { standalone: "Standalone", series: "In a series" };

/** True when any filter is in force. */
export function hasPlanFilters(filters: PlanFilters): boolean {
  return PLAN_FILTER_KEYS.some((k) => filters[k] !== null);
}

/** How many filters are in force. */
export function planFilterCount(filters: PlanFilters): number {
  return PLAN_FILTER_KEYS.filter((k) => filters[k] !== null).length;
}

/**
 * The filters in force, in the order the sheet names them (genre, tag, length, own, series, slot), each with its word. A
 * genre is named by `genreName`, which the sheet takes from the counts' answer (its `name`): the app never splits a
 * path itself (D-98), so until that answer is in, a genre is named by its whole path.
 */
export function planFilterWords(filters: PlanFilters, genreName?: string | null): { key: PlanFilterKey; word: string }[] {
  const words: { key: PlanFilterKey; word: string }[] = [];
  if (filters.genre !== null) words.push({ key: "genre", word: genreName ?? filters.genre });
  if (filters.tag !== null) words.push({ key: "tag", word: filters.tag });
  if (filters.length !== null) words.push({ key: "length", word: PLAN_LENGTH_WORDS[filters.length] });
  if (filters.own !== null) words.push({ key: "own", word: PLAN_OWN_WORDS[filters.own] });
  if (filters.series !== null) words.push({ key: "series", word: PLAN_SERIES_WORDS[filters.series] });
  if (filters.slot !== null) words.push({ key: "slot", word: PLAN_SLOT_WORDS[filters.slot] });
  return words;
}

/** Words as a sentence part: *Horror*, *Horror and Audiobook*, *A, B and C*. */
export function planFilterSentence(words: readonly string[]): string {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** The query string the sheet appends to a read: each filter in force, encoded, led by `&`; nothing with none. */
export function planFilterQuery(filters: PlanFilters): string {
  return PLAN_FILTER_KEYS.flatMap((k) => {
    const value = filters[k];
    return value === null ? [] : [`&${k}=${encodeURIComponent(value)}`];
  }).join("");
}
