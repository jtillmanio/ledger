/**
 * The Hardcover backfill (task 4.2, F-33; D-94, D-99, D-130, D-139). A live
 * book with no `hardcover_id` (typed by hand, pasted, added during an outage,
 * or created by 4.4's sync) is looked up on Hardcover: by the ISBN its caller
 * passes (4.4 has Calibre's; `books` has no ISBN column), else by one title and
 * author search matched by 1.14b's rule (`src/lib/book-match.ts`).
 *
 * A match fills `hardcover_id`, and `page_count`, `cover_url` and
 * `published_year` only where the book has none: nothing already there is ever
 * replaced, because no column says whether a count was typed (owner, 2026-11-13).
 * The page count is Hardcover's book-level count, else the matched edition's
 * (D-130, as `toBooks` reads it). Hardcover's series and position fill nothing
 * (D-87); a position that differs from the stored `series_position` is
 * reported. A near spelling is proposed and two matches are listed (D-99):
 * neither fills anything. A match is written only while the book is as it was
 * read (no id since, same title and author, live). A dry run writes no book; it may cache what it had to
 * ask Hardcover (`hardcover_cache`, rebuildable).
 *
 * Hardcover's free plan allows 60 requests a minute: real requests go about one
 * a second, and a 429 is waited out (its `Retry-After`, kept as the cache's
 * `hold` row) unless the wait would pass the deadline, when the run stops and
 * says when to come back. It stops the same way once the deadline has passed,
 * whatever Hardcover answers: a slow or failing one (10 s a request) would
 * otherwise run past the function's limit and lose the report. A rerun skips every book already filled. Runs inside
 * the app (`POST /api/books/backfill`), never from a local command, so it
 * reaches the live database only through the deployed app (D-18).
 *
 * The run's last page (`next` null) then refreshes each series (task 5.43,
 * D-224): every series with a live book Hardcover knows takes Hardcover's count
 * of its main books and whether it is complete, from the Hardcover series of
 * its own name (`pickBookSeries`, `pickSeries`). Each book is asked at most
 * once a week (`hardcover_cache`'s `book:` rows), 50 to a request. Only what
 * differs is written; `total_books`, the workbook's stated total, never is; a
 * series no Hardcover series of its name is found for is left as it is.
 *
 * Then it checks the dates on Coming out (task 5.57, D-252; `refreshReleases`),
 * each book asked at most once a week too (`release:` rows). *Check dates*
 * runs that alone (`checkReleaseDates`).
 */
import { and, asc, eq, exists, gt, isNotNull, isNull, notExists, sql } from "drizzle-orm";
import { authors, books, bookSeries, bookStatus, db, releases } from "@/db";
import { decideMatch } from "@/lib/book-match";
import { today } from "@/lib/finish-date";
import {
  cachedFact, FACT_BATCH, factOfBooks, hardcoverConfigured, isbnOf, pickBookSeries, pickSeries, RELEASE_FACT, searchHardcover,
  SERIES_FACT, type BookFact, type HardcoverAnswer, type HardcoverBook, type HardcoverSeries,
} from "@/lib/hardcover";

/** Books one run looks up at most. */
export const MAX_LIMIT = 100;
/** The gap between two real requests: Hardcover allows 60 a minute. */
export const PACE_MS = 1_000;
/** 429s in a row on one request before the run stops, however long its deadline. */
const MAX_WAITS = 3;

export type BackfillOutcome = "isbn" | "title" | "proposed" | "ambiguous" | "unmatched" | "failed";

/** What Hardcover said of a book, as the report lists it. */
export type HardcoverFacts = Pick<HardcoverBook,
  "hardcoverId" | "title" | "subtitle" | "authors" | "series" | "position" | "year" | "pages" | "coverUrl">;

export type BackfillBook = {
  id: string; title: string; author: string; outcome: BackfillOutcome;
  /** The match (`isbn`, `title`) or the proposal (`proposed`). */
  hardcover?: HardcoverFacts;
  /** `ambiguous`: every book that matched, never ranked (D-99). */
  candidates?: HardcoverFacts[];
  /**
   * A real run's match: whether it was written. False when the book changed
   * while the run asked (an id set, a rename, a delete), so the match no longer
   * stands: nothing is written, and the next run asks again.
   */
  filled?: boolean;
};

