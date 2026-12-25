// The plan rail's layout (task 2.2b, F-22, D-37, D-38, M-07; docs/04-design.md § 6). No React and no
// database: given a quarter's books in your order, it says where each block sits along its column
// (or along the strip), how much of it is past the capacity rule, and which small neighbours fold
// into one stack. Sizes are CSS px at `length`, the drawing the phone makes; the component turns
// them into fractions of the column, so the same markup scales between 230px and 300px.
import { quarterName } from "@/lib/format";
import { opensLabel } from "@/lib/plan-open";

/** Words as the rail says them: `615k`, `1.2M`. */
export function kWords(words: number): string {
  return words >= 1_000_000 ? `${(words / 1_000_000).toFixed(1).replace(/\.0$/, "")}M` : `${Math.round(words / 1000)}k`;
}

/** A book that counts against a period, as the rail draws it. */
export type RailBook = {
  id: string;
  title: string;
  words: number;
  /** The count rests on an estimate (pages at your words per page), not a stated one. */
  estimated: boolean;
  /** `2027-Q1`, or `2027` for the fifth lane. */
  period: string;
  /** Its top-level genres (task 4.5): `book_genre_levels` at depth 1, Calibre's; empty for none. */
  genres: string[];
  status: "to_read" | "reading" | "read";
  /**
   * In hand with no plan row (task 5.45b, D-224), so `words` is what is left of it: drawn first, in grey, a link to the
   * book. It has no place to move from, so it is never dragged, ranked or offered a move. Absent on a planned book.
   */
  unplanned?: true;
};

/**
 * The books in hand you didn't plan (`unplannedInHand`) as the rail and the strip draw them. One of unknown length, or
 * with nothing left, takes no room, so it draws no block; the plan page's quarter list still names it.
 */
export function handBlocks(hand: { id: string; title: string; words: number | null; estimated: boolean; period: string }[]): RailBook[] {
  return hand.flatMap(({ id, title, words, estimated, period }) => (words === null || words <= 0 ? []
    : [{ id, title, words, estimated, period, genres: [], status: "reading" as const, unplanned: true as const }]));
}

/** Nothing interactive is smaller than this (the UX floor, docs/04-design.md § 10). */
export const MIN_HIT = 24;
/** The phone's column, and the words that fill it: 1000k a column. */
export const PHONE_COLUMN = 230;
export const COLUMN_WORDS = 1_000_000;
/** The dashboard strip's length at 360px: the card's inner width. Merging is decided here. */
export const STRIP_LENGTH = 296;

type Placed = {
  /** Words before it, as px along the rail. */
  start: number;
  /** Its own words, as px: its drawn length. */
  size: number;
  /** The px of it past the capacity rule, at its far end. */
  overSize: number;
  over: boolean;
  /** For a block the rule runs through: px from its start to the rule. Null otherwise. */
  split: number | null;
  /**
   * For a lone block drawn under `min` px: the share of its missing px its 24px hit area takes below it
   * (the rest above). Set by `layoutColumn`; absent means an even split.
   */
  lift?: number;
  /**
   * A small item beside a small one it can't merge with, a book in hand you didn't plan next to a planned one: an even
   * split would put one's hit area over the other's, so both use `lift`, a stack and the strip's blocks included.
   */
  tight?: true;
};

export type RailBlock = Placed & { kind: "block"; book: RailBook };
/**
 * Two or more adjacent blocks each under `min` px, merged into one button; or, with `fold`, every book that
 * would run past the top of the column, folded into one `+N more` button standing at the top.
 */
export type RailStack = Placed & { kind: "stack"; books: RailBook[]; count: number; words: number; fold: boolean };
export type RailItem = RailBlock | RailStack;

export type ColumnOptions = {
  /** The px the rail is drawn along, on the phone. */
  length: number;
  /** The words that fill `length`. */
  scale: number;
  /** The words the rule marks; `Infinity` for a lane that counts against none. */
  capacity: number;
  /** A block under this many px is too small to tap (24, the UX floor). */
  min?: number;
};

