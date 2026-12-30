// Before an add: which comics issues and which books you already have, for a search or a pasted list (6.80, D-282).
import { sql } from "./index";
import type { OwnedFormat } from "./book-copy-writes";
import { ownedFormats } from "./query-parts";
import type { ToReadLevel } from "./book-status-queries";
import { slug } from "@/lib/issue-slug";

/* ------------------------------------------------------------ add issues */

/** What the bulk-entry parser knows (task 1.3c): every series title in the
 * catalog with the volume years it is written with. Read from the labels, the
 * same grammar the parser speaks: `Title (Year) #N` and `Title (Year) Annual #N`.
 * The title is what is left when the volume, an annual marker and the number
 * are cut from the end; a freeform label (`Dark Reign: The Cabal`) names no series. */
export async function knownSeries() {
  return sql<{ title: string; years: number[] }[]>`
    SELECT title, COALESCE(array_agg(DISTINCT year ORDER BY year) FILTER (WHERE year IS NOT NULL), '{}') AS years
    FROM (
      SELECT regexp_replace(label, '( [(][0-9]{4}[)])?( Annual)? #[0-9]+([.][0-9]+)?$', '') AS title,
             substring(label from ' [(]([0-9]{4})[)](?: Annual)? #[0-9]+(?:[.][0-9]+)?$')::int AS year
      FROM issues
      WHERE deleted_at IS NULL AND label ~ ' #[0-9]+([.][0-9]+)?$'
    ) s
    WHERE title <> ''
    GROUP BY title
    ORDER BY title
  `;
}

export type CatalogHit = {
  key: string; issue_id: string; label: string; metron_id: number | null;
  cover_date: string | null; cover_url: string | null; runs: number; in_this_run: boolean;
  /** The live runs placing it, by title: *in 1 run · Thor Tales*. */
  run_titles: string[];
};

/**
 * Add issues, *Search* (task 1.3b): the catalog's own rows for a search, before
 * Metron's. A row matches by series title (case-insensitive), volume year when
 * the query names one, and number when it names any; or because it is one of
 * the comics Metron answered with, by Metron id or by label. Each carries how
 * many live runs place it, which, and whether this run does. A broad search is
 * cut at 100 rows, Metron's matches kept first, so none is listed as only Metron's.
 */
export async function catalogSearch(
  runId: string,
  { title, year, numbers }: { title: string; year: number | null; numbers: string[] },
  also: { metronIds: number[]; labels: string[] },
) {
  const labels = also.labels.map((l) => l.toLowerCase());
  return sql<CatalogHit[]>`
    WITH hit AS (
      SELECT i.id, i.label, i.metron_id, i.cover_date, i.cover_url,
             substring(i.label from '#([^#]+)$') AS number,
             substring(i.label from ' [(]([0-9]{4})[)] #[^#]+$')::int AS year
      FROM issues i
      WHERE i.deleted_at IS NULL AND (
        (lower(regexp_replace(i.label, '( [(][0-9]{4}[)])? #[^#]+$', '')) = lower(${title})
          AND i.label !~ ' Annual #'
          AND (${year}::int IS NULL OR i.label ~ (' [(]' || ${year}::int || '[)] #[^#]+$'))
          AND (cardinality(${numbers}::text[]) = 0 OR substring(i.label from '#([^#]+)$') = ANY(${numbers}::text[])))
        OR i.metron_id = ANY(${also.metronIds}::int[])
        OR lower(i.label) = ANY(${labels}::text[]))
      ORDER BY (COALESCE(i.metron_id = ANY(${also.metronIds}::int[]), false) OR lower(i.label) = ANY(${labels}::text[])) DESC, i.label
      LIMIT 100
    )
    SELECT lower(h.label) AS key, h.id AS issue_id, h.label, h.metron_id,
           h.cover_date::text AS cover_date, h.cover_url,
           COUNT(DISTINCT r.id)::int AS runs,
           COALESCE(bool_or(r.id = ${runId}), false) AS in_this_run,
           COALESCE(array_agg(DISTINCT r.title ORDER BY r.title) FILTER (WHERE r.id IS NOT NULL), '{}') AS run_titles
    FROM hit h
    LEFT JOIN run_issues ri ON ri.issue_id = h.id AND ri.deleted_at IS NULL
    LEFT JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
    GROUP BY h.id, h.label, h.metron_id, h.cover_date, h.cover_url, h.number, h.year
    ORDER BY array_position(${numbers}::text[], h.number) NULLS LAST, h.year NULLS FIRST, h.label
  `;
}

