import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey,
  real, serial, smallint, text, timestamp, unique, uniqueIndex,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ *
 * Identity
 *
 * Single user today, but every progress table carries user_id so that
 * adding a second reader is a row insert rather than a migration.
 * ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ------------------------------------------------------------------ *
 * Comics catalog
 * ------------------------------------------------------------------ */

export const tracks = pgTable("tracks", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  publisher: text("publisher").notNull().default("Marvel"),
});

// A block is a numbered stretch of a track: "avengers block 2". Numbers are
// scoped per track, so block 2 of avengers and block 2 of x-men are different
// blocks. The id is the deterministic slug "<track>-b<number>", which keeps a
// re-run of etl/extract.py byte-identical instead of churning surrogate keys.
export const blocks = pgTable("blocks", {
  id: text("id").primaryKey(),              // "avengers-b2"
  trackId: text("track_id").notNull()
    .references(() => tracks.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),      // order within the track
  name: text("name"),                       // null today; named later
}, (t) => ({ uq: unique().on(t.trackId, t.number) }));

// The series-and-issues text ("Fantastic Four (1961) #570-588; FF #1-23") and
// the start/end years are not columns. They are summaries of the run's issues,
// so they live in the run_span view (etl/views.sql) and change the moment an
// issue is added, removed or dated.
export const runs = pgTable("runs", {
  id: text("id").primaryKey(),              // your existing slug: "hickman-ff"
  title: text("title").notNull(),
  // No writer or artists columns: a run's credit line is derived from its
  // issues' credits by the run_credit_line view (etl/views.sql).
  tier: integer("tier"),                    // 1-5, your priority ranking
  blockId: text("block_id").references(() => blocks.id),
  sequence: integer("sequence"),            // position within the block
  spine: boolean("spine").notNull().default(false),
  rating: integer("rating"),                // filled in after reading
  why: text("why"),                         // 2-4 sentences: importance, premise, creators, legacy
  // hand   = written or edited by Justin; nothing automated may overwrite it
  // claude = a Claude draft accepted as-is; may be re-proposed, never silently replaced
  whySource: text("why_source").notNull().default("hand"),
  notes: text("notes"),
  placeholder: boolean("placeholder").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }), // soft delete; every read filters it (task 0.4)
}, (t) => ({
  liveBlockSeq: index("runs_live_block_seq_idx").on(t.blockId, t.sequence)
    .where(sql`${t.deletedAt} IS NULL`),
  whySource: check("runs_why_source_check", sql`${t.whySource} IN ('hand', 'claude')`),
  tier: check("runs_tier_check", sql`${t.tier} IS NULL OR ${t.tier} BETWEEN 1 AND 5`),
}));

export const runTracks = pgTable("run_tracks", {
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull().references(() => tracks.id, { onDelete: "cascade" }),
}, (t) => ({ pk: primaryKey({ columns: [t.runId, t.trackId] }) }));

// One row per comic. The same issue in four runs is one row here and four in
// run_issues; credits attach once, but read state belongs to each placement
// (data model 2.14). The id is a slug of the label ("fantastic-four-1961-570"),
// not a run position, so inserting an issue into a reading order renumbers nothing.
export const issues = pgTable("issues", {
  id: text("id").primaryKey(),              // "fantastic-four-1961-570"
  label: text("label").notNull().unique(),  // "Fantastic Four (1961) #570"
  // Publication facts. Each value travels with its provenance: metron or hand.
  coverDate: date("cover_date", { mode: "string" }),
  coverDateSource: text("cover_date_source"), // metron | hand; null when undated
  storyTitle: text("story_title"),          // Metron story names joined with "; "
  storyTitleSource: text("story_title_source"), // metron | hand; null when untitled
  // Task 3.5 (TASK-078): Metron's story arcs, names joined with "; ", and the
  // on-sale date (its issue list's store_date; cover_date is the date printed
  // on the cover). Through issue_details.csv and cover_dates.csv like the rest.
  storyArc: text("story_arc"),
  storyArcSource: text("story_arc_source"),     // metron | hand; null when in no arc
  storeDate: date("store_date", { mode: "string" }),
  storeDateSource: text("store_date_source"),   // metron | hand; null when undated
  coverUrl: text("cover_url"),              // Metron image URL; never hand-entered
  // Not unique: before label review, two spellings of one comic can both match.
  metronId: integer("metron_id"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  live: index("issues_live_label_idx").on(t.label).where(sql`${t.deletedAt} IS NULL`),
  // A value and its provenance travel together: no unsourced value, no source
  // without a value. Written with IS NULL on both sides because a CHECK passes
  // on NULL: a bare `source IN (...)` would let a value through with no source.
  coverDateSource: check("issues_cover_date_source_check", sql`
    (${t.coverDate} IS NULL) = (${t.coverDateSource} IS NULL)
    AND (${t.coverDateSource} IS NULL OR ${t.coverDateSource} IN ('metron', 'hand'))`),
  storyTitleSource: check("issues_story_title_source_check", sql`
    (${t.storyTitle} IS NULL) = (${t.storyTitleSource} IS NULL)
    AND (${t.storyTitleSource} IS NULL OR ${t.storyTitleSource} IN ('metron', 'hand'))`),
  storyArcSource: check("issues_story_arc_source_check", sql`
    (${t.storyArc} IS NULL) = (${t.storyArcSource} IS NULL)
    AND (${t.storyArcSource} IS NULL OR ${t.storyArcSource} IN ('metron', 'hand'))`),
  storeDateSource: check("issues_store_date_source_check", sql`
    (${t.storeDate} IS NULL) = (${t.storeDateSource} IS NULL)
    AND (${t.storeDateSource} IS NULL OR ${t.storeDateSource} IN ('metron', 'hand'))`),
}));

// A named stretch of one run's reading order: "Days of Future Past". An era is
// to a run what a block is to a track (data model 2.10), but named rather than
// numbered, because the name is the fact. Typed by hand; nothing extracts them.
export const eras = pgTable("eras", {
  id: serial("id").primaryKey(),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),    // order within the run
  name: text("name").notNull(),
}, (t) => ({
  uqOrdinal: unique("eras_run_id_ordinal_unique").on(t.runId, t.ordinal),
  // Target of run_issues' (era_id, run_id) foreign key, which is what keeps a
  // placement from sitting in another run's era.
  uqIdRun: unique("eras_id_run_id_unique").on(t.id, t.runId),
}));

// Where an issue sits in a run's reading order. Type and notes belong to the
// placement: an issue can be core in one run and optional in another (213 are).
// One placement per (run, issue) — D-R2-1, D-19. The sheet's 13 repeated pairs
// were a block entered twice, not rereads; extract drops them.
// The id is the placement, and what issue_progress points at (task 0.8a). It is
// a surrogate because inserting an issue renumbers every later sequence; extract
// assigns it in sheet order (D-16).
export const runIssues = pgTable("run_issues", {
  id: serial("id").primaryKey(),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),  // 1-based reading position within the run
  issueId: text("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  type: text("type").notNull().default("core"), // core | recommended | optional
  notes: text("notes"),
  // Era membership is on the placement, not the issue: the same comic can sit in
  // a different era of another run. Deleting an era clears this and nothing else.
  eraId: integer("era_id"),
  // Removing an issue from a run sets this rather than deleting the row, which
  // would cascade to its reading history (R3-06).
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  // DEFERRABLE INITIALLY DEFERRED in migration 0007, which drizzle cannot say:
  // renumbering later sequences on insert collides mid-statement otherwise (R0-15).
  sequenceInRun: unique("run_issues_run_id_sequence_unique").on(t.runId, t.sequence),
  onePlacementPerRun: unique("run_issues_run_id_issue_id_unique").on(t.runId, t.issueId),
  byIssue: index("run_issues_issue_id_idx").on(t.issueId),
  liveRunSeq: index("run_issues_live_run_seq_idx").on(t.runId, t.sequence)
    .where(sql`${t.deletedAt} IS NULL`),
  // drizzle-kit writes plain SET NULL, which would null run_id too; migration
  // 0005 is hand-edited to SET NULL ("era_id").
  era: foreignKey({
    name: "run_issues_era_id_run_id_eras_fk",
    columns: [t.eraId, t.runId],
    foreignColumns: [eras.id, eras.runId],
  }).onDelete("set null"),
}));

