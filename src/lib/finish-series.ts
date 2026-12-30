// Finish a series (task 5.63, F-65, D-253): what is left of it, and how it splits between the open quarter and the bare
// year. Worked out on request and never stored (hard rule 2); accepting it is `placeMany`'s (src/db/plan-writes.ts). No
// database import: `seriesFinish` (src/db/plan-recipe-queries.ts) hands it the books, and the screen (TASK-305) calls the same
// functions as you move the line.

/**
 * What a book of the series is to finishing it: `plan` is left to plan (To read, Unlisted or with no status, On deck
 * included); `planned` is in a year or a quarter already and stays there; `in_hand` is Reading or Listening; `parked` and
 * `not_out` (its release is after today, or it is on Coming out with no date) are listed as that and not planned; `done`
 * is Read or DNF, on no list.
 */
export type FinishState = "plan" | "planned" | "in_hand" | "parked" | "not_out" | "done";

/** A live book of the series. `words` is null when its length is unknown; `period` where it is planned, or `on_deck`. */
export type FinishBook = {
  id: string; title: string; position: number | null;
  words: number | null; estimated: boolean;
  state: FinishState;
  period: string | null; ordinal: number | null;
  /** It isn't out yet, whatever its state: a planned or Parked one too, but not one in hand or done. */
  notOut: boolean;
};

/** The two halves of the split: the books for the quarter and the rest, for the bare year. Ids, in series order. */
export type Split = { quarter: string[]; year: string[] };

/** How many books, their words, and how many of them have no known length (in `books`, in no words). */
export type FinishTotal = { books: number; words: number; unknown: number };

/** A planned book that comes before an earlier book of the series, `earlier` the first such one. */
export type OutOfOrder = { id: string; earlier: string };

/** The bare year the rest goes in: the quarter's own, or the next for a fourth quarter, which has no later one. */
export function restYear(quarter: string): string {
  const year = Number(quarter.slice(0, 4));
  return String(quarter.endsWith("Q4") ? year + 1 : year);
}

/**
 * The split offered: the books to plan, in series order, while they fit `room`. The first that doesn't, or whose length
 * is unknown, goes in the year with everything after it, so a later book that would fit never jumps ahead.
 */
export function splitSeries(books: readonly FinishBook[], room: number): Split {
  const plan = books.filter((b) => b.state === "plan");
  let left = room;
  const stop = plan.findIndex((b) => {
    if (b.words === null || b.words > left) return true;
    left -= b.words;
    return false;
  });
  const line = stop === -1 ? plan.length : stop;
  return { quarter: plan.slice(0, line).map((b) => b.id), year: plan.slice(line).map((b) => b.id) };
}

/** Whether a book counts as left to read: not Parked, and out. */
export const isLeft = (b: FinishBook) => b.state !== "done" && b.state !== "parked" && !b.notOut;

export function finishTotal(books: readonly FinishBook[]): FinishTotal {
  return {
    books: books.length,
    words: books.reduce((sum, b) => sum + (b.words ?? 0), 0),
    unknown: books.filter((b) => b.words === null).length,
  };
}

/** The split with its line moved one book: `1` takes the year's first book into the quarter, `-1` gives its last back. */
export function moveLine({ quarter, year }: Split, by: 1 | -1): Split {
  return by === 1
    ? { quarter: [...quarter, ...year.slice(0, 1)], year: year.slice(1) }
    : { quarter: quarter.slice(0, -1), year: [...quarter.slice(-1), ...year] };
}

/**
 * What a series' page offers (TASK-305): `last` when one unread book is all that remains and it isn't planned, `finish`
 * while a book is left to plan or planned, null when there is nothing to plan (all read, or the rest in hand, Parked or
 * not out). With everything planned it stays: it still says what is left.
 */
export function finishOffer(books: readonly FinishBook[]): "last" | "finish" | null {
  const unread = books.filter((b) => b.state !== "done");
  if (unread.length === 1 && unread[0].state === "plan") return "last";
  return unread.some((b) => b.state === "plan" || b.state === "planned") ? "finish" : null;
}

