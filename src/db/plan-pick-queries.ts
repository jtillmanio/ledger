// What to plan next: the suggestions, the plan's search and its filters (6.80, D-282).
import { sql } from "./index";
import {
  likeText, ownedAs, inLength, inSeries, plannedIn, bookWords, wordsEstimated, filterTests, meets, sheetPool,
} from "./query-parts";
import { planPeriod } from "./plan-queries";
import type { ToReadLevel } from "./book-status-queries";
import type { PlanFilters, PlanLength, PlanOwned, PlanSeries } from "@/lib/plan-filters";
import { isYearOrQuarter } from "@/lib/quarter";

/* ── Plan a year or a quarter: the suggestions (task 2.10b, F-65, D-104, D-108) ──────────── */

/**
 * The planning sheet's groups, in the order it shows them: the roadmap entry 2.10b's, with task 5.59's four (TASK-297,
 * D-253; mockup `plan`): *Catch up* first, *Owned and unread*, *Waiting longest* and *Like your favourites* after *On
 * deck*. A book is in the first group that lists it in `plan_sheet`'s order (etl/views.sql), which is this one but for
 * *Waiting longest*, which lists only what no other group does.
 */
export const SUGGESTION_REASONS = [
  "catch_up", "next_in_series", "next_on_shelf", "from_author", "from_read_author", "on_deck",
  "owned_unread", "waiting_longest", "like_favourites",
  "coming_out", "recently_added", "fits_room", "genre_change",
] as const;
export type SuggestionReason = (typeof SUGGESTION_REASONS)[number];

/** One suggestion: a book, the group it is in, its place there, and its reason line. */
export type PlanSuggestion = {
  id: string; title: string; author: string | null;
  /** The book's place (task 2.2j, D-134): its universe, series and `#position`, for the row's place line. */
  universe: string | null; series: string | null; seriesPosition: number | null;
  /** The ids of its author, series and universe, so the place line's names link (task 5.9b, TASK-140). */
  authorId: string | null; seriesId: string | null; universeId: string | null;
  reason: SuggestionReason;
  /** The reason line: *Next in Red Rising · you've read 3 of 6*, *Out May 4, 2027*, *Catch up: book 4 is out 4 May · 2 to go*. */
  detail: string;
  /** 1… within its group. */
  rank: number;
  /** Its status now: *Catch up* and groups 1–4 also list Unlisted books and books with no status row (*From authors
   * you've read* since task 5.38), *Owned and unread* Unlisted books, and On deck a Read book's reread there (task 5.39). */
  status: "to_read" | "unlisted" | "read" | null;
  /** A Read book, so placing it plans or moves its reread (tasks 5.26, 5.39): in the suggestions, its reread On
   * deck (D-218), which placing moves; the row tags it *Reread*. */
  reread: boolean;
  /** Placing it writes `to_read` too (1.21's promote): the sheet tags it *Unlisted* (1.22). */
  unlisted: boolean;
  /** Where it is already planned, outside the target (`2027-Q3`, `2027`, `on_deck`), or null. */
  period: string | null;
  /** Its words as `plan_book_words` counts them, or null when unknown. */
  words: number | null;
  estimated: boolean;
  /** The follows it is the next book of for the target (task 5.51): `series:<id>`, `subseries:<id>`, `universe:<id>`
   * or `shelf:<id>`. Placing it asks `planNext` for theirs; empty outside *Next in series* and *Next on shelf*. */
  follows: string[];
};

/**
 * What to plan in `target` (`2027-Q2` or `2027`), grouped by why, from `plan_suggestions`
 * (etl/views.sql): run when the sheet opens, never stored (hard rule 2). The room *Fits the room
 * left* fills is the target's capacity less its planned words, as `planCapacity` reads them, so
 * the sheet's budget line and this agree. `today` is the Eastern day (`YYYY-MM-DD`): *Recently
 * added* counts 90 days back from it, *A change of genre* reads its year, and *From authors you've
 * read* counts back your `suggest_author_years` from it (task 5.38). Groups come in
 * `SUGGESTION_REASONS` order, each by rank; a book is in one group only.
 */
export async function planSuggestions(userId: string, target: string, today: string): Promise<PlanSuggestion[]> {
  return (await planSuggestionViews(userId, target, today)).byReason;
}

