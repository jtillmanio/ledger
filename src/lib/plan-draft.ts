// Draft my quarter (task 5.61, F-65, D-253): a whole quarter proposed from what the planning sheet could list, to argue
// with instead of a blank one. Worked out on request and never stored (hard rule 2); accepting it is `placeMany`'s
// (src/db/plan-writes.ts). Rules, not AI: a function of the room, the recipe's open slots, the books kept and dropped, and a
// seed. No database import: `quarterDraft` and `quarterSwap` (src/db/plan-recipe-queries.ts) hand it the pool.
// *Surprise me* (task 5.64) draws one book from the same pool: `surprise` and `whyItFits`, below.
import { kWords } from "./plan-rail";
import { type FilledSlot, fillRecipe, meetsSlot, type RecipeBook, type RecipeSlot } from "./plan-recipe";

/** How many of the books that fit the seed picks among: enough for *Reshuffle* to change something, few enough that the
 * draft still reads as recommended. */
export const DRAFT_TOP = 3;
/** The most books of one series a draft takes, and of one author outside a series. A kept book is never refused by either. */
export const DRAFT_PER_SERIES = 2;
export const DRAFT_PER_AUTHOR = 1;

/** A book the draft can take. `reread` (RecipeBook's) is that it is Read, so only a *reread* slot takes it. */
export type DraftBook = RecipeBook & {
  title: string;
  seriesId: string | null;
  authorId: string | null;
  /** The earlier unread books of its series or subseries that aren't placed for the quarter (5.51's rule): it is drafted
   * only after every one of them. */
  waitsFor: string[];
  /** The earlier books of its series or subseries On deck: placed, so they hold nothing back (5.51), but one drafted too
   * comes first. */
  comesAfter: string[];
  /** It meets the filters in force. */
  matches: boolean;
  /** No suggestion lists it: it comes after every book one does, in an order only the seed gives. */
  rest: boolean;
};

/** A book in the draft. */
export type DraftPick<B extends DraftBook = DraftBook> = {
  book: B;
  /** The recipe slot it fills (its position, from 1), or null. */
  slot: number | null;
  /** You kept it, or a later book of its series that you kept needs it. */
  kept: boolean;
  /** The earlier books of its series that are in the draft, that it waits for, in its order: taking one out takes this one out too. */
  after: string[];
};

/** A book you kept that the draft can't: planned, started or removed since (`gone`), outside the filters in force
 * (`filter`), or waiting on an earlier book that isn't in the draft (`waits`, naming it). */
export type Unkept = { id: string; why: "gone" | "filter" } | { id: string; why: "waits"; for: string };

export type Draft<B extends DraftBook = DraftBook> = {
  /** In the order accepting them writes: an earlier book of a series always before a later one. */
  picks: DraftPick<B>[];
  /** Every slot of the recipe with the books filling it, planned and drafted, and how many places stay open. `early` is
   * the title of a book that fits an open one, but comes before a book of its series in the draft, so it can't join. */
  slots: (FilledSlot<RecipeBook & { title: string }> & { early?: string })[];
  /** The picks' words, and the room they leave; `over` is how far past it the kept books go, null when they fit. */
  words: number;
  left: number;
  over: number | null;
  unkept: Unkept[];
};

type Asked<B extends DraftBook> = {
  /** Every book the sheet could offer, *Recommended*'s order first, then the other groups', then the rest. */
  pool: readonly B[];
  slots: readonly RecipeSlot[];
  /** The books already in the quarter, in its order: they fill slots first. */
  planned: readonly (RecipeBook & { title: string })[];
  room: number;
  /** Books you passed over: never drafted. */
  drop: readonly string[];
  seed: number;
};