// People credited on issues. The id is a slug of the name, so a hand-entered
// "Jonathan Hickman" and Metron's Jonathan Hickman are the same row.
export const creators = pgTable("creators", {
  id: text("id").primaryKey(),              // "jonathan-hickman"
  name: text("name").notNull(),
  metronId: integer("metron_id").unique(),
});

// Who did what on an issue. Metron's many role names collapse to six; editors
// and everything else are not stored.
export const issueCredits = pgTable("issue_credits", {
  issueId: text("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  role: text("role").notNull(),             // writer | artist | inker | colorist | letterer | cover
  source: text("source").notNull(),         // metron | hand
}, (t) => ({
  pk: primaryKey({ columns: [t.issueId, t.creatorId, t.role] }),
  byCreator: index("issue_credits_creator_id_idx").on(t.creatorId),
  role: check("issue_credits_role_check",
    sql`${t.role} IN ('writer', 'artist', 'inker', 'colorist', 'letterer', 'cover')`),
  source: check("issue_credits_source_check", sql`${t.source} IN ('metron', 'hand')`),
}));

export const prereqs = pgTable("prereqs", {
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  prereqRunId: text("prereq_run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  type: text("type").notNull(),             // hard | soft
}, (t) => ({
  pk: primaryKey({ columns: [t.runId, t.prereqRunId] }),
  // A stray 'Hard' would otherwise read as soft everywhere readiness is computed.
  type: check("prereqs_type_check", sql`${t.type} IN ('hard', 'soft')`),
}));

export const events = pgTable("events", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  year: integer("year"),
  verdict: text("verdict"),                 // read-it | tie-ins-only | summary-is-fine
  homeRunId: text("home_run_id").references(() => runs.id),
  note: text("note"),
}, (t) => ({
  verdict: check("events_verdict_check",
    sql`${t.verdict} IS NULL OR ${t.verdict} IN ('read-it', 'tie-ins-only', 'summary-is-fine')`),
}));

export const eventRuns = pgTable("event_runs", {
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
}, (t) => ({ pk: primaryKey({ columns: [t.eventId, t.runId] }) }));

/** Trades and omnibuses — what you physically own, separate from what you've read. */
export const editions = pgTable("editions", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  bookType: text("book_type"),              // Trade Paperback | Omnibus | Epic Collection
  author: text("author"),
  character: text("character"),
  year: integer("year"),
  issuesText: text("issues_text"),
  notes: text("notes"),
});

/** etl/data/volume_map.csv, editable in the app: which volume year a bare series label means. */
export const volumeRules = pgTable("volume_rules", {
  id: serial("id").primaryKey(),
  series: text("series").notNull(),
  runId: text("run_id").references(() => runs.id, { onDelete: "cascade" }), // null = any run
  issueFrom: integer("issue_from"),         // null = any issue
  issueTo: integer("issue_to"),
  year: integer("year").notNull(),
});

/* ------------------------------------------------------------------ *
 * Books catalog
 * ------------------------------------------------------------------ */

export const authors = pgTable("authors", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
});

export const bookSeries = pgTable("book_series", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  authorId: text("author_id").references(() => authors.id),
  // The workbook's stated total (extract only): the fallback where Hardcover has nothing (D-224).
  totalBooks: integer("total_books"),
  // Hardcover's count of the series' main books (whole-number positions,
  // announced ones included) and whether it calls the series complete (task
  // 5.43, D-224): facts from a source, refreshed by the backfill and seeded by
  // extract. NULL both: Hardcover doesn't know the series; a series it knows
  // is complete only when it says so (false otherwise).
  hardcoverMainBooks: integer("hardcover_main_books"),
  hardcoverComplete: boolean("hardcover_complete"),
});

// A universe spans series and sometimes authors: Cosmere, the Riordanverse
// (task 1.15, D-42). It is a fact about the work, like a film franchise, so it
// is catalog; shelves stay the owner's opinion.
export const bookUniverses = pgTable("book_universes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
});

// A grouping inside one series, from Calibre's #subseries (task 1.18b, D-90):
// Discworld's City Watch, Mistborn's eras.
export const bookSubseries = pgTable("book_subseries", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  seriesId: text("series_id").notNull().references(() => bookSeries.id),
});

export const books = pgTable("books", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authorId: text("author_id").references(() => authors.id),
  seriesId: text("series_id").references(() => bookSeries.id),
  seriesPosition: real("series_position"),
  bookType: text("book_type").notNull().default("Novel"),
  wordCount: integer("word_count"),
  // stated    = a count someone published or typed
  // estimated = pages x words_per_page (architecture § Metadata sources). Null exactly when the count is.
  wordCountSource: text("word_count_source"),
  publishedYear: integer("published_year"),
  pageCount: integer("page_count"),
  coverUrl: text("cover_url"),
  // Task 3.5 (TASK-078): Calibre's comments as plain text (paragraphs split by a
  // blank line) and its tags, cleaned, once whatever the case, sorted. Written
  // only by the Calibre sync (src/db/calibre-sync.ts), Calibre winning (D-87), so
  // no source column; NULL when Calibre has none.
  summary: text("summary"),
  subjects: text("subjects").array(),
  // Not unique, like issues.metron_id: two records of one book can both match
  // until someone merges them.
  hardcoverId: integer("hardcover_id"),
  // Calibre's #superseries is the universe, and its index the reading order
  // across series (task 1.18b, D-90).
  universeId: text("universe_id").references(() => bookUniverses.id),
  universePosition: real("universe_position"),
  subseriesId: text("subseries_id").references(() => bookSubseries.id),
  subseriesPosition: real("subseries_position"),
  // Calibre's books.id: a book renamed in Calibre stays this book (D-90). On
  // the book, not per user (D-91). NULL for a book Calibre doesn't have.
  calibreId: integer("calibre_id"),
  // When the book was added in the app (task 2.10b, D-104): *Recently added* reads it. No
  // default, on purpose: load.ps1 / load.sh name their columns in \copy books(...), so every
  // loaded row stays NULL and only createBooks (src/db/book-add-writes.ts) stamps one. A fact about the
  // book in a single-user Ledger, not a per-user one (D-91).
  addedAt: timestamp("added_at", { withTimezone: true }),
  // Task 5.56 (TASK-288, D-251, amending D-87): the title, and the author, are ones you typed, so
  // no sync replaces them. What each source calls the book is in book_source_names; whether a
  // name differs from it is derived (`bookNameDifferences`, src/db/collection-queries.ts). A fact about the
  // book in a single-user Ledger (D-91).
  titleByHand: boolean("title_by_hand").notNull().default(false),
  authorByHand: boolean("author_by_hand").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  liveSeries: index("books_live_series_idx").on(t.seriesId, t.seriesPosition)
    .where(sql`${t.deletedAt} IS NULL`),
  // Unique where set: NULLs are distinct, so every book not in Calibre fits.
  calibreId: unique("books_calibre_id_key").on(t.calibreId),
  wordCountSource: check("books_word_count_source_check", sql`
    (${t.wordCount} IS NULL) = (${t.wordCountSource} IS NULL)
    AND (${t.wordCountSource} IS NULL OR ${t.wordCountSource} IN ('stated', 'estimated'))`),
}));

// A book's genres, from Calibre's multi-valued #genre (task 1.18c, D-90): each
// the full dotted path Calibre writes (`Young Adult.Fantasy.Romantasy`). On the
// book, not per user (D-91). A book's only genres since 4.5 dropped the
// workbook's one (TASK-089, D-98): a book Calibre gives none has none.
export const bookGenres = pgTable("book_genres", {
  bookId: text("book_id").notNull().references(() => books.id),
  genre: text("genre").notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.bookId, t.genre] }),
}));

// What Hardcover and Calibre call a book whose title or author you typed (task 5.56, TASK-288,
// D-251): kept only for such a book (owner, at TASK-288's plan gate). `hardcover` is written by
// the add that typed the name; `calibre` by the sync, and by a name typed on a book Calibre has,
// from the name it had. The sync also matches a Calibre book on these names, so your title never
// makes a second book. `hidden` is *Keep mine* (TASK-290): a source's changed name clears it.
// No user_id (D-91).
export const bookSourceNames = pgTable("book_source_names", {
  bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  hidden: boolean("hidden").notNull().default(false),
}, (t) => ({
  pk: primaryKey({ columns: [t.bookId, t.source] }),
  source: check("book_source_names_source_check", sql`${t.source} IN ('hardcover', 'calibre')`),
}));