/** The planning sheet's two views of one call (task 5.38c, TASK-225, D-220). */
export type SuggestionViews = {
  /** *By reason*: `planSuggestions`' rows, in its order. */
  byReason: PlanSuggestion[];
  /**
   * *Recommended*: every book of *Catch up* and the next five groups once: the catch-ups first, the soonest release
   * first (task 5.59), then the source you touched most recently (a follow's or an author's latest read, an On deck
   * book's date added; none last), ties in the groups' order. Each row's `reason` and `detail` are that source's and
   * `rank` its place, 1… over the whole list. Never the groups after *On deck*, which stay headings in both views.
   */
  recommended: PlanSuggestion[];
};

/**
 * `planSuggestions` and *Recommended* (task 5.38c) from one `plan_suggestions` call: the ranked place, reason and
 * line are its `rec_*` columns, worked out in SQL, so neither the route nor the sheet sorts anything. `filters`
 * (task 5.58) keeps the rows that meet them: a book's group, reason and `rank` are what they are with none, so a
 * filtered list's ranks can skip.
 */
export async function planSuggestionViews(
  userId: string, target: string, today: string, filters: PlanFilters | null = null,
): Promise<SuggestionViews> {
  const rows = await suggestionRows(userId, target, today, { filters });
  // Each row is its by-reason suggestion and, for *Catch up* and the next five groups, its place in the ranked list.
  const split = rows.map(({ recRank, recReason, recDetail, ...row }) => ({ row, rec: { recRank, recReason, recDetail } }));
  const byReason: PlanSuggestion[] = split.map((s) => s.row);
  const recommended: PlanSuggestion[] = split
    .filter((s) => s.rec.recRank !== null)
    .map(({ row, rec }) => ({ ...row, reason: rec.recReason!, detail: rec.recDetail!, rank: rec.recRank! }))
    .sort((a, b) => a.rank - b.rank);
  return { byReason, recommended };
}

type SuggestionRow = PlanSuggestion & { recRank: number | null; recReason: SuggestionReason | null; recDetail: string | null };

/** The words `target` has left, its capacity less its planned words, as `planCapacity` reads them: `plan_sheet`'s room. */
export async function planRoom(userId: string, target: string, today: string): Promise<number> {
  const period = await planPeriod(userId, target, today);
  return Math.floor(period.capacity - period.plannedWords);
}

/** One `plan_suggestions` call for `target`, with the room `planCapacity` leaves it; `follows` narrows it to the
 * rows next in any of those follows (task 5.51), and `filters` to the books that meet them (5.58), in the same order. */
async function suggestionRows(
  userId: string, target: string, today: string, opts: { follows?: string[]; filters: PlanFilters | null },
): Promise<SuggestionRow[]> {
  const { follows, filters } = opts;
  const room = await planRoom(userId, target, today);
  return sql<SuggestionRow[]>`
    SELECT s.book_id AS id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
           s.reason, s.detail, s.rank, s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread,
           s.period, s.words, COALESCE(s.word_source = 'estimated', false) AS estimated,
           s.rec_rank AS "recRank", s.rec_reason AS "recReason", s.rec_detail AS "recDetail",
           COALESCE(s.follows, '{}') AS follows
    FROM plan_suggestions(${userId}, ${target}, ${room}::bigint, ${today}::date) s
    JOIN books b ON b.id = s.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE ${follows ? sql`s.follows && ${follows}::text[]` : sql`true`} AND ${meets(filters, sql`s.words`, { userId, target })}
    ORDER BY array_position(${[...SUGGESTION_REASONS]}::text[], s.reason), s.rank
  `;
}

/** A follow as the plan sheet names it (task 5.51): `<kind>:<id>`, the kinds *Next in series* and *Next on shelf* read. */
export const FOLLOW_REF = /^(subseries|series|universe|shelf):[^,:]{1,200}$/;

/**
 * What comes next in the follows a placed book was next in (task 5.51, D-227 (5)): run once the placement is written,
 * `plan_suggestions`' rows for `target` that are the next book of any of `follows` (`series:<id>`, …), each with its
 * own reason and line, as the sheet's *Next in series* and *Next on shelf* list them. The server picks them: the book
 * just placed counts as placed, so the follow's first book not placed is the one after it. Empty when the follow has
 * nothing more to offer, or its next book doesn't meet the `filters` in force (5.58). Derived on every call (hard rule 2).
 */
