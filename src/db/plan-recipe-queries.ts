// Filling a quarter: the recipe, the draft, the surprise and finishing a series (6.80, D-282).
import { sql } from "./index";
import { ownedAs, type PlanFor, targetStart, newAuthor, bookWords, wordsEstimated, meets, notOnSheet } from "./query-parts";
import { readingSettings } from "./shared-queries";
import { planPeriod } from "./plan-queries";
import { SUGGESTION_REASONS, type SuggestionReason, type PlanSuggestion, planRoom } from "./plan-pick-queries";
import { NO_PLAN_FILTERS, PLAN_FILTER_KEYS, type PlanFilterKey, type PlanFilters } from "@/lib/plan-filters";
import {
  type FinishBook, finishTotal, type FinishTotal, isLeft, type OutOfOrder, outOfOrder, restYear, type SeriesFacts,
  type Split, splitSeries, waitsForMore,
} from "@/lib/finish-series";
import {
  type Draft, type DraftBook, type DraftPick, draftQuarter, type Surprise, surprise, type Swap, swapPick, whyItFits,
} from "@/lib/plan-draft";
import { fillRecipe, type FilledSlot, meetsSlot, type RecipeBook, type RecipeSlot } from "@/lib/plan-recipe";
import { wordsPerYear } from "@/lib/settings";
import { isQuarter } from "@/lib/quarter";
import { quarterStart } from "@/lib/quarter-close";

/** The quarter recipe (task 5.60, TASK-298): its slots in order; empty when none is saved. */
export async function planRecipe(): Promise<RecipeSlot[]> {
  return sql<RecipeSlot[]>`SELECT kind, value, count FROM plan_recipe ORDER BY position`;
}

/** Each genre slot's name (a path's last segment, split in SQL, D-98), by the path the recipe holds. */
export async function recipeGenreNames(slots: readonly RecipeSlot[]): Promise<Record<string, string>> {
  const paths = slots.filter((s) => s.kind === "genre").map((s) => s.value!);
  if (paths.length === 0) return {};
  const rows = await sql<{ path: string; name: string }[]>`
    SELECT p.path, min(l.name) AS name FROM unnest(${paths}::text[]) AS p(path)
    JOIN book_genre_levels l ON lower(l.genre COLLATE "default") = lower(p.path)
    GROUP BY p.path`;
  return Object.fromEntries(rows.map((r) => [r.path, r.name]));
}

/** A planned book as a recipe slot names it. */
export type RecipeFillBook = RecipeBook & { title: string };

/**
 * Which planned book fills which slot of the recipe in `period`, a quarter (task 5.60, F-65, D-253): `fillRecipe` over
 * the quarter's `reading_plan` rows in their order. A book counts while it is To read, Reading or Listening, and once
 * Read, so a book planned and finished there keeps its slot and a slot doesn't reopen as you read; a planned reread
 * counts as *A reread*. Read from the rows themselves, not `plan_book_words`, which leaves listens out and counts a
 * book only at its earliest period. Words are `plan_book_words`' rule; genres every level of `book_genre_levels`;
 * *A new author* is one with no live read in `book_reads` finished before the quarter starts, an undated read
 * counting as before (but the planned book's own, unless it is a reread), so reading the book doesn't empty its own slot; owned is 5.58's rule (`ownedAs`). With no
 * recipe saved, no slots. Derived on every call, never stored (hard rule 2).
 */
export async function recipeFill(userId: string, period: string): Promise<FilledSlot<RecipeFillBook>[]> {
  if (!isQuarter(period)) throw new Error(`not a quarter: ${period}`);
  const slots = await planRecipe();
  return slots.length === 0 ? [] : fillRecipe(slots, await recipeBooks(userId, period));
}