export const releases = pgTable("releases", {
  bookId: text("book_id").primaryKey().references(() => books.id, { onDelete: "cascade" }),
  releaseDate: text("release_date"),        // ISO date; null means announced but undated
  /** Where the date came from (task 5.57, D-252); NULL with no date. A date with no source counts as typed. */
  source: text("source"),
  /** The date before Hardcover last moved it, and the Eastern day it moved; both NULL until one does (TASK-293). */
  wasDate: text("was_date"),
  movedOn: date("moved_on"),
}, (t) => ({
  source: check("releases_source_check",
    sql`${t.source} IS NULL OR (${t.source} IN ('hardcover', 'hand') AND ${t.releaseDate} IS NOT NULL)`),
  moved: check("releases_moved_check", sql`(${t.wasDate} IS NULL) = (${t.movedOn} IS NULL)`),
}));

/** BookTube and similar year-end lists, kept as source material. */
export const externalLists = pgTable("external_lists", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  year: integer("year"),
  rank: integer("rank"),                    // null for honorable mentions
  rawTitle: text("raw_title").notNull(),
  bookId: text("book_id").references(() => books.id),
});

/* ------------------------------------------------------------------ *
 * Progress — the only tables that are per-user
 * ------------------------------------------------------------------ */

// Read state belongs to the placement, not the issue (data model 2.14): reading
// an issue in one run leaves it unread in every other run that places it, and
// nothing propagates a mark. "Read before, in which runs" is the issue_read_runs view.
export const issueProgress = pgTable("issue_progress", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  placementId: integer("placement_id").notNull().references(() => runIssues.id, { onDelete: "cascade" }),
  // Nullable, because a read with no date is a real state (D-R3-1): the 76
  // workbook reads have none, and the range sheet's "No date" mode writes none.
  // Precision travels with the value: 'none' exactly when completed_at is NULL.
  completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow(),
  completedAtPrecision: text("completed_at_precision").notNull().default("exact"), // exact | approximate | none
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.placementId] }),
  precision: check("issue_progress_completed_at_precision_check", sql`
    ${t.completedAtPrecision} IN ('exact', 'approximate', 'none')
    AND (${t.completedAt} IS NULL) = (${t.completedAtPrecision} = 'none')`),
}));

export const editionProgress = pgTable("edition_progress", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  editionId: text("edition_id").notNull().references(() => editions.id, { onDelete: "cascade" }),
  collected: boolean("collected").notNull().default(false),
  read: boolean("read").notNull().default(false),
}, (t) => ({ pk: primaryKey({ columns: [t.userId, t.editionId] }) }));

export const bookStatus = pgTable("book_status", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("to_read"), // to_read | reading | listening (task 1.23) | read | dnf | unlisted (below Someday, task 1.21, D-86) | parked (task 5.15, D-105); no CHECK
  // No year_rank: a rank belongs to a read (read_events.year_rank, task 3.4b, D-101).
  rating: doublePrecision("rating"),
  // A real date since migration 0004 (it was text and 100% NULL). Same rule as
  // issue_progress: precision 'none' exactly when the date is NULL. A finish
  // known only by its year is stored as that year's July 1st with precision
  // 'approximate', never 'exact' (data model 2.17). There is no year column:
  // the year is extract(year FROM finished_on), so the two can't disagree (D-21).
  // This is the latest read's date; every read is a read_events row (task 1.5).
  finishedOn: date("finished_on", { mode: "string" }),
  finishedOnPrecision: text("finished_on_precision").notNull().default("none"), // exact | approximate | none
  // When the read in progress began (task 1.17, data model 2.18), under the same
  // rule as the finish. Entering Reading stamps today unless a start is already
  // here; finishing moves it onto the new read_events row and clears it here.
  startedOn: date("started_on", { mode: "string" }),
  startedOnPrecision: text("started_on_precision").notNull().default("none"), // exact | approximate | none
  notes: text("notes"),
  // The Eastern day the book was parked (task 5.15, D-105): set exactly while the
  // status is `parked`, by saveBookStatus on entering it, and cleared on leaving it.
  // Whether it was parked mid-read is derived from the start above, never stored.
  parkedOn: date("parked_on", { mode: "string" }),
  // Where you are in the read in progress, a whole percent (task 1.9b, owner at TASK-167's plan gate): one for
  // Reading and Listening alike, set only while the book is in one of them. It follows the start: a finish clears
  // it, so a reread starts with none, and every other status keeps it. Words left is derived (`book_position`).
  positionPercent: smallint("position_percent"),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.bookId] }),
  position: check("book_status_position_percent_check", sql`${t.positionPercent} BETWEEN 0 AND 100`),
  precision: check("book_status_finished_on_precision_check", sql`
    ${t.finishedOnPrecision} IN ('exact', 'approximate', 'none')
    AND (${t.finishedOn} IS NULL) = (${t.finishedOnPrecision} = 'none')`),
  startPrecision: check("book_status_started_on_precision_check", sql`
    ${t.startedOnPrecision} IN ('exact', 'approximate', 'none')
    AND (${t.startedOn} IS NULL) = (${t.startedOnPrecision} = 'none')`),
  parked: check("book_status_parked_on_check", sql`(${t.parkedOn} IS NOT NULL) = (${t.status} = 'parked')`),
}));

// The reading log (task 1.5, product #22): one row per finished read, so a
// second read appends rather than overwrites. book_status is the current-status
// projection over it, kept in step by saveBookStatus. One log for both media,
// kept honest by the CHECK: a book read has book_id, a comic read has the
// placement (run_issues.id), never the issue (data model 2.14). reread_of is
// the same item's previous read. Comic reads aren't logged yet: only books
// write here so far (task 1.5).
export const readEvents = pgTable("read_events", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  bookId: text("book_id").references(() => books.id, { onDelete: "cascade" }),
  placementId: integer("placement_id").references(() => runIssues.id, { onDelete: "cascade" }),
  // Same rule as book_status and issue_progress: 'none' exactly when NULL (D-10).
  finishedOn: date("finished_on", { mode: "string" }),
  finishedOnPrecision: text("finished_on_precision").notNull().default("exact"), // exact | approximate | none
  // This read's own start, so a reread keeps its own (task 1.17, data model 2.18).
  startedOn: date("started_on", { mode: "string" }),
  startedOnPrecision: text("started_on_precision").notNull().default("none"), // exact | approximate | none
  // How it was read (task 1.23, D-85): 'audio' is a listen, finished from
  // Listening; it counts as a read everywhere reads count. Every read before
  // 1.23 was 'text', and so is a backfilled or loaded one (D-41, D-87).
  format: text("format").notNull().default("text"), // text | audio
  rereadOf: integer("reread_of"),
  // This read's place in its finish year's ranking (task 3.4b, D-101): a year's
  // ranks are contiguous from 1 over its ranked reads, and the top ten is the
  // first ten, read off the order. The year is extract(year FROM finished_on),
  // never stored (D-21), so a read with no date has no rank. A rank on the read,
  // not the book, lets a book reread in another year rank in both. NULL is
  // unranked (*Not ranked yet*). Written only through rankRead in book-read-writes.ts.
  yearRank: integer("year_rank"),
  // Which of your copies this listen was (task 5.53, D-249), NULL when not said or
  // the book has one. Removing the copy empties it and keeps the read.
  copyId: integer("copy_id").references(() => bookCopies.id, { onDelete: "set null" }),
}, (t) => ({
  byBook: index("read_events_user_book_idx").on(t.userId, t.bookId),
  byPlacement: index("read_events_user_placement_idx").on(t.userId, t.placementId),
  rereadOf: foreignKey({
    name: "read_events_reread_of_read_events_id_fk",
    columns: [t.rereadOf],
    foreignColumns: [t.id],
  }).onDelete("set null"),
  oneItem: check("read_events_one_item_check", sql`num_nonnulls(${t.bookId}, ${t.placementId}) = 1`),
  precision: check("read_events_finished_on_precision_check", sql`
    ${t.finishedOnPrecision} IN ('exact', 'approximate', 'none')
    AND (${t.finishedOn} IS NULL) = (${t.finishedOnPrecision} = 'none')`),
  startPrecision: check("read_events_started_on_precision_check", sql`
    ${t.startedOnPrecision} IN ('exact', 'approximate', 'none')
    AND (${t.startedOn} IS NULL) = (${t.startedOnPrecision} = 'none')`),
  format: check("read_events_format_check", sql`${t.format} IN ('text', 'audio')`),
}));