export async function planNext(
  userId: string, target: string, today: string, follows: string[], filters: PlanFilters | null = null,
): Promise<PlanSuggestion[]> {
  if (follows.length === 0) return [];
  const rows = await suggestionRows(userId, target, today, { follows, filters });
  // *Recommended*'s columns belong to the whole sheet's ranking, not to a row listed beneath another.
  return rows.map((row) => ({ ...row, recRank: undefined, recReason: undefined, recDetail: undefined }));
}

/** One of the planning sheet's search matches (task 2.10c, F-65): a book the sheet can place in its target. */
export type PlanSearchHit = Omit<PlanSuggestion, "reason" | "detail" | "rank" | "status" | "follows"> & {
  /** Its status now: a book with none, To read, Unlisted, Parked or Read. Placing an Unlisted or Parked one, or one
   * with none, writes `to_read`; placing a Read one plans a reread and leaves it Read (task 5.26). */
  status: "to_read" | "unlisted" | "parked" | "read" | null;
  /** `to_read_level`'s level (D-37), null unless it is To read: the row's place tag (`placeTag`). */
  level: ToReadLevel | null;
  /** Calibre has it (`calibre_id`): an Unlisted book reads *Unlisted · Calibre*. */
  calibre: boolean;
};

/**
 * The planning sheet's search (task 2.10c, F-65): your books whose title or author holds `q`, as
 * the Library's search matches them (1.22), or whose series' or universe's name does (task 5.23),
 * that can be placed in `target` (`2027-Q2` or `2027`). A DNF, Reading or Listening book is
 * left out, and so is one already planned in the target (for a year, planned anywhere in it), by
 * `plan_suggestions`' own test; an Unlisted or Parked book, or one with no status, is in, since
 * placing it moves it to To read (1.21, 5.15). A Read book is in too (task 5.26): placing it plans a
 * reread; it is left out when its planned reread is in the target (for a year, anywhere in it) or it has
 * any row in the target itself, and the rows of its reads finished where they were planned don't count
 * against a year. One planned elsewhere carries its period (`to_read_level`'s, or its planned reread's),
 * for *Move here*. Words as `plan_book_words` counts them. Titles starting
 * with `q` first, then the other title and author matches by title; then series matches, series by
 * series in position order; then universe matches, in the universe's reading order, a book with no
 * place in it after, by series. A missing position sorts last. At most 20. `filters` (task 5.58) keeps the matches
 * that meet them, before the 20 are cut; a typed search still finds a later book of an unread series (2.10c).
 */
export async function planSearch(
  userId: string, target: string, q: string, filters: PlanFilters | null = null,
): Promise<PlanSearchHit[]> {
  if (!isYearOrQuarter(target)) throw new Error(`not a year or a quarter: ${target}`);
  const like = likeText(q);
  const words = bookWords();
  const rows = await sql<PlanSearchHit[]>`
    SELECT b.id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
           st.status, (st.status = 'unlisted') IS TRUE AS unlisted, (st.status = 'read') IS TRUE AS reread,
           tl.level,
           COALESCE(tl.period, (SELECT p.period FROM reading_plan p
                                WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.reread)) AS period,
           (b.calibre_id IS NOT NULL) AS calibre,
           ${words} AS words,
           ${wordsEstimated()} AS estimated
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    -- What matched, strongest first: a book is listed once, under its first.
    CROSS JOIN LATERAL (SELECT CASE
      WHEN b.title ILIKE ${like} || '%' THEN 0
      WHEN b.title ILIKE '%' || ${like} || '%' OR a.name ILIKE '%' || ${like} || '%' THEN 1
      WHEN bs.name ILIKE '%' || ${like} || '%' THEN 2
      WHEN u.name ILIKE '%' || ${like} || '%' THEN 3
    END AS tier) m
    WHERE b.deleted_at IS NULL
      AND (st.status IS NULL OR st.status IN ('to_read', 'unlisted', 'parked', 'read'))
      AND m.tier IS NOT NULL
      AND ${meets(filters, words, { userId, target })}
      AND NOT ${plannedIn({ userId, target })}
    ORDER BY m.tier,
             -- A series or universe match keeps its books together, in their order.
             CASE m.tier WHEN 2 THEN bs.name WHEN 3 THEN u.name END,
             CASE m.tier WHEN 2 THEN bs.id WHEN 3 THEN u.id END,
             CASE m.tier WHEN 2 THEN b.series_position WHEN 3 THEN b.universe_position END NULLS LAST,
             CASE WHEN m.tier = 3 THEN bs.name END NULLS LAST,
             CASE WHEN m.tier = 3 THEN b.series_position END NULLS LAST,
             b.title, b.id
    LIMIT 20
  `;
  return rows;
}

