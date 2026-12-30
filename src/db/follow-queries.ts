// What you follow: what a book belongs to, a reread's count, a finish's offer and the started-series review (6.80, D-282).
import { sql } from "./index";
import type { AutoKind, FollowKind, FollowState } from "./follow-writes";

/** The groups the started-series review files a series under (task 5.37), by its latest dated finish against today. */
export type StartedGroup = "this_year" | "last_year" | "earlier" | "no_date";

/** A series you were partway through, for its one review (task 5.37, D-218): `started_series`'s row. */
export type StartedSeries = {
  series_id: string; name: string;
  /** The next book's universe (task 2.2j, D-134); null when it is in none. */
  universe: string | null;
  /** Its id, so the review's place line links the universe to its page (task 5.9b, TASK-218). */
  universe_id: string | null;
  /** Live books Read, and live books in all: *read 3 of 6*. */
  read: number; total: number;
  /** The next book: the first live one neither read nor DNF, in position order, which nobody has placed. */
  book_id: string; title: string;
  /** Its words as `planBook` works them out; null when unknown. */
  words: number | null; estimated: boolean;
  /** It is Unlisted (an *On deck* moves it to To read). */
  unlisted: boolean;
  group: StartedGroup;
};

/**
 * The series you were partway through (task 5.37, D-218, F-68): every series `started_series` lists on `day`, the
 * Eastern day (D-67, D-203), grouped *This year*, *Last year*, *Earlier*, *No date*, each the latest finish first,
 * then by name. Each is decided once, *On deck* or *Skip* (`deckStartedSeries`, `skipStartedSeries`).
 */
export async function startedSeries(userId: string, day: string): Promise<StartedSeries[]> {
  return sql<StartedSeries[]>`
    SELECT s.series_id, s.name, s.universe, b.universe_id, s.read, s.total, s.book_id, s.title, s.words, s.estimated,
           s.unlisted, s.grp AS "group"
    FROM started_series(${day}::date) s
    JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL
    WHERE s.user_id = ${userId}
    ORDER BY s.grp_order, s.last_read_on DESC NULLS LAST, s.name, s.series_id`;
}