/** The books of `period`, a quarter, that can fill a slot, in its order: `recipeFill`'s, and the draft's (task 5.61). */
async function recipeBooks(userId: string, period: string): Promise<RecipeFillBook[]> {
  return sql<RecipeFillBook[]>`
    SELECT b.id, b.title, p.reread,
           ${bookWords()} AS words,
           ARRAY(SELECT l.genre FROM book_genre_levels l WHERE l.book_id = b.id ORDER BY l.genre) AS genres,
           ${newAuthor(userId, quarterStart(period), sql`p.reread`)} AS "newAuthor",
           ${ownedAs("physical")} AS "ownedPaper", ${ownedAs("audio")} AS "ownedAudio"
    FROM reading_plan p
    JOIN books b ON b.id = p.book_id AND b.deleted_at IS NULL
    JOIN book_status s ON s.user_id = p.user_id AND s.book_id = p.book_id
    LEFT JOIN reading_settings rs ON rs.user_id = p.user_id
    WHERE p.user_id = ${userId} AND p.period = ${period}
      AND s.status IN ('to_read', 'reading', 'listening', 'read')
    ORDER BY p.ordinal, b.id`;
}

/* ── Draft my quarter (task 5.61, F-65, D-253) ──────────── */

/** A book the draft could take: what the rules need (`DraftBook`) and what its row shows. */
type PoolBook = DraftBook & Omit<PlanSuggestion, "reason" | "detail" | "rank" | "follows"> & {
  reason: SuggestionReason | "everything";
  detail: string | null;
};

/** One pick of a draft: a row the sheet draws like a suggestion's, with its slot and why it is there. `slot` is the one the
 * draft took it for; which it fills once planned is `fillPlaces`'s, from `meets`. */
export type DraftPickRow = Omit<PlanSuggestion, "reason" | "rank" | "follows"> & Omit<DraftPick, "book"> & {
  reason: SuggestionReason | "everything";
  /** The draft's books before it that it must come after: `after`'s, and the earlier ones of its series On deck. */
  behind: string[];
  /** Every slot of the recipe it could fill once planned, by position: which one it fills depends on the books before it. */
  meets: number[];
};

/** A quarter's draft: `draftQuarter`'s answer, its picks as rows, and the room it had to fill. */
export type QuarterDraft = Omit<Draft, "picks" | "slots"> & {
  picks: DraftPickRow[]; slots: (FilledSlot<RecipeFillBook> & { early?: string })[]; room: number;
  /** Each genre slot's name, by its path, as the recipe's own answer has them. */
  names: Record<string, string>;
};

/** A swap's answer (`swapPick`), its pick as a row. */
export type QuarterSwap = Omit<Swap, "pick"> & { pick: DraftPickRow | null };

/** What a draft or a swap is asked with. */
type DraftAsk = { seed: number; drop: string[]; filters: PlanFilters | null };

/**
 * Every book `period`'s draft could take, *Recommended*'s order first, then the other groups' in the sheet's order, then
 * the rest: `plan_sheet`'s rows, and the To read and Unlisted books it holds back, each with the earlier books it waits
 * for (`plan_waiting`, the sheet's own series rule, 5.51), so books 2 and 3 can be drafted together. Read books are in
 * only when the recipe has an *A reread* slot, the one place a draft takes one. A book planned in any year or quarter is
 * out; one On deck is in, and accepting moves it. One that doesn't meet the filters in force is marked, not left out, so
 * a draft that holds it can still be added up.
 */