// Following a series, an author or a universe is a stored choice (task 1.15,
// D-43): 'reading' is set by the owner and stays set between books until it is
// changed. How much is read, and whether it is done, stay derived in
// series_progress, author_progress and universe_progress. Three narrow tables,
// not one with a nullable key per kind (data model 2.5e). A finish follows a
// series and a universe for you (task 2.2h, D-117), so *Not following* on one
// is kept as 'off', which every reader treats as no follow: no later finish
// follows it again. An author is never followed for you, and has no 'off'.
// reread_from (task 5.50, D-227 (4)): the Eastern day a reread pass of the whole
// level began (D-67), NULL with no pass, on series, subseries and universe
// follows alone. *On hold* keeps it (a paused pass) and *Not following* clears
// it. Which books the pass has reread, and whether it is over, stay derived in
// the progress views (hard rule 2). No user_id of its own (D-91).
export const seriesFollows = pgTable("series_follows", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  seriesId: text("series_id").notNull().references(() => bookSeries.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("tracking"), // tracking | reading | off
  rereadFrom: date("reread_from", { mode: "string" }),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.seriesId] }),
  state: check("series_follows_state_check", sql`${t.state} IN ('tracking', 'reading', 'off')`),
}));

// A series you were partway through, reviewed once (task 5.37, D-218, data model 2.23): *On deck* or *Skip*, and
// the Eastern day it was decided. Whether a series is listed for the review is derived (`started_series`); this row
// only says it was settled. Not a follow state: the sheet's series are all `tracking` (1.15), and `off` would stop
// a finish following it (2.2h). No user_id (D-91).
export const seriesReviewed = pgTable("series_reviewed", {
  seriesId: text("series_id").primaryKey().references(() => bookSeries.id, { onDelete: "cascade" }),
  decision: text("decision").notNull(), // on_deck | skip
  reviewedOn: date("reviewed_on", { mode: "string" }).notNull(),
}, (t) => ({
  decision: check("series_reviewed_decision_check", sql`${t.decision} IN ('on_deck', 'skip')`),
}));

export const authorFollows = pgTable("author_follows", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => authors.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("tracking"), // tracking | reading
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.authorId] }),
  state: check("author_follows_state_check", sql`${t.state} IN ('tracking', 'reading')`),
}));

export const universeFollows = pgTable("universe_follows", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  universeId: text("universe_id").notNull().references(() => bookUniverses.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("tracking"), // tracking | reading | off
  rereadFrom: date("reread_from", { mode: "string" }), // a reread pass's day, as on series_follows (task 5.50)
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.universeId] }),
  state: check("universe_follows_state_check", sql`${t.state} IN ('tracking', 'reading', 'off')`),
}));

export const readingPlan = pgTable("reading_plan", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  period: text("period").notNull(),
  ordinal: integer("ordinal"),
  // A planned reread (task 5.26): a Read book planned to be read again. Without it, a Read book's row means
  // planned there and finished; this is the owner's intent, so it is stored (hard rule 2). One per book (the
  // index below); the read that finishes it takes the row out (saveBookStatus). No user_id beside it (D-91).
  reread: boolean("reread").notNull().default(false),
  // When the row entered its period (task 5.38c, TASK-225, D-220): stamped by the plan helpers in src/db/plan-writes.ts (and by
  // carryEndedQuarter in plan-quarter-writes.ts) as a book joins a period, never on a reorder within one, and put back
  // by every undo. No default: a loaded row (load.ps1's \copy names its columns) has none, and sorts last in
  // *Recommended*, which reads it for On deck. A fact about the row, not a ranking: the order is derived in
  // plan_suggestions (hard rule 2). No user_id beside it (D-91).
  addedAt: timestamp("added_at", { withTimezone: true }),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.bookId, t.period] }),
  oneReread: uniqueIndex("reading_plan_one_reread").on(t.bookId).where(sql`${t.reread}`),
  period: check("reading_plan_period_check", sql`${t.period} ~ '^[0-9]{4}(-Q[1-4])?$' OR ${t.period} = 'on_deck'`),
  // A quarter and On deck are ordered (D-37, D-210, task 5.33); only a bare year has no ordinal.
  ordinal: check("reading_plan_ordinal_check", sql`(${t.ordinal} IS NULL) = (${t.period} ~ '^[0-9]{4}$')`),
  quarterOrder: unique("reading_plan_quarter_order").on(t.userId, t.period, t.ordinal),
}));

// A stretch year (task 2.7, F-23, R3-14): accepting an over-full year is
// remembered with its date and the words planned then. No user_id (D-91). The
// year reads settled while its planned words stay at or under accepted_total
// and over again past it: that comparison is read (planDecision), never stored.
// *Undo acceptance* deletes the row.
export const planAcceptance = pgTable("plan_acceptance", {
  year: integer("year").primaryKey(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  acceptedTotal: bigint("accepted_total", { mode: "number" }).notNull(),
});

// *Keep it* on the quarter you're in (task 5.27, D-204): its warning, more
// words left to read than its days hold (quarter_pace_on, etl/views.sql), is
// settled to grey. Keyed by the quarter, so it matters only while today is in
// it; no figure is kept, so the line stays grey for the rest of the quarter.
// No user_id (D-91). Its undo deletes the row.
export const quarterKeep = pgTable("quarter_keep", {
  period: text("period").primaryKey(),
  keptAt: timestamp("kept_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  isQuarter: check("quarter_keep_period_check", sql`${t.period} ~ '^[0-9]{4}-Q[1-4]$'`),
}));

// *Done planning* (task 5.34, TASK-210, D-210): a quarter whose plan the owner has made, one row each,
// written by the plan sheet's button and deleted by its Undo. The owner's intent, so stored (hard rule 2);
// whether *Plan the next quarter* is due is derived from today, the setting and these rows
// (`planReminder`), never stored. No user_id (D-91). Migration 0042 records the quarter it lands in.
// The figures (task 5.62, D-253, D-256) are facts of their day, as plan_acceptance.accepted_total is: closing a
// quarter moves books out of it, so none can be read back afterwards. All three are NULL for a quarter recorded
// before them (migration 0058 fills nothing in). What was read, and the pace, are derived (`quarterLookBack`).
export const quarterPlanned = pgTable("quarter_planned", {
  period: text("period").primaryKey(),
  plannedAt: timestamp("planned_at", { withTimezone: true }).notNull().defaultNow(),
  // The quarter's books and words when *Done planning* was tapped, as the sheet's budget counts them (plan_capacity_on).
  books: integer("books"),
  words: bigint("words", { mode: "number" }),
  // The books its close moved into the next quarter: the carry (5.35) and the review's *Next quarter*, less their undos.
  carried: integer("carried"),
}, (t) => ({
  isQuarter: check("quarter_planned_period_check", sql`${t.period} ~ '^[0-9]{4}-Q[1-4]$'`),
  figures: check("quarter_planned_figures_check", sql`num_nonnulls(${t.books}, ${t.words}, ${t.carried}) IN (0, 3)`),
}));

// The quarter recipe (task 5.60, TASK-298, D-253): the mix you want in a quarter, as slots in order, each a kind and
// how many books of it: *1 long, 2 short, 1 new author*. One recipe, the same for every quarter; none means the sheet
// works as it did. A choice, so stored; which planned book fills which slot is derived (`recipeFill`, hard rule 2).
// `value` is the band (`short`, `medium`, `long`, src/lib/plan-filters.ts) for a length and Calibre's path for a genre,
// and NULL for every other kind. Positions run from 1 with no gap, kept so by `saveRecipe`, the only writer, which
// replaces the whole recipe at once. No user_id (D-91).
export const planRecipe = pgTable("plan_recipe", {
  position: smallint("position").primaryKey(),
  kind: text("kind").notNull(),          // length | genre | reread | new_author | owned_paper | owned_audio
  value: text("value"),
  count: smallint("count").notNull(),
}, (t) => ({
  positionFrom1: check("plan_recipe_position_check", sql`${t.position} >= 1`),
  kind: check("plan_recipe_kind_check",
    sql`${t.kind} IN ('length', 'genre', 'reread', 'new_author', 'owned_paper', 'owned_audio')`),
  // A length names its band, a genre its path; no other kind has a value.
  // COALESCE: a NULL value would make IN NULL, and a NULL CHECK passes.
  value: check("plan_recipe_value_check", sql`COALESCE(CASE ${t.kind}
    WHEN 'length' THEN ${t.value} IN ('short', 'medium', 'long')
    WHEN 'genre' THEN ${t.value} <> ''
    ELSE ${t.value} IS NULL END, false)`),
  count: check("plan_recipe_count_check", sql`${t.count} >= 1`),
  // One slot of each kind and value, the genre's case aside: *2 short* is one slot, never two of 1.
  once: uniqueIndex("plan_recipe_once").on(t.kind, sql`coalesce(lower(${t.value}), '')`),
}));

// The comics Up next queue (task 1.10, data model 2.16): one ordered list per
// user, no dates. The order is authored, so it is stored, contiguous from 1;
// a queued run's state is derived (run_queue_state) and never written here.
// The order's UNIQUE is DEFERRABLE INITIALLY DEFERRED in the migration, which
// drizzle can't express, so a renumber may pass through a duplicate.
export const runQueue = pgTable("run_queue", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.runId] }),
  order: unique("run_queue_order").on(t.userId, t.ordinal),
}));