/** *Everything that matches* (task 5.58): one page of it, and how many there are on all of them. */
export type PlanEverything = { books: PlanSearchHit[]; total: number };

/**
 * The rest of your To read and Unlisted books that meet `filters` (task 5.58, F-65, D-253): those no suggestion group
 * lists, not planned in `target`, and not waiting on an earlier unread book of their series: `plan_sheet`'s
 * `everything` rows, so the groups and this hold a book back by one rule. With `slot=reread` it is your Read books
 * instead (`sheetPool`, task 5.60), which wait on no earlier book. In the Library's series order (D-110), a
 * book in no series last, 20 at a time. `after` is the last book shown: the page starts past its place in the order,
 * whatever has been placed since, so none still to come is skipped or repeated. A book that placing an earlier one
 * releases (book 2 of its series) joins at its own place, which may be above the page: `planNext` or a fresh read
 * has it. After a book removed since, or one that never was, there is no page. `total` counts every page. Rows are the search's, so the sheet draws both alike. Derived on every call
 * (hard rule 2).
 */
export async function planEverything(
  userId: string, target: string, today: string, filters: PlanFilters, after: string | null = null,
): Promise<PlanEverything> {
  const room = await planRoom(userId, target, today);
  // The Library's series order with every NULL spelled out, so a row comparison is the order too.
  const place = sql`(bs.name IS NULL), COALESCE(bs.name, ''), COALESCE(bs.id, ''), (b.series_position IS NULL),
                    COALESCE(b.series_position, 0), b.title, b.id`;
  const [row] = await sql<PlanEverything[]>`
    WITH rest AS (
      SELECT b.id, b.title, a.name AS author,
             u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
             a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
             s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread, tl.level, s.period,
             (b.calibre_id IS NOT NULL) AS calibre, s.words, COALESCE(s.word_source = 'estimated', false) AS estimated,
             row_number() OVER (ORDER BY ${place}) AS n,
             ${after === null ? sql`true` : sql`ROW(${place}) > (
               SELECT ${place} FROM books b LEFT JOIN book_series bs ON bs.id = b.series_id
               WHERE b.id = ${after} AND b.deleted_at IS NULL)`} AS due
      FROM (${sheetPool({ userId, target }, room, today, filters)}) s
      JOIN books b ON b.id = s.book_id
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_series bs ON bs.id = b.series_id
      LEFT JOIN book_universes u ON u.id = b.universe_id
      LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
      WHERE s.reason = 'everything' AND ${meets(filters, sql`s.words`, { userId, target })}
    ), page AS (
      SELECT * FROM rest WHERE due ORDER BY n LIMIT 20
    )
    SELECT (SELECT count(*)::int FROM rest) AS total,
           COALESCE((SELECT jsonb_agg(to_jsonb(p) - 'n' - 'due' ORDER BY p.n) FROM page p), '[]') AS books
  `;
  return { books: row.books, total: row.total };
}

/** Each planning filter's choices (task 5.58), each with how many books the sheet would list with it chosen. */
export type PlanFilterChoices = {
  /** Every genre at every level with a book, each top-level genre (most books first) followed by those under it. */
  genres: { genre: string; name: string; depth: number; count: number }[];
  /** The 30 tags with the most books, or the 30 that hold the text typed. */
  tags: { tag: string; count: number }[];
  /** `unknown` is the books with no word count, which no length lists. */
  length: Record<PlanLength | "unknown", number>;
  own: Record<PlanOwned, number>;
  series: Record<PlanSeries, number>;
  /** The books the sheet lists with the filters as they are. */
  total: number;
};

