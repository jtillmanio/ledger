/**
 * How a Calibre book is matched to a Ledger book: `Seed.match` in
 * `etl/calibre.py` (task 1.18, 1.18b), ported for the sync (task 4.4, D-59,
 * D-61, D-87, D-89, D-90), so a book the sync brings in lands where the load
 * would have put it. `test/fixtures/calibre-match.json` holds both to one
 * answer: `test/calibre-match.test.ts` checks this file against it,
 * `etl/test_calibre.py` checks calibre.py.
 *
 * - matched    the Ledger book with this Calibre id, whatever Calibre calls it
 *              now (`renamed` when its title or author differs); else the
 *              book with this title and one of its authors, both after
 *              extract's `clean()` and `key()`
 * - proposed   a near spelling by the same author (trigram similarity ≥ 0.5,
 *              or one title the other plus a `: subtitle`; never two titles
 *              differing only by a number), the closest first, or else the same
 *              title under another author: held, never matched
 * - unmatched  anything else: the sync creates it
 *
 * Two differences from the Python, both because the app has no seed:
 * - No author or book merges from `book_review.csv`: the Ledger's books are
 *   already merged. The sync's own merge decisions (`calibre_decisions`) are
 *   applied by the caller before it asks, and a stored separate is keyed on
 *   the Calibre id here, where calibre.py keys it on the pair.
 * - No `created` flag (`seed/calibre_created.csv`): every book the sync or the
 *   load created has its Calibre id, so it is found by the id first.
 *
 * One addition the Python has no twin for (task 5.56, D-251): a book whose title
 * or author you typed is also found by what Hardcover or Calibre call it
 * (`book_source_names`), after its Calibre id and after an exact title and
 * author, so your title never makes a second book. When an exact title and
 * author wins over another book's source name, `alsoSource` names that book for
 * the run's report. The shared fixture passes no source names, so it is unchanged.
 */
import { normalizeLine, trigramSimilarity } from "./bulk-parse";
import { SIMILAR_AT, cleanKey, differsOnlyByNumber, subtitled } from "./book-match";

/** A live Ledger book, as the matcher sees it. */
export type LedgerBook = { id: string; title: string; author: string; calibreId: number | null };

/** What the matcher reads of a Calibre record. */
export type CalibreName = { calibreId: number; title: string; authors: string[] };

/** What a source calls a book whose name you typed (task 5.56, `book_source_names`). */
export type SourceName = { bookId: string; title: string; author: string };

export type CalibreMatch = {
  status: "matched" | "proposed" | "unmatched";
  /** The author it keys under: one of the record's, cleaned, or "" when it has none. */
  author: string;
  /** The Ledger book matched or proposed; null when unmatched. */
  book: LedgerBook | null;
  /** Matched by Calibre id under another title or author. */
  renamed: boolean;
  /** A proposal's trigram similarity (a subtitle pair may score under the line). */
  similarity?: number;
  /** Matched by what a source calls the book, not by its own title and author (task 5.56). */
  bySource?: true;
  /** Matched by an exact title and author while another book has this name from a source (task 5.56, AC-4). */
  alsoSource?: LedgerBook;
};

const pair = (title: string, author: string) => `${cleanKey(title)}\u0000${cleanKey(author)}`;

function push<K, V>(map: Map<K, V[]>, k: K, v: V) {
  const list = map.get(k);
  if (list) list.push(v);
  else map.set(k, [v]);
}

/** The Ledger's live books, indexed as calibre.py's `Seed` indexes the seed. */
export class LedgerIndex {
  private readonly byPair = new Map<string, LedgerBook>();
  private readonly byAuthor = new Map<string, LedgerBook[]>();
  private readonly byTitle = new Map<string, LedgerBook[]>();
  private readonly byId = new Map<number, LedgerBook>();
  private readonly bySource = new Map<string, LedgerBook>();

  /** `sources`: what Hardcover and Calibre call the books whose name you typed; one naming no book here is ignored. */
  constructor(books: readonly LedgerBook[], sources: readonly SourceName[] = []) {
    const byBook = new Map<string, LedgerBook>();
    for (const b of books) {
      byBook.set(b.id, b);
      if (b.calibreId != null) this.byId.set(b.calibreId, b);
      this.byPair.set(pair(b.title, b.author), b);
      push(this.byAuthor, cleanKey(b.author), b);
      push(this.byTitle, cleanKey(b.title), b);
    }
    for (const s of sources) {
      const b = byBook.get(s.bookId);
      const k = pair(s.title, s.author);
      // The first book listed keeps a name two sources share, as byPair keeps the last: neither is ranked.
      if (b && !this.bySource.has(k)) this.bySource.set(k, b);
    }
  }

  /** The book with this Calibre id, if the Ledger has one. */
  byCalibreId(id: number): LedgerBook | undefined {
    return this.byId.get(id);
  }

  /** `separate`: Calibre ids whose held pair the owner decided are two books. */
  match(record: CalibreName, separate: ReadonlySet<number>): CalibreMatch {
    const title = normalizeLine(record.title);
    const cleaned = record.authors.map((a) => normalizeLine(a)).filter(Boolean);
    const authors = cleaned.length ? cleaned : [""];

    const known = this.byId.get(record.calibreId);
    if (known) {
      const author = authors.find((a) => cleanKey(a) === cleanKey(known.author)) ?? authors[0];
      const renamed = pair(title, author) !== pair(known.title, known.author);
      return { status: "matched", author, book: known, renamed };
    }
    for (const author of authors) {
      const hit = this.byPair.get(pair(title, author));
      if (hit) {
        const other = this.bySource.get(pair(title, author));
        return { status: "matched", author, book: hit, renamed: false, ...(other && other.id !== hit.id && { alsoSource: other }) };
      }
    }
    for (const author of authors) {
      const hit = this.bySource.get(pair(title, author));
      if (hit) return { status: "matched", author, book: hit, renamed: false, bySource: true };
    }
    let best: { similarity: number; author: string; book: LedgerBook } | null = null;
    for (const author of authors) {
      for (const b of this.byAuthor.get(cleanKey(author)) ?? []) {
        if (differsOnlyByNumber(title, b.title)) continue;
        const similarity = trigramSimilarity(title, b.title);
        if ((similarity >= SIMILAR_AT || subtitled(title, b.title)) && (best === null || similarity > best.similarity)) {
          best = { similarity, author, book: b };
        }
      }
    }
    const sameTitle = this.byTitle.get(cleanKey(title));
    if (best === null && sameTitle?.length) best = { similarity: 1, author: authors[0], book: sameTitle[0] };
    if (best && !separate.has(record.calibreId)) {
      return { status: "proposed", author: best.author, book: best.book, renamed: false, similarity: best.similarity };
    }
    return { status: "unmatched", author: authors[0], book: null, renamed: false };
  }
}