// The audiobooks you mean to listen to next, in order (task 5.14, F-59): the
// same shape as run_queue (data model 2.16), with no user_id (D-91). The order
// is authored, so it is stored, contiguous from 1, and written only through
// the listen-queue helpers in src/db/listen-writes.ts. The order's UNIQUE is
// DEFERRABLE INITIALLY DEFERRED in the migration, which drizzle can't express.
// A soft-deleted book keeps its row; every read filters it out (hard rule 4).
export const listenQueue = pgTable("listen_queue", {
  bookId: text("book_id").primaryKey().references(() => books.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
}, (t) => ({
  order: unique("listen_queue_order").on(t.position),
}));

/* ------------------------------------------------------------------ *
 * Per-user settings and curation
 * ------------------------------------------------------------------ */

/** The inputs the capacity engine reads (task 2.0 owns the screen). */
export const readingSettings = pgTable("reading_settings", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  minutesPerDay: integer("minutes_per_day").notNull().default(45),
  wordsPerMinute: integer("words_per_minute").notNull().default(185),
  wordsPerPage: integer("words_per_page").notNull().default(275),
  theme: text("theme").notNull().default("system"),                       // system | light | dark
  showCovers: boolean("show_covers").notNull().default(true),
  // The parked review (task 5.15, TASK-110, D-105): how often it comes due, and the Eastern day
  // (D-67) of the last *Done reviewing*, NULL before the first. Whether it is due is derived
  // (src/lib/parked.ts reviewDue), never stored. No user_id of their own (D-91): the row's key is 6.18's.
  parkedReview: text("parked_review").notNull().default("quarterly"),    // monthly | quarterly | never
  parkedReviewedOn: date("parked_reviewed_on"),
  // *Open the next quarter: N weeks before* (task 5.34, TASK-209, D-210): the next quarter takes books from N
  // weeks before its first day, 0 meaning on it. Which quarters are open is derived (src/lib/plan-open.ts), never stored.
  planOpensWeeks: smallint("plan_opens_weeks").notNull().default(2),
  // *From authors you've read* (task 5.38, TASK-219, D-220): the planning suggestions list the unread books of an
  // author read in the past N years, counting back from the Eastern day the sheet is opened on (D-67). Which
  // authors qualify is derived in plan_suggestions (etl/views.sql), never stored (hard rule 2).
  suggestAuthorYears: smallint("suggest_author_years").notNull().default(3),
  // The planning sheet's view (task 5.38c, TASK-225, D-220): *Recommended*, one ranked list, or *By reason*, the
  // headings. A choice, so stored; what either lists is derived in plan_suggestions (hard rule 2).
  planView: text("plan_view").notNull().default("recommended"),           // recommended | by_reason
}, (t) => ({
  theme: check("reading_settings_theme_check", sql`${t.theme} IN ('system', 'light', 'dark')`),
  parkedReview: check("reading_settings_parked_review_check", sql`${t.parkedReview} IN ('monthly', 'quarterly', 'never')`),
  planOpensWeeks: check("reading_settings_plan_opens_weeks_check", sql`${t.planOpensWeeks} BETWEEN 0 AND 12`),
  suggestAuthorYears: check("reading_settings_suggest_author_years_check", sql`${t.suggestAuthorYears} BETWEEN 1 AND 20`),
  planView: check("reading_settings_plan_view_check", sql`${t.planView} IN ('recommended', 'by_reason')`),
}));

// A shelf is the user's own grouping, typed rather than polymorphic
// (data model 2.5e): a books shelf holds shelf_books rows, a titles shelf
// will hold shelf_titles rows once titles exist (tasks 8.1/8.6, R3-04).
export const shelves = pgTable("shelves", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),             // books | titles
  // What the shelf is for (task 5.1, TASK-095): authored, NULL when there is none. A
  // name in use is refused by the write (createShelf), not by an index (owner, 2026-11-16).
  description: text("description"),
  // *Delete shelf* (task 5.49, D-227): a soft delete, so its books, notes, order and follow
  // stay for the Undo; every read filters it (hard rule 4) and a deleted shelf's name is free.
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  kind: check("shelves_kind_check", sql`${t.kind} IN ('books', 'titles')`),
}));

export const shelfBooks = pgTable("shelf_books", {
  shelfId: text("shelf_id").notNull().references(() => shelves.id, { onDelete: "cascade" }),
  bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),    // position on the shelf, 1…N (task 5.1: moveOnShelf)
  // Why the book is on this shelf (task 5.1): the placement's, so the same book on two
  // shelves keeps two notes. NULL when there is none.
  note: text("note"),
}, (t) => ({ pk: primaryKey({ columns: [t.shelfId, t.bookId] }) }));

