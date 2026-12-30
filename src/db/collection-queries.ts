// The Collection: the books you own by series, and where a source's title or author differs from yours (6.80, D-282).
import { sql } from "./index";
import type { CopyState, OwnedFormat } from "./book-copy-writes";
import type { OwnedBookCopy } from "./book-detail-queries";

/** A book on the Collection page (task 5.54). */
export type CollectionBook = {
  id: string; title: string; author: string | null; author_id: string | null;
  position: number | null; cover_url: string | null;
  /** Its release date while that is after today, as stored; null once it is out, undated or not announced. */
  release_date: string | null;
  /** In the format asked for: `own` when you own a copy, else `want` when you want one, else null, a gap. */
  state: CopyState | null;
  /** Its copies in the format, paper first, then as they were added; on *Want*, the wanted ones alone. */
  copies: (OwnedBookCopy & { state: CopyState })[];
};

/** A series on the Collection page: `owned` of its `total` live books, each counted once (D-249). */
export type CollectionSeries = { id: string; name: string; owned: number; total: number; books: CollectionBook[] };

export type Collection = {
  /** The tabs' counts in this format, whatever the page: the copies you want, and the books you own. */
  wanted: number; owned: number;
  series: CollectionSeries[];
  /** The books in no series, by author. */
  loose: CollectionBook[];
  /** There is a next page. */
  more: boolean;
};

/** How many series, or books in none, a page of the Collection answers. */
export const COLLECTION_PAGE = 50;

/** One of your names a source calls otherwise (task 5.56): the book, which source, which field, yours and theirs. */
export type NameDifference = {
  bookId: string;
  /** The book as you call it, whichever field differs. */
  title: string;
  source: "hardcover" | "calibre"; field: "title" | "author"; yours: string; theirs: string;
  /** You kept yours over this source's name (*Keep mine*); false in every row unless asked for. */
  hidden: boolean;
};

/**
 * Where a title or author you typed differs from what Hardcover or Calibre calls the book (task 5.56, D-251): derived
 * from the book's name, its marks and `book_source_names`, never stored (hard rule 2). Only a field that is yours is
 * compared; two names equal but for case are no difference (AC-3), nor is a source that has none (a Calibre book with
 * no author is stored with ""); a source row you kept yours over (`hidden`,
 * *Keep mine*) lists nothing until the source's name changes, which clears it. Live books only (hard rule 4), by
 * title. `bookId` narrows it to one book (the sheet); the Inbox and the Calibre page read them all (TASK-290). `hidden` lists the ones you
 * kept yours over too: the sheet's *Use Calibre's* stays a way back after *Keep mine*.
 */
export async function bookNameDifferences(bookId?: string, { hidden = false } = {}): Promise<NameDifference[]> {
  return [...await sql<NameDifference[]>`
    SELECT b.id AS "bookId", b.title, s.source, f.field, f.yours, f.theirs, s.hidden
    FROM books b
    JOIN book_source_names s ON s.book_id = b.id AND (NOT s.hidden OR ${hidden})
    LEFT JOIN authors a ON a.id = b.author_id
    CROSS JOIN LATERAL (VALUES
      ('title', b.title, s.title, b.title_by_hand),
      ('author', coalesce(a.name, ''), s.author, b.author_by_hand)
    ) f(field, yours, theirs, mine)
    WHERE b.deleted_at IS NULL AND f.mine AND f.theirs <> '' AND lower(f.yours) <> lower(f.theirs)
      AND (${bookId ?? null}::text IS NULL OR b.id = ${bookId ?? null})
    ORDER BY lower(b.title COLLATE "default"), b.id, s.source, f.field DESC`];
}

/**
 * The copies you want and the ones you own (task 5.54, D-249; mockup `collection`), one tab in one format, `both`
 * counting a book owned in either once. One statement. Series come first, by name, then the books in none, by
 * author; `page` counts the two together, `COLLECTION_PAGE` at a time, so a series is never split.
 *
 * *Own* lists each series with a copy or a wanted one in the format, with all its live books in order, so the ones
 * you lack show as gaps, and the books in no series you own. *Want* lists only the books you want a copy of. Totals
 * are the live books in the Ledger, never the stated `total_books`, and derived here (hard rule 2); a removed book
 * is in neither tab and in no count (hard rule 4). `today` is the Eastern day.
 */