async function draftPool(
  who: PlanFor, room: number, today: string, filters: PlanFilters | null, slots: readonly RecipeSlot[],
): Promise<PoolBook[]> {
  const { userId, target } = who;
  const others = ["to_read", "unlisted", ...(slots.some((s) => s.kind === "reread") ? ["read"] : [])];
  const genres = slots.filter((s) => s.kind === "genre").map((s) => s.value!.toLowerCase());
  const asksNew = slots.some((s) => s.kind === "new_author");
  return sql<PoolBook[]>`
    WITH sheet AS MATERIALIZED (
      SELECT * FROM plan_sheet(${userId}, ${target}, ${room}::bigint, ${today}::date, true)
    ), pool AS MATERIALIZED (
      SELECT book_id, reason, status, unlisted, period, words, word_source, detail, rank, rec_rank, rec_reason, rec_detail
      FROM sheet
      UNION ALL
      SELECT o.*, NULL, NULL, NULL, NULL, NULL FROM (${notOnSheet(who, others)}) o
    ), waiting AS MATERIALIZED (
      SELECT * FROM plan_waiting(${userId}, ${target})
    ), waits AS (
      -- A reread waits on no earlier book, as on the sheet.
      SELECT x.id, array_agg(x.earlier ORDER BY x.earlier) AS books
      FROM (
        SELECT b.id, w.book_id AS earlier
        FROM books b JOIN waiting w ON w.series_id = b.series_id AND w.series_position < b.series_position
        UNION
        SELECT b.id, w.book_id
        FROM books b JOIN waiting w ON w.subseries_id = b.subseries_id AND w.subseries_position < b.subseries_position
      ) x
      GROUP BY x.id
    ), decked AS (
      -- An earlier book On deck holds nothing back, but one drafted too comes first.
      SELECT x.id, array_agg(x.earlier ORDER BY x.earlier) AS books
      FROM (
        SELECT b.id, e.id AS earlier
        FROM pool p JOIN books e ON e.id = p.book_id JOIN books b ON b.series_id = e.series_id AND e.series_position < b.series_position
        WHERE p.period = 'on_deck' AND p.status = 'to_read'
        UNION
        SELECT b.id, e.id
        FROM pool p JOIN books e ON e.id = p.book_id JOIN books b ON b.subseries_id = e.subseries_id AND e.subseries_position < b.subseries_position
        WHERE p.period = 'on_deck' AND p.status = 'to_read'
      ) x
      GROUP BY x.id
    ), genre AS (
      -- Only the genres the recipe asks for, at any level (D-98).
      SELECT l.book_id, array_agg(l.genre) AS genres
      FROM book_genre_levels l WHERE lower(l.genre COLLATE "default") = ANY(${genres}::text[])
      GROUP BY l.book_id
    )
    SELECT b.id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           b.author_id AS "authorId", b.series_id AS "seriesId", b.universe_id AS "universeId",
           s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread, s.period, s.words,
           COALESCE(s.word_source = 'estimated', false) AS estimated,
           COALESCE(s.rec_reason, s.reason) AS reason, COALESCE(s.rec_detail, s.detail) AS detail,
           s.reason = 'everything' AS rest,
           CASE WHEN s.status = 'read' THEN '{}' ELSE COALESCE(w.books, '{}') END AS "waitsFor",
           CASE WHEN s.status = 'read' THEN '{}' ELSE COALESCE(d.books, '{}') END AS "comesAfter",
           COALESCE(g.genres, '{}') AS genres,
           ${asksNew ? newAuthor(userId, targetStart(target), sql`(s.status = 'read') IS TRUE`) : sql`false`} AS "newAuthor",
           ${ownedAs("physical")} AS "ownedPaper", ${ownedAs("audio")} AS "ownedAudio",
           (${meets(filters, sql`s.words`, who)}) AS matches
    FROM pool s
    JOIN books b ON b.id = s.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN waits w ON w.id = b.id
    LEFT JOIN decked d ON d.id = b.id
    LEFT JOIN genre g ON g.book_id = b.id
    WHERE (s.status IS DISTINCT FROM 'read' OR ${others.includes("read")}::boolean)
      -- A Read book's rows from reads finished where they were planned don't count: only its planned reread does (5.26).
      AND NOT EXISTS (SELECT 1 FROM reading_plan p
                      WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.period <> 'on_deck'
                        AND (s.status IS DISTINCT FROM 'read' OR p.reread))
    ORDER BY s.rec_rank NULLS LAST, array_position(${[...SUGGESTION_REASONS]}::text[], s.reason) NULLS LAST, s.rank, b.title, b.id`;
}

/** What a draft of `period` starts from: its room, the recipe, the books already there and the pool. */
async function draftStart(userId: string, period: string, today: string, filters: PlanFilters | null) {
  if (!isQuarter(period)) throw new Error(`not a quarter: ${period}`);
  const [room, slots, planned] = await Promise.all([planRoom(userId, period, today), planRecipe(), recipeBooks(userId, period)]);
  return { room, slots, planned, pool: await draftPool({ userId, target: period }, room, today, filters, slots) };
}