/** How many series `startedSeries` lists on `day` (task 5.37): the Inbox row's count, while it is above 0. */
export async function startedSeriesCount(userId: string, day: string): Promise<number> {
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT COUNT(*)::int AS count FROM started_series(${day}::date) s WHERE s.user_id = ${userId}`;
  return count;
}

/** One thing a book belongs to (task 2.2c): its series, subseries (2.2h), author, universe or a
 * books shelf it is on, with its progress view's counts and how you follow it (`null`: not
 * following, a stored `off` included). */
export type Grouping = {
  kind: FollowKind; id: string; name: string;
  /** `read / total` as the sheet shows it: a series' total is its stated `total_books`, the rest the books listed. */
  read: number; total: number;
  /** Its live books left: neither read nor DNF, whatever a series states (task 2.2h; 2.2d's
   * `follow_next` skips a DNF too). The offer, *Done with* and *On hold* read this. */
  unread: number;
  state: FollowState | null;
  /** A series, subseries or universe's reread pass (task 5.50): its progress view's `pass_read / pass_total`,
   * null with no pass. Left out where no follow control draws it (a shelf's page, a finish's offer). The pass is
   * on while `read < total`; once they meet it is over, and the control offers *Reread* again. */
  pass?: FollowPassCount | null;
};

/** A reread pass's count (task 5.50): the live books not DNF reread since its day, of all of them. */
export type FollowPassCount = { read: number; total: number };

/** A progress view's pass as `Grouping.pass`: an object, or NULL with no pass. */
export const PASS_JSON = `CASE WHEN p.reread_from IS NOT NULL
  THEN json_build_object('read', p.pass_read::int, 'total', p.pass_total::int) END`;

/**
 * What a live book belongs to (task 2.2c, the *Follow…* sheet): its series, its subseries
 * (2.2h), its author, its universe, then each books shelf of yours it is on, by name, read
 * from the five progress views (live books only). A book with no series has no series row, and
 * one with no subseries no subseries row. Null for a missing or removed book.
 */
export async function bookGroupings(userId: string, bookId: string): Promise<{ title: string; groupings: Grouping[] } | null> {
  const [book] = await sql<{ title: string }[]>`
    SELECT title FROM books WHERE id = ${bookId} AND deleted_at IS NULL
  `;
  if (!book) return null;
  const groupings = await sql<Grouping[]>`
    WITH b AS (SELECT series_id, subseries_id, author_id, universe_id FROM books WHERE id = ${bookId}),
    -- The live books left: neither read nor DNF (task 2.2h).
    left_ AS (
      SELECT k.id, k.series_id, k.subseries_id, k.author_id, k.universe_id
      FROM books k LEFT JOIN book_status st ON st.book_id = k.id AND st.user_id = ${userId}
      WHERE k.deleted_at IS NULL AND (st.status IS NULL OR st.status NOT IN ('read', 'dnf'))
    )
    SELECT kind, id, name, read, total, unread, state, pass FROM (
      SELECT 'series' AS kind, p.series_id AS id, p.name, p.books_read::int AS read, p.total_books::int AS total,
             (SELECT count(*) FROM left_ l WHERE l.series_id = p.series_id)::int AS unread, p.follow_state AS state,
             ${sql.unsafe(PASS_JSON)} AS pass, 1 AS ord
      FROM b JOIN series_progress p ON p.series_id = b.series_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'subseries', p.subseries_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.subseries_id = p.subseries_id)::int, p.follow_state,
             ${sql.unsafe(PASS_JSON)}, 2
      FROM b JOIN subseries_progress p ON p.subseries_id = b.subseries_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'author', p.author_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.author_id = p.author_id)::int, p.follow_state, NULL, 3
      FROM b JOIN author_progress p ON p.author_id = b.author_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'universe', p.universe_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.universe_id = p.universe_id)::int, p.follow_state,
             ${sql.unsafe(PASS_JSON)}, 4
      FROM b JOIN universe_progress p ON p.universe_id = b.universe_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'shelf', p.shelf_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l JOIN shelf_books x ON x.book_id = l.id WHERE x.shelf_id = p.shelf_id)::int,
             p.follow_state, NULL, 5
      FROM shelf_books sb JOIN shelf_progress p ON p.shelf_id = sb.shelf_id AND p.user_id = ${userId}
      WHERE sb.book_id = ${bookId}
    ) g
    ORDER BY ord, name, id
  `;
  return { title: book.title, groupings: [...groupings] };
}

/** The book's column naming each kind a book belongs to through. */
const BOOK_COLUMN = { series: "series_id", subseries: "subseries_id", author: "author_id", universe: "universe_id" } as const;

/**
 * Whether you may follow it (task 2.2c, AC-2): a series, a subseries (2.2h), an author or a
 * universe with at least one live book, or a books shelf of yours. A series whose books are all
 * removed, an unknown subseries, or a titles shelf, is refused.
 */
export async function followable(userId: string, kind: FollowKind, id: string): Promise<boolean> {
  const [row] = kind === "shelf"
    ? await sql`SELECT 1 FROM shelves WHERE id = ${id} AND user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL`
    : await sql`SELECT 1 FROM books WHERE deleted_at IS NULL AND ${sql(BOOK_COLUMN[kind])} = ${id} LIMIT 1`;
  return Boolean(row);
}

/**
 * Whether a series, subseries or universe exists at all (task 2.2h): *Not following* on one
 * is a stored `off` row, which needs its target even once every book in it is gone.
 */
export async function followTargetExists(kind: AutoKind, id: string): Promise<boolean> {
  const table = { series: "book_series", subseries: "book_subseries", universe: "book_universes" }[kind];
  const [row] = await sql`SELECT 1 FROM ${sql(table)} WHERE id = ${id}`;
  return Boolean(row);
}

/**
 * A series, subseries or universe's reread pass as its progress view counts it (task 5.50, D-227 (4)): `read` is
 * its live books Read (*Reread* is offered only when one is, and the route refuses it otherwise), `pass` the
 * pass's count, null with no pass. Null when the level doesn't exist.
 */
export async function followPass(
  userId: string, kind: AutoKind, id: string,
): Promise<{ read: number; pass: FollowPassCount | null } | null> {
  const view = { series: "series_progress", subseries: "subseries_progress", universe: "universe_progress" }[kind];
  const key = { series: "series_id", subseries: "subseries_id", universe: "universe_id" }[kind];
  const [row] = await sql<{ read: number; pass: FollowPassCount | null }[]>`
    SELECT p.books_read::int AS read, ${sql.unsafe(PASS_JSON)} AS pass
    FROM ${sql(view)} p WHERE p.user_id = ${userId} AND ${sql(key)} = ${id}
  `;
  return row ?? null;
}

/**
 * What a finish offers (task 2.2c, 2.2h): `now` is what the finish followed for you (*Now
 * reading*, each chip sets it `off`); `take` sets *Reading*; `done` (*Done with …*) sets *Tracking*.
 */
export type FinishOffer = { now: Grouping[]; take: Grouping[]; done: Grouping[] };

/**
 * What finishing a book offers to follow (task 2.2c, D-108; 2.2h, D-117), read after the finish
 * is saved. `followed` is what the finish itself set to *Reading* (`BookStatusChange.follows`):
 * those are `now`. A grouping already *Reading* with no live book left is `done`: the app asks,
 * it never sets it back itself (D-43). One not *Reading* is offered (`take`) when it is the
 * author, or still has a live book left, unless you set it to *Not following* (`off`), which
 * stays out. A finish from Reading follows only the narrowest level with a book left (task 5.41,
 * D-224), so a wider series or universe with books left, not *Reading* and not `off`, is in
 * `take` (*Keep going?*). A past read logged from To read follows nothing, so they are offered
 * as 2.2c did.
 */
export async function finishOffer(
  userId: string, bookId: string, followed: { kind: string; id: string }[] = [],
): Promise<FinishOffer> {
  const found = await bookGroupings(userId, bookId);
  const all = found?.groupings ?? [];
  const off = new Set((await sql<{ key: string }[]>`
    WITH b AS (SELECT series_id, subseries_id, universe_id FROM books WHERE id = ${bookId})
    SELECT 'series:' || f.series_id AS key FROM b JOIN series_follows f
      ON f.series_id = b.series_id AND f.user_id = ${userId} AND f.state = 'off'
    UNION ALL
    SELECT 'subseries:' || f.subseries_id FROM b JOIN subseries_follows f
      ON f.subseries_id = b.subseries_id AND f.state = 'off'
    UNION ALL
    SELECT 'universe:' || f.universe_id FROM b JOIN universe_follows f
      ON f.universe_id = b.universe_id AND f.user_id = ${userId} AND f.state = 'off'
  `).map((r) => r.key));
  const key = (g: { kind: string; id: string }) => `${g.kind}:${g.id}`;
  const now = new Set(followed.map(key));
  return {
    now: all.filter((g) => now.has(key(g))),
    take: all.filter((g) => !now.has(key(g)) && !off.has(key(g)) && g.state !== "reading"
      && (g.kind === "author" || g.unread > 0)),
    done: all.filter((g) => g.state === "reading" && g.unread === 0),
  };
}