/**
 * Lays a column out. `books` are in the order the plan holds them, from the foot up: the running
 * total of words decides each block's place, so the capacity rule falls exactly where the words
 * cross it. A block is over when it ends past capacity, and only the part past capacity is over.
 *
 * The books in hand you didn't plan come first, whatever order they are given in, as `plan_overage_on` runs them (task
 * 5.45b). They are never over: the overage is the books ranked last. They never share a stack with planned books, whose
 * list offers each a move; two small ones are a stack of their own.
 */
export function layoutColumn(books: RailBook[], { length, scale, capacity, min = MIN_HIT }: ColumnOptions): RailItem[] {
  const perWord = length / scale;
  const hand = books.filter((b) => b.unplanned);
  const planned = books.filter((b) => !b.unplanned);
  if (hand.length > 0 && wordsOf(hand) > scale) return overflowingHand(hand, planned, { length, capacity, min });
  const place = (group: RailBook[], startWords: number) => {
    const words = group.reduce((n, b) => n + b.words, 0);
    const endWords = startWords + words;
    const over = !group[0].unplanned && endWords > capacity;
    const overWords = over ? endWords - Math.max(startWords, capacity) : 0;
    const straddles = over && startWords < capacity;
    const size = words * perWord;
    return {
      words,
      endWords,
      placed: {
        start: startWords * perWord,
        size,
        overSize: overWords * perWord,
        over,
        split: straddles ? (capacity - startWords) * perWord : null,
      } satisfies Placed,
    };
  };

  const items: RailItem[] = [];
  let at = 0;
  let run: RailBook[] = [];
  let runStart = 0;
  // A run of small blocks is held until something larger ends it.
  const flush = () => {
    if (run.length === 1) {
      items.push({ kind: "block", book: run[0], ...place(run, runStart).placed });
    } else if (run.length > 1) {
      const { words, placed } = place(run, runStart);
      items.push({ kind: "stack", books: run, count: run.length, words, fold: false, ...placed });
    }
    run = [];
  };
  for (const book of [...hand, ...planned]) {
    if (book.words * perWord < min) {
      if (run.length > 0 && run[0].unplanned !== book.unplanned) flush();
      if (run.length === 0) runStart = at;
      run.push(book);
    } else {
      flush();
      items.push({ kind: "block", book, ...place([book], at).placed });
    }
    at += book.words;
  }
  flush();
  return liftSmall(foldOverflow(items, { length, perWord, scale, capacity }), min);
}

/**
 * A lone block under `min` px gets a `min`px hit area that reaches into its neighbours. Rather than an
 * even split, the missing px come from the side with room: the column's foot or top, or a neighbour's px
 * beyond its own `min` and a px of slack (`HIT_SLACK`). Both sides tight (a 30k book between two 110k ones at 230px) is the even split.
 */
export function hitLift(missing: number, room: { below: number; above: number }): number {
  let below = missing / 2;
  let above = missing - below;
  if (below > room.below) { below = room.below; above = missing - below; }
  else if (above > room.above) { above = room.above; below = missing - above; }
  return below > room.below + 1e-9 || above > room.above + 1e-9 ? 0.5 : below / missing;
}

/** A neighbour keeps a px beyond its `min`: a browser's hit test snaps to device pixels and would take it. */
export const HIT_SLACK = 1;

function liftSmall(items: RailItem[], min: number): RailItem[] {
  const spare = (item: RailItem | undefined) => (item ? Math.max(0, item.size - min - HIT_SLACK) : Infinity);
  const inHand = (item: RailItem) => (item.kind === "block" ? item.book : item.books[0]).unplanned === true;
  return items.map((item, i) => {
    if (item.size >= min) return item;
    const tight = [items[i - 1], items[i + 1]].some((next) => next !== undefined && next.size < min && inHand(next) !== inHand(item));
    if (item.kind === "stack" && !tight) return item;
    const lift = hitLift(min - item.size, { below: spare(items[i - 1]), above: spare(items[i + 1]) });
    return tight ? { ...item, lift, tight } : { ...item, lift };
  });
}

const wordsOf = (books: RailBook[]) => books.reduce((n, b) => n + b.words, 0);

/**
 * More words left in the books in hand you didn't plan than a whole column holds (task 5.45b): they fill it, clipped at
 * the top as a lone book past it is (D-138), and the planned books, which would all start past the top, keep a
 * `min`px control there: a fold of them, or the one book. It is over by the share of its words past capacity, which
 * can itself be above the column's top.
 */