/** A match whose series position differs from the one stored (the Check). */
export type SeriesConflict = {
  id: string; title: string; series: string | null; seriesPosition: number;
  hardcoverSeries: string | null; hardcoverPosition: number;
};

/** A series whose Hardcover facts differ from those stored (task 5.43). */
export type SeriesFact = {
  id: string; name: string;
  /** The Hardcover series its facts are from. */
  hardcoverSeries: string;
  mainBooks: number | null; complete: boolean;
};

/** The series refresh, on a run's last page (task 5.43). */
export type SeriesReport = {
  /** Series with a live book Hardcover knows. */
  looked: number;
  /** Of those, the ones a Hardcover series of their own name was found for. */
  matched: number;
  /** Matched series whose stored facts differ: written, unless a dry run. */
  changed: SeriesFact[];
  /** Series written: 0 in a dry run. */
  written: number;
  /** Series left as they are because Hardcover couldn't answer for a book of theirs. */
  failed: number;
};

/** A date the check wrote: moved from `was`, or filled in where there was none. */
export type DateChange = { id: string; title: string; was: string | null; date: string };
/** A date you typed that Hardcover's differs from: reported, never written. */
export type DateDifference = { id: string; title: string; yours: string; theirs: string };

/** The check of the dates on Coming out (task 5.57). */
export type ReleasesReport = {
  /** Books on Coming out that Hardcover knows. */
  looked: number;
  /** Of those, the ones Hardcover was asked about; the rest were answered from the last 7 days. */
  asked: number;
  /** Dates moved or filled in: written, unless a dry run. */
  changed: DateChange[];
  differs: DateDifference[];
  /** Rows written: 0 in a dry run. */
  written: number;
  /** Books Hardcover couldn't answer for, their dates as they were. */
  failed: number;
};

export type BackfillReport = {
  /** `stopped`: a 429 outlasted the deadline, or the deadline passed; come back in `retryIn` seconds with `after: next`. */
  status: "done" | "stopped";
  dryRun: boolean;
  /** Books looked up. */
  looked: number;
  counts: Record<BackfillOutcome, number>;
  /** Matched (by ISBN or title) over looked; 0 when none was looked up. */
  matchRate: number;
  /** Books written: 0 in a dry run. */
  filled: number;
  conflicts: SeriesConflict[];
  books: BackfillBook[];
  /** The last book looked up, when more wait after it (or, stopped, where to resume); else null. */
  next: string | null;
  retryIn?: number;
  /** The series refresh: only on a run's last page, once it has run. */
  series?: SeriesReport;
  /** The check of Coming out's dates: only on a run's last page, once it has run. */
  releases?: ReleasesReport;
};

export type BackfillResult = { status: "refused"; reason: string } | BackfillReport;

export type BackfillOptions = {
  dryRun: boolean;
  /** At most MAX_LIMIT; MAX_LIMIT when absent. */
  limit?: number;
  /** Look up only books whose id sorts after this one: paging past books that matched nothing. */
  after?: string | null;
  /** ISBNs by book id, from the caller (4.4's sync reads them from Calibre). */
  isbns?: Record<string, string>;
  sleep?: (ms: number) => Promise<void>;
  /** Epoch ms: no request starts after it, and a 429 that can't be waited out before it stops the run. */
  deadline?: number;
};

/** A 429 that outlasts the deadline, or a run past its end: it stops and says when to come back. */
export class Stop {
  constructor(readonly retryIn: number) {}
}

const facts = (b: HardcoverBook): HardcoverFacts => ({
  hardcoverId: b.hardcoverId, title: b.title, subtitle: b.subtitle, authors: b.authors,
  series: b.series, position: b.position, year: b.year, pages: b.pages, coverUrl: b.coverUrl,
});

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One answer from Hardcover at a time, a second after the last real request,
 * waiting out a 429 (throwing `Stop` when it can't be waited out before
 * `deadline`). Nothing is asked from `end` on, which also throws `Stop`: it is
 * apart from `deadline` because *Check dates* passes a deadline already past,
 * to wait out no 429 at all. Shared by the backfill and the Calibre sync's new
 * books (task 4.4).
 */