/** Which of these ids `issues` already holds, removed rows included: the id is
 * the primary key either way (D-15). */
export async function takenIds(ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await sql<{ id: string }[]>`SELECT id FROM issues WHERE id = ANY(${ids}::text[])`;
  return new Set(rows.map((r) => r.id));
}

/** A library book Add books' *Search* lists (task 1.4c). */
export type LibraryHit = {
  id: string; title: string; author: string | null; series: string | null; series_position: number | null;
  /** The book's universe (D-90), for the line `bookSub` draws (task 2.2l, D-134); null for a book in none. */
  universe: string | null;
  /** The ids the three names link to (task 5.9b): `BookPlace` draws a name with no id as text. */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  published_year: number | null; page_count: number | null; word_count: number | null;
  word_count_source: "stated" | "estimated" | null; cover_url: string | null; hardcover_id: number | null;
  /** No external record yet: *metadata pending*. */
  pending: boolean;
  /** Your status for it, if any. */
  status: string | null;
  /** Where a to-read book sits (`to_read_level`, D-37), and its plan period; null for any other status. */
  level: ToReadLevel | null;
  period: string | null;
  /** Calibre has it (`calibre_id`, task 1.18b, D-90): an Unlisted book reads *Unlisted · Calibre* (task 1.22). */
  calibre: boolean;
  /** How many of your shelves hold it: *on 2 shelves*. */
  shelves: number;
  /** It has at least one listen (task 1.23): the glyph beside its tag. */
  listened: boolean;
};

/**
 * Add books, *Search* (task 1.4c, 1.4f): your library's books for a query,
 * before Hardcover's. A book matches when every word of the query is in its
 * title and author, or because it is one of the books Hardcover answered with,
 * by `hardcover_id` or by its title and one of its authors (`titles` and
 * `authors` are pairs; D-61). Exact titles first, then the books Hardcover
 * answered with, so the cap of 20 never drops one: the caller would list it as
 * new. Each says where
 * it sits, read from `to_read_level` and never parsed here (task 1.22).
 */
export async function librarySearch(
  userId: string, q: string, also: { hardcoverIds: number[]; titles: string[]; authors: string[] },
) {
  // Each word, its LIKE wildcards escaped, must appear somewhere in title and author.
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  return sql<LibraryHit[]>`
    SELECT b.id, b.title, a.name AS author, bs.name AS series, b.series_position, u.name AS universe,
           b.author_id, b.series_id, b.universe_id,
           b.published_year, b.page_count, b.word_count, b.word_count_source, b.cover_url, b.hardcover_id,
           (b.hardcover_id IS NULL) AS pending,
           st.status, tl.level, tl.period, (b.calibre_id IS NOT NULL) AS calibre, EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
           (SELECT COUNT(*) FROM shelf_books sb JOIN shelves sh ON sh.id = sb.shelf_id
            WHERE sb.book_id = b.id AND sh.user_id = ${userId} AND sh.deleted_at IS NULL)::int AS shelves
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    CROSS JOIN LATERAL (
      SELECT COALESCE(b.hardcover_id = ANY(${also.hardcoverIds}::int[]), false)
          OR EXISTS (SELECT 1 FROM unnest(${also.titles}::text[], ${also.authors}::text[]) AS o(t, au)
                     WHERE lower(o.t) = lower(b.title) AND lower(o.au) = lower(a.name)) AS answered
    ) hc
    WHERE b.deleted_at IS NULL AND (
      hc.answered
      OR (cardinality(${words}::text[]) > 0
        AND lower(b.title || ' ' || COALESCE(a.name, '')) LIKE ALL (${words}::text[])))
    ORDER BY (lower(b.title) = lower(${q.trim()})) DESC, hc.answered DESC, b.title, a.name, b.id
    LIMIT 20
  `;
}

