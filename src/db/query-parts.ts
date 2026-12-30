// The SQL pieces the books reads share: each rule is written once, here (6.80, D-282).
import { sql } from "./index";
import { INT_MAX } from "@/lib/row-id";
import type { Row } from "postgres";
import { DEFAULT_WORDS_PER_PAGE } from "@/lib/book-add";
import {
  PLAN_LENGTHS, type PlanFilters, type PlanLength, type PlanOwned, type PlanSeries, type PlanSlot,
} from "@/lib/plan-filters";
import { quarterStart } from "@/lib/quarter-close";

/** A page of rows plus the size of the whole list, so a screen never prints its
 * LIMIT as if it were the count (R2-05). */
export type WithTotal<T> = T & { total: number };

/** `text` with LIKE's wildcards escaped: what was typed is text, not a pattern. */
export const likeText = (text: string) => text.trim().replace(/[\\%_]/g, "\\$&");

/** A piece of a query, for another to hold. */
export type SqlPart = ReturnType<typeof sql<Row[]>>;

/** Whether book `b` is under `genre`, a whole path at any level and in any case (D-98). IN, so the view is read once. */
const inGenre = (genre: string) => sql`b.id IN (SELECT l.book_id FROM book_genre_levels l
  WHERE lower(l.genre COLLATE "default") = lower(${genre}))`;

/** Whether you own book `b` so, by the Library's rule: an `own` copy, never a wanted one, or Calibre's ebook (D-132, D-249). */
export const ownedAs = (own: PlanOwned) => own === "ebook" ? sql`b.calibre_id IS NOT NULL`
  : sql`EXISTS (SELECT 1 FROM book_copies oc WHERE oc.book_id = b.id AND oc.state = 'own' AND oc.format = ${own})`;

/** The formats you own book `b` in, by `ownedAs`, as a list: paper, audio, ebook. `listBooks` builds its own from the
 * join its filter reads. */
export const ownedFormats = () => sql`array_remove(ARRAY[
  CASE WHEN ${ownedAs("physical")} THEN 'physical' END,
  CASE WHEN ${ownedAs("audio")} THEN 'audio' END,
  CASE WHEN ${ownedAs("ebook")} THEN 'ebook' END], NULL)`;

/** Whether `words`, a column, is in a length band; unknown is in none. */
export const inLength = (length: PlanLength, words: SqlPart) => {
  const { from, to } = PLAN_LENGTHS[length];
  return sql`(${words} BETWEEN ${from}::int AND ${to ?? INT_MAX}::int) IS TRUE`;
};

export const inSeries = (series: PlanSeries) => series === "series" ? sql`b.series_id IS NOT NULL` : sql`b.series_id IS NULL`;

/** Who is planning, and what: the `slot` filter reads your statuses and reads before the target starts. */
export type PlanFor = { userId: string; target: string };

/** The first day of `target`: a quarter's, or 1 January of a year. */
export const targetStart = (target: string) => (target.length === 4 ? `${target}-01-01` : quarterStart(target));

/**
 * Whether book `b`'s author is new (task 5.60): it has one, with no live read in `book_reads` finished before `before`,
 * an undated read counting as before. The book's own undated read doesn't count unless `reread`: it is the read the
 * plan is for. The recipe's fill, the `new_author` filter and the draft (5.61) share it, so they can't disagree. Each
 * list is worked out once, not once a book: asked of every book a draft could take, a probe a book took 2 seconds.
 */
export const newAuthor = (userId: string, before: string, reread: SqlPart) => {
  /** The authors of the live books with a read that `test` passes, each read's book `ob`. */
  const readBy = (test: SqlPart, having = sql``) => sql`(SELECT ob.author_id
    FROM book_reads r JOIN books ob ON ob.id = r.book_id AND ob.deleted_at IS NULL
    WHERE r.user_id = ${userId} AND ob.author_id IS NOT NULL AND ${test} GROUP BY ob.author_id ${having})`;
  const undated = sql`r.finished_on IS NULL`;
  return sql`(b.author_id IS NOT NULL
    AND b.author_id NOT IN ${readBy(sql`r.finished_on < ${before}::date`)}
    AND (b.author_id NOT IN ${readBy(undated)}
         -- The author's only undated reads are this book's own.
         OR NOT ${reread} AND b.author_id NOT IN ${readBy(undated, sql`HAVING count(DISTINCT ob.id) > 1`)}
            AND b.id IN (SELECT r.book_id FROM book_reads r WHERE r.user_id = ${userId} AND ${undated})))`;
};

/** Whether book `b` is Read: placing it plans a reread (task 5.26). */
const isRead = (userId: string) => sql`EXISTS (SELECT 1 FROM book_status rs2
  WHERE rs2.user_id = ${userId} AND rs2.book_id = b.id AND rs2.status = 'read')`;

const fillsSlot = (slot: PlanSlot, { userId, target }: PlanFor) =>
  slot === "reread" ? isRead(userId) : newAuthor(userId, targetStart(target), isRead(userId));

/** Whether book `b`, its status `st`, is planned in `target` already (for a year, anywhere in it; a Read book's
 * finished rows aside): `plan_suggestions`' own test, which the search and the Read books of `slot=reread` share. */