export function hardcoverAsker(sleep: (ms: number) => Promise<void> = wait, deadline = Infinity, end = Infinity) {
  let pace = false;
  /** Any Hardcover call, paced and with its 429 waited out: a search, or a batch of books' series (task 5.43). */
  async function paced<A extends Paceable>(call: () => Promise<A>): Promise<A> {
    for (let waits = 0; ; waits++) {
      if (pace) {
        await sleep(PACE_MS);
        pace = false;
      }
      if (Date.now() >= end) throw new Stop(1);
      const answer = await call();
      const a: Paceable = answer;
      if (a.status !== "rate_limited") {
        pace = a.status !== "ok" || !a.cached;
        return answer;
      }
      if (waits >= MAX_WAITS || Date.now() + a.retryIn * 1000 > deadline) throw new Stop(a.retryIn);
      await sleep(a.retryIn * 1000);
    }
  }
  const ask = (q: string): Promise<HardcoverAnswer> => paced(() => searchHardcover(q));
  return Object.assign(ask, { paced });
}

/** What `paced` needs of an answer: whether it was a real request, or a 429. */
type Paceable = { status: "ok"; cached: boolean } | { status: "rate_limited"; retryIn: number }
  | { status: "error" } | { status: "unconfigured" };

type Paced = ReturnType<typeof hardcoverAsker>["paced"];

/** A fact of every one of these books: from the cache, the rest asked FACT_BATCH to a request. A book it couldn't answer for is missing. */
async function factOfEach<T>(paced: Paced, fact: BookFact<T>, ids: number[]): Promise<{ byBook: Map<number, T>; asked: number }> {
  const { byBook, todo } = await cachedFact(fact, ids);
  for (let at = 0; at < todo.length; at += FACT_BATCH) {
    const answer = await paced(() => factOfBooks(fact, todo.slice(at, at + FACT_BATCH)));
    if (answer.status === "ok") for (const [id, value] of answer.byBook) byBook.set(id, value);
  }
  return { byBook, asked: todo.length };
}

/**
 * Refresh every series with a live book Hardcover knows (task 5.43): read each
 * book's series from the cache, ask for the rest 50 to a request, pick the
 * Hardcover series of the Ledger series' own name, and write its main-book
 * count and completion where they differ (not in a dry run). A series with a
 * book Hardcover couldn't answer for is left as it is; `total_books` is never
 * written.
 */
async function refreshSeries(paced: Paced, dryRun: boolean): Promise<SeriesReport> {
  const rows = await db.select({
    id: bookSeries.id, name: bookSeries.name, mainBooks: bookSeries.hardcoverMainBooks,
    complete: bookSeries.hardcoverComplete, hardcoverId: books.hardcoverId,
  }).from(bookSeries)
    .innerJoin(books, eq(books.seriesId, bookSeries.id))
    .where(and(isNull(books.deletedAt), isNotNull(books.hardcoverId)))
    .orderBy(asc(bookSeries.id), asc(books.hardcoverId));

  const { byBook } = await factOfEach(paced, SERIES_FACT, rows.map((r) => r.hardcoverId!));

  const report: SeriesReport = { looked: 0, matched: 0, changed: [], written: 0, failed: 0 };
  const bySeries = Map.groupBy(rows, (r) => r.id);
  for (const [id, ofSeries] of bySeries) {
    const stored = ofSeries[0];
    report.looked++;
    const answered = ofSeries.map((r) => byBook.get(r.hardcoverId!));
    if (answered.some((s) => s === undefined)) {
      report.failed++;
      continue;
    }
    const fact = pickSeries((answered as HardcoverSeries[][]).map((s) => pickBookSeries(stored.name, s)));
    if (!fact) continue;
    report.matched++;
    if (fact.mainBooks === stored.mainBooks && fact.complete === stored.complete) continue;
    report.changed.push({ id, name: stored.name, hardcoverSeries: fact.name, mainBooks: fact.mainBooks, complete: fact.complete });
    if (!dryRun) {
      const written = await db.update(bookSeries)
        .set({ hardcoverMainBooks: fact.mainBooks, hardcoverComplete: fact.complete })
        .where(eq(bookSeries.id, id)).returning({ id: bookSeries.id });
      report.written += written.length;
    }
  }
  return report;
}

