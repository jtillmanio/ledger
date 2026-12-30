/**
 * The Calibre sync, the app's side (task 4.4, F-33; D-83, D-87, D-89, D-90,
 * D-130, D-133). `npm run calibre:sync` (TASK-082) reads the owner's library
 * and posts it to `POST /api/calibre/sync`; this applies it and answers what
 * the Ledger holds for each Calibre book, which the command writes back.
 *
 * Calibre → Ledger, Calibre winning (D-87). Each record is matched as 1.18
 * matches (`src/lib/calibre-match.ts`, calibre.py's twin):
 * - matched: Calibre's title, author, series and index, subseries and index,
 *   universe and position, genres, and its `stated` word count (where it has
 *   one) replace the Ledger's; a field the payload leaves out is left alone,
 *   and null clears it. The page count (Hardcover's first, D-130) is never
 *   touched. A title or an author you typed stays yours (task 5.56, D-251,
 *   amending D-87): Calibre's goes to the book's `calibre` row in
 *   `book_source_names`, written only when it changed, which clears `hidden`.
 *   A book is also matched by what a source calls it, after its Calibre id and
 *   an exact title and author. A read's date changed on either side: the side that changed wins
 *   (task 4.4c, D-184, amending D-133), against what the last run left on both
 *   sides (`calibre_sync_reads`), only for a read column the command doesn't
 *   hold (`takeReads`); a book with no record takes nothing in. A matched book
 *   with no status row is made Unlisted, unless Calibre marks it read (task 5.7b,
 *   D-185): a wanted book leaves Coming out once Calibre has it. A status stays.
 * - new: created at Unlisted (D-83), or Read with its one `read_events` row
 *   (`format = 'text'`) when Calibre marks it read or dates it, as 1.18 loads
 *   one (owner, at 4.4's plan gate). Its page count follows D-130: Hardcover's
 *   book-level count, else the matched edition's, else Calibre's `#pages` when
 *   Hardcover answered with none; when Hardcover couldn't be asked it stays
 *   NULL for the backfill (`src/db/backfill.ts`), which never replaces a count.
 * - a near spelling, or one title under another author, waits for a decision
 *   (`calibre_decisions`, `decideCalibrePair`); a stored `merge` renames that
 *   Ledger book to Calibre's spelling and gives it the id, a `separate` creates
 *   the book. Two Calibre books on one Ledger book wait too.
 * - a book *Remove* took off Coming out (soft-deleted, its release kept, no
 *   status) comes back when no live book matches the record, by its Calibre id,
 *   its title and author (`cleanKey`, never `lower()` as the adds compare) or a
 *   source's name for it, and is then a matched book, listed under *in* (task
 *   5.7c). A near spelling of a removed book is not held;
 * - a comic is skipped (the Ledger keeps comics as issues), as is any other book
 *   the Ledger removed; a record repeating an earlier one's title and author is
 *   skipped, as calibre.py skips it.
 * - a Ledger book whose Calibre id has left Calibre stays live and is listed.
 * The tags are the book's subjects and the comments its summary (task 3.5,
 * TASK-078), on a new book and, Calibre winning, on a matched one; none is NULL.
 * The log names a summary by its length, never its text. The ISBN is accepted
 * and not stored: `books` has no column for it (owner, at 4.4's plan gate).
 *
 * Ledger → Calibre: for every Calibre book the Ledger has, whether it has a
 * read, the latest read's finish and precision, the latest listen's (task
 * 4.4c, D-184: the latest `audio` read, by the same order), the status and the
 * owned formats (5.17); for each record sent, the writes where Calibre's
 * `#read`, `#date_read`, `#listened_date`, `#ledger_status` or `#owned`
 * differs. A column the command says
 * the library lacks is named and skipped. The same before and after the books
 * cutover (1.26): what is written into Calibre is the command's.
 *
 * One transaction, one log row (`calibre_syncs`) per run; a run with nothing
 * in and nothing out logs empty lists. A conflict between the two sides' dates
 * is a note. It takes the add flows' lock, so an add and a sync never create
 * one book twice, then the ranking lock before any book's when a read may move.
 */
import { and, desc, eq, inArray, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import {
  db, authors, books, bookGenres, bookSeries, bookSourceNames, bookStatus, bookSubseries, bookUniverses, calibreDecisions,
  calibreSyncReads, calibreSyncs, readEvents,
} from "@/db";
import { hardcoverAsker, lookUpBook, Stop, wait, type Lookup } from "@/db/backfill";
import { createBooks, restoreRemoved, type BookRow } from "@/db/book-add-writes";
import { logPastReadIn, makeListenIn, NotRead, rankingLock, redateReadIn, StartAfterFinish } from "@/db/book-read-writes";
import { saveBookStatusIn } from "@/db/book-status-writes";
import { addLock, type Tx } from "@/db/write-base";
import { seriesNameKey } from "@/lib/book-add";
import { cleanKey } from "@/lib/book-match";
import type { Finish } from "@/lib/finish-date";
import { normalizeLine } from "@/lib/bulk-parse";
import { LedgerIndex, type CalibreMatch, type LedgerBook, type SourceName } from "@/lib/calibre-match";
import { freeIdX, slug } from "@/lib/issue-slug";

/** The Calibre columns the Ledger writes back (D-133; `#listened_date`, task 4.4c, D-184). */
const CALIBRE_COLUMNS = ["#read", "#date_read", "#listened_date", "#ledger_status", "#owned"] as const;
export type CalibreColumn = (typeof CALIBRE_COLUMNS)[number];
/** New books looked up on Hardcover in one run, at about a second each; the rest wait for the backfill. */
export const MAX_LOOKUPS = 20;
/** Records one request may carry: well over the owner's library. */
const MAX_RECORDS = 20_000;
const PRECISIONS = ["exact", "approximate", "none"] as const;
type Precision = (typeof PRECISIONS)[number];

/** One Calibre book as the command reads it (`etl/calibre.py`'s reading). */
export type CalibreRecord = {
  calibreId: number;
  title: string;
  authors: string[];
  series?: string | null; seriesIndex?: number | null;
  subseries?: string | null; subseriesIndex?: number | null;
  /** `#superseries`: the universe (D-90). */
  superseries?: string | null; superseriesIndex?: number | null;
  genres?: string[];
  /** Calibre's tags: the book's subjects (task 3.5, TASK-078). */
  tags?: string[];
  /** Calibre's comments as plain text (`etl/calibre.py`'s `summary_text`): the book's summary (task 3.5). */
  summary?: string | null;
  /** Accepted, not stored yet; the command passes it to the backfill, and the sync's Hardcover lookup reads it. */
  isbn?: string | null;
  words?: number | null;
  pages?: number | null;
  /** `#type`: Book, Comic, Fan Fiction (D-88). */
  type?: string | null;
  /** Calibre's `#read`, `#date_read` (an Eastern day, or a year) and its precision, `#ledger_status`, `#owned`. */
  read?: boolean | null;
  dateRead?: string | null;
  precision?: Precision | null;
  /** Calibre's `#listened_date` (task 4.4c), read as `dateRead` is: an Eastern day, or a year, and its precision. */
  dateListened?: string | null;
  listenedPrecision?: Precision | null;
  ledgerStatus?: string | null;
  owned?: string[] | null;
};

export type SyncPayload = {
  records: CalibreRecord[];
  /** Every Calibre id in the library: a Ledger book whose id isn't here has left Calibre. */
  calibreIds: number[];
  /** Write-back columns the library lacks: named in the log and skipped. */
  missingColumns: CalibreColumn[];
};

/** What the Ledger holds for one Calibre book. */
export type Holding = {
  calibreId: number; bookId: string;
  read: boolean; finishedOn: string | null; precision: Precision;
  /** The latest listen's finish (task 4.4c): null, `none`, when the book has no dated listen. */
  listenedOn: string | null; listenedPrecision: Precision;
  status: string | null;
  /** 5.17's formats (`audio`, `physical`), sorted; the ebook is the Calibre book itself. */
  owned: string[];
};

type FieldChange = { field: string; from: unknown; to: unknown };
export type InChange = {
  kind: "created" | "updated"; calibreId: number; bookId: string; title: string; changes: FieldChange[];
  /**
   * On a `created` entry only (task 4.6b): the book's author did not exist before this run, so a
   * stray new spelling can be told from a known author. Read from the run, never stored on the book
   * (hard rule 2); a report stored before 4.6b has no such key, which reads as no mark.
   */
  newAuthor?: boolean;
};
export type OutWrite = { calibreId: number; bookId: string; title: string; column: CalibreColumn; from: unknown; to: unknown };
export type Waiting = {
  kind: "near spelling" | "same title" | "two calibre books"; calibreId: number; title: string; author: string;
  bookId: string; bookTitle: string; similarity?: number;
};
export type SyncReport = {
  in: InChange[];
  out: OutWrite[];
  waiting: Waiting[];
  gone: { bookId: string; title: string; calibreId: number }[];
  skipped: { reason: "comic" | "removed in the Ledger" | "repeats a title and author"; calibreId: number; title: string }[];
  skippedColumns: CalibreColumn[];
  notes: string[];
};
export type SyncResult = { id: number; ranAt: string; holdings: Holding[]; report: SyncReport };

export type SyncOptions = {
  sleep?: (ms: number) => Promise<void>;
  /** New books looked up on Hardcover, at most; MAX_LOOKUPS when absent. */
  maxLookups?: number;
  /** Epoch ms: no lookup is asked after it, and a 429 that can't be waited out by then stops them; a minute from now when absent. */
  deadline?: number;
};

// ---------------------------------------------------------------------------
// the payload
// ---------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const optStr = (v: unknown) => v === undefined || v === null || typeof v === "string";
const optNum = (v: unknown) => v === undefined || v === null || (typeof v === "number" && Number.isFinite(v));
const optStrs = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && v.every((s) => typeof s === "string"));