export async function collection(
  tab: CopyState, { format, today, page = 1 }: { format: OwnedFormat | "both"; today: string; page?: number },
): Promise<Collection> {
  const before = (Math.max(1, page) - 1) * COLLECTION_PAGE;
  const [row] = await sql<Collection[]>`
    WITH copy AS (
      SELECT c.id, c.book_id, c.format, c.name, c.state, b.series_id
      FROM book_copies c
      JOIN books b ON b.id = c.book_id AND b.deleted_at IS NULL
      WHERE ${format} IN (c.format, 'both')
    ), unit AS (
      -- What a page counts: a series, or a book in none.
      SELECT DISTINCT series_id, CASE WHEN series_id IS NULL THEN book_id END AS book_id
      FROM copy
      WHERE state = ${tab} OR (${tab} = 'own' AND series_id IS NOT NULL)
    ), placed AS (
      SELECT u.series_id, u.book_id, s.name,
             row_number() OVER (ORDER BY u.series_id IS NULL, lower(s.name COLLATE "default"), s.id,
                                         lower(a.name COLLATE "default") NULLS LAST, lower(b.title COLLATE "default"), b.id) AS n
      FROM unit u
      LEFT JOIN book_series s ON s.id = u.series_id
      LEFT JOIN books b       ON b.id = u.book_id
      LEFT JOIN authors a     ON a.id = b.author_id
    ), shown AS (
      SELECT * FROM placed WHERE n > ${before} AND n <= ${before + COLLECTION_PAGE}
    ), book AS (
      SELECT p.n, p.series_id, b.series_position, lower(b.title COLLATE "default") AS sort, b.id,
             json_build_object(
               'id', b.id, 'title', b.title, 'author', a.name, 'author_id', a.id,
               'position', b.series_position, 'cover_url', b.cover_url,
               'release_date', CASE WHEN rl.release_date > ${today} THEN rl.release_date END,
               'state', c.state, 'copies', COALESCE(c.copies, '[]'::json)) AS data
      FROM shown p
      JOIN books b ON (b.series_id = p.series_id OR b.id = p.book_id) AND b.deleted_at IS NULL
      LEFT JOIN authors a   ON a.id = b.author_id
      LEFT JOIN releases rl ON rl.book_id = b.id
      LEFT JOIN LATERAL (
        -- 'own' sorts before 'want', so the least state is own when any copy is.
        SELECT min(k.state) AS state,
               json_agg(json_build_object('id', k.id, 'format', k.format, 'name', k.name, 'state', k.state)
                        ORDER BY k.format = 'audio', k.id) AS copies
        FROM copy k
        WHERE k.book_id = b.id AND (${tab} = 'own' OR k.state = 'want')
      ) c ON true
      WHERE ${tab} = 'own' OR c.state IS NOT NULL
    )
    SELECT (SELECT COUNT(*) FROM copy WHERE state = 'want')::int AS wanted,
           (SELECT COUNT(DISTINCT book_id) FROM copy WHERE state = 'own')::int AS owned,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', p.series_id, 'name', p.name,
                      'owned', (SELECT COUNT(DISTINCT k.book_id) FROM copy k WHERE k.series_id = p.series_id AND k.state = 'own'),
                      'total', (SELECT COUNT(*) FROM books b WHERE b.series_id = p.series_id AND b.deleted_at IS NULL),
                      'books', (SELECT json_agg(k.data ORDER BY k.series_position NULLS LAST, k.sort, k.id) FROM book k WHERE k.n = p.n))
                    ORDER BY p.n)
             FROM shown p WHERE p.series_id IS NOT NULL), '[]'::json) AS series,
           COALESCE((SELECT json_agg(k.data ORDER BY k.n) FROM book k WHERE k.series_id IS NULL), '[]'::json) AS loose,
           (SELECT COUNT(*) FROM placed) > ${before + COLLECTION_PAGE} AS more`;
  return row;
}
