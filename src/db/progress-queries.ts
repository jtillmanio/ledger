// The /progress page's rows: each medium's own piece, put together and sorted in one statement (6.80, 6.82, D-282).
import { bookProgress } from "./book-progress-queries";
import { comicsProgress } from "./comics-queries";
import { sql } from "./index";
import { listOrder } from "./library-queries";
import type { SqlPart } from "./query-parts";
import { watchProgress } from "./watch-progress-queries";
import type { Dir } from "@/lib/library-sort";
import type { Medium } from "@/lib/last-medium";
import type { ListSort } from "@/lib/list-sort";

/* ── In the middle of, and completed (task 5.12, F-69; D-108, D-109, D-118, D-119) ─────────── */

/** What a `/progress` row is: a books grouping (D-42, 2.2c, 2.2h), a comics run or track, or, from task 8.8, a
 * show or a franchise (MR-D23, frame E9). */
export type ProgressKind = "series" | "subseries" | "universe" | "author" | "shelf" | "run" | "track" | "show" | "franchise";

/** The next thing in a row: a book (`follow_next`'s; `ordinal` null) or a run's resume pointer (task 1.6):
 * the issue, its label and its place among the run's live placements, the n of the spine's `#p-n`. A show's is its
 * next season (`id` the season's, `label` *season 2*, `nextSeasonSql`'s rule); a franchise's its first title not
 * watched in release order (`id` the title's, `label` its name, a show's with its season: *Andor S2*). */
export type ProgressNext = { id: string; label: string; ordinal: number | null };

/** One `/progress` row (task 5.12). `read` and `total` are its progress view's, never recounted: a series'
 * total is its stated `total_books` (as `follow_queue` reads it), every other books kind its live books, a run
 * or a track its distinct issues. A series that is waiting or completed by its own follow counts its main books
 * instead (task 5.43): read the main books read, total Hardcover's count of them, else the stated total, else the
 * main books listed, never below what is read. */
export type ProgressRow = {
  medium: Medium;
  kind: ProgressKind;
  id: string; name: string;
  read: number; total: number;
  /** In the middle of and *Waiting* only: `follow_next`'s book (null while a book in hand is next), or a run's
   * resume pointer; a track names none. Null on *On hold* (D-118) and *Completed*. A series in the middle passes
   * over a novella it is past (below the last main book read) while a main book is open (task 5.43). */
  next: ProgressNext | null;
  /** The row it nests under (D-119, D-224): its nearest holder that is drawn, a series under the universe most
   * of its books in a universe are in, a subseries under its series (else that series' universe). Always in the
   * same list, since a tree takes one section. Null for a root. */
  parentKind: "universe" | "series" | null; parentId: string | null;
  /** *Completed* only: the month of the last finish, `YYYY-MM`; null with no dated read. */
  finishedMonth: string | null;
  /** A series' subseries that hold a live book (*Series · 6 subseries*, task 5.41); 0 for every other kind. */
  subseries: number;
  /** A series waiting for the next one by its own follow (task 5.43), whichever list its tree is in, so the row
   * can say so; false for every other row. */
  waiting: boolean;
  /** A waiting series Hardcover calls complete: its main books not in the Library (task 5.43); else 0. */
  missing: number;
  /** A series, subseries or universe in a reread pass (task 5.50, D-227 (4)): followed *Reading* with a book not yet
   * reread since the pass's day. Its row is in the middle, `read / total` is the pass's and `next` the pass's next
   * (none while that book is in hand); false for every other row, and once the pass is over. */
  rereading: boolean;
};

export type ProgressRows = { middle: ProgressRow[]; onHold: ProgressRow[]; waiting: ProgressRow[]; completed: ProgressRow[] };

/**
 * One medium's piece of `progressRows`' statement, written in the medium's own module (6.82, D-282). `parts` are its
 * named parts, `a AS (…), b AS (…)`, with no WITH and no comma at the end, every name its own; `rows` are the SELECTs
 * that list its rows. Neither is sent: the page is one query. The union matches columns by their place, so each SELECT
 * gives `listed`'s in its order: section, medium, kind, id, name, read, total, next, parent_kind, parent_id, last_on,
 * subseries, waiting, missing, rereading. The first SELECT, the books piece's, names them for the rest.
 */
export type ProgressPiece = { parts: SqlPart; rows: SqlPart };

/**
 * Everything you are in the middle of, on hold and have completed (task 5.12), in one statement: derived
 * from the progress views, nothing stored (hard rule 2), and a read only. Each medium's piece says which of its rows
 * are listed, and where: `bookProgress`, `comicsProgress` and `watchProgress` (6.82).
 * Each list is the latest read first (the row's last day, by its piece's rule), an undated one last,
 * then by name. TASK-105 draws it. `sort` and `dir` are the page's *Sort* (task 5.47, D-227 (2); `listOrder`):
 * *Recently read* (that order, the default), *Name*, *Most read* or *Fewest left*, on each row's own `read /
 * total`. One ORDER BY over every medium's rows together, so each section's roots, and each parent's nested rows
 * among themselves (`nestRows` keeps the list's order), are sorted.
 */
export async function progressRows(userId: string, sort: ListSort = "recent", dir: Dir = "desc"): Promise<ProgressRows> {
  const order = listOrder(sort, dir, {
    read: "l.read", total: "l.total", last: "l.last_on",
    name: ["lower(l.name)", "l.name", "l.kind", "l.id"], tie: "l.name, l.kind, l.id",
  });
  const book = bookProgress(userId);
  const comic = comicsProgress(userId);
  const watch = watchProgress();
  const rows = await sql<(ProgressRow & { section: "middle" | "on_hold" | "waiting" | "completed" })[]>`
    WITH ${book.parts}, ${comic.parts}, ${watch.parts}, listed AS (
      ${book.rows}
      UNION ALL
      ${comic.rows}
      UNION ALL
      ${watch.rows}
    )
    SELECT l.section, l.medium, l.kind, l.id, l.name, l.read, l.total, l.next,
           l.parent_kind AS "parentKind", l.parent_id AS "parentId",
           CASE WHEN l.section = 'completed' THEN to_char(l.last_on, 'YYYY-MM') END AS "finishedMonth",
           l.subseries, COALESCE(l.waiting, false) AS waiting, l.missing::int AS missing,
           COALESCE(l.rereading, false) AS rereading
    FROM listed l
    ORDER BY ${sql.unsafe(order)}
  `;
  const out: ProgressRows = { middle: [], onHold: [], waiting: [], completed: [] };
  for (const { section, ...row } of rows) out[section === "on_hold" ? "onHold" : section].push(row);
  return out;
}