/** `YYYY`, or a `YYYY-MM-DD` that is a day on the calendar (no February 31st), from the year 1 (Postgres has no year 0). */
function isCalendarDate(s: string): boolean {
  const m = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(s);
  if (!m || Number(m[1]) < 1) return false;
  if (m[2] === undefined) return true;
  const [y, mo, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const d = new Date(0);
  d.setUTCFullYear(y, mo, day); // not Date.UTC, which reads 0001–0099 as 1901–1999
  return d.getUTCFullYear() === y && d.getUTCMonth() === mo && d.getUTCDate() === day;
}

/** The request body as a payload, or what is wrong with it. */
export function parseSyncPayload(raw: unknown): SyncPayload | { error: string } {
  if (!isObj(raw)) return { error: "the body must be a JSON object" };
  const { records, calibreIds, missingColumns = [] } = raw;
  if (!Array.isArray(records)) return { error: "records must be an array" };
  if (records.length > MAX_RECORDS) return { error: `at most ${MAX_RECORDS} records` };
  if (!Array.isArray(calibreIds) || !calibreIds.every(isId)) return { error: "calibreIds must be an array of Calibre ids" };
  if (!Array.isArray(missingColumns) || !missingColumns.every((c) => (CALIBRE_COLUMNS as readonly unknown[]).includes(c))) {
    return { error: `missingColumns may name only ${CALIBRE_COLUMNS.join(", ")}` };
  }
  const library = new Set(calibreIds);
  const sent = new Set<number>();
  for (const [i, r] of records.entries()) {
    const at = `records[${i}]`;
    if (!isObj(r)) return { error: `${at} must be an object` };
    if (!isId(r.calibreId)) return { error: `${at}.calibreId must be a Calibre id` };
    if (!library.has(r.calibreId)) return { error: `${at}.calibreId is not in calibreIds` };
    // Two records with one id would both be created onto books.calibre_id's unique key.
    if (sent.has(r.calibreId)) return { error: `${at}.calibreId ${r.calibreId} is sent twice` };
    sent.add(r.calibreId);
    if (typeof r.title !== "string") return { error: `${at}.title must be text` };
    if (!Array.isArray(r.authors) || !r.authors.every((a) => typeof a === "string")) return { error: `${at}.authors must be a list of names` };
    for (const f of ["series", "subseries", "superseries", "isbn", "type", "dateRead", "dateListened", "ledgerStatus", "summary"]) {
      if (!optStr(r[f])) return { error: `${at}.${f} must be text or null` };
    }
    for (const f of ["seriesIndex", "subseriesIndex", "superseriesIndex", "words", "pages"]) {
      if (!optNum(r[f])) return { error: `${at}.${f} must be a number or null` };
    }
    for (const f of ["genres", "tags", "owned"]) {
      if (!optStrs(r[f])) return { error: `${at}.${f} must be a list of text` };
    }
    if (!(r.read === undefined || r.read === null || typeof r.read === "boolean")) return { error: `${at}.read must be true, false or null` };
    for (const f of ["precision", "listenedPrecision"]) {
      if (!(r[f] === undefined || r[f] === null || (PRECISIONS as readonly unknown[]).includes(r[f]))) {
        return { error: `${at}.${f} must be exact, approximate or none` };
      }
    }
    for (const f of ["dateRead", "dateListened"]) {
      const v = r[f];
      if (typeof v === "string" && v !== "" && !isCalendarDate(v)) {
        return { error: `${at}.${f} must be a real date, YYYY-MM-DD, or a year, YYYY` };
      }
    }
  }
  return { records: records as CalibreRecord[], calibreIds, missingColumns: missingColumns as CalibreColumn[] };
}

// ---------------------------------------------------------------------------
// matching a run
// ---------------------------------------------------------------------------

/** `wanted`: removed from Coming out (task 5.7c): the one kind of removed book a run brings back. */
type LedgerRow = LedgerBook & { authorId: string | null; deleted: boolean; wanted: boolean };
type Decision = { decision: string; bookId: string | null };

type Plan =
  | { kind: "skip"; reason: SyncReport["skipped"][number]["reason"] }
  /** `alsoSource`: matched by its title and author while another book has this name from a source (task 5.56, AC-4). */
  /** `restore`: the book was removed from Coming out, and this run brings it back (task 5.7c). */
  | { kind: "match"; book: LedgerRow; author: string; takeId: boolean; alsoSource?: LedgerBook; restore?: true }
  | { kind: "wait"; waiting: Waiting }
  | { kind: "create"; author: string };

async function loadLedger(tx: Tx | typeof db) {
  const rows = await tx.select({
    id: books.id, title: books.title, author: authors.name, authorId: books.authorId, calibreId: books.calibreId,
    deletedAt: books.deletedAt,
  }).from(books).leftJoin(authors, eq(authors.id, books.authorId));
  // As `removedBooks` (book-add-writes.ts) knows one: only *Remove* leaves a removed book with its release and no status.
  const wanted = new Set((await tx.select({ id: books.id }).from(books).where(and(isNotNull(books.deletedAt),
    sql`EXISTS (SELECT 1 FROM releases r WHERE r.book_id = ${books.id})`,
    sql`NOT EXISTS (SELECT 1 FROM book_status st WHERE st.book_id = ${books.id})`))).map((r) => r.id));
  const ledger: LedgerRow[] = rows.map((r) => ({
    id: r.id, title: r.title, author: r.author ?? "", authorId: r.authorId, calibreId: r.calibreId, deleted: r.deletedAt !== null,
    wanted: wanted.has(r.id),
  }));
  const decisions = new Map<number, Decision>((await tx.select().from(calibreDecisions))
    .map((d) => [d.calibreId, { decision: d.decision, bookId: d.bookId }]));
  // What Hardcover and Calibre call the books whose name you typed (task 5.56): the matcher finds them by these too.
  const sources: SourceName[] = await tx.select({ bookId: bookSourceNames.bookId, title: bookSourceNames.title, author: bookSourceNames.author })
    .from(bookSourceNames).orderBy(bookSourceNames.bookId, bookSourceNames.source);
  return { ledger, decisions, sources };
}

/** What a run does with each record: pure, so the lookups before the transaction and the writes in it agree. */
function planRun(
  records: CalibreRecord[], library: ReadonlySet<number>, ledger: LedgerRow[], decisions: Map<number, Decision>, sources: SourceName[],
) {
  const live = ledger.filter((b) => !b.deleted);
  const index = new LedgerIndex(live, sources);
  const byId = new Map(live.map((b) => [b.id, b]));
  // Books removed from Coming out, matched only where no live book is (task 5.7c).
  // Highest id first: the index keeps the last of two with one name, so the lowest, the one an add restores.
  const waited = ledger.filter((b) => b.wanted).sort((a, b) => (a.id < b.id ? 1 : -1));
  const away = new LedgerIndex(waited, sources);
  const awayById = new Map(waited.map((b) => [b.id, b]));
  const removed = new Set(ledger.filter((b) => b.deleted && !b.wanted && b.calibreId != null).map((b) => b.calibreId!));
  const separate = new Set([...decisions].filter(([, d]) => d.decision === "separate").map(([id]) => id));
  const seen = new Set<string>();
  // Ledger books a record of this run has already matched: a second Calibre book on one waits (two merges into one book).
  const claimed = new Set<string>();
  const plans = new Map<CalibreRecord, Plan>();

  for (const rec of records) {
    if (!normalizeLine(rec.title)) continue;
    if ((rec.type ?? "").trim().toLowerCase() === "comic") {
      plans.set(rec, { kind: "skip", reason: "comic" });
      continue;
    }
    if (removed.has(rec.calibreId)) {
      plans.set(rec, { kind: "skip", reason: "removed in the Ledger" });
      continue;
    }
    let m: CalibreMatch = index.match(rec, separate);
    const merge = decisions.get(rec.calibreId);
    const mergeInto = merge?.decision === "merge" && merge.bookId ? byId.get(merge.bookId) : undefined;
    if (mergeInto && !index.byCalibreId(rec.calibreId)) {
      m = { status: "matched", author: m.author, book: mergeInto, renamed: true };
    }
    let restore = false;
    if (m.status !== "matched") {
      const back = away.match(rec, separate);
      if (back.status === "matched") {
        m = back;
        restore = true;
      }
    } else if (away.byCalibreId(rec.calibreId)) {
      // A live book matched, and a removed one holds this id: it can't move to the live one, so as any removed book.
      plans.set(rec, { kind: "skip", reason: "removed in the Ledger" });
      continue;
    }
    const k = `${cleanKey(rec.title)}\u0000${cleanKey(m.author)}`;
    if (seen.has(k)) {
      plans.set(rec, { kind: "skip", reason: "repeats a title and author" });
      continue;
    }
    seen.add(k);

    if (m.status === "matched" && m.book) {
      const book = (restore ? awayById : byId).get(m.book.id)!;
      if (claimed.has(book.id) || (book.calibreId != null && book.calibreId !== rec.calibreId && library.has(book.calibreId))) {
        plans.set(rec, { kind: "wait", waiting: {
          kind: "two calibre books", calibreId: rec.calibreId, title: normalizeLine(rec.title), author: m.author,
          bookId: book.id, bookTitle: book.title,
        } });
        continue;
      }
      claimed.add(book.id);
      plans.set(rec, {
        kind: "match", book, author: m.author, takeId: book.calibreId !== rec.calibreId, ...(m.alsoSource && { alsoSource: m.alsoSource }),
        ...(restore && { restore }),
      });
    } else if (m.status === "proposed" && m.book) {
      const sameTitle = cleanKey(m.book.title) === cleanKey(rec.title);
      plans.set(rec, { kind: "wait", waiting: {
        kind: sameTitle ? "same title" : "near spelling", calibreId: rec.calibreId, title: normalizeLine(rec.title),
        author: m.author, bookId: m.book.id, bookTitle: m.book.title, similarity: Math.round((m.similarity ?? 0) * 100) / 100,
      } });
    } else {
      plans.set(rec, { kind: "create", author: m.author });
    }
  }
  return plans;
}

// ---------------------------------------------------------------------------
// names: authors, series, subseries, universes, found by extract's key()
// ---------------------------------------------------------------------------

const keySql = (col: unknown) => sql`regexp_replace(lower(${col}), '[^a-z0-9]', '', 'g')`;

class Names {
  private authorIds = new Map<string, string>();
  private seriesIds = new Map<string, string>();
  /** The series by the name as it is written, case aside (task 5.19): *Foo* and *Foo.*, one to `key()`, are two here. */
  private seriesNames = new Map<string, string>();
  /** Each series' two keys, by id: which of them a book's own series already answers to. */
  private seriesKeys = new Map<string, { name: string; key: string }>();
  private universeIds = new Map<string, string>();
  private subseries = new Map<string, { id: string; seriesId: string }>();
  /** Authors this run inserted (task 4.6b): a created book under one of them is under a new author. */
  private createdAuthors = new Set<string>();
  constructor(private tx: Tx) {}

  /** The author did not exist before this run: `author()` inserted it, for this book or an earlier one. */
  isNewAuthor(id: string): boolean {
    return this.createdAuthors.has(id);
  }

  async load() {
    for (const r of await this.tx.select({ id: authors.id, k: keySql(authors.name) }).from(authors)) this.authorIds.set(String(r.k), r.id);
    // The lowest id wins where two share a key, so every run answers the same.
    for (const r of await this.tx.select({ id: bookSeries.id, name: bookSeries.name, k: keySql(bookSeries.name) }).from(bookSeries).orderBy(desc(bookSeries.id))) {
      this.seriesIds.set(String(r.k), r.id);
      this.seriesNames.set(seriesNameKey(r.name), r.id);
      this.seriesKeys.set(r.id, { name: seriesNameKey(r.name), key: String(r.k) });
    }
    for (const r of await this.tx.select({ id: bookUniverses.id, k: keySql(bookUniverses.name) }).from(bookUniverses)) this.universeIds.set(String(r.k), r.id);
    for (const r of await this.tx.select({ id: bookSubseries.id, seriesId: bookSubseries.seriesId, k: keySql(bookSubseries.name) }).from(bookSubseries)) {
      this.subseries.set(String(r.k), { id: r.id, seriesId: r.seriesId });
    }
  }

  /** A fresh id: the name's slug, with `-x` while another row holds it. */
  private async freshId(table: typeof authors | typeof bookSeries | typeof bookUniverses | typeof bookSubseries, name: string) {
    const base = slug(name);
    // A slug holds only a-z, 0-9 and hyphens, so LIKE needs no escape.
    const rows = await this.tx.select({ id: table.id }).from(table)
      .where(or(eq(table.id, base), like(table.id, `${base}-x%`)));
    return freeIdX(base, new Set(rows.map((r) => r.id)));
  }

  async author(name: string): Promise<string> {
    const k = cleanKey(name) || name;
    let id = this.authorIds.get(k);
    if (!id) {
      id = await this.freshId(authors, name);
      await this.tx.insert(authors).values({ id, name });
      this.authorIds.set(k, id);
      this.createdAuthors.add(id);
    }
    return id;
  }

  /**
   * The series by this name, exactly (`seriesNameKey`) before loosely (`key()`), created under `authorId` when new.
   * A book whose own series (`current`) fits as well as the one found stays in it (task 5.19): two may share a name or a key.
   */
  async series(name: string, authorId: string, current: string | null = null): Promise<string> {
    const k = cleanKey(name) || name;
    const had = current === null ? undefined : this.seriesKeys.get(current);
    if (current !== null && had?.name === seriesNameKey(name)) return current;
    let id = this.seriesNames.get(seriesNameKey(name));
    if (!id && current !== null && had?.key === k) return current;
    id ??= this.seriesIds.get(k);
    if (!id) {
      id = await this.freshId(bookSeries, name);
      await this.tx.insert(bookSeries).values({ id, name, authorId });
      this.seriesIds.set(k, id);
      this.seriesNames.set(seriesNameKey(name), id);
    }
    return id;
  }

  async universe(name: string): Promise<string> {
    const k = cleanKey(name) || name;
    let id = this.universeIds.get(k);
    if (!id) {
      id = await this.freshId(bookUniverses, name);
      await this.tx.insert(bookUniverses).values({ id, name });
      this.universeIds.set(k, id);
    }
    return id;
  }

  /** The subseries under this series, or null when the name already lives under another (extract's rule). */
  async subseriesUnder(name: string, seriesId: string): Promise<string | null> {
    const k = cleanKey(name) || name;
    const hit = this.subseries.get(k);
    if (hit) return hit.seriesId === seriesId ? hit.id : null;
    const id = await this.freshId(bookSubseries, name);
    await this.tx.insert(bookSubseries).values({ id, name, seriesId });
    this.subseries.set(k, { id, seriesId });
    return id;
  }
}

// ---------------------------------------------------------------------------
// the run
// ---------------------------------------------------------------------------

/** Calibre's genres as calibre.py lists them: cleaned, once whatever the case, sorted. */
function genreList(values: string[]): string[] {
  const out = new Map<string, string>();
  for (const v of values) {
    const g = normalizeLine(v);
    if (g && !out.has(g.toLowerCase())) out.set(g.toLowerCase(), g);
  }
  return [...out.keys()].sort().map((k) => out.get(k)!);
}

/** Calibre's tags as `books.subjects`: cleaned, once whatever the case, sorted; none is NULL. */
function subjectList(tags: string[] | null | undefined): string[] | null {
  const list = genreList(tags ?? []);
  return list.length ? list : null;
}

/** Calibre's comments as `books.summary`: the command's plain text, trimmed; none is NULL. */
const summaryOf = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

/** A summary as the log shows it: its length, never its text (the first run would log a library's worth). */
const summaryLog = (s: string | null) => (s ? `${s.split(/\s+/).filter(Boolean).length} words` : null);

/** A Calibre date as the Ledger stores its day: a year alone is its July 1st (data model 2.17); none is null. */
const calibreDay = (shown: string | null | undefined) => (shown ? (shown.length === 4 ? `${shown}-07-01` : shown) : null);

/** Calibre's read as the Ledger stores one: a year alone is its July 1st, `approximate` (data model 2.17). */
function calibreRead(rec: CalibreRecord): { read: boolean; finishedOn: string | null; precision: Precision } {
  const day = calibreDay(rec.dateRead);
  const precision: Precision = day ? (rec.dateRead!.length === 4 ? "approximate" : rec.precision === "approximate" ? "approximate" : "exact") : "none";
  return { read: rec.read === true || day !== null, finishedOn: day, precision };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export async function syncCalibre(userId: string, payload: SyncPayload, opts: SyncOptions = {}): Promise<SyncResult> {
  const library = new Set(payload.calibreIds);

  // Hardcover first, outside the transaction: the books this run will create.
  const lookups = new Map<number, Lookup | "unasked">();
  {
    const { ledger, decisions, sources } = await loadLedger(db);
    const plans = planRun(payload.records, library, ledger, decisions, sources);
    const deadline = opts.deadline ?? Date.now() + 60_000;
    const ask = hardcoverAsker(opts.sleep ?? wait, deadline, deadline);
    let budget = Math.max(0, opts.maxLookups ?? MAX_LOOKUPS);
    let stopped = false;
    for (const [rec, plan] of plans) {
      if (plan.kind !== "create") continue;
      if (budget === 0 || stopped) {
        lookups.set(rec.calibreId, "unasked");
        continue;
      }
      budget--;
      try {
        lookups.set(rec.calibreId, await lookUpBook(ask, normalizeLine(rec.title), plan.author, rec.isbn));
      } catch (e) {
        if (!(e instanceof Stop)) throw e;
        stopped = true;
        lookups.set(rec.calibreId, "unasked");
      }
    }
  }

  return db.transaction(async (tx) => {
    await addLock(tx);
    // A read may move this run (task 4.4c, `takeReads`): the ranking lock comes before any book's
    // row (the matched books' updates below lock them), as every rank write takes it. Only when a
    // read column isn't held and a record exists: with none, `takeReads` takes nothing in.
    const readsMayMove = !(payload.missingColumns.includes("#date_read") && payload.missingColumns.includes("#listened_date"));
    if (readsMayMove && (await tx.select({ id: calibreSyncReads.calibreId }).from(calibreSyncReads).limit(1)).length) {
      await rankingLock(tx, userId);
    }
    const { ledger, decisions, sources } = await loadLedger(tx);
    const plans = planRun(payload.records, library, ledger, decisions, sources);
    const names = new Names(tx);
    await names.load();
    const report: SyncReport = {
      in: [], out: [], waiting: [], gone: [], skipped: [],
      skippedColumns: CALIBRE_COLUMNS.filter((c) => payload.missingColumns.includes(c)), notes: [],
    };

    // Books Calibre has, created.
    const toCreate: { rec: CalibreRecord; row: BookRow; newAuthor: boolean }[] = [];
    for (const [rec, plan] of plans) {
      if (plan.kind === "skip") report.skipped.push({ reason: plan.reason, calibreId: rec.calibreId, title: normalizeLine(rec.title) });
      if (plan.kind === "wait") report.waiting.push(plan.waiting);
      if (plan.kind === "match" && plan.alsoSource) {
        report.notes.push(`${normalizeLine(rec.title)}: matched ${plan.book.title} by its title and author, not ${plan.alsoSource.title}, which a source calls by this name`);
      }
      if (plan.kind !== "create") continue;
      const title = normalizeLine(rec.title);
      const authorName = plan.author || "Unknown";
      const authorId = await names.author(authorName);
      const seriesName = rec.series ? normalizeLine(rec.series) : null;
      const seriesId = seriesName ? await names.series(seriesName, authorId) : null;
      const subseriesId = rec.subseries && seriesId ? await names.subseriesUnder(normalizeLine(rec.subseries), seriesId) : null;
      if (rec.subseries && !subseriesId) report.notes.push(`${title}: subseries ${rec.subseries} ${seriesId ? "lives under another series" : "has no series"}, not set`);
      const universeId = rec.superseries ? await names.universe(normalizeLine(rec.superseries)) : null;
      const looked = lookups.get(rec.calibreId);
      let pages: number | null = null;
      let hardcover: Partial<BookRow> = {};
      if (looked && looked !== "unasked" && looked.outcome !== "failed") {
        const f = looked.found;
        pages = f?.pages ?? rec.pages ?? null;
        if (f) hardcover = { hardcoverId: f.hardcoverId, coverUrl: f.coverUrl, year: f.year };
      } else {
        report.notes.push(`${title}: Hardcover wasn't asked, so its page count waits for the backfill`);
      }
      const type = (rec.type ?? "").trim();
      toCreate.push({ rec, newAuthor: names.isNewAuthor(authorId), row: {
        title, author: authorName, authorId, series: seriesName, seriesId, position: seriesId ? rec.seriesIndex ?? null : null,
        calibreId: rec.calibreId, bookType: type && type.toLowerCase() !== "book" ? type : undefined,
        universeId, universePosition: universeId ? rec.superseriesIndex ?? null : null,
        subseriesId, subseriesPosition: subseriesId ? rec.subseriesIndex ?? null : null,
        wordCount: rec.words ?? null, wordCountSource: rec.words != null ? "stated" : null,
        summary: summaryOf(rec.summary), subjects: subjectList(rec.tags),
        pages, ...hardcover,
      } });
    }
    const ids = await createBooks(tx, toCreate.map((c) => c.row));
    for (const [i, { rec, row, newAuthor }] of toCreate.entries()) {
      const bookId = ids[i];
      const read = calibreRead(rec);
      await tx.insert(bookStatus).values({
        userId, bookId, status: read.read ? "read" : "unlisted", finishedOn: read.finishedOn, finishedOnPrecision: read.precision,
      });
      if (read.read) {
        await tx.insert(readEvents).values({
          userId, bookId, finishedOn: read.finishedOn, finishedOnPrecision: read.precision, format: "text",
        });
      }
      const genres = genreList(rec.genres ?? []);
      if (genres.length) await tx.insert(bookGenres).values(genres.map((genre) => ({ bookId, genre })));
      report.in.push({ kind: "created", calibreId: rec.calibreId, bookId, title: row.title, changes: [
        { field: "status", from: null, to: read.read ? "read" : "unlisted" },
        ...(read.read ? [{ field: "read", from: null, to: { finishedOn: read.finishedOn, precision: read.precision } }] : []),
      ], newAuthor });
    }

    // Books the Ledger has, given Calibre's values.
    const matched = [...plans].filter((e): e is [CalibreRecord, Extract<Plan, { kind: "match" }>] => e[1].kind === "match");
    // Back before anything reads them as live books (task 5.7c): each is a matched book from here on.
    await restoreRemoved(tx, [...new Set(matched.flatMap(([, p]) => (p.restore ? [p.book.id] : [])))]);
    const current = matched.length === 0 ? [] : await tx.select().from(books).where(inArray(books.id, matched.map(([, p]) => p.book.id)));
    const byId = new Map(current.map((b) => [b.id, b]));
    const genresNow = new Map<string, string[]>();
    if (matched.length) {
      for (const g of await tx.select().from(bookGenres).where(inArray(bookGenres.bookId, matched.map(([, p]) => p.book.id)))) {
        genresNow.set(g.bookId, [...(genresNow.get(g.bookId) ?? []), g.genre]);
      }
    }
    // The matched books that have a status, read once: the rest may become Unlisted below (task 5.7b).
    const withStatus = new Set(matched.length === 0 ? [] : (await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
      .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, matched.map(([, p]) => p.book.id))))).map((r) => r.bookId));
    const authorNames = new Map((await tx.select({ id: authors.id, name: authors.name }).from(authors)).map((a) => [a.id, a.name]));
    // What Calibre called each matched book whose name you typed, at the last run (task 5.56).
    const named = current.filter((b) => b.titleByHand || b.authorByHand).map((b) => b.id);
    const calibreNames = new Map(named.length === 0 ? [] : (await tx.select().from(bookSourceNames)
      .where(and(inArray(bookSourceNames.bookId, named), eq(bookSourceNames.source, "calibre")))).map((r) => [r.bookId, r]));
    for (const [rec, plan] of matched) {
      const b = byId.get(plan.book.id)!;
      const set: Partial<typeof books.$inferInsert> = {};
      const changes: FieldChange[] = [];
      const change = <K extends keyof typeof books.$inferInsert>(field: string, column: K, from: unknown, to: (typeof books.$inferInsert)[K]) => {
        if (same(from, to)) return;
        set[column] = to;
        changes.push({ field, from: from ?? null, to: to ?? null });
      };
      const title = normalizeLine(rec.title);
      // A title or author you typed is yours (task 5.56, D-251, amending D-87): Calibre's goes to its
      // book_source_names row, and only when it changed, which clears *Keep mine*; an unchanged one writes nothing.
      if (b.titleByHand || b.authorByHand) {
        // A Calibre book with no author keeps none here (""): never a name *Use Calibre's* could take.
        const calibreName = { title, author: plan.author };
        const had = calibreNames.get(b.id);
        if (!had) {
          await tx.insert(bookSourceNames).values({ bookId: b.id, source: "calibre", ...calibreName });
        } else if (had.title !== calibreName.title || had.author !== calibreName.author) {
          await tx.update(bookSourceNames).set({ ...calibreName, hidden: false })
            .where(and(eq(bookSourceNames.bookId, b.id), eq(bookSourceNames.source, "calibre")));
        }
      }
      if (!b.titleByHand) change("title", "title", b.title, title);
      if (!b.authorByHand && plan.author && cleanKey(plan.author) !== cleanKey(plan.book.author)) {
        const authorId = await names.author(plan.author);
        if (authorId !== b.authorId) {
          set.authorId = authorId;
          changes.push({ field: "author", from: plan.book.author || null, to: authorNames.get(authorId) ?? plan.author });
        }
      }
      const authorId = set.authorId ?? b.authorId ?? (await names.author(plan.author || "Unknown"));
      let seriesId = b.seriesId;
      if (rec.series !== undefined) {
        seriesId = rec.series ? await names.series(normalizeLine(rec.series), authorId, b.seriesId) : null;
        change("series", "seriesId", b.seriesId, seriesId);
        change("series index", "seriesPosition", b.seriesPosition, seriesId ? rec.seriesIndex ?? null : null);
      }
      if (rec.subseries !== undefined || (rec.series !== undefined && seriesId !== b.seriesId)) {
        const name = rec.subseries === undefined ? null : rec.subseries;
        const subId = name && seriesId ? await names.subseriesUnder(normalizeLine(name), seriesId) : null;
        if (name && !subId) report.notes.push(`${title}: subseries ${name} ${seriesId ? "lives under another series" : "has no series"}, not set`);
        change("subseries", "subseriesId", b.subseriesId, subId);
        change("subseries index", "subseriesPosition", b.subseriesPosition, subId ? rec.subseriesIndex ?? null : null);
      }
      if (rec.superseries !== undefined) {
        const uniId = rec.superseries ? await names.universe(normalizeLine(rec.superseries)) : null;
        change("universe", "universeId", b.universeId, uniId);
        change("universe position", "universePosition", b.universePosition, uniId ? rec.superseriesIndex ?? null : null);
      }
      if (rec.words != null && (rec.words !== b.wordCount || b.wordCountSource !== "stated")) {
        set.wordCount = rec.words;
        set.wordCountSource = "stated";
        changes.push({ field: "word count", from: b.wordCount, to: rec.words });
      }
      if (rec.summary !== undefined) {
        const want = summaryOf(rec.summary);
        if (want !== b.summary) {
          set.summary = want;
          changes.push({ field: "summary", from: summaryLog(b.summary), to: summaryLog(want) });
        }
      }
      if (rec.tags !== undefined) change("subjects", "subjects", b.subjects, subjectList(rec.tags));
      if (plan.takeId) change("calibre id", "calibreId", b.calibreId, rec.calibreId);
      // No other book holds an id this book takes: planRun matched a live one by it first, and
      // skipped a record whose id a removed book holds.
      if (Object.keys(set).length) await tx.update(books).set(set).where(eq(books.id, b.id));
      if (rec.genres !== undefined) {
        const want = genreList(rec.genres ?? []);
        const have = genreList(genresNow.get(b.id) ?? []);
        if (!same(want, have)) {
          await tx.delete(bookGenres).where(eq(bookGenres.bookId, b.id));
          if (want.length) await tx.insert(bookGenres).values(want.map((genre) => ({ bookId: b.id, genre })));
          changes.push({ field: "genres", from: have, to: want });
        }
      }
      // A book with no status (one you wait for on Coming out) that Calibre has is one you have: it
      // becomes Unlisted, as a created book does (task 5.7b, D-185). A status, any, is the Ledger's
      // and stays, as does a status the app writes meanwhile (the conflict: status writes don't take
      // addLock). A read Calibre marks is left as today's rule for a matched book leaves it (D-133).
      if (!withStatus.has(b.id) && !calibreRead(rec).read) {
        const unlisted = await tx.insert(bookStatus).values({ userId, bookId: b.id, status: "unlisted" })
          .onConflictDoNothing().returning({ bookId: bookStatus.bookId });
        if (unlisted.length) changes.push({ field: "status", from: null, to: "unlisted" });
      }
      // A restored book is listed whatever else changed (task 5.7c).
      if (changes.length || plan.restore) report.in.push({ kind: "updated", calibreId: rec.calibreId, bookId: b.id, title, changes });
    }

    // Books gone from Calibre stay books, listed.
    for (const b of await tx.select({ id: books.id, title: books.title, calibreId: books.calibreId }).from(books)
      .where(and(isNull(books.deletedAt), sql`${books.calibreId} IS NOT NULL`))) {
      if (!library.has(b.calibreId!)) report.gone.push({ bookId: b.id, title: b.title, calibreId: b.calibreId! });
    }

    // A read's date changed on either side: the side that changed wins (task 4.4c, D-184).
    const refused = await takeReads(tx, userId, matched, report);

    // What the Ledger holds, and what differs from Calibre's.
    const holdings = await holdingsFor(tx, userId, payload.calibreIds);
    const byCalibre = new Map(holdings.map((h) => [h.calibreId, h]));
    const titles = new Map((await tx.select({ id: books.id, title: books.title }).from(books)
      .where(inArray(books.id, holdings.length ? holdings.map((h) => h.bookId) : [""]))).map((b) => [b.id, b.title]));
    for (const rec of payload.records) {
      const h = byCalibre.get(rec.calibreId);
      const plan = plans.get(rec);
      if (!h || !plan || plan.kind === "skip" || plan.kind === "wait") continue;
      const title = titles.get(h.bookId) ?? normalizeLine(rec.title);
      const out = (column: CalibreColumn, from: unknown, to: unknown) => {
        if (report.skippedColumns.includes(column) || same(from, to)) return;
        report.out.push({ calibreId: rec.calibreId, bookId: h.bookId, title, column, from: from ?? null, to: to ?? null });
      };
      // A read of Calibre's the Ledger couldn't take stays in Calibre: "not read" written over it would lose its date.
      if (!refused.has(rec.calibreId)) out("#read", rec.read ?? false, h.read);
      // A date Calibre shows as a year alone is in step with any Ledger finish in that year: the
      // command writes the Ledger's day, and the next run reads it back as the year (task 4.4b).
      // `#listened_date` (task 4.4c) is compared the same way, against the latest listen.
      const dateOut = (column: CalibreColumn, shown: string | null | undefined, ledger: string | null) => {
        const calibre = calibreDay(shown);
        const yearOnly = shown?.length === 4 && ledger?.startsWith(shown);
        out(column, calibre, yearOnly ? calibre : ledger);
      };
      if (!refused.has(rec.calibreId)) dateOut("#date_read", rec.dateRead, h.finishedOn);
      dateOut("#listened_date", rec.dateListened, h.listenedOn);
      out("#ledger_status", rec.ledgerStatus ?? null, h.status);
      out("#owned", [...(rec.owned ?? [])].sort(), h.owned);
    }

    // What this run leaves on both sides, for the next run to compare with (task 4.4c): every
    // book the run matched or created, held columns included, so the cutover finds a record.
    const recorded = payload.records.flatMap((rec) => {
      const h = byCalibre.get(rec.calibreId);
      const plan = plans.get(rec);
      return h && plan && (plan.kind === "match" || plan.kind === "create") ? [{
        calibreId: rec.calibreId, calibreDateRead: rec.dateRead || null, calibreListened: rec.dateListened || null,
        ledgerRead: h.read, ledgerDateRead: h.finishedOn, ledgerListened: h.listenedOn,
      }] : [];
    });
    for (let i = 0; i < recorded.length; i += RECORD_CHUNK) {
      await tx.insert(calibreSyncReads).values(recorded.slice(i, i + RECORD_CHUNK)).onConflictDoUpdate({
        target: calibreSyncReads.calibreId,
        set: {
          calibreDateRead: sql`excluded.calibre_date_read`, calibreListened: sql`excluded.calibre_listened`,
          ledgerRead: sql`excluded.ledger_read`, ledgerDateRead: sql`excluded.ledger_date_read`,
          ledgerListened: sql`excluded.ledger_listened`,
        },
      });
    }

    const [row] = await tx.insert(calibreSyncs).values({ report }).returning({ id: calibreSyncs.id, ranAt: calibreSyncs.ranAt });
    return { id: row.id, ranAt: row.ranAt.toISOString(), holdings, report };
  });
}