/**
 * Check the release date of every book on Coming out that Hardcover knows
 * (task 5.57, D-252): a live book with a `releases` row and no status, as
 * `wantedReleases` lists them. A date that was Hardcover's and moved is saved,
 * with the one before it (`was_date`) and the Eastern day (`moved_on`); a
 * missing one is filled in, which is no move. A date you typed (or with no
 * source) is never written, only its difference reported, and Hardcover giving
 * none keeps the date there. Every answer is in before anything is written, so
 * a 429 that stops the run keeps every date. A write lands only while the row
 * is as it was read and the book is still wanted.
 */
async function refreshReleases(paced: Paced, dryRun: boolean): Promise<ReleasesReport> {
  const noStatus = notExists(db.select({ id: bookStatus.bookId }).from(bookStatus).where(eq(bookStatus.bookId, books.id)));
  const rows = await db.select({
    id: books.id, title: books.title, hardcoverId: books.hardcoverId, date: releases.releaseDate, source: releases.source,
  }).from(releases)
    .innerJoin(books, eq(books.id, releases.bookId))
    .where(and(isNull(books.deletedAt), isNotNull(books.hardcoverId), noStatus))
    .orderBy(asc(books.id));

  const { byBook, asked } = await factOfEach(paced, RELEASE_FACT, rows.map((r) => r.hardcoverId!));
  const report: ReleasesReport = { looked: rows.length, asked, changed: [], differs: [], written: 0, failed: 0 };
  for (const { id, title, hardcoverId, date: was, source } of rows) {
    const date = byBook.get(hardcoverId!);
    if (date === undefined) report.failed++;
    if (!date || date === was) continue;
    if (was !== null && source !== "hardcover") {
      report.differs.push({ id, title, yours: was, theirs: date });
      continue;
    }
    if (!dryRun) {
      const written = await db.update(releases)
        .set({ releaseDate: date, source: "hardcover", ...(was !== null && { wasDate: was, movedOn: today() }) })
        .where(and(eq(releases.bookId, id),
          was === null ? isNull(releases.releaseDate) : and(eq(releases.releaseDate, was), eq(releases.source, "hardcover")),
          exists(db.select({ id: books.id }).from(books).where(and(eq(books.id, id), isNull(books.deletedAt), noStatus)))))
        .returning({ id: releases.bookId });
      if (!written.length) continue;
      report.written++;
    }
    report.changed.push({ id, title, was, date });
  }
  return report;
}

export type DatesChecked = { status: "refused"; reason: string } | { status: "stopped"; retryIn: number }
  | ({ status: "done" } & ReleasesReport);

const NO_TOKEN = "HARDCOVER_API_TOKEN is not set, so Hardcover can't be asked: add it where the app runs (docs/SERVICES.md).";

/** *Check dates* (task 5.57): the nightly run's check of Coming out, by hand. A 429 it can't wait out stops it, writing nothing. */
export async function checkReleaseDates(opts: Pick<BackfillOptions, "sleep" | "deadline"> = {}): Promise<DatesChecked> {
  if (!hardcoverConfigured()) return { status: "refused", reason: NO_TOKEN };
  try {
    return { status: "done", ...await refreshReleases(hardcoverAsker(opts.sleep, opts.deadline).paced, false) };
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    return { status: "stopped", retryIn: e.retryIn };
  }
}

/** What one book's lookup found: the match (`isbn`, `title`), else why there is none. */
export type Lookup = {
  outcome: BackfillOutcome;
  found: HardcoverBook | null;
  /** The match, or the proposal (`proposed`). */
  hardcover?: HardcoverFacts;
  /** `ambiguous`: every book that matched, never ranked (D-99). */
  candidates?: HardcoverFacts[];
};

/**
 * Look one book up: by its ISBN, else one title-and-author search decided by
 * 1.14b's rule (`decideMatch`). `failed` when Hardcover couldn't answer.
 */