/** Why a book of the pool is there: its suggestion's own line, else where it comes from. */
const ownLine = ({ detail, reread, unlisted }: PoolBook) => detail
  ?? (reread ? "A book you've read" : unlisted ? "In your library, not on your list" : "On your to-read list");

/** A pick as the sheet draws it, `above` the draft's books before it. It says why it is there: after the book of its series it follows in the draft, else its
 * suggestion's own line, else where it comes from. */
function pickRow({ book, slot, kept, after }: DraftPick<PoolBook>, above: PoolBook[], slots: readonly RecipeSlot[]): DraftPickRow {
  const { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    period, words, estimated, reason } = book;
  const before = above.filter((b) => book.waitsFor.includes(b.id) || book.comesAfter.includes(b.id));
  const follows = before.at(-1);
  const detail = follows ? `After ${follows.title}` : ownLine(book);
  return { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    period, words, estimated, reason, detail, slot, kept, after, behind: before.map((b) => b.id),
    meets: slots.flatMap((s, i) => (meetsSlot(s, book) ? [i + 1] : [])) };
}

/**
 * *Draft my quarter* (task 5.61, TASK-300, F-65, D-253): books for `period`'s room, by `draftQuarter`'s rules
 * (src/lib/plan-draft.ts): the ones in `keep`, then the recipe's open slots, then *Recommended*'s order, none of `drop`.
 * The same seed over the same library answers the same draft. Writes nothing; derived on every call (hard rule 2).
 */
export async function quarterDraft(
  userId: string, period: string, today: string, { keep, ...ask }: DraftAsk & { keep: string[] },
): Promise<QuarterDraft> {
  const start = await draftStart(userId, period, today, ask.filters);
  const draft = draftQuarter({ ...start, ...ask, keep });
  return {
    ...draft, room: start.room, names: await recipeGenreNames(start.slots),
    picks: draft.picks.map((p, i, all) => pickRow(p, all.slice(0, i).map((a) => a.book), start.slots)),
    slots: draft.slots.map((s) => ({ ...s, books: s.books.map(fillBook) })),
  };
}

/** A slot's book with no more than the recipe's own answer has (`recipeFill`). */
const fillBook = ({ id, title, words, genres, reread, newAuthor, ownedPaper, ownedAudio }: RecipeFillBook): RecipeFillBook =>
  ({ id, title, words, genres, reread, newAuthor, ownedPaper, ownedAudio });

/** *Swap* (task 5.61): `swapPick` for the book `out` of `draft`, null when `out` isn't in it any more. Writes nothing. */
export async function quarterSwap(
  userId: string, period: string, today: string, { draft, out, ...ask }: DraftAsk & { draft: string[]; out: string },
): Promise<QuarterSwap | null> {
  const start = await draftStart(userId, period, today, ask.filters);
  const swap = swapPick({ ...start, ...ask, draft, out });
  if (!swap) return null;
  const above = draft.slice(0, draft.indexOf(out)).flatMap((id) => start.pool.find((b) => b.id === id) ?? []);
  return { ...swap, pick: swap.pick && pickRow(swap.pick, above, start.slots) };
}

/** The book *Surprise me* drew (task 5.64): what a row of the sheet needs, its cover, and why it fits. */
export type SurpriseBook = Omit<PlanSuggestion, "reason" | "rank" | "follows"> & { coverUrl: string | null; why: string[] };

/** *Surprise me*'s answer: a book, or, when nothing fits, why, and what to loosen. */
export type QuarterSurprise = { room: number } & (
  | { book: SurpriseBook; startedOver: boolean; fitting: number }
  | (Extract<Surprise, { book: null }> & {
    /** The filters in force that, taken off alone, leave a book. */
    loosen: PlanFilterKey[];
    /** None does alone, but taking them all off does. */
    clear: boolean;
  })
);