/** Rows one insert of the record carries: six values each, well under Postgres's 65,535 parameters. */
const RECORD_CHUNK = 5_000;

/** Calibre's date as the command reads it: a day, a year alone, or none. */
type Shown = string | null | undefined;

/**
 * Two dates are one (task 4.4b's rule): equal, or one a year alone and the other a day in it, since
 * Calibre shows a date written as a day as its year when its column's format is a year.
 */
function inStep(a: Shown, b: Shown): boolean {
  const x = a || null;
  const y = b || null;
  if (x === y) return true;
  if (!x || !y) return false;
  return (x.length === 4 && y.startsWith(x)) || (y.length === 4 && x.startsWith(y));
}

/** Calibre's date as a finish the Ledger stores: a year alone is its July 1st, `approximate` (data model 2.17). */
function calibreFinish(shown: string, precision: Precision | null | undefined): Finish {
  return { on: calibreDay(shown), precision: shown.length === 4 || precision === "approximate" ? "approximate" : "exact" };
}

const asChange = (f: { on: string | null; precision: Precision }) => ({ finishedOn: f.on, precision: f.precision });

/**
 * Calibre's read dates in (task 4.4c, D-184; owner at TASK-158's plan gate). For each matched book
 * with a record of the last run (`calibre_sync_reads`), and each date column the command doesn't
 * hold or lack (`missingColumns`: before the books cutover it holds the read columns, D-87):
 *
 * - Calibre's value changed since (neither what Calibre showed then, nor what the Ledger held, which
 *   the command then wrote: a write that failed is not a change) and the Ledger's didn't: Calibre's
 *   re-dates the latest read (`#date_read`) or the latest listen (`#listened_date`), through the
 *   re-date the app makes (`redateReadIn`, 1.17b; a ranked read moved out of its year leaves it,
 *   D-169), listed under *in*. Both changed: a note, and the Ledger's goes out. Cleared in Calibre:
 *   a note, the book stays read, and the Ledger's goes back. Both columns re-dating one read to
 *   different days: a note, the Ledger's kept.
 * - A book with no read in the Ledger, and none at the last run, that Calibre marks read: Calibre's
 *   read is its first (`saveBookStatusIn`, status Read), as a created book's is. One finished before the
 *   start the Ledger holds is a note, and both sides stay as they are until you fix one: its Calibre id is
 *   in the set answered, and the caller writes no read back over it.
 * - A book with no listen in the Ledger, and none at the last run, that Calibre dates a listen: the
 *   read finishing that day becomes the listen (extract loads Calibre's reads as `text`), else a
 *   listen is logged beside the book's reads (`logPastReadIn`, unranked). A book not read: a note.
 *
 * A book with no record (the first run after this change, AC-4) takes nothing in. Comparisons use
 * 4.4b's rule (`inStep`); a Calibre year alone comes in as its July 1st, `approximate`, as extract
 * reads one, so no stored date is written or read differently. Locks: the sync's add lock, the
 * ranking lock (taken by `syncCalibre` before any book's row), every book this touches in id order,
 * then the listen lock (a first read's status write): no book is asked for after it. The record keeps
 * a day, not its precision: a precision alone changed in the Ledger is not a change (accepted).
 */