export async function lookUpBook(ask: (q: string) => Promise<HardcoverAnswer>, title: string, author: string,
  rawIsbn: string | null | undefined): Promise<Lookup> {
  const out: Lookup = { outcome: "unmatched", found: null };
  const isbn = rawIsbn ? isbnOf(rawIsbn) : null;
  if (isbn) {
    const answer = await ask(isbn);
    if (answer.status === "ok" && answer.books.length === 1) {
      out.found = answer.books[0];
      out.outcome = "isbn";
    } else if (answer.status === "ok" && answer.books.length > 1) {
      out.outcome = "ambiguous";
      out.candidates = answer.books.map(facts);
    }
  }
  if (!out.found && out.outcome !== "ambiguous") {
    const answer = await ask(`${title} ${author}`);
    if (answer.status !== "ok") {
      out.outcome = "failed";
    } else {
      const decided = decideMatch(title, author, answer.books);
      if (decided.status === "matched") {
        out.found = decided.book;
        out.outcome = "title";
      } else if (decided.status === "proposed") {
        out.outcome = "proposed";
        out.hardcover = facts(decided.book);
      } else if (decided.status === "ambiguous") {
        out.outcome = "ambiguous";
        out.candidates = decided.candidates.map(facts);
      }
    }
  }
  if (out.found) out.hardcover = facts(out.found);
  return out;
}

export async function backfillBooks(opts: BackfillOptions): Promise<BackfillResult> {
  if (!hardcoverConfigured()) {
    return { status: "refused", reason: NO_TOKEN };
  }
  const sleep = opts.sleep ?? wait;
  const deadline = opts.deadline ?? Infinity;
  const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? MAX_LIMIT)), MAX_LIMIT);

  // One more than the limit, to know whether more wait after this run.
  const rows = await db.select({
    id: books.id, title: books.title, authorId: books.authorId, author: authors.name,
    seriesPosition: books.seriesPosition, seriesName: bookSeries.name,
  }).from(books)
    .innerJoin(authors, eq(authors.id, books.authorId))
    .leftJoin(bookSeries, eq(bookSeries.id, books.seriesId))
    .where(and(isNull(books.hardcoverId), isNull(books.deletedAt), isNotNull(books.authorId),
      opts.after ? gt(books.id, opts.after) : undefined))
    .orderBy(asc(books.id))
    .limit(limit + 1);
  const todo = rows.slice(0, limit);

  const report: BackfillReport = {
    status: "done", dryRun: opts.dryRun, looked: 0,
    counts: { isbn: 0, title: 0, proposed: 0, ambiguous: 0, unmatched: 0, failed: 0 },
    matchRate: 0, filled: 0, conflicts: [], books: [],
    next: rows.length > limit ? todo[todo.length - 1].id : null,
  };

  const ask = hardcoverAsker(sleep, deadline, deadline);

  let lastDone: string | null = opts.after ?? null;
  try {
    for (const row of todo) {
      const { found, ...looked } = await lookUpBook(ask, row.title, row.author, opts.isbns?.[row.id]);
      const entry: BackfillBook = { id: row.id, title: row.title, author: row.author, ...looked };

      if (found) {
        if (row.seriesPosition != null && found.position != null && found.position !== row.seriesPosition) {
          report.conflicts.push({
            id: row.id, title: row.title, series: row.seriesName, seriesPosition: row.seriesPosition,
            hardcoverSeries: found.series, hardcoverPosition: found.position,
          });
        }
        if (!opts.dryRun) {
          const written = await db.update(books).set({
            hardcoverId: found.hardcoverId,
            pageCount: sql`coalesce(${books.pageCount}, ${found.pages}::int)`,
            coverUrl: sql`coalesce(${books.coverUrl}, ${found.coverUrl}::text)`,
            publishedYear: sql`coalesce(${books.publishedYear}, ${found.year}::int)`,
          }).where(and(eq(books.id, row.id), isNull(books.hardcoverId), isNull(books.deletedAt),
            eq(books.title, row.title), eq(books.authorId, row.authorId!)))
            .returning({ id: books.id });
          entry.filled = written.length > 0;
          report.filled += written.length;
        }
      }

      report.counts[entry.outcome]++;
      report.looked++;
      report.books.push(entry);
      lastDone = row.id;
    }
    // The last page: every book this run could fill is filled, so each series sees them.
    if (report.next === null) {
      report.series = await refreshSeries(ask.paced, opts.dryRun);
      report.releases = await refreshReleases(ask.paced, opts.dryRun);
    }
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    report.status = "stopped";
    report.retryIn = e.retryIn;
    report.next = lastDone;
  }

  report.matchRate = report.looked ? (report.counts.isbn + report.counts.title) / report.looked : 0;
  return report;
}