/** Where a period falls, as `plan_placed` orders them (etl/views.sql): a bare year after its own quarters. */
const when = (period: string) => Number(period.slice(0, 4)) * 10 + (period.length > 4 ? Number(period.slice(-1)) : 5);

/**
 * Each book already planned that would come before an earlier book of the series, once `split` is placed: it stays put,
 * and the screen says so. In one quarter the ordinals decide, and the split's books join the end; a bare year has no
 * order inside it. A book not placed anywhere (Parked, in hand, not out) is before and after nothing.
 */
export function outOfOrder(books: readonly FinishBook[], split: Split, quarter: string): OutOfOrder[] {
  const joins = new Map<string, { at: number; ordinal: number }>([
    ...split.quarter.map((id) => [id, { at: when(quarter), ordinal: Infinity }] as const),
    ...split.year.map((id) => [id, { at: when(restYear(quarter)), ordinal: 0 }] as const),
  ]);
  const place = (b: FinishBook) => joins.get(b.id)
    ?? (b.state === "planned" && b.period !== null ? { at: when(b.period), ordinal: b.ordinal ?? 0 } : null);
  return books.flatMap((book, i) => {
    const own = book.state === "planned" ? place(book) : null;
    if (!own) return [];
    const earlier = books.slice(0, i).find((b) => {
      const p = place(b);
      return p !== null && (p.at > own.at || (p.at === own.at && p.ordinal > own.ordinal));
    });
    return earlier ? [{ id: book.id, earlier: earlier.id }] : [];
  });
}

/** What the sources say of the series' length (5.43, D-228). */
export type SeriesFacts = { hardcoverComplete: boolean | null; hardcoverMainBooks: number | null; totalBooks: number | null };

/**
 * Whether the series has a book still to come: one listed isn't out, or it isn't done by D-228's rule, asked of the
 * main books listed rather than read (a whole-number position, or none). Hardcover must call it complete with none of
 * its main books missing here; with no Hardcover data, the stated total must be listed; with neither it isn't known to
 * be done, so you wait.
 */
export function waitsForMore(books: readonly FinishBook[], facts: SeriesFacts): boolean {
  if (books.some((b) => b.notOut)) return true;
  const main = books.filter((b) => b.position === null || Number.isInteger(b.position)).length;
  if (facts.hardcoverComplete !== null) {
    return !facts.hardcoverComplete || main < (facts.hardcoverMainBooks ?? facts.totalBooks ?? main);
  }
  return facts.totalBooks === null || main < facts.totalBooks;
}

/** Why a split sent can't be placed: not in series order, or books that aren't as they were when it was offered. */
export type SplitProblem = { order: true } | { changed: { id: string; title: string; now: string }[] };

/**
 * A split against the series as it is now (`books`, the done ones too), or null when it can go to `placeMany`. It holds
 * every book left to plan, in series order. A book planned, started, finished or parked since is left to `placeMany`,
 * which checks it under its locks and says what happened to it.
 */
export function splitProblem(books: readonly FinishBook[], split: Split): SplitProblem | null {
  const sent = [...split.quarter, ...split.year];
  const at = new Map(books.map((b, i) => [b.id, i]));
  const places = sent.flatMap((id) => at.get(id) ?? []);
  if (places.some((p, i) => i > 0 && p <= places[i - 1])) return { order: true };
  const changed = [
    ...sent.filter((id) => !at.has(id)).map((id) => ({ id, title: "A book in this split", now: "isn't in the series now" })),
    ...books.flatMap(({ id, title, state }) => {
      const now = sent.includes(id) ? (state === "not_out" ? "isn't out yet" : null)
        : state === "plan" ? "is left to plan too" : null;
      return now ? [{ id, title, now }] : [];
    }),
  ];
  return changed.length ? { changed } : null;
}