async function takeReads(
  tx: Tx, userId: string, matched: [CalibreRecord, Extract<Plan, { kind: "match" }>][], report: SyncReport,
): Promise<Set<number>> {
  const refused = new Set<number>();
  const on = (c: CalibreColumn) => !report.skippedColumns.includes(c);
  const dates = on("#date_read");
  const listens = on("#listened_date");
  const firstReads = dates && on("#read");
  if (matched.length === 0 || !(dates || listens)) return refused;
  const ids = matched.map(([rec]) => rec.calibreId);
  const prior = new Map((await tx.select().from(calibreSyncReads).where(inArray(calibreSyncReads.calibreId, ids)))
    .map((r) => [r.calibreId, r]));
  // A record exists, so `syncCalibre` took the ranking lock before any book's row.
  if (prior.size === 0) return refused;
  const pre = new Map((await holdingsFor(tx, userId, ids)).map((h) => [h.calibreId, h]));
  // Every book this may write, locked before the first write, in id order: a first read's status
  // write takes the listen lock, and nothing may ask for a book's row after it (book, then listen,
  // as every status write takes them).
  const touched = [...pre.values()].filter((h) => prior.has(h.calibreId)).map((h) => h.bookId);
  if (touched.length) {
    await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, touched), isNull(books.deletedAt))).orderBy(books.id).for("no key update");
  }

  for (const [rec] of matched) {
    const h = pre.get(rec.calibreId);
    const was = prior.get(rec.calibreId);
    if (!h || !was) continue;
    const title = normalizeLine(rec.title);
    const note = (s: string) => report.notes.push(`${title}: ${s}`);
    const changes: FieldChange[] = [];
    const redates: { column: CalibreColumn; field: string; readId: number | null; from: Finish; to: Finish }[] = [];
    let read = h.read;

    if (dates) {
      const now = rec.dateRead || null;
      if (h.read) {
        const calibreChanged = !inStep(now, was.calibreDateRead) && !inStep(now, was.ledgerDateRead);
        const ledgerChanged = h.finishedOn !== was.ledgerDateRead;
        if (calibreChanged && !inStep(now, h.finishedOn)) {
          if (!now) note(`Date read cleared in Calibre; the Ledger's ${h.finishedOn} written back`);
          else if (ledgerChanged) note(`Date read changed on both sides (Calibre ${now}, the Ledger ${h.finishedOn ?? "none"}); the Ledger's written`);
          else redates.push({
            column: "#date_read", field: "date read", readId: await latestReadId(tx, userId, h.bookId, false),
            from: { on: h.finishedOn, precision: h.precision }, to: calibreFinish(now, rec.precision),
          });
        }
      } else if (firstReads && !was.ledgerRead && calibreRead(rec).read) {
        const finish = calibreRead(rec);
        let saved = null;
        try {
          saved = await saveBookStatusIn(tx, userId, {
            bookId: h.bookId, status: "read", finish: { on: finish.finishedOn, precision: finish.precision },
          });
        } catch (e) {
          // Refused before anything was written. Thrown on, it would stop the sync for every book, every night.
          if (!(e instanceof StartAfterFinish)) throw e;
          refused.add(rec.calibreId);
          note(`Calibre's Date read ${now ?? finish.finishedOn} is before the day you started it here; neither side changed`);
        }
        if (saved) {
          read = true;
          changes.push({ field: "status", from: h.status, to: "read" }, { field: "read", from: null, to: asChange({ on: finish.finishedOn, precision: finish.precision }) });
        }
      }
    }

    let newListen: string | null = null;
    if (listens) {
      const now = rec.dateListened || null;
      const listenId = await latestReadId(tx, userId, h.bookId, true);
      if (listenId !== null) {
        const calibreChanged = !inStep(now, was.calibreListened) && !inStep(now, was.ledgerListened);
        const ledgerChanged = h.listenedOn !== was.ledgerListened;
        if (calibreChanged && !inStep(now, h.listenedOn)) {
          if (!now) note(`Date listened cleared in Calibre; the Ledger's ${h.listenedOn} written back`);
          else if (ledgerChanged) note(`Date listened changed on both sides (Calibre ${now}, the Ledger ${h.listenedOn ?? "none"}); the Ledger's written`);
          else redates.push({
            column: "#listened_date", field: "date listened", readId: listenId,
            from: { on: h.listenedOn, precision: h.listenedPrecision }, to: calibreFinish(now, rec.listenedPrecision),
          });
        }
      } else if (now && !was.ledgerListened) {
        newListen = now;
      }
    }

    // One read re-dated by both columns to different days: neither comes in.
    const [a, b] = redates;
    if (a && b && a.readId !== null && a.readId === b.readId && a.to.on !== b.to.on) {
      note(`Date read and Date listened would re-date one read to different days (${a.to.on}, ${b.to.on}); the Ledger's written`);
    } else {
      const done = new Set<number>();
      for (const r of redates) {
        if (r.readId !== null && !done.has(r.readId)) {
          try {
            if (!(await redateReadIn(tx, userId, { bookId: h.bookId, readId: r.readId, finish: r.to }))) continue;
          } catch (e) {
            if (!(e instanceof StartAfterFinish)) throw e;
            note(`Calibre's ${columnWords(r.column)} ${r.to.on} is before the read's start; the Ledger's written`);
            continue;
          }
          done.add(r.readId);
        } else if (r.readId === null) {
          // A read the status holds with no log row (the workbook's): the status write logs it with Calibre's day.
          if (!(await saveBookStatusIn(tx, userId, { bookId: h.bookId, status: "read", finish: r.to }))) continue;
        }
        changes.push({ field: r.field, from: asChange(r.from), to: asChange(r.to) });
      }
    }

    if (newListen) {
      const finish = calibreFinish(newListen, rec.listenedPrecision);
      const sameDay = read ? await readOn(tx, userId, h.bookId, finish.on!) : null;
      let took = false;
      if (sameDay !== null) {
        took = await makeListenIn(tx, userId, h.bookId, sameDay);
      } else if (read) {
        try {
          took = (await logPastReadIn(tx, userId, { bookId: h.bookId, finish, format: "audio" })) !== null;
        } catch (e) {
          if (!(e instanceof NotRead)) throw e;
        }
      }
      if (took) changes.push({ field: "listen", from: null, to: asChange(finish) });
      else note(`Calibre's Date listened ${newListen} has no read in the Ledger to go with; the Ledger's written`);
    }

    if (changes.length) {
      const entry = report.in.find((c) => c.kind === "updated" && c.calibreId === rec.calibreId);
      if (entry) entry.changes.push(...changes);
      else report.in.push({ kind: "updated", calibreId: rec.calibreId, bookId: h.bookId, title, changes });
    }
  }
  return refused;
}