/**
 * Your library's book for one Hardcover lists (task 5.55): your status for it, and the formats you own, as
 * `bookList` gives them; then what else *Select all* asks (TASK-287): the formats you want a copy of, your
 * live shelves it is on, whether it is in your plan, and whether it is waiting on *Coming out*.
 */
export type LibraryMatch = {
  id: string; title: string; status: string | null; owned: ("physical" | "audio" | "ebook")[];
  wanted: ("physical" | "audio")[]; shelves: string[]; planned: boolean; releasing: boolean;
};

/** The author an add by this name would use, as they are spelled now (`createBooks`: the name's slug is their id); null when new. */
export async function authorSpelling(name: string): Promise<string | null> {
  const [row] = await sql<{ name: string }[]>`SELECT name FROM authors WHERE id = ${slug(name)}`;
  return row?.name ?? null;
}

/**
 * Which books of a long Hardcover list you have (task 5.55, D-250), by their
 * Hardcover id, in one query: matched as `addBook` matches one, by
 * `hardcover_id`, else by the title and the first listed author who has it
 * (D-61). Each has at least one author, as every listed book does. A book you
 * don't have is missing from the answer.
 */
export async function libraryMatches(
  userId: string, books: { hardcoverId: number; title: string; authors: string[] }[],
): Promise<Map<number, LibraryMatch>> {
  if (books.length === 0) return new Map();
  const pairs = books.flatMap((b) => b.authors.map((author) => ({ id: b.hardcoverId, title: b.title, author })));
  const rows = await sql<(LibraryMatch & { asked: number })[]>`
    WITH q AS (
      SELECT * FROM unnest(${pairs.map((p) => p.id)}::int[], ${pairs.map((p) => p.title)}::text[], ${pairs.map((p) => p.author)}::text[])
        WITH ORDINALITY AS q(asked, title, author, i)
    ), mine AS (
      SELECT DISTINCT ON (m.asked) m.asked, m.id
      FROM (
        SELECT q.asked, b.id, 0 AS rank FROM q JOIN books b ON b.hardcover_id = q.asked AND b.deleted_at IS NULL
        UNION ALL
        SELECT q.asked, b.id, q.i FROM q
        JOIN books b ON lower(b.title) = lower(q.title) AND b.deleted_at IS NULL
        JOIN authors a ON a.id = b.author_id AND lower(a.name) = lower(q.author)
      ) m
      ORDER BY m.asked, m.rank, m.id
    )
    SELECT mine.asked, b.id, b.title, st.status,
           ${ownedFormats()} AS owned,
           array_remove(ARRAY[CASE WHEN EXISTS (SELECT 1 FROM book_copies wc
                                                WHERE wc.book_id = b.id AND wc.format = 'physical' AND wc.state = 'want')
                                   THEN 'physical' END,
                              CASE WHEN EXISTS (SELECT 1 FROM book_copies wc
                                                WHERE wc.book_id = b.id AND wc.format = 'audio' AND wc.state = 'want')
                                   THEN 'audio' END], NULL) AS wanted,
           ARRAY(SELECT sb.shelf_id FROM shelf_books sb
                 JOIN shelves sh ON sh.id = sb.shelf_id AND sh.kind = 'books' AND sh.user_id = ${userId} AND sh.deleted_at IS NULL
                 WHERE sb.book_id = b.id ORDER BY sb.shelf_id) AS shelves,
           EXISTS (SELECT 1 FROM reading_plan p WHERE p.book_id = b.id AND p.user_id = ${userId}) AS planned,
           EXISTS (SELECT 1 FROM releases r WHERE r.book_id = b.id) AS releasing
    FROM mine
    JOIN books b ON b.id = mine.id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
  `;
  return new Map(rows.map(({ asked, ...book }) => [asked, book]));
}