// Following a shelf (task 2.2c, D-108): the fourth follow table, as the three
// above it, but with no user_id (D-91), since a shelf is already the owner's.
// No row is not following; shelf_progress counts what is read on it.
export const shelfFollows = pgTable("shelf_follows", {
  shelfId: text("shelf_id").primaryKey().references(() => shelves.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("tracking"), // tracking | reading
}, (t) => ({
  state: check("shelf_follows_state_check", sql`${t.state} IN ('tracking', 'reading')`),
}));

// Your copies of a book (task 5.17, D-132; named and several to a format since task
// 5.53, D-249, D-255): a row is one copy, on paper or as an audiobook, with a name
// if you gave it one (*Full cast*, *Jim Dale*), whatever the book's status (owning an
// audiobook is not listening to it). `own` is a copy you have, `want` one you'd like
// (5.54): every reader of what you own counts `own` rows alone and answers once per
// format. Two copies of one format are told apart by name, case aside, no name
// counting as one, wanted or owned. The ebook side is books.calibre_id being set
// (D-90), never stored here (hard rule 2). A fact about your copy, not a column on
// books (hard rule 3), with no user_id (D-91). Not having it any more deletes the
// row: it is no catalog row, so soft delete is the book's, and a soft-deleted book
// takes no writes.
export const bookCopies = pgTable("book_copies", {
  id: serial("id").primaryKey(),
  bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  format: text("format").notNull(), // physical | audio
  name: text("name"), // as shelfName writes it; NULL is no name
  state: text("state").notNull().default("own"), // own | want
}, (t) => ({
  oneName: uniqueIndex("book_copies_book_format_name_idx").on(t.bookId, t.format, sql`lower(coalesce(${t.name}, ''))`),
  format: check("book_copies_format_check", sql`${t.format} IN ('physical', 'audio')`),
  state: check("book_copies_state_check", sql`${t.state} IN ('own', 'want')`),
  name: check("book_copies_name_check", sql`${t.name} <> ''`),
}));

// The Calibre sync's log (task 4.4, D-133): one row per run of
// `POST /api/calibre/sync`. `report` holds what the run listed: what came in
// from Calibre, what went back out, what waits (a near spelling, two Calibre
// books on one Ledger book), the books gone from Calibre and the Calibre
// columns it skipped (src/db/calibre-sync.ts, SyncReport). No count is
// stored (hard rule 2): a run that changed nothing has empty lists. An event,
// not per user: no user_id (D-91).
export const calibreSyncs = pgTable("calibre_syncs", {
  id: serial("id").primaryKey(),
  ranAt: timestamp("ran_at", { withTimezone: true }).defaultNow().notNull(),
  report: jsonb("report").notNull(),
});

// A held Calibre near spelling, decided (task 4.4, D-89, D-133): `merge`
// makes the Calibre book that Ledger book (renamed to Calibre's spelling,
// D-87), `separate` makes it a book of its own. Keyed on Calibre's id, which
// survives a rename in Calibre (D-90), so the next sync applies it and never
// asks again. No user_id (D-91).
export const calibreDecisions = pgTable("calibre_decisions", {
  calibreId: integer("calibre_id").primaryKey(),
  decision: text("decision").notNull(), // merge | separate
  bookId: text("book_id").references(() => books.id, { onDelete: "cascade" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  decision: check("calibre_decisions_decision_check", sql`
    ${t.decision} IN ('merge', 'separate') AND (${t.decision} = 'merge') = (${t.bookId} IS NOT NULL)`),
}));

// What the last Calibre sync left for a book's read columns (task 4.4c, D-184;
// owner at TASK-158's plan gate): the date read and date listened Calibre
// showed (`2026-05-02`, or a year alone, `2026`, as the command reads them;
// NULL for none or a column the library lacks), and what the Ledger held at
// the end of that run (whether it had a read, the latest read's finish, the
// latest dated listen's). The next run compares both sides with it: the side
// that changed wins. Two sides, not one, so a calibredb write that failed
// (Calibre still showing its old value) is never read as a change in Calibre.
// Not derived: neither side's past can be rebuilt from what is stored now.
// Rewritten each run. Keyed on Calibre's id with no foreign key to `books`
// (owner at TASK-158's plan gate), so the books cutover's last load, which
// truncates `books` CASCADE, keeps it: the first sync after it compares with
// the last held run's record, not AC-4's empty one. A book that takes a merged
// Calibre id takes its record. No user_id (D-91).
export const calibreSyncReads = pgTable("calibre_sync_reads", {
  calibreId: integer("calibre_id").primaryKey(),
  calibreDateRead: text("calibre_date_read"),
  calibreListened: text("calibre_listened"),
  ledgerRead: boolean("ledger_read").notNull(),
  ledgerDateRead: date("ledger_date_read", { mode: "string" }),
  ledgerListened: date("ledger_listened", { mode: "string" }),
});

// Following a subseries (task 2.2h, D-117): as shelf_follows, no user_id
// (D-91). A finish follows it for you, so *Not following* is kept as 'off', as
// on series_follows. subseries_progress counts what is read in it.
export const subseriesFollows = pgTable("subseries_follows", {
  subseriesId: text("subseries_id").primaryKey().references(() => bookSubseries.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("tracking"), // tracking | reading | off
  rereadFrom: date("reread_from", { mode: "string" }), // a reread pass's day, as on series_follows (task 5.50)
}, (t) => ({
  state: check("subseries_follows_state_check", sql`${t.state} IN ('tracking', 'reading', 'off')`),
}));

// Quick capture (task 1.4b, product #21): a note with nothing required but its
// text, waiting until an add turns it into a real book, run or title. Resolving
// links the row the add wrote and stamps resolved_at in the add's own
// transaction; the add's undo reopens it. NULL kind is *Unsure*. A Watch note
// resolves into /watch/add and links the `titles` row its add wrote (8.2,
// TASK-184, D-217). A Music note resolves into /music/add and links the
// `artists` row its follow wrote (9.2, TASK-230). Books, runs, titles and
// artists are soft-deleted, so SET NULL only ever fires on a hard delete, and
// keeps the note.
export const inbox = pgTable("inbox", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rawText: text("raw_text").notNull(),
  kind: text("kind"),                       // books | comics | watch | music; null = Unsure
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  bookId: text("book_id").references(() => books.id, { onDelete: "set null" }),
  runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
  titleId: text("title_id").references(() => titles.id, { onDelete: "set null" }),
  artistId: text("artist_id").references(() => artists.id, { onDelete: "set null" }),
}, (t) => ({
  open: index("inbox_open_idx").on(t.userId, t.createdAt.desc()).where(sql`${t.resolvedAt} IS NULL`),
  kind: check("inbox_kind_check", sql`${t.kind} IS NULL OR ${t.kind} IN ('books', 'comics', 'watch', 'music')`),
  rawText: check("inbox_raw_text_check", sql`btrim(${t.rawText}) <> ''`),
  // A note becomes one thing, and a link means it was resolved.
  oneLink: check("inbox_one_link_check", sql`num_nonnulls(${t.bookId}, ${t.runId}, ${t.titleId}, ${t.artistId}) <= 1`),
  linkedResolved: check("inbox_linked_resolved_check",
    sql`(${t.bookId} IS NULL AND ${t.runId} IS NULL AND ${t.titleId} IS NULL AND ${t.artistId} IS NULL) OR ${t.resolvedAt} IS NOT NULL`),
}));

/* ------------------------------------------------------------------ *
 * Watch: films and shows (task 8.1, TASK-182; data model 2.5b–2.5e, 2.20)
 *
 * Franchise → title → season mirrors track → run → issue. A show's state is
 * derived from its seasons in `show_progress`, never stored: the only show-level
 * statuses written are `dropped` and `parked`, which the view reads first. No
 * table here carries a user_id (D-91), and every one is exported.
 * ------------------------------------------------------------------ */

// A film or a show, from TMDB (D-28: no freeform add, so tmdb_id is required). A
// show's season and episode totals are counts over `seasons` in show_progress,
// never columns (2.20). genres, networks and studios are short vocabularies,
// filtered by containment (D-74). poster_path and backdrop_path are TMDB's image
// paths: the base URL comes from /configuration (8.1's entry). added_at orders Up
// next oldest first (8.7, 8.8, D-179): a fact about the title in a single-user
// Ledger (D-91), defaulted because no \copy loads titles.
export const titles = pgTable("titles", {
  id: text("id").primaryKey(),              // 'movie-27205', 'tv-1396'
  tmdbId: integer("tmdb_id").notNull(),
  kind: text("kind").notNull(),             // movie | tv
  name: text("name").notNull(),
  overview: text("overview"),
  releaseYear: integer("release_year"),
  runtime: integer("runtime"),              // minutes: a film's, or a show's typical episode
  tmdbStatus: text("tmdb_status"),          // TMDB's: Returning Series | Ended | Canceled | In Production | Released …
  genres: text("genres").array(),
  networks: text("networks").array(),       // a show's original network or streamer (HBO, Netflix)
  studios: text("studios").array(),         // production companies
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  imdbId: text("imdb_id"),
  tmdbCollectionId: integer("tmdb_collection_id"), // a film's belongs_to_collection
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  tmdb: unique("titles_tmdb_id_kind_key").on(t.tmdbId, t.kind),
  // The target of title_status's (title_id, kind) foreign key, which pins a status row's kind to its title's.
  idKind: unique("titles_id_kind_key").on(t.id, t.kind),
  kind: check("titles_kind_check", sql`${t.kind} IN ('movie', 'tv')`),
  genres: index("titles_genres_idx").using("gin", t.genres),
  networks: index("titles_networks_idx").using("gin", t.networks),
  studios: index("titles_studios_idx").using("gin", t.studios),
}));

// A show's seasons, from the /tv/{id} answer in one call. This is to titles what
// issues are to runs; episodes are not tracked (2.5c). Season 0 is TMDB's Specials:
// it may be stored, and show_progress doesn't count it.
export const seasons = pgTable("seasons", {
  id: text("id").primaryKey(),              // 'tv-1396-s2'
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  seasonNumber: integer("season_number").notNull(),
  name: text("name"),
  episodeCount: integer("episode_count"),
  airYear: integer("air_year"),
  overview: text("overview"),
  posterPath: text("poster_path"),
}, (t) => ({
  number: unique("seasons_title_id_season_number_key").on(t.titleId, t.seasonNumber),
}));

// Franchises are facts about the work (2.5d), seeded from TMDB collections and
// curated; shelves are opinion. parent_id gives one level of nesting. hue picks
// one of --t1…--t8 so a franchise keeps one colour everywhere; NULL falls back to
// a hash of the id (src/lib/franchise-hue.ts).
export const franchises = pgTable("franchises", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  parentId: text("parent_id"),
  tmdbCollectionId: integer("tmdb_collection_id"),
  posterPath: text("poster_path"),
  note: text("note"),
  hue: smallint("hue"),
}, (t) => ({
  parent: foreignKey({ name: "franchises_parent_id_franchises_id_fk", columns: [t.parentId], foreignColumns: [t.id] }),
  hue: check("franchises_hue_check", sql`${t.hue} BETWEEN 1 AND 8`),
  // One franchise per TMDB collection (task 8.5): an add's *Join* names it, and two *Create*s can't both win.
  collection: unique("franchises_tmdb_collection_id_key").on(t.tmdbCollectionId),
  // A franchise's children: nesting refuses a franchise that has some (one level, 2.5d).
  byParent: index("franchises_parent_id_idx").on(t.parentId),
}));