/**
 * *Surprise me* (task 5.64, F-65, D-253): one book for `period`'s room by `surprise`'s rules (src/lib/plan-draft.ts), from
 * the draft's pool, none of `shown` until every fitting book has been. With nothing that fits, some room and filters in
 * force, the pool is read again without each, so only a filter worth taking off is named. A genre is new when none of the book's
 * top-level ones has a read finished this year, `plan_sheet`'s rule for *A change of genre*. Writes nothing (hard rule 2).
 */
export async function quarterSurprise(
  userId: string, period: string, today: string, { filters, ...ask }: { seed: number; shown: string[]; filters: PlanFilters | null },
): Promise<QuarterSurprise> {
  if (!isQuarter(period)) throw new Error(`not a quarter: ${period}`);
  const room = await planRoom(userId, period, today);
  /** The pool under `f`, which holds Read books only when the filter asks for a reread. */
  const poolOf = (f: PlanFilters | null) => draftPool({ userId, target: period }, room, today, f,
    f?.slot === "reread" ? [{ kind: "reread", value: null, count: 1 }] : []);
  const draw = (pool: PoolBook[], f: PlanFilters | null) => surprise({ pool, room, ...ask, reread: f?.slot === "reread" });
  const drawn = draw(await poolOf(filters), filters);
  if (drawn.book === null) {
    // With no room, no filter is in the way.
    const inForce = filters && room > 0 ? PLAN_FILTER_KEYS.filter((k) => filters[k] !== null) : [];
    const leaves = async (f: PlanFilters) => draw(await poolOf(f), f).book !== null;
    const worth = await Promise.all(inForce.map((k) => leaves({ ...filters!, [k]: null })));
    const loosen = inForce.filter((_, i) => worth[i]);
    return { ...drawn, room, loosen, clear: loosen.length === 0 && inForce.length > 1 && await leaves(NO_PLAN_FILTERS) };
  }
  const { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    words, estimated } = drawn.book;
  const [more] = await sql<{ coverUrl: string | null; newGenre: boolean }[]>`
    WITH top_genre AS (SELECT book_id, lower(genre) AS genre FROM book_genre_levels WHERE depth = 1)
    SELECT b.cover_url AS "coverUrl",
           EXISTS (SELECT 1 FROM top_genre g WHERE g.book_id = b.id)
           AND NOT EXISTS (
             SELECT 1 FROM top_genre g JOIN top_genre rg ON rg.genre = g.genre JOIN book_reads r ON r.book_id = rg.book_id
             WHERE g.book_id = b.id AND r.user_id = ${userId}
               AND extract(year FROM r.finished_on) = extract(year FROM ${today}::date)) AS "newGenre"
    FROM books b WHERE b.id = ${id} AND b.deleted_at IS NULL`;
  const { coverUrl, newGenre } = more ?? { coverUrl: null, newGenre: false };
  return {
    room, startedOver: drawn.startedOver, fitting: drawn.fitting,
    book: { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
      period: drawn.book.period, words, estimated, detail: ownLine(drawn.book), coverUrl,
      why: whyItFits({ ...drawn.book, newGenre }, room) },
  };
}

/**
 * A series' live books in its page's order (`series_position`, none last, then title), each as finishing the series
 * sees it (src/lib/finish-series.ts), and what the sources say of its length; null for no such series. Read and DNF
 * books are in it, as `done`. A planned book shows its earliest period; a Read one's rows are never looked at, so a
 * planned reread, and a reread pass, are no part of this (5.63). Words are `plan_book_words`' rule.
 */