/**
 * What each choice of each filter would leave (task 5.58, F-65, D-253), the other filters as they are: the books of the
 * groups and of *Everything that matches* together, To read and Unlisted alike, so a choice's count is what the sheet
 * then lists. A genre or a tag that would leave none isn't listed. `tagText` looks for tags holding it (any case).
 * One `plan_sheet` call; derived every time, never stored (hard rule 2).
 */
export async function planFilterChoices(
  userId: string, target: string, today: string, filters: PlanFilters, tagText?: string,
): Promise<PlanFilterChoices> {
  const room = await planRoom(userId, target, today);
  const who = { userId, target };
  const t = filterTests(filters, sql`s.words`, who);
  const tagLike = tagText ? `%${likeText(tagText)}%` : null;
  const [row] = await sql<PlanFilterChoices[]>`
    WITH pool AS MATERIALIZED (
      -- Every book the sheet could list; by_* is whether it meets the filter of that name.
      SELECT b.id, b.subjects, s.words,
             ${ownedAs("physical")} AS physical, ${ownedAs("audio")} AS audio, ${ownedAs("ebook")} AS ebook,
             ${inSeries("series")} AS in_series,
             ${t.genre} AS by_genre, ${t.tag} AS by_tag, ${t.length} AS by_length, ${t.own} AS by_own,
             ${t.series} AS by_series
      FROM (${sheetPool(who, room, today, filters)}) s
      JOIN books b ON b.id = s.book_id
      -- The slot has no choices of its own to count, so it narrows the pool.
      WHERE ${t.slot}
    ), genre AS (
      -- One row per genre and level, one spelling whatever the case across books.
      SELECT min(l.genre) AS genre, min(l.name) AS name, l.depth, count(*)::int AS n,
             string_to_array(lower(l.genre COLLATE "default"), '.') AS path
      FROM pool p JOIN book_genre_levels l ON l.book_id = p.id
      WHERE p.by_tag AND p.by_length AND p.by_own AND p.by_series
      GROUP BY lower(l.genre COLLATE "default"), l.depth
    ), ranked AS (
      -- A top-level genre holds every book of those under it, so its own count is the most in its family.
      SELECT g.*, max(g.n) OVER (PARTITION BY g.path[1]) AS family FROM genre g
    ), tag AS (
      SELECT min(x.tag COLLATE "C") AS tag, count(DISTINCT p.id)::int AS n
      FROM pool p CROSS JOIN LATERAL unnest(p.subjects) AS x(tag)
      WHERE p.by_genre AND p.by_length AND p.by_own AND p.by_series
        AND (${tagLike}::text IS NULL OR x.tag ILIKE ${tagLike})
      GROUP BY lower(x.tag)
      ORDER BY n DESC, lower(min(x.tag COLLATE "C"))
      LIMIT 30
    )
    SELECT
      COALESCE((SELECT jsonb_agg(jsonb_build_object('genre', r.genre, 'name', r.name, 'depth', r.depth, 'count', r.n)
                                 ORDER BY r.family DESC, r.path) FROM ranked r), '[]') AS genres,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('tag', g.tag, 'count', g.n) ORDER BY g.n DESC, lower(g.tag))
                FROM tag g), '[]') AS tags,
      (SELECT jsonb_build_object(
         'short', count(*) FILTER (WHERE ${inLength("short", sql`p.words`)}),
         'medium', count(*) FILTER (WHERE ${inLength("medium", sql`p.words`)}),
         'long', count(*) FILTER (WHERE ${inLength("long", sql`p.words`)}),
         'unknown', count(*) FILTER (WHERE p.words IS NULL))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_own AND p.by_series) AS length,
      (SELECT jsonb_build_object('physical', count(*) FILTER (WHERE p.physical), 'audio', count(*) FILTER (WHERE p.audio),
                                 'ebook', count(*) FILTER (WHERE p.ebook))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_series) AS own,
      (SELECT jsonb_build_object('standalone', count(*) FILTER (WHERE NOT p.in_series),
                                 'series', count(*) FILTER (WHERE p.in_series))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_own) AS series,
      (SELECT count(*)::int FROM pool p
       WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_own AND p.by_series) AS total
  `;
  return { genres: row.genres, tags: row.tags, length: row.length, own: row.own, series: row.series, total: row.total };
}