// release_ordinal is contiguous 1…N in a franchise; chronology_ordinal 1…M over the titles placed in story
// order, NULL for one unplaced (task 8.5). Written only through src/db/franchise-writes.ts.
export const franchiseTitles = pgTable("franchise_titles", {
  franchiseId: text("franchise_id").notNull().references(() => franchises.id, { onDelete: "cascade" }),
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  releaseOrdinal: integer("release_ordinal"),       // release order
  chronologyOrdinal: integer("chronology_ordinal"), // in-universe order, optional
}, (t) => ({
  pk: primaryKey({ columns: [t.franchiseId, t.titleId] }),
  // A title's franchises (the add's offer, its sheet), read from the title's side (TASK-182's open question).
  byTitle: index("franchise_titles_title_id_idx").on(t.titleId),
}));

// A person TMDB credits, one row however many titles credit them (2.12, 2.20).
export const people = pgTable("people", {
  id: text("id").primaryKey(),              // 'person-525'
  tmdbId: integer("tmdb_id").notNull().unique(),
  name: text("name").notNull(),
});

// Credits are rows, as comics' are (2.12): a director's page and a cast filter
// are joins. Cast is the top ten billed, ordinal 1…10.
export const titleCredits = pgTable("title_credits", {
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  role: text("role").notNull(),             // director | creator | cast
  ordinal: integer("ordinal"),              // billing order; required for cast
}, (t) => ({
  pk: primaryKey({ columns: [t.titleId, t.personId, t.role] }),
  byPerson: index("title_credits_person_id_idx").on(t.personId),
  role: check("title_credits_role_check", sql`${t.role} IN ('director', 'creator', 'cast')`),
  ordinal: check("title_credits_ordinal_check",
    sql`${t.role} <> 'cast' OR (${t.ordinal} IS NOT NULL AND ${t.ordinal} BETWEEN 1 AND 10)`),
}));

// A title's own status (2.5b, 2.20, D-105). A film's is required. A show's is
// NULL (the row holds only its rating and notes), `dropped` or `parked`: its other
// states are derived from season_status in show_progress, never written here. A
// CHECK can't read titles.kind, so the row carries kind, held equal to the
// title's by the (title_id, kind) foreign key, and the CHECK reads that.
// parked_on is the Eastern day it was parked, set exactly while parked, as
// book_status.parked_on. watched_on is an Eastern day (D-67), NULL when unknown.
export const titleStatus = pgTable("title_status", {
  titleId: text("title_id").primaryKey(),
  kind: text("kind").notNull(),
  status: text("status"),                   // film: to_watch | watching | watched | dropped | parked; show: NULL | dropped | parked
  watchedOn: date("watched_on", { mode: "string" }),
  rating: doublePrecision("rating"),
  notes: text("notes"),
  parkedOn: date("parked_on", { mode: "string" }),
}, (t) => ({
  title: foreignKey({
    name: "title_status_title_id_kind_titles_id_kind_fk",
    columns: [t.titleId, t.kind],
    foreignColumns: [titles.id, titles.kind],
  }).onDelete("cascade"),
  status: check("title_status_status_check", sql`
    (${t.kind} = 'movie' AND ${t.status} IS NOT NULL AND ${t.status} IN ('to_watch', 'watching', 'watched', 'dropped', 'parked'))
    OR (${t.kind} = 'tv' AND (${t.status} IS NULL OR ${t.status} IN ('dropped', 'parked')))`),
  parked: check("title_status_parked_on_check", sql`(${t.parkedOn} IS NOT NULL) = (${t.status} IS NOT DISTINCT FROM 'parked')`),
}));

// A season's status: the unit watch counts (D-179). Never parked or dropped: a show
// is. started_on is the Eastern day the season entered `watching`, so when a show
// was last touched (8.7's *Paused*) is derived, never stored; watched_on is the
// Eastern day it was finished, NULL when unknown (D-67).
export const seasonStatus = pgTable("season_status", {
  seasonId: text("season_id").primaryKey().references(() => seasons.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("to_watch"), // to_watch | watching | watched
  startedOn: date("started_on", { mode: "string" }),
  watchedOn: date("watched_on", { mode: "string" }),
  rating: doublePrecision("rating"),
  notes: text("notes"),
}, (t) => ({
  status: check("season_status_status_check", sql`${t.status} IN ('to_watch', 'watching', 'watched')`),
}));

// The watch log, read_events' pattern: a rewatch appends, never overwrites. A film
// or a season, exactly one; rewatch_of is the same item's previous watch.
export const watchEvents = pgTable("watch_events", {
  id: serial("id").primaryKey(),
  titleId: text("title_id").references(() => titles.id, { onDelete: "cascade" }),
  seasonId: text("season_id").references(() => seasons.id, { onDelete: "cascade" }),
  watchedOn: date("watched_on", { mode: "string" }), // an Eastern day (D-67), NULL when unknown
  rewatchOf: integer("rewatch_of"),
  note: text("note"),
}, (t) => ({
  rewatchOf: foreignKey({
    name: "watch_events_rewatch_of_watch_events_id_fk",
    columns: [t.rewatchOf],
    foreignColumns: [t.id],
  }).onDelete("set null"),
  oneItem: check("watch_events_one_item_check", sql`num_nonnulls(${t.titleId}, ${t.seasonId}) = 1`),
}));

// A titles shelf's items (2.5e), as shelf_books: a real foreign key each, never a
// polymorphic table. The note is why it is on this shelf (5.1, 8.6).
export const shelfTitles = pgTable("shelf_titles", {
  shelfId: text("shelf_id").notNull().references(() => shelves.id, { onDelete: "cascade" }),
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),    // position on the shelf, 1…N
  note: text("note"),
}, (t) => ({ pk: primaryKey({ columns: [t.shelfId, t.titleId] }) }));

// Where to watch (8.9, D-74, data model 2.20): a dated snapshot of where a title
// streams, rents or sells in a region (the US only, for now), from TMDB's
// /watch/providers (JustWatch's data). Refreshed only when asked, never on a page
// render; a refresh replaces the title's rows for the region in one transaction.
export const titleProviders = pgTable("title_providers", {
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  region: text("region").notNull().default("US"),
  provider: text("provider").notNull(),     // TMDB's provider name: Netflix, Max, Apple TV
  kind: text("kind").notNull(),             // flatrate | free | ads | rent | buy
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.titleId, t.region, t.provider, t.kind] }),
  kind: check("title_providers_kind_check", sql`${t.kind} IN ('flatrate', 'free', 'ads', 'rent', 'buy')`),
}));