export async function seriesToFinish(
  userId: string, seriesId: string, today: string,
): Promise<{ id: string; name: string; facts: SeriesFacts; books: FinishBook[] } | null> {
  const [row] = await sql<{ id: string; name: string; facts: SeriesFacts; books: FinishBook[] }[]>`
    SELECT s.id, s.name,
           json_build_object('hardcoverComplete', s.hardcover_complete, 'hardcoverMainBooks', s.hardcover_main_books,
                             'totalBooks', s.total_books) AS facts,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', b.id, 'title', b.title, 'position', b.series_position, 'words', ${bookWords()},
               'estimated', ${wordsEstimated()},
               'state', CASE WHEN st.status IN ('read', 'dnf') THEN 'done'
                             WHEN st.status IN ('reading', 'listening') THEN 'in_hand'
                             WHEN st.status = 'parked' THEN 'parked'
                             WHEN pl.level <> 'on_deck' THEN 'planned'
                             WHEN n.not_out THEN 'not_out'
                             ELSE 'plan' END,
               'period', pl.period, 'ordinal', pl.ordinal, 'notOut', n.not_out)
               ORDER BY b.series_position NULLS LAST, b.title, b.id)
             FROM books b
             LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
             LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
             LEFT JOIN releases rl ON rl.book_id = b.id
             LEFT JOIN LATERAL (
               SELECT pp.period, pp.level, pp.ordinal FROM plan_period pp
               WHERE pp.user_id = ${userId} AND pp.book_id = b.id
               ORDER BY pp.level = 'on_deck', pp.year, pp.quarter NULLS LAST
               LIMIT 1
             ) pl ON true
             -- A release after today (dates compare as text, never cast), or on Coming out with no date.
             CROSS JOIN LATERAL (
               SELECT (st.status IS NULL OR st.status NOT IN ('reading', 'listening', 'read', 'dnf'))
                      AND COALESCE(rl.release_date > ${today}, rl.book_id IS NOT NULL AND st.status IS NULL) AS not_out
             ) n
             WHERE b.series_id = s.id AND b.deleted_at IS NULL), '[]'::json) AS books
    FROM book_series s WHERE s.id = ${seriesId}`;
  return row ?? null;
}

/** What finishing a series takes, and the split offered (task 5.63). */
export type SeriesFinish = {
  id: string; name: string;
  /** The quarter asked for, its room, and the bare year the rest goes in. */
  period: string; room: number; capacity: number; year: string;
  /** Read, of its total, as its page says them (`series_progress`). */
  read: number; total: number;
  /** Its books neither read nor DNF, in series order. */
  books: FinishBook[];
  /** Left to read: every one but a Parked book and one not out; and of those, the ones left to plan. */
  left: FinishTotal; toPlan: FinishTotal;
  split: Split; outOfOrder: OutOfOrder[];
  /** How many quarters `left` takes if you read nothing else: its words over a full quarter's capacity, rounded up. */
  quarters: number;
  /** It has a book still to come (`waitsForMore`, 5.43). */
  waiting: boolean;
};

/**
 * *Finish this series* (task 5.63, TASK-304, F-65, D-253): what is left of it, how long that takes, and which books go in
 * `period` (a quarter) and which in the bare year; null for no such series. Writes nothing; derived on every call (hard
 * rule 2). A full quarter is `plan_capacity_on`'s for a quarter you aren't in: the one you're in counts only its days left.
 */
export async function seriesFinish(userId: string, seriesId: string, period: string, today: string): Promise<SeriesFinish | null> {
  if (!isQuarter(period)) throw new Error(`not a quarter: ${period}`);
  const [series, figures, settings, [progress]] = await Promise.all([
    seriesToFinish(userId, seriesId, today), planPeriod(userId, period, today), readingSettings(userId),
    sql<{ read: number; total: number }[]>`
      SELECT books_read::int AS read, total_books::int AS total FROM series_progress
      WHERE series_id = ${seriesId} AND user_id = ${userId}`,
  ]);
  if (!series) return null;
  const room = Math.floor(figures.capacity - figures.plannedWords);
  const books = series.books.filter((b) => b.state !== "done");
  const left = finishTotal(books.filter(isLeft));
  const split = splitSeries(books, room);
  return {
    id: series.id, name: series.name, period, room, capacity: figures.capacity, year: restYear(period), books, left,
    read: progress?.read ?? 0, total: progress?.total ?? series.books.length,
    toPlan: finishTotal(books.filter((b) => b.state === "plan")),
    split, outOfOrder: outOfOrder(books, split, period),
    quarters: Math.ceil(left.words / (wordsPerYear(settings, Number(period.slice(0, 4))) / 4)),
    waiting: waitsForMore(series.books, series.facts),
  };
}