type BookMatchRow = {
  i: number;
  match_id: string | null; match_title: string | null; match_author: string | null; match_status: string | null;
  match_owned: OwnedFormat[] | null; match_wanted: OwnedFormat[] | null;
  near_id: string | null; near_title: string | null; near_author: string | null; near_status: string | null;
  near_owned: OwnedFormat[] | null; near_wanted: OwnedFormat[] | null;
  near_similarity: number | null;
};

/**
 * Add books, *Paste a list* (task 1.4): for each pasted title and author, the
 * live book with the same title and author (case-insensitive, D-25), else the
 * live book whose title is closest at `pg_trgm` similarity ≥ 0.4, each with
 * your status for it and the formats you own it in (`owned`: `physical`, then
 * `audio`; task 5.17b, so a paste to one says *already owned*; the ebook is
 * `calibre_id`, D-90, and not one) and, apart, the formats you want it in (`wanted`, any name; task 5.54, so a paste
 * to a copy you want says *already want*). `%` (pg_trgm's default 0.3) lets
 * `books_title_gin_trgm` find the candidates; the 0.4 is applied to them.
 * Answers come back in the order asked.
 */
export async function bookMatches(userId: string, lines: { title: string; author: string | null }[]) {
  if (lines.length === 0) return [];
  const rows = await sql<BookMatchRow[]>`
    WITH q AS (
      SELECT q.title, q.author, q.i::int AS i
      FROM unnest(${lines.map((l) => l.title)}::text[], ${lines.map((l) => l.author)}::text[])
           WITH ORDINALITY AS q(title, author, i)
    )
    SELECT q.i,
           m.id AS match_id, m.title AS match_title, m.author AS match_author, m.status AS match_status,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = m.id AND o.state = 'own'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS match_owned,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = m.id AND o.state = 'want'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS match_wanted,
           n.id AS near_id, n.title AS near_title, n.author AS near_author, n.status AS near_status,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = n.id AND o.state = 'own'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS near_owned,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = n.id AND o.state = 'want'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS near_wanted,
           n.similarity AS near_similarity
    FROM q
    LEFT JOIN LATERAL (
      SELECT b.id, b.title, a.name AS author, st.status
      FROM books b
      JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE b.deleted_at IS NULL AND q.author IS NOT NULL
        AND lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)
      ORDER BY b.id
      LIMIT 1
    ) m ON true
    LEFT JOIN LATERAL (
      SELECT b.id, b.title, a.name AS author, st.status, similarity(b.title, q.title)::float8 AS similarity
      FROM books b
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE m.id IS NULL AND b.deleted_at IS NULL
        AND b.title % q.title AND similarity(b.title, q.title) >= 0.4
      ORDER BY similarity(b.title, q.title) DESC, b.title, b.id
      LIMIT 1
    ) n ON true
    ORDER BY q.i
  `;
  return rows.map((r) => ({
    match: r.match_id === null ? null
      : { bookId: r.match_id, title: r.match_title!, author: r.match_author, status: r.match_status, owned: r.match_owned ?? [], wanted: r.match_wanted ?? [] },
    near: r.near_id === null ? null
      : {
        bookId: r.near_id, title: r.near_title!, author: r.near_author, status: r.near_status, owned: r.near_owned ?? [], wanted: r.near_wanted ?? [],
        similarity: r.near_similarity!,
      },
  }));
}