// When a title's where-to-watch snapshot was last taken, one row per title and
// region, written by every refresh: an answer listing nothing leaves no
// title_providers rows, and this row says it was checked (TASK-204).
export const titleProviderChecks = pgTable("title_provider_checks", {
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  region: text("region").notNull().default("US"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
}, (t) => ({ pk: primaryKey({ columns: [t.titleId, t.region] }) }));

// A saved view of the watch list (8.3, TASK-189): a name and the list's filters,
// src/lib/watch-filters.ts's WatchFilter as parseWatchFilter leaves it, never the
// titles they match, so a title added later that matches joins on its own. id is
// the name's slug, never regenerated (shelves' rule). A name in use among views is
// refused by the write, not by an index (5.1's rule). No user_id (D-91).
export const watchViews = pgTable("watch_views", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  filters: jsonb("filters").notNull().default({}),
});

// The titles a view holds by hand: `added` though no filter matches, or `removed`
// though one does; one row per title, so never both. Members are derived on read
// (filter ∪ added − removed, hard rule 2), never stored: src/db/watch-queries.ts.
export const watchViewTitles = pgTable("watch_view_titles", {
  viewId: text("view_id").notNull().references(() => watchViews.id, { onDelete: "cascade" }),
  titleId: text("title_id").notNull().references(() => titles.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),             // added | removed
}, (t) => ({
  pk: primaryKey({ columns: [t.viewId, t.titleId] }),
  kind: check("watch_view_titles_kind_check", sql`${t.kind} IN ('added', 'removed')`),
}));

/* ------------------------------------------------------------------ *
 * Music (task 9.1, TASK-228; data model 2.21; F-55)
 * ------------------------------------------------------------------ */

// An artist, from MusicBrainz (D-75). Nothing on it is yours: following is
// artist_follows. area and begin_year are the artist page's lede (MusicBrainz's
// area and life-span begin). No user_id (D-91).
export const artists = pgTable("artists", {
  id: text("id").primaryKey(),              // a slug of the name, never regenerated
  mbid: text("mbid").notNull().unique(),
  name: text("name").notNull(),
  sortName: text("sort_name").notNull(),
  disambiguation: text("disambiguation"),
  area: text("area"),
  beginYear: integer("begin_year"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

// An album is a MusicBrainz release group (mbid). Its types are MusicBrainz's as
// given (primary Album | EP | Single | Broadcast | Other; secondary Live,
// Compilation, Soundtrack …); album_progress names the release type from them.
// first_release_date is MusicBrainz's partial date, YYYY, YYYY-MM or YYYY-MM-DD,
// so its precision is its length; the year is derived, never stored.
// release_mbid is the canonical release the tracks came from: the earliest
// official one, chosen at add (TASK-229). No added date (D-245).
export const albums = pgTable("albums", {
  id: text("id").primaryKey(),
  mbid: text("mbid").notNull().unique(),
  artistId: text("artist_id").notNull().references(() => artists.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  primaryType: text("primary_type"),
  secondaryTypes: text("secondary_types").array().notNull().default(sql`'{}'::text[]`),
  firstReleaseDate: text("first_release_date"),
  releaseMbid: text("release_mbid"),
  coverUrl: text("cover_url"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => ({
  byArtist: index("albums_artist_id_idx").on(t.artistId),
  released: check("albums_first_release_date_check",
    sql`${t.firstReleaseDate} ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'`),
}));

// An album's tracks, from its canonical release, in position order. A song is a
// recording (recording_mbid): one on several albums is one song for ranking
// (9.4). Named album_tracks because `tracks` is the comics' table.
export const albumTracks = pgTable("album_tracks", {
  id: serial("id").primaryKey(),
  albumId: text("album_id").notNull().references(() => albums.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  recordingMbid: text("recording_mbid").notNull(),
  title: text("title").notNull(),
  lengthMs: integer("length_ms"),
}, (t) => ({
  position: unique("album_tracks_album_id_position_key").on(t.albumId, t.position),
  positive: check("album_tracks_position_check", sql`${t.position} >= 1`),
}));

// Following an artist (D-43's pattern): `want` or `listening`, authored, never
// derived from listens; Someday is derived from it (D-242). Not following
// deletes the row. release_types are the kinds of release the artist's meter
// counts and its page lists (9.2), studio albums by default.
export const artistFollows = pgTable("artist_follows", {
  artistId: text("artist_id").primaryKey().references(() => artists.id, { onDelete: "cascade" }),
  state: text("state").notNull(),
  releaseTypes: text("release_types").array().notNull().default(sql`'{studio}'::text[]`),
}, (t) => ({
  state: check("artist_follows_state_check", sql`${t.state} IN ('want', 'listening')`),
  types: check("artist_follows_release_types_check",
    sql`${t.releaseTypes} <@ ARRAY['studio', 'ep', 'single', 'live', 'compilation']::text[]`),
}));

// An album's status: what you've done with it. `not_for_me` hides it and leaves
// it out of the artist's count; `skipped` stays in. parked_on is the Eastern day
// it was parked (D-67), set exactly while parked, as book_status.parked_on
// (D-105). The rating is 0.5 to 5 in half steps, NULL for none (D-244). A listen's
// date lives only in listen_events.
export const albumStatus = pgTable("album_status", {
  albumId: text("album_id").primaryKey().references(() => albums.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("to_listen"), // to_listen | listened | skipped | parked | not_for_me
  rating: doublePrecision("rating"),
  notes: text("notes"),
  parkedOn: date("parked_on", { mode: "string" }),
}, (t) => ({
  status: check("album_status_status_check",
    sql`${t.status} IN ('to_listen', 'listened', 'skipped', 'parked', 'not_for_me')`),
  parked: check("album_status_parked_on_check", sql`(${t.parkedOn} IS NOT NULL) = (${t.status} = 'parked')`),
  rating: check("album_status_rating_check",
    sql`${t.rating} IS NULL OR (${t.rating} BETWEEN 0.5 AND 5 AND ${t.rating} * 2 = floor(${t.rating} * 2))`),
}));

// A track's mark (9.3): listened or skipped; no row is unmarked, and *next* is
// derived, never stored.
export const albumTrackStatus = pgTable("album_track_status", {
  trackId: integer("track_id").primaryKey().references(() => albumTracks.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
}, (t) => ({
  status: check("album_track_status_status_check", sql`${t.status} IN ('listened', 'skipped')`),
}));

// The listen log, read_events' and watch_events' pattern: a relisten appends,
// never overwrites; relisten_of is the album's previous listen. listened_on is
// the Eastern day (D-67), NULL when unknown.
export const listenEvents = pgTable("listen_events", {
  id: serial("id").primaryKey(),
  albumId: text("album_id").notNull().references(() => albums.id, { onDelete: "cascade" }),
  listenedOn: date("listened_on", { mode: "string" }),
  relistenOf: integer("relisten_of"),
  note: text("note"),
}, (t) => ({
  relistenOf: foreignKey({
    name: "listen_events_relisten_of_listen_events_id_fk",
    columns: [t.relistenOf],
    foreignColumns: [t.id],
  }).onDelete("set null"),
  byAlbum: index("listen_events_album_id_idx").on(t.albumId),
}));

/* ------------------------------------------------------------------ *
 * Live API cache
 * ------------------------------------------------------------------ */

// Metron's answers to the add flow's searches (task 1.3b, D-53), one row per
// request. Shared by every serverless instance, so it also paces Metron's 20
// requests a minute: the rows fetched in the last 60 seconds are the count. A
// rebuildable copy of a third-party API, not the owner's data: not exported.
export const metronCache = pgTable("metron_cache", {
  key: text("key").primaryKey(),            // "issue/?number=337&series_name=thor"
  body: jsonb("body").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
});

// Hardcover's answers to Add books' searches (task 1.4f, D-94, D-62), one row
// per search or ISBN, metron_cache's shape. Fresh for 7 days; a 429's
// Retry-After is kept as the `hold` row. Rebuildable, so not exported.
export const hardcoverCache = pgTable("hardcover_cache", {
  key: text("key").primaryKey(),            // "search:piranesi", "isbn:9781526622426"
  body: jsonb("body").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
});

// MusicBrainz's answers (task 9.1, D-53), metron_cache's shape, one row per
// request. Shared by every serverless instance, so it also paces MusicBrainz's
// one request a second (TASK-229). Rebuildable, so not exported.
export const musicbrainzCache = pgTable("musicbrainz_cache", {
  key: text("key").primaryKey(),            // "release-group/<mbid>", "release/<mbid>"
  body: jsonb("body").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
});