/** A column as the notes say it (`src/lib/calibre-log.ts` shows the same words). */
const columnWords = (c: CalibreColumn) => (c === "#date_read" ? "Date read" : "Date listened");

/** The book's latest read, or latest listen (`audio`), by the order every reader of the latest read uses (task 1.17c). */
async function latestReadId(tx: Tx, userId: string, bookId: string, listen: boolean): Promise<number | null> {
  const [row] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId), listen ? eq(readEvents.format, "audio") : undefined))
    .orderBy(sql`${readEvents.finishedOn} DESC NULLS LAST`, desc(readEvents.id)).limit(1);
  return row?.id ?? null;
}

/** The latest-logged of the book's reads finishing on this day, or null. */
async function readOn(tx: Tx, userId: string, bookId: string, day: string): Promise<number | null> {
  const [row] = await tx.select({ id: readEvents.id }).from(readEvents)
    .where(and(eq(readEvents.userId, userId), eq(readEvents.bookId, bookId), sql`${readEvents.finishedOn} = ${day}::date`))
    .orderBy(desc(readEvents.id)).limit(1);
  return row?.id ?? null;
}

/** What the Ledger holds for each live book with one of these Calibre ids. */
async function holdingsFor(tx: Tx, userId: string, calibreIds: number[]): Promise<Holding[]> {
  if (calibreIds.length === 0) return [];
  const rows = await tx.execute<{
    book_id: string; calibre_id: number; status: string | null;
    lr_on: string | null; lr_p: string | null; has_lr: boolean; bs_on: string | null; bs_p: string | null; owned: string[];
    ll_on: string | null; ll_p: string | null;
  }>(sql`
    SELECT b.id AS book_id, b.calibre_id, bs.status,
           lr.finished_on::text AS lr_on, lr.finished_on_precision AS lr_p, lr.id IS NOT NULL AS has_lr,
           ll.finished_on::text AS ll_on, ll.finished_on_precision AS ll_p,
           bs.finished_on::text AS bs_on, bs.finished_on_precision AS bs_p,
           -- A format once, however many copies of it you own, and never a wanted one (task 5.53, D-249).
           coalesce((SELECT array_agg(DISTINCT c.format ORDER BY c.format) FROM book_copies c
                     WHERE c.book_id = b.id AND c.state = 'own'), '{}') AS owned
    FROM books b
    LEFT JOIN book_status bs ON bs.book_id = b.id AND bs.user_id = ${userId}
    -- The latest read: the latest finish, an undated one last (task 1.17c, as latestRead in book-read-writes.ts).
    LEFT JOIN LATERAL (
      SELECT r.id, r.finished_on, r.finished_on_precision FROM read_events r
      WHERE r.book_id = b.id AND r.user_id = ${userId}
      ORDER BY r.finished_on DESC NULLS LAST, r.id DESC LIMIT 1
    ) lr ON true
    -- The latest listen, in the same order (task 4.4c): an undated one only when no listen has a date.
    LEFT JOIN LATERAL (
      SELECT r.finished_on, r.finished_on_precision FROM read_events r
      WHERE r.book_id = b.id AND r.user_id = ${userId} AND r.format = 'audio'
      ORDER BY r.finished_on DESC NULLS LAST, r.id DESC LIMIT 1
    ) ll ON true
    WHERE b.deleted_at IS NULL
      AND b.calibre_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(calibreIds)}::jsonb)::int)
    ORDER BY b.calibre_id`);
  return [...rows].map((r) => {
    const read = r.has_lr || r.status === "read";
    const finishedOn = r.has_lr ? r.lr_on : read ? r.bs_on : null;
    const precision = (r.has_lr ? r.lr_p : read ? r.bs_p : "none") as Precision;
    return {
      calibreId: r.calibre_id, bookId: r.book_id, read, finishedOn, precision: finishedOn ? precision : "none",
      listenedOn: r.ll_on, listenedPrecision: (r.ll_on ? r.ll_p : "none") as Precision,
      status: r.status, owned: r.owned,
    };
  });
}