function overflowingHand(hand: RailBook[], planned: RailBook[], { length, capacity, min }: { length: number; capacity: number; min: number }): RailItem[] {
  const one = (books: RailBook[], placed: Placed, fold: boolean): RailItem => (books.length === 1
    ? { kind: "block", book: books[0], ...placed }
    : { kind: "stack", books, count: books.length, words: wordsOf(books), fold, ...placed });
  const top = planned.length > 0 ? min : 0;
  const items = [one(hand, { start: 0, size: length - top, overSize: 0, over: false, split: null }, false)];
  if (planned.length > 0) {
    const words = wordsOf(planned);
    const overWords = Math.min(words, Math.max(0, wordsOf(hand) + words - capacity));
    const overSize = (overWords / words) * top;
    items.push(one(planned, {
      start: length - top, size: top, overSize, over: overWords > 0, split: overWords > 0 && overWords < words ? top - overSize : null,
    }, true));
  }
  return items;
}

/** The desktop rail is this many times as tall as the phone's (230px → 300px). */
export const DESK_SCALE = 300 / PHONE_COLUMN;
/** A block shows its words from this drawn height, and its title above them from `TITLE_PX` (the plan page's full-size rail, D-135, D-138). */
const WORDS_PX = 14;
const TITLE_PX = 32;

/** What a block of `size` px (at the phone's height) says about itself: 0 nothing, 1 its words, 2 its title and words. */
export type Fit = 0 | 1 | 2;
export function labelFit(size: number): { phone: Fit; desk: Fit } {
  const at = (px: number): Fit => (px >= TITLE_PX ? 2 : px >= WORDS_PX ? 1 : 0);
  return { phone: at(size), desk: at(size * DESK_SCALE) };
}

/**
 * The words the dashboard strip is drawn against (task 2.2b): the plan or capacity, whichever is more, and `rule`, where
 * the dashed rule falls, 0–1. `plannedWords` counts the books in hand you didn't plan, and each is a block of its own
 * (task 5.45b), so the blocks fill the strip to that figure.
 */
export function stripFrame(cap: { plannedWords: number; capacity: number }): { scale: number; rule: number } {
  const scale = Math.max(cap.plannedWords, cap.capacity) || 1;
  return { scale, rule: Math.min(1, cap.capacity / scale) };
}

/** The shape of a `plan_capacity` quarter that the room line reads. */
export type QuarterRoom = { quarter: number | null; capacity: number; plannedWords: number; books: number };

/**
 * The plan page's one empty state (task 2.10): the room across the quarters still ahead that are not over
 * (this quarter and later for this year, all four for a later year, none for a past one), named as a range
 * when they run on (*Q2–Q4*), else as a list (*Q2 and Q4*). Null when no quarter ahead has room.
 */