/** A number from text, the same every time (FNV-1a). */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Numbers from 0 up to 1, the same run of them for the same seed (mulberry32). */
function numbers(seed: number): () => number {
  let a = hash(`seed:${seed}`);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The pool in the order the draft walks it: as given, but for the rest, which only the seed orders. */
function ordered<B extends DraftBook>(pool: readonly B[], seed: number): B[] {
  const rest = pool.filter((b) => b.rest).map((b) => ({ b, h: hash(`${seed}:${b.id}`) }));
  rest.sort((x, y) => x.h - y.h || (x.b.id < y.b.id ? -1 : 1));
  return [...pool.filter((b) => !b.rest), ...rest.map((r) => r.b)];
}

/** Whether `book` can fill `slot`: a Read book only as a reread, whatever else it is. */
const fills = (slot: RecipeSlot, book: DraftBook) => (!book.reread || slot.kind === "reread") && meetsSlot(slot, book);

/** The draft as it is built: its picks, the room left and the slots still open. */
class Sheet<B extends DraftBook> {
  readonly picks: DraftPick<B>[] = [];
  readonly open: number[];
  left: number;
  private readonly ids = new Set<string>();

  constructor(private readonly asked: Asked<B>) {
    this.left = asked.room;
    this.open = fillRecipe(asked.slots, asked.planned).map((s) => s.open);
  }

  /** The books of the draft that `book` waits for, in the draft's order. */
  before(book: B): string[] {
    return this.picks.filter((p) => book.waitsFor.includes(p.book.id)).map((p) => p.book.id);
  }

  /** Whether `book` can go last: no book of the draft comes after it in their series. */
  goesLast(book: B): boolean {
    return !this.picks.some((p) => p.book.comesAfter.includes(book.id));
  }

  has(id: string) {
    return this.ids.has(id);
  }

  /** Add a book, in `slot` (its index) or in the first open one it fills. */
  add(book: B, kept: boolean, slot = this.asked.slots.findIndex((s, i) => this.open[i] > 0 && fills(s, book))) {
    if (slot >= 0) this.open[slot]--;
    this.picks.push({ book, slot: slot < 0 ? null : slot + 1, kept, after: this.before(book) });
    this.ids.add(book.id);
    this.left -= book.words ?? 0;
  }

  /** Whether the draft can take `book` by the limits, in order: a known length that fits the room, series order with the
   * draft's own books counted as placed, two books a series, one an author outside a series. */
  takes(book: B): boolean {
    if (!book.matches || book.words === null || book.words > this.left || this.ids.has(book.id)) return false;
    if (this.asked.drop.includes(book.id) || !book.waitsFor.every((id) => this.ids.has(id))) return false;
    if (book.seriesId !== null) return this.count((b) => b.seriesId === book.seriesId) < DRAFT_PER_SERIES;
    return book.authorId === null
      || this.count((b) => b.seriesId === null && b.authorId === book.authorId) < DRAFT_PER_AUTHOR;
  }

  private count(test: (b: B) => boolean) {
    return this.picks.filter((p) => test(p.book)).length;
  }
}

/** Build a sheet of the books kept, each after the earlier books it waits for, which are kept with it, and after any
 * earlier one On deck that is kept too. */
function keepBooks<B extends DraftBook>(sheet: Sheet<B>, asked: Asked<B>, keep: readonly string[]): Unkept[] {
  const byId = new Map(asked.pool.map((b) => [b.id, b]));
  const drop = new Set(asked.drop);
  const unkept: Unkept[] = [];
  /** The books to add for `id`, earliest first, or why it can't be kept. */
  const chain = (id: string, seen: Set<string>): B[] | Unkept => {
    const book = byId.get(id);
    if (!book || book.words === null) return { id, why: "gone" };
    if (!book.matches) return { id, why: "filter" };
    const books: B[] = [];
    for (const earlier of book.comesAfter) {
      if (!keep.includes(earlier) || sheet.has(earlier) || seen.has(earlier)) continue;
      const before = chain(earlier, seen);
      if (Array.isArray(before)) books.push(...before);
    }
    for (const earlier of book.waitsFor) {
      if (sheet.has(earlier) || seen.has(earlier)) continue;
      const before = drop.has(earlier) ? null : chain(earlier, seen);
      if (!Array.isArray(before)) return { id, why: "waits", for: earlier };
      books.push(...before);
    }
    seen.add(id);
    return [...books, book];
  };
  for (const id of new Set(keep)) {
    if (sheet.has(id)) continue;
    const books = chain(id, new Set());
    if (Array.isArray(books)) for (const b of books) sheet.add(b, true);
    else unkept.push(books);
  }
  return unkept;
}

/**
 * The draft (task 5.61): the books kept, then the recipe's open slots in order, then the pool's own order, never over
 * the room (a book of unknown length is never drafted). At each place the seed picks among the first `DRAFT_TOP` books
 * that can go there, so the same seed is the same draft. A slot's pick leaves room for the smallest books the slots still
 * open could take, so a long book never crowds out the short ones asked for. A slot nothing fits stays open, and is
 * tried again as the draft grows, since a book placed can let the next of its series in. Books kept past the room
 * are all there is: nothing is added, and `over` says by how much.
 */
export function draftQuarter<B extends DraftBook>(asked: Asked<B> & { keep: readonly string[] }): Draft<B> {
  const { slots, planned, room, seed } = asked;
  const sheet = new Sheet(asked);
  const unkept = keepBooks(sheet, asked, asked.keep);
  const random = numbers(seed);
  const order = ordered(asked.pool, seed);
  const bySize = order.filter((b) => b.words !== null).sort((a, b) => a.words! - b.words!);

  /** The words to leave for the places still open but the one at `slot`: the smallest book for each, where all fit. */
  const reserve = (slot: number): number => {
    const own = bySize.find((b) => fills(slots[slot], b) && sheet.takes(b) && sheet.goesLast(b));
    if (!own) return 0;
    const taken = new Set([own.id]);
    let words = 0;
    slots.forEach((s, i) => {
      for (let n = sheet.open[i] - (i === slot ? 1 : 0); n > 0; n--) {
        const next = bySize.find((b) => !taken.has(b.id) && fills(s, b) && sheet.takes(b));
        if (!next || own.words! + words + next.words! > sheet.left) return;
        taken.add(next.id);
        words += next.words!;
      }
    });
    return words;
  };
  /** Add one of the first few books that pass `test`; false when none does. */
  const pick = (test: (b: B) => boolean, slot: number): boolean => {
    const top: B[] = [];
    for (const b of order) {
      if (top.length === DRAFT_TOP) break;
      if (test(b) && sheet.takes(b) && sheet.goesLast(b)) top.push(b);
    }
    if (top.length === 0) return false;
    sheet.add(top[Math.floor(random() * top.length)], false, slot);
    return true;
  };
  const pickForSlot = (): boolean => slots.some((s, i) => {
    if (sheet.open[i] === 0) return false;
    const spare = sheet.left - reserve(i);
    return pick((b) => fills(s, b) && b.words! <= spare, i);
  });

  while (sheet.left > 0 && (pickForSlot() || pick((b) => !b.reread, -1)));

  // Every book that can go last in an open slot has gone, so one that still fits comes too early in its series.
  const early = (i: number) => sheet.open[i] === 0 ? undefined : order.find((b) => fills(slots[i], b) && sheet.takes(b));
  return {
    picks: sheet.picks,
    slots: fillRecipe(slots, planned).map((s, i) => {
      const held = early(i);
      return {
        ...s, open: sheet.open[i],
        books: [...s.books, ...sheet.picks.filter((p) => p.slot === i + 1).map((p) => p.book)],
        ...(held && { early: held.title }),
      };
    }),
    words: room - sheet.left,
    left: Math.max(0, sheet.left),
    over: sheet.left < 0 && sheet.picks.length > 0 ? -sheet.left : null,
    unkept,
  };
}

/** What *Swap* answers. */
export type Swap<B extends DraftBook = DraftBook> = {
  /** The book for the pick's place, or null when nothing else fits: the pick stays. */
  pick: DraftPick<B> | null;
  /** The later books of the pick's series that go with it, since they waited for it; none when nothing is swapped. */
  takenOut: string[];
};

/**
 * *Swap* (task 5.61): the next book for `out`'s place in `draft` (its books' ids, in order), after `out` in the draft's
 * own order and round again, so swapping on goes through them all. It fills the slot `out` filled, fits the room `out`
 * leaves and keeps to the draft's limits, and its series stays in order around that place. Null when `out`
 * isn't in the draft.
 */
export function swapPick<B extends DraftBook>(asked: Asked<B> & { draft: readonly string[]; out: string }): Swap<B> | null {
  const { slots, seed, out } = asked;
  const byId = new Map(asked.pool.map((b) => [b.id, b]));
  const books = [...new Set(asked.draft)].flatMap((id) => byId.get(id) ?? []);
  const at = books.findIndex((b) => b.id === out);
  if (at < 0) return null;
  const whole = new Sheet(asked);
  for (const b of books) whole.add(b, true);
  const slot = whole.picks[at].slot;

  const takenOut = books.filter((b) => b.waitsFor.includes(out)).map((b) => b.id);
  const sheet = new Sheet(asked);
  for (const [i, b] of books.entries()) {
    const was = whole.picks[i].slot;
    if (b.id !== out && !takenOut.includes(b.id)) sheet.add(b, true, was === null ? -1 : was - 1);
  }
  const above = books.slice(0, at);
  const before = new Set(above.map((b) => b.id));
  const inOrder = (b: B) => b.waitsFor.every((id) => before.has(id)) && !above.some((a) => a.comesAfter.includes(b.id))
    && b.comesAfter.every((id) => before.has(id) || !sheet.has(id));
  const order = ordered(asked.pool, seed);
  const from = order.findIndex((b) => b.id === out);
  const next = [...order.slice(from + 1), ...order.slice(0, from)].find((b) =>
    (slot === null ? !b.reread : fills(slots[slot - 1], b)) && !takenOut.includes(b.id) && sheet.takes(b) && inOrder(b));
  if (!next) return { pick: null, takenOut: [] };
  return { pick: { book: next, slot, kept: false, after: sheet.before(next) }, takenOut };
}

/**
 * A redraw's picks laid over the draft before it (TASK-301): the answer lists the books kept first, so each goes back to
 * the place it had in `before` and the new ones fill the places around them, in the answer's order. A book never goes
 * before one it must follow (`behind`), so a kept one moves up when nothing else can take a place before it.
 */
export function settle<P extends { id: string; behind: readonly string[] }>(
  before: readonly string[], kept: ReadonlySet<string>, picks: readonly P[],
): P[] {
  const place = (p: P) => (kept.has(p.id) ? before.indexOf(p.id) : -1);
  const held = picks.filter((p) => place(p) >= 0).sort((a, b) => place(a) - place(b));
  const fresh = picks.filter((p) => place(p) < 0);
  const out: P[] = [];
  while (held.length + fresh.length > 0) {
    const waiting = new Set([...held, ...fresh].map((p) => p.id));
    const ready = (p: P) => !p.behind.some((id) => waiting.has(id));
    const due = held.length > 0 && place(held[0]) <= out.length && ready(held[0]);
    const from = !due && fresh.some(ready) ? fresh : held.length > 0 ? held : fresh;
    out.push(...from.splice(Math.max(0, from.findIndex(ready)), 1));
  }
  return out;
}

/**
 * Which slot each pick fills in the draft as it stands (TASK-301), by `fillRecipe`'s own rule, so the draft says what the
 * recipe will once it is accepted: a swap, or a kept book moved back to its place, can change who comes first. `taken`
 * is how many of each slot the quarter's own books fill; they come before every pick. By position, from 1.
 */
export function fillPlaces(
  slots: readonly { position: number; count: number }[], taken: Readonly<Record<number, number>>,
  picks: readonly { id: string; meets: readonly number[] }[],
): { fills: Map<string, number>; open: Map<number, number> } {
  const fills = new Map<string, number>();
  const open = new Map<number, number>();
  for (const { position, count } of slots) {
    let left = Math.max(0, count - (taken[position] ?? 0));
    for (const p of picks) {
      if (left === 0) break;
      if (fills.has(p.id) || !p.meets.includes(position)) continue;
      fills.set(p.id, position);
      left--;
    }
    open.set(position, left);
  }
  return { fills, open };
}

/** What *Surprise me* draws, or, when nothing fits, how many of the books that meet the filters fell out for each reason. */
export type Surprise<B extends DraftBook = DraftBook> =
  /** `startedOver`: every fitting book was shown, so this one was too. `fitting`: how many fit. */
  | { book: B; startedOver: boolean; fitting: number }
  /** Each book under one reason: an earlier book of its series comes first, its length isn't known, or it is too long. */
  | { book: null; long: number; unknown: number; waits: number };

/**
 * *Surprise me* (task 5.64, F-65, D-253): one book of the pool, To read or Unlisted, that meets the filters, fits the
 * room and waits for no earlier book of its series; one of unknown length is never drawn. Every one that fits is as
 * likely as another. `shown` is every draw so far, in order, a book once for each time: the ones shown least come first,
 * so none comes back until all have been. Then it starts over, with any but the one shown last while another fits. `reread`: the *A reread* filter is in force, so it draws from
 * the books you've Read, and no other.
 */
export function surprise<B extends DraftBook & { status: string | null }>({ pool, room, shown, seed, reread }: {
  pool: readonly B[]; room: number; shown: readonly string[]; seed: number; reread: boolean;
}): Surprise<B> {
  const asked = pool.filter((b) => b.matches && (reread ? b.reread : b.status === "to_read" || b.status === "unlisted"));
  const free = asked.filter((b) => b.waitsFor.length === 0);
  const known = free.filter((b) => b.words !== null);
  const fits = known.filter((b) => b.words! <= room);
  if (fits.length === 0) {
    return { book: null, long: known.length, unknown: free.length - known.length, waits: asked.length - free.length };
  }
  const times = new Map<string, number>();
  const timesOf = (b: B) => times.get(b.id) ?? 0;
  const fewest = () => Math.min(...fits.map(timesOf));
  for (const id of shown.slice(0, -1)) times.set(id, (times.get(id) ?? 0) + 1);
  const before = fewest();
  const last = shown.at(-1);
  if (last !== undefined) times.set(last, (times.get(last) ?? 0) + 1);
  const least = fewest();
  const due = fits.filter((b) => timesOf(b) === least);
  const others = due.filter((b) => b.id !== last);
  const from = others.length > 0 ? others : due;
  // A round begins when every fitting book has been shown as often as the others, or the last draw was the one still to
  // see: a round finished under a narrower filter leaves some shown more often.
  const startedOver = least > 0 && (due.length === fits.length || before < least);
  return { book: from[Math.floor(numbers(seed)() * from.length)], startedOver, fitting: fits.length };
}

/** The suggestions' lines that say again what `whyItFits` says itself. */
const SAID_ALREADY = {
  fits_room: () => true,
  genre_change: (b: { newGenre: boolean }) => b.newGenre,
  owned_unread: (b: { ownedPaper: boolean }) => b.ownedPaper,
};

/** The first of the reasons: *fits the 527k left*. */
export const fitsRoom = (room: number) => `fits the ${kWords(room)} left`;

/** Why a drawn book fits (task 5.64), three reasons at most: the room left, your shelf, a genre new this year, then the
 * line its suggestion gives. */
export function whyItFits(
  book: { reason: string; detail: string | null; ownedPaper: boolean; newGenre: boolean }, room: number,
): string[] {
  const said = Object.hasOwn(SAID_ALREADY, book.reason) && SAID_ALREADY[book.reason as keyof typeof SAID_ALREADY](book);
  return [
    fitsRoom(room),
    ...(book.ownedPaper ? ["on your shelf in paper"] : []),
    ...(book.newGenre ? ["a genre you haven’t read this year"] : []),
    ...(book.detail !== null && !said ? [book.detail] : []),
  ].slice(0, 3);
}