export const plannedIn = ({ userId, target }: PlanFor) => sql`EXISTS (SELECT 1 FROM plan_period pp
  WHERE pp.user_id = ${userId} AND pp.book_id = b.id
    AND (pp.period = ${target}
         OR (${target.length === 4}::boolean AND pp.year = ${Number(target.slice(0, 4))} AND (st.status IS DISTINCT FROM 'read' OR pp.reread))))`;

/** A book's words as `plan_book_words` counts them, over `books b` and `reading_settings rs`. */
export const bookWords = () => sql`COALESCE(b.word_count, CASE WHEN b.page_count >= 50
  THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END)`;

/** Where `bookWords` came from: the stored count's own source, 'estimated' from the pages, or NULL with neither. */
const wordSource = () => sql`CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source
  WHEN b.page_count >= 50 THEN 'estimated' END`;

/** Whether `bookWords` rests on an estimate: true or false, never NULL. */
export const wordsEstimated = () => sql`COALESCE(${wordSource()} = 'estimated', false)`;

/**
 * Whether book `b`, by author `a`, is the one that line `q` (its `title` and `author`) names: the same title and author,
 * letter case aside (D-61). The check before an add, the add, the searches and a rename all hold it, so they can't
 * disagree. Text and not a query, since the writes hold it through Drizzle: `sql.unsafe` here, `sql.raw` there.
 */
export const SAME_BOOK = "lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)";

/**
 * Which of book `b`'s reads, `read_events e`, is its latest: the last finished, an undated one after the dated, and of
 * two on one day the later logged (D-191). The end of a join's `WHERE`, after whatever else it asks. Text for the
 * reason `SAME_BOOK` is: the Calibre sync holds it too.
 */
export const LATEST_READ = "e.book_id = b.id ORDER BY e.finished_on DESC NULLS LAST, e.id DESC LIMIT 1";

/** A Read book's latest read or listen, as `lr`, by `LATEST_READ`; no row for any other status. Joined over `books b`
 * and `book_status st` (data model 2.18). */
export const latestRead = (userId: string) => sql`LEFT JOIN LATERAL (
    SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
    FROM read_events e
    WHERE e.user_id = ${userId} AND ${sql.unsafe(LATEST_READ)}
  ) lr ON st.status = 'read'`;

/** The planning filters (task 5.58) as one test each on book `b` and `words`, its length as `plan_book_words` counts
 * it; a filter not in force is true. The reads AND them; the counts leave out their own (`slot` has no count). */
export const filterTests = (f: PlanFilters | null, words: SqlPart, who: PlanFor) => ({
  slot: f?.slot ? fillsSlot(f.slot, who) : sql`true`,
  genre: f?.genre ? inGenre(f.genre) : sql`true`,
  tag: f?.tag ? sql`EXISTS (SELECT 1 FROM unnest(b.subjects) t WHERE lower(t) = lower(${f.tag}))` : sql`true`,
  length: f?.length ? inLength(f.length, words) : sql`true`,
  own: f?.own ? ownedAs(f.own) : sql`true`,
  series: f?.series ? inSeries(f.series) : sql`true`,
});

/** Every filter in force, as one test. */
export const meets = (f: PlanFilters | null, words: SqlPart, who: PlanFor) => {
  const t = filterTests(f, words, who);
  return sql`${t.genre} AND ${t.tag} AND ${t.length} AND ${t.own} AND ${t.series} AND ${t.slot}`;
};

/** The live books of these statuses, not planned in the target, that `sheet` (`plan_sheet`'s rows, a CTE) doesn't list, as
 * `everything` rows: Read books, and the To read and Unlisted ones it holds back behind an earlier book (2.10c). */
export const notOnSheet = (who: PlanFor, statuses: string[]) => sql`
    SELECT b.id AS book_id, 'everything' AS reason, st.status, st.status = 'unlisted' AS unlisted,
           (SELECT p.period FROM reading_plan p WHERE p.user_id = ${who.userId} AND p.book_id = b.id AND p.reread) AS period,
           ${bookWords()} AS words,
           ${wordSource()} AS word_source
    FROM books b
    JOIN book_status st ON st.book_id = b.id AND st.user_id = ${who.userId} AND st.status = ANY(${statuses}::text[])
    LEFT JOIN reading_settings rs ON rs.user_id = ${who.userId}
    WHERE b.deleted_at IS NULL AND NOT ${plannedIn(who)}
      AND b.id NOT IN (SELECT book_id FROM sheet)`;

/**
 * Every book the sheet could list, as `s`: `plan_sheet`'s rows, and with `slot=reread` every other live Read book not
 * planned in the target, as `everything` rows (task 5.60, R3): no suggestion group holds a Read book but a reread On
 * deck. One pool for the list and the counts, so a count is what is listed (D-259).
 */
export const sheetPool = (who: PlanFor, room: number, today: string, filters: PlanFilters) => {
  const rows = sql`SELECT p.book_id, p.reason, p.status, p.unlisted, p.period, p.words, p.word_source
    FROM plan_sheet(${who.userId}, ${who.target}, ${room}::bigint, ${today}::date, true) p`;
  if (filters.slot !== "reread") return rows;
  return sql`WITH sheet AS MATERIALIZED (${rows})
    SELECT * FROM sheet
    UNION ALL
    ${notOnSheet(who, ["read"])}`;
};