export function roomAhead(quarters: QuarterRoom[], year: number, today: string): { words: number; quarters: number[]; text: string } | null {
  const thisYear = Number(today.slice(0, 4));
  const thisQuarter = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1;
  const ahead = quarters.filter((q): q is QuarterRoom & { quarter: number } =>
    q.quarter !== null && (year > thisYear || (year === thisYear && q.quarter >= thisQuarter)));
  const open = ahead.filter((q) => q.plannedWords <= q.capacity && q.capacity > q.plannedWords);
  if (open.length === 0) return null;
  const nums = open.map((q) => q.quarter);
  const words = open.reduce((n, q) => n + q.capacity - q.plannedWords, 0);
  const names = nums.map((n) => `Q${n}`);
  const run = nums.length > 1 && nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
  const where = nums.length === 1 ? `in ${names[0]}`
    : run ? `across ${names[0]}–${names[names.length - 1]}`
    : `across ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return { words, quarters: nums, text: `${kWords(words)} of room ${where}` };
}

/**
 * The plan page's quarter rows in reading order (task 5.22): in the year you're in (`current`), the quarter
 * you're in (`focus`, 1–4) and the later ones are `ahead`, and the ones already over are `earlier`, which the
 * page folds under *Earlier this year*; both keep Q1–Q4 order. Any other year is all `ahead`, as before.
 */
export function quarterGroups<T extends { quarter: number | null }>(quarters: T[], focus: number, current: boolean): { ahead: T[]; earlier: T[] } {
  if (!current) return { ahead: quarters, earlier: [] };
  const sorted = [...quarters].sort((a, b) => (a.quarter ?? 0) - (b.quarter ?? 0));
  return {
    ahead: sorted.filter((q) => (q.quarter ?? 0) >= focus),
    earlier: sorted.filter((q) => (q.quarter ?? 0) < focus),
  };
}

/** The year the page shows: `?year=` when it is this year or one of the next four, else this year. */
export function planYear(raw: string | string[] | undefined, today: string): number {
  const thisYear = Number(today.slice(0, 4));
  const year = typeof raw === "string" && /^\d{4}$/.test(raw) ? Number(raw) : NaN;
  return year >= thisYear && year < thisYear + 5 ? year : thisYear;
}

/**
 * A column holds `scale` words: the scale and the rule never move for what a plan holds. The first book
 * that would end past the top, and every book after it, fold into one stack that runs from where that
 * book starts to the top; one book alone stays a block, clipped there (owner, at review). Only what is
 * drawn of it can be over.
 */
function foldOverflow(items: RailItem[], { length, perWord, scale, capacity }: { length: number; perWord: number; scale: number; capacity: number }): RailItem[] {
  const at = items.findIndex((i) => i.start + i.size > length + 1e-6);
  if (at < 0) return items;
  const rest = items.slice(at);
  const books = rest.flatMap((i) => (i.kind === "block" ? [i.book] : i.books));
  const words = books.reduce((n, b) => n + b.words, 0);
  const startWords = rest[0].start / perWord;
  const overWords = Math.max(0, Math.min(startWords + words, scale) - Math.max(startWords, capacity));
  const placed = {
    start: rest[0].start, size: length - rest[0].start, overSize: overWords * perWord, over: overWords > 0,
    split: overWords > 0 && startWords < capacity ? (capacity - startWords) * perWord : null,
  } satisfies Placed;
  // One book alone past the top is not a stack to fold: it stays its own block (its name, its tap),
  // drawn from where its words start to the top of the column.
  if (rest.length === 1 && rest[0].kind === "block") return [...items.slice(0, at), { ...rest[0], ...placed }];
  const fold: RailStack = { kind: "stack", books, count: books.length, words, fold: true, ...placed };
  return [...items.slice(0, at), fold];
}

/** The fifth lane: bare-year books have no order (D-37), so the largest stands at the foot. */
export function layoutLane(books: RailBook[], options: Omit<ColumnOptions, "capacity">): RailItem[] {
  const bySize = [...books].sort((a, b) => b.words - a.words || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return layoutColumn(bySize, { ...options, capacity: Infinity });
}

/** `Q1 2027`, or `2027` for a bare year. */
export function periodName(period: string): string {
  return quarterName(period);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A quarter's last day as the pace line says it (task 5.27): `31 Dec` for `2026-Q4`, `30 Jun` for `2027-Q2`. */
export function quarterLastDay(period: string): string {
  const q = Number(period.slice(-1));
  const last = new Date(Date.UTC(Number(period.slice(0, 4)), q * 3, 0));
  return `${last.getUTCDate()} ${MONTHS[last.getUTCMonth()]}`;
}

/** The pace line's text (task 5.27): *172k left to read, about 98k fits by 31 Dec.* Never *behind*. */
export function paceText(pace: { period: string; left: number; fits: number }): string {
  return `${kWords(pace.left)} left to read, about ${kWords(Math.max(0, pace.fits))} fits by ${quarterLastDay(pace.period)}.`;
}

/**
 * A block's accessible name: *Piranesi, 65k words, estimated, Q1 2027*. A stated count says nothing of it. A book in hand
 * you didn't plan says so, and that its words are what is left: *The Fifth Season, 146k words left, not planned, Q4 2026*.
 */
export function railName(book: RailBook): string {
  return [book.title, `${kWords(book.words)} words${book.unplanned ? " left" : ""}`, ...(book.estimated ? ["estimated"] : []),
    ...(book.unplanned ? ["not planned"] : []), periodName(book.period)].join(", ");
}

/** A stack's accessible name: *3 books, 84k words*; of books in hand you didn't plan, *2 books in hand, not planned, 84k words left*. */
export function stackName(books: RailBook[]): string {
  const words = `${kWords(wordsOf(books))} words`;
  return books[0]?.unplanned ? `${books.length} books in hand, not planned, ${words} left` : `${books.length} books, ${words}`;
}

/**
 * What a stack's face says: `+3 · 84k`, or `+4 more · 545k` for the books folded off the top. `short` drops
 * the words, for a stack too narrow to carry them beside its neighbour (its name still says them).
 */
export function stackLabel(stack: Pick<RailStack, "count" | "words" | "fold">, short = false): string {
  const [head, tail] = stackLabelParts(stack);
  return short ? head : head + tail;
}

/**
 * A stack's label in two parts, for a lane too narrow for all of it on the phone: `+3` and ` · 84k`, or
 * `+4` and ` more · 545k` when `narrow` (the fifth lane), where the head is only the count. The parts
 * always join to `stackLabel`.
 */
export function stackLabelParts(stack: Pick<RailStack, "count" | "words" | "fold">, narrow = false): [string, string] {
  const more = stack.fold ? " more" : "";
  const words = ` · ${kWords(stack.words)}`;
  return narrow ? [`+${stack.count}`, more + words] : [`+${stack.count}${more}`, words];
}

/**
 * The genre families and their hues (task 4.5, the owner's table at its plan gate; D-98): a top-level
 * genre in Calibre, in any case, onto `--g1`…`--g6`. Every other genre, and one added to Calibre later,
 * is `--g7`. Hue identifies data and nothing else (docs/04-design.md § 3).
 */
export const GENRE_FAMILIES: readonly (readonly string[])[] = [
  ["Fantasy"],
  ["Science Fiction"],
  ["Young Adult", "Childrens"],
  ["Thriller", "Mystery", "Crime"],
  ["Horror", "Paranormal"],
  ["History", "Science", "Biography", "Autobiography", "Nonfiction", "Politics", "Business", "Religion", "Christian",
    "Psychology", "Philosophy", "Sociology", "Ecomonics", "Health", "Food", "Travel", "Sports", "Popular Culture",
    "Games", "Video Games", "Survival"],
];

const FAMILY_OF = new Map(GENRE_FAMILIES.flatMap((names, i) => names.map((n) => [n.toLowerCase(), i] as const)));

/**
 * One book, one hue: the first family in `--g1`…`--g7` order among its top-level genres, whatever order
 * they come in, so a Young Adult fantasy is `--g1`; `--g7` for a genre in no family, `--g8` for a book
 * with no genre. Case and spacing don't matter.
 */
export function genreHue(genres: readonly string[]): string {
  const keys = genres.map((g) => g.trim().toLowerCase()).filter((g) => g !== "");
  if (keys.length === 0) return "--g8";
  const family = Math.min(...keys.map((k) => FAMILY_OF.get(k) ?? GENRE_FAMILIES.length));
  return `--g${family + 1}`;
}

/** A year against its capacity and its acceptance (task 2.7): what the plan page's card and the rail's hatch say. */
export type DecisionState = "fits" | "over" | "settled";

/**
 * A year's decision (task 2.7, F-23; R3-14): `fits` at or under capacity; over it, `settled` while its planned
 * words stay at or under the figure accepted, and `over` when nothing is accepted or it has grown past that.
 * One rule for `planDecision`, the plan page and the dashboard's strip, so none of them disagrees.
 */
export function decisionState(year: { plannedWords: number; capacity: number }, acceptedTotal: number | null): DecisionState {
  if (year.plannedWords <= year.capacity) return "fits";
  return acceptedTotal !== null && year.plannedWords <= acceptedTotal ? "settled" : "over";
}

/**
 * The rule under *Even out the quarters* (task 2.7, D-37): given the words of the books that move, in the year's order,
 * the quarter (`from` to 4) each goes to: the one its words' midpoint falls in at an even share each. The order
 * never changes and no quarter is skipped mid-run, so every book ahead of another stays ahead of it.
 *
 * `held` is the words that stay in a quarter whatever moves (tasks 5.45b, 5.68). They count in the total, and the
 * books that move fill what they leave of that quarter's share, so the totals come out even with them in. A
 * quarter that holds a share or more already is left alone, and the others share the books that move.
 */
export function evenQuarters(words: number[], held: HeldWords[] = [], from = 1): number[] {
  const planned = words.reduce((n, w) => n + w, 0);
  if (planned === 0) return words.map(() => from);
  const kept = [1, 2, 3, 4].map((quarter) => held.filter((h) => h.quarter === quarter).reduce((n, h) => n + h.words, 0));
  // The quarters with room, and an even share of what they hold and what moves: one that is full is left out, which
  // lowers the others' share, so it is worked out again until none is. The last is never full, as some words move.
  let open = [1, 2, 3, 4].filter((quarter) => quarter >= from);
  let share = 0;
  for (let full = true; full;) {
    share = (planned + open.reduce((n, quarter) => n + kept[quarter - 1], 0)) / open.length;
    const room = open.filter((quarter) => kept[quarter - 1] < share);
    full = room.length < open.length;
    open = room;
  }
  // Where each quarter's room for the books that move ends, in their running words.
  let end = 0;
  const ends = [1, 2, 3, 4].map((quarter) => {
    if (open.includes(quarter)) end += share - kept[quarter - 1];
    return end;
  });
  let run = 0;
  return words.map((w) => {
    const middle = run + w / 2;
    run += w;
    const at = ends.findIndex((e) => middle < e);
    return at === -1 ? 4 : at + 1;
  });
}

/** Words that stay in one quarter (1–4) while the planned books are evened out around them (`evenQuarters`). */
export type HeldWords = { quarter: number; words: number };

/** The first of `year`'s quarters (1–4) *Even out* touches on `day` (task 5.68): the one you're in, or 1 for a later year. 5, none, for a year that is over. */
export function firstQuarterOf(year: number, day: string): number {
  const now = Number(day.slice(0, 4));
  return year > now ? 1 : year < now ? 5 : Math.ceil(Number(day.slice(5, 7)) / 3);
}

/**
 * *Even out the quarters* (tasks 2.7, 5.68; D-37, D-280): the year's quarter books Q1 to Q4, each quarter in its order,
 * and the quarter each ends in. A book stays where it is when its read there is over (`done`), or when its quarter comes
 * before `from` (`firstQuarterOf`), and the rest go by `evenQuarters`, around the words that stay: those books', and
 * `inHand`'s, the books in hand you didn't plan (`plan_hand_on`, task 5.45b). With no words to move, nothing moves.
 * `evenOutQuarters` writes it and the rebalance sheet previews it, from this one function.
 */
export function evenOut(rows: { words: number; quarter: number; done: boolean }[], from: number, inHand: HeldWords | null = null): number[] {
  const moves = (r: { quarter: number; done: boolean }) => !r.done && r.quarter >= from;
  const moving = rows.filter(moves);
  if (moving.every((r) => r.words === 0)) return rows.map((r) => r.quarter);
  const to = evenQuarters(moving.map((r) => r.words), [...rows.filter((r) => !moves(r)), ...(inHand ? [inHand] : [])], from);
  return rows.map((r) => (moves(r) ? to.shift()! : r.quarter));
}

/** Where a dragged block would land (task 2.10, 2 of 2): a quarter with its capacity, or the fifth lane with none. */
export type DropTarget = {
  period: string; quarter: number | null; plannedWords: number; capacity: number | null;
  /** The day a quarter not open yet opens (task 5.34): it takes no drop. Null or absent when it takes books. */
  opensOn?: string | null;
};

/**
 * The drag's live readout (Plan Rail Spec A4.4, STYLE_GUIDE §3 *Drag (desktop)*): *Q3 +118k → 533k / 760k*, the
 * target's total after the drop against its capacity, from the same `plannedWords` its footer and summary row print.
 * The fifth lane counts against nothing (*2027 +118k → 1.3M*), and the book's own period takes nothing. A quarter
 * not open yet takes no drop and says when it opens (*Q3 opens 17 Jun*, task 5.34).
 */
export function dropReadout(book: Pick<RailBook, "words" | "period">, target: DropTarget): string {
  const name = target.quarter === null ? target.period : `Q${target.quarter}`;
  if (book.period === target.period) return `${name} · already here`;
  if (target.opensOn) return `${name} opens ${opensLabel(target.opensOn)}`;
  const after = `${name} +${kWords(book.words)} → ${kWords(target.plannedWords + book.words)}`;
  return target.capacity === null ? after : `${after} / ${kWords(target.capacity)}`;
}
