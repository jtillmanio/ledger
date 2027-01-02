---
paths:
  - "src/db/**"
  - "etl/**"
  - "drizzle/**"
  - "seed/**"
---

# Schema and data-model rules

Loads automatically when you're touching the database layer, ETL, migrations,
or seed data — not on every session. This file is the only home of these
rules; `CLAUDE.md` holds what's true everywhere else (the databases, production,
Release, test isolation) and the Hard rules a reviewer checks.

**[notes]** after a rule means this is its short form: the full text, with the
reasons, file formats and edge cases, is in `docs/schema-notes.md` under the same
title. Read that section (Grep for `^## `, then Read with offset and limit)
before you change or review code the rule covers. A change to such a rule
updates both. Where the two disagree, the notes win and it is a bug to fix.

- **Derived data is never stored.** Readiness, completion percentages, track
  rollups, and capacity live in `etl/views.sql`. If you find yourself adding a
  `completed_count` column, stop — it belongs in a view.
- **A run's series text and years are derived, never stored.** `runs` has no
  `series_issues`, `start_year` or `end_year`. The `run_span` view builds the
  series text from the issue labels (grouped by series and volume, ranges
  collapsed) and the years from the earliest and latest `issues.cover_date`.
  Read them through `run_span`; never format them in the app and never add them
  back as columns. `dated_issues < issue_count` means the span is incomplete.
- **Issue metadata and whys come from sidecar files, not the workbook.** **[notes]**
  They sit in `etl/data/` and survive every re-extract: `cover_dates.csv`,
  `issue_details.csv`, `issue_credits.csv`, `label_review.csv`,
  `why_review.csv`, `creator_aliases.csv`, `creator_review.csv`.
  `etl/enrich_comics.py` writes the first four and never overwrites a `hand`
  value; a `(label, role)` pair with any hand credit is left alone entirely.
  Creators are matched through an accepted row, never on similarity alone.
- **A label changes only through an accepted label review.** Enrich proposes
  Metron's canonical label; extract applies a rename only when `decision` is
  `accept`, and enrich rekeys every sidecar to the new label on its next run.
  Nothing ever writes back to the workbook.
- **A book is its title and author; two merge only through a merge decision**
  (task 1.13, D-25a, D-68). **[notes]** One title under two authors is two
  books. Extract proposes pairs in `etl/data/book_review.csv`, keeps every
  decision and applies only `merge`, before the load. A book two Hardcover
  books match is never ranked: the owner's `pick` in `hardcover_review.csv`
  decides (D-99). A `compilation` never matches; a page count never becomes a
  word count; `published_year` fills only where the workbook has none. The
  workbook loads no read state (D-41), except a Top Books rank onto that
  year's read (D-150). To-Read tabs for 2028 or later and placeholder titles
  (`PLACEHOLDER_RE`) load nothing. What can't be placed is reported in
  `unresolved.csv`, never dropped. **A rank belongs to a read**
  (`read_events.year_rank`, D-101): a year's ranks are contiguous from 1 over
  its ranked reads, a read with no date has none, and they are written only
  through the rank helpers in `src/db/book-read-writes.ts` (`rankRead`, `leaveYear`).
  Every write that can move a rank takes the per-user ranking lock first, then
  the book's (`inTx`).
- **Calibre is the source of truth for a book's data and its reads** (task
  1.18, D-73, D-83, D-87, D-88). **[notes]** `npm run calibre` reads a temp
  copy of the library read-only and writes one sidecar, `calibre_books.csv`,
  with no `hand` rows; an unchanged library changes no byte. In extract
  Calibre wins over every workbook value, a near spelling is held in
  `book_review.csv` until decided, and what disagrees is reported, never
  dropped (D-93).
  **The sync writes back, and only through `calibredb`** (task 4.4, D-133):
  never `metadata.db` directly, never a database, never the start date; it
  talks only to the app's URL (`POST /api/calibre/sync`,
  `src/db/calibre-sync.ts`). Reads and listens are not written until the books
  cutover (`CALIBRE_SYNC_READS`). From then a read's date goes the side that
  changed, the Ledger's when both did (D-184), compared with
  `calibre_sync_reads`, which has no foreign key so that the cutover's load
  keeps it. Tags load as `books.subjects` and comments as `books.summary`,
  from the sync alone; the ISBN loads nothing until `books.isbn` is approved.
  **A book removed from Coming out comes back** through the sync, on the row
  it had (task 5.7c).
  **The one exception: a title or author you typed** (task 5.56, D-251).
  `books.title_by_hand` and `books.author_by_hand` mark a name as yours: no
  sync, backfill or refresh replaces it, and it is never written into Calibre.
  `book_source_names` holds what each source calls such a book. Write a name
  only through `setBookName`, `useSourceName` and `undoBookName`, and `hidden`
  only through `keepBookName` and `unkeepBookName` (`src/db/book-name-writes.ts`), under
  the add lock and the book's. A title and author another live book has is
  refused (D-61), and a name write never renames an author's slug. Whether a
  name differs is derived, never stored (`bookNameDifferences`).
- **Calibre owns a book's groupings and its id; its page count is
  Hardcover's first** (task 1.18b, D-90, D-91; task 1.14c, D-130). **[notes]**
  `universe_id` and `universe_position` come only from `#superseries`; the
  workbook's universe tabs only write `universe_follows`. `#subseries` is
  `book_subseries` under the book's series, with `subseries_position`. A page
  count is, in order: a `hand` row's, Hardcover's book-level count, the
  matched edition's, Calibre's `#pages`; Add books keeps the same order. Word
  counts stay Calibre's (D-87). `books.calibre_id` is unique where set and is
  matched first, so a renamed book stays one book. A universe with no book and
  no follower is dropped. `keep` in `calibre_missing.csv` survives every run.
- **Calibre owns a book's genres** (task 1.18c, D-90, D-91). **[notes]**
  Extract writes `book_genres(book_id, genre)`, the full dotted path, one row
  per pair; a book Calibre gives none has no genre. The cascade up the path is
  derived, never stored (`book_genre_tree`, D-98). Every reader takes genres
  through `book_genre_levels` (D-149), never by splitting a path in the app.
- **A book nothing knows waits for the owner's look** (task 1.20, D-94).
  **[notes]** Extract holds a workbook book with no `hardcover` or `hand` row
  in `book_details.csv` and no Calibre id: no `books` row and none of its
  dependent rows, until `keep` in `etl/data/book_hold.csv`, which survives
  every run. A held book is still looked up and matched
  (`seed/held_books.csv`). A book Calibre created, or one added in the app, is
  never held.
- **A book with no Hardcover id is backfilled in the app, filling only what is
  empty** (task 4.2, D-94, D-99, D-139; owner, 2026-11-13). **[notes]**
  `backfillBooks` (`src/db/backfill.ts`) is a dry run unless `dryRun: false`.
  A match sets `hardcover_id`, and `page_count`, `cover_url` and
  `published_year` only where NULL; series and position fill nothing (D-87). A
  match is written only while the book is as it was read; a proposal or two
  matches fill nothing and are listed. It reaches the live database only
  through the deployed app (D-18), and only the Calibre sync calls it.
- **Hardcover says how many main books a series has and whether it is
  complete** (task 5.43, D-224). **[notes]** `hardcover_main_books` and
  `hardcover_complete` on `book_series` are facts from a source, never
  derived; both NULL means Hardcover doesn't know the series, and
  `total_books` (set only by extract) is the fallback. A series takes the
  Hardcover series of its own name, never the featured one alone; the pick
  most of its books share wins and a tie is none (`pickBookSeries`,
  `pickSeries`; `pick_book_series` in `etl/enrich_books.py`: keep the two in
  step). A series with no pick is left as it is, and each book is asked at
  most once a week.
- **An add finds a series by its name, never by the slug of it** (task 5.19,
  D-276). **[notes]** Every add goes through `createBooks` (`seriesFor`),
  which compares `seriesNameKey`. **Two series with one name:** the book goes
  to the one whose author is the book's, when exactly one is; else the add is
  refused, writing nothing (`AmbiguousSeries`, 409). A series id sent with a
  name counts only when a series has it under that name.
- **A release date says where it came from** (task 5.57, D-252). **[notes]**
  `releases.source` is `hardcover` or `hand`, NULL with no date; an add to
  *Coming out* names both or sends `date: null` (`parseReleaseDay`; anything
  else is a 400). A typed date is never overwritten: only *Use Hardcover's
  date* (`swapReleaseDate`) takes the other one. A Hardcover 1 January or 31
  December is the year alone: stored as given, derived when shown
  (`YEAR_ALONE`, `isReleased`). `was_date` and `moved_on` are the last move
  Hardcover made, both or neither, written by the weekly check
  (`refreshReleases`), which asks each book at most once a week and writes no
  date before every answer is in. The add's undo checks the source with the
  date and puts back what was `restored`.
- **One issue row per comic.** `issues` is what exists — one row per label, id a
  slug of the label, never a run position. `run_issues(id, run_id, sequence,
  issue_id, type, notes)` is where it sits in a run; `type` and `notes` belong to
  the placement. The same issue in four runs is one `issues` row and four
  `run_issues` rows. Credits key on `issues.id`. Totals above a run count
  `DISTINCT issue_id`; never SUM run totals across runs.
- **One placement per (run, issue).** `run_issues` is UNIQUE on `(run_id,
  issue_id)`; extract drops a repeated label in one run and reports it (`repeat
  placement dropped`). Rereads inside a run do not come back (D-19): a planned
  reread is a note on the placement, and a run's issue count is its distinct
  issues. 0.8a keeps the UNIQUE. Re-adding an issue whose placement was
  soft-deleted restores that row, never inserts beside it (0.4).
- **Read state is per run.** `issue_progress` keys on the placement
  (`user_id, placement_id` → `run_issues.id`), never on the issue. Reading an
  issue in one run leaves it unread in every other run holding it. Nothing
  propagates a mark. "Read before, in which runs" is derived from the
  `issue_read_runs` view and shown as a hint on the row; it never checks a box.
  Block/track rollups count an issue read when any placement of it in that
  scope is read. data model 2.14.
- **Catalog and progress are separate.** `issues` is what exists, `issue_progress`
  is what Justin read. Never add a read or plan flag to a catalog table. The
  Ledger is single-user (D-91): today's progress tables are keyed
  `(user_id, entity_id)` until 6.18 drops `user_id`, and a new table or column
  carries none.
- **A run's writers and artists are derived, never stored.** `runs` has no
  `writer` or `artists`. Read them from `run_credit_line` (creators on ≥25% of
  the run's credited issues, max three), built from `issue_credits` via
  `run_creators`. There is no hand-typed fallback — to fix a credit line, fix
  the issue credits.
- **The comics Up next queue is an ordered list, not a plan** *(table arrives
  with task 1.10)*. `run_queue (user_id, run_id, ordinal)` has no years,
  quarters or capacity, and never gets them; that is `reading_plan`'s job for
  books. The order is authored and stored. What a queued run's state is
  (unstarted, in flight, done) is derived through `run_queue_state` and never
  written to the queue. Nothing removes a queue row except the user.
  data model 2.16.
- **The listen queue is an order too** (task 5.14, F-59). `listen_queue
  (book_id, position)`, no `user_id` (D-91), contiguous from 1 with a
  deferred UNIQUE like `run_queue`'s; never a format on `reading_plan`.
  Write it only through the listen-queue helpers in `src/db/listen-writes.ts`
  (`queueListen`, `moveListen`, `removeListen`, `restoreListen`). Entering
  Listening, Read, DNF or Parked (`saveBookStatus`) takes a queued book off in the same
  transaction, and `undoBookStatus` puts it back where it was; a Read book
  re-dated stays queued; *Remove*'s undo leaves a book parked since off
  (task 5.18). A soft-deleted book keeps its row and every read
  filters it out. `load` empties it through `books`' `CASCADE`.
- **A why is authored, so it is stored.** `runs.why_source` is `hand` or
  `claude`. `hand` means Justin wrote or edited it and nothing automated may
  replace it. `claude` means a Claude draft accepted as-is; it may be
  re-proposed for review, never silently rewritten.
- **A plan entry's year is derived from its period, never stored beside it**
  (task 1.7). `reading_plan.period` is one text column — `2027-Q1`, `2027` or
  `on_deck`; there are no months (D-38) — and the year is `left(period, 4)`. An entry with
  a bare year is legitimately unscheduled; the plan starts empty and is built in
  the app (D-13: extract skips the workbook's To-Read tabs unless
  `--with-plan`); an entry whose year and quarter could disagree is a bug the
  schema should not allow. Read year/quarter/level through the `plan_period`
  view, never by parsing in the app.
- **A to-read book sits at one of four levels** (D-37, task 1.7): a quarter
  (ordered), a bare year (unordered), On deck (`on_deck`: no year, ordered,
  D-210) or Someday, which is every `to_read` book with no plan row: derived,
  never stored. **[notes]** Read a level through `to_read_level`; a reader that
  lists On deck reads `listed_level`, which adds planned rereads (D-218).
  `reading_plan.ordinal` is contiguous from 1 within a quarter and within On
  deck, NULL exactly on a bare year. Write periods and ordinals only through
  the plan helpers in `src/db/plan-writes.ts` (`placeInPlan`, `placeMany`,
  `movePlan`, `takeOutOfPlan`, `reorderQuarter`, `moveInQuarter`,
  `moveToSomeday`, `restoreToPlan`); from another file, a move is `planMove`.
  **An add to On deck, a year or a quarter moves a To read book planned elsewhere** (D-300,
  `writeDestination`): it leaves every other period, and the add's undo puts each row back (`moved`).
  A quarter's carry (`carryEndedQuarter`, `src/db/plan-quarter-writes.ts`) writes its own rows.
  **A move off Read takes the reread row
  out** (`saveBookStatus`, D-274): To read or DNF from any period, *Read again*
  from On deck alone. **A book joins a quarter only while it is open** (task
  5.34, D-210, D-211; `src/lib/plan-open.ts`): a later one throws
  `ClosedQuarter`, answered with a 409 by every route that writes the plan;
  undos, reorders and the preview's rolled-back move are never refused. **A row
  whose read is finished stays where it was read** when the book is started
  again (`plan_finished`, D-280): nothing carries it, and it counts as read. **A
  finish never places a next book that isn't out, and nothing offers it as next**
  (`books_not_out`). *Done
  planning* is a `quarter_planned` row, for an open quarter only (D-212);
  whether planning is due is derived. **`reading_plan.added_at`** is stamped as
  a row enters its period, never on a reorder, and every undo puts it back
  (D-220).
  **Below Someday sits Unlisted** (task 1.21, D-83, D-86): `status =
  'unlisted'` has no level and is on no plan, status screen, dashboard, year
  total or *Everything*. The status control never sets it
  (`SETTABLE_STATUSES`); the notes list the only writers, and the parked
  review sets it from Parked only (`UNLISTS_FROM`). An add to Someday or On
  deck moves it to `to_read`; a shelf leaves it.
  **Beside it sits Parked** (task 5.15, D-105): set only by `saveBookStatus`,
  only from To read, Reading or Listening (`PARKS_FROM`). `parked_on` is set
  exactly while Parked. Parking takes the book off every plan row and the
  listen queue in the same transaction, and `undoBookStatus` puts each back.
  *Parked mid-read* is derived (`isParkedMidRead`). An add to Someday or a plan
  level moves it to `to_read` (`writeDestination`); `queueListen` refuses it.
  **No undo puts a Parked book back in a plan or on the queue** (task 5.18):
  it refuses with a 409, changing nothing. The listen lock (`lockListen`) is
  always taken last, after any book, status-row or plan lock.
- **Blocks group runs inside a track; eras section issues inside a run.** Both
  are tables, both are optional, and both are ordered — `blocks(track_id,
  number, name?)` and `eras(run_id, ordinal, name)`. Era membership goes on the
  placement (`run_issues.era_id`), not the issue. A block is a position, so
  it is numbered and may be unnamed. An era is a story, so it is named. A run
  with no block renders a two-rail telescope; a run with no eras renders a flat
  spine. Neither is an error.
- **A date is stored with its precision, and the two cannot disagree.**
  `issue_progress.completed_at`, `book_status.finished_on` and (from 1.5)
  `read_events.finished_on` are each paired with a `*_precision` of `exact`,
  `approximate` or `none`, and the date is NULL exactly when the precision is
  `none`. A read with no known date is `none`, never `now()`. A year-only finish
  is `approximate` (its July 1st), never `exact`. Anything computing pace ignores
  `none`, and anything sorting by a finish date puts NULLs last. A calendar day
  in `completed_at` is stored as its `America/New_York` midnight, *today* is the
  Eastern day, and every date is shown in Eastern (1.16, D-67). data model 2.17.
- **A book's finish year is derived from `finished_on`** (task 1.5, D-21). 1.5
  dropped `finished_year`, and it never comes back; every reader takes
  `extract(year FROM finished_on)`, and a `read` book with precision `none` is
  the *No year* group. **Years count reads, not books** (D-65): read the year
  through the `book_reads` view (every `read_events` row, plus a `read` status
  with no log row), so a reread counts in its own year and the first keeps its.
- **Reads are a log** (task 1.5, product #22). **[notes]** `read_events` holds
  one row per finished read, of a book or a placement (never the issue),
  exactly one of them. `book_status` is the current-status projection over it,
  written only through `saveBookStatus`; leaving `read` keeps the finish date.
  **A book's latest read is its latest finish** (D-191): every reader sorts
  `finished_on DESC NULLS LAST, id DESC`, never by the newest row, and
  `book_status`'s finish is the latest read's after every write. A past read
  goes through `logPastRead`, with no rank. Comic reads don't write
  `read_events` yet. **A listen is a read** (task 1.23, D-85, data model 2.22):
  finishing from `listening` appends `format = 'audio'`, every other read is
  `text`; count listens through `book_reads.format`, never a stored count.
- **Every table is in the export.** `GET /api/export` reads its tables from
  `src/db/export-tables.ts`. A task that creates a table adds it there in the
  same PR (`USER_TABLES` if it has a `user_id`, which no new table does after
  D-91; `users` stays out, D-17);
  `test/export-tables.test.ts` fails on any table left out.
- **What you own is a fact about your copy, and a book can have several**
  (tasks 5.17, 5.53; D-132, D-152, D-249, D-255). **[notes]** `book_copies`: a
  row is one copy (`physical` or `audio`), unique on book, format and name,
  case aside; never a column on `books`. The ebook is `books.calibre_id` being
  set, never a row. **What you own counts `state = 'own'` alone, one answer per
  format.** **`want` is a copy you'd like** (`wantCopy`): it changes no status,
  plan or count, not even for a book the add created; `makeOwned` turns it into
  the one you own and gives a book with no status `unlisted`. **No unnamed
  wanted copy sits beside an owned one of its format**, and an undo that would
  leave one refuses. Write copies only through the helpers in
  `src/db/book-copy-writes.ts` (`addCopy`, `renameCopy`, `removeCopy`, `setOwned`,
  `wantCopy`, `gotCopy`, `makeOwned`, `undoCopyChange`; also `writeDestination`
  in `src/db/book-add-writes.ts` and `undoCopies` in `src/db/book-add-undo.ts`),
  under the book's lock, books in id order; a soft-deleted book
  takes no writes. An undo deletes only what the add wrote and refuses once a
  copy is named or a read names it. *Remove* on Coming out refuses a book with
  any copy. Removing a copy deletes its row (it is no catalog row). **A read can
  name its copy** (`read_events.copy_id`, `ON DELETE SET NULL`): only a listen,
  and only an audiobook copy you own of that book; any other is a 400 (D-258).
- **Soft delete only.** `deleted_at IS NULL` on every read. A hard delete on
  `runs` cascades to issues and prereq edges. That includes `run_issues`
  (R3-06): removing an issue from a run soft-deletes the placement, because a
  hard delete cascades to its `issue_progress` row and drops reading history.
- **`postgres.js` needs `prepare: false`** — Neon runs a transaction-mode pooler.
- Raw SQL in the `src/db/*-queries.ts` modules for anything joining views; Drizzle builder for
  writes, except a write that must be one round trip and all-or-nothing (the
  range mark), which may be one raw SQL statement in a `src/db/*-writes.ts`
  module (D-57, D-282).
- Run IDs are hand-authored slugs (`hickman-ff`). Never regenerate them.
- Runs with `placeholder = true` are forward-declared prereq targets. Hide them
  from run lists; keep their edges.
- Enrichment scripts never overwrite a hand-entered value.
- **Every add flow offers search or freeform, and ends in a real row.** Match
  the user's own catalog first, then the API, or let them type it. Either path
  creates (or reuses) the `issues` / `books` / `titles` row, then writes the
  placement, shelf, status or plan row that points at it. Freeform issue labels
  go through the bulk-entry parser. data model 2.15. Watch is the exception:
  TMDB search only, and when TMDB fails or finds nothing the screen offers
  **Save to inbox** (a Watch capture note) instead of a freeform path (D-28).
- Shelves hold books or titles, never runs, and never both at once —
  `shelves.kind` is `books` or `titles`, with `shelf_books` / `shelf_titles`
  each carrying a real non-null foreign key. Don't reintroduce a polymorphic
  `shelf_items` table: a nullable-FK row needs a `num_nonnulls` check to stay
  honest, and every read needs a CASE. Two narrow tables cost one join and
  nothing else.
- The watchlist tracks seasons, never episodes. Show state is derived from
  `season_status` via the `show_progress` view — never write a show-level status
  to `title_status`, with two exceptions: `dropped` and `parked` (`kind = 'tv'`;
  task 8.1, D-105), which `show_progress` reads first. A show's row otherwise
  has a NULL status and holds only its rating and notes (2.20). Films use
  `title_status` directly; `title_status_status_check` enforces both, through
  the row's `kind`, which the `(title_id, kind)` foreign key holds to the title's.
  No watch table has a `user_id` (D-91). A watch date (`watched_on`,
  `started_on`) is the Eastern day (D-67), NULL when unknown.
- Franchises are facts about the work (TMDB collections plus curation); shelves
  are the user's opinion. Different tables, don't merge them. **Write a
  franchise only through `src/db/franchise-writes.ts`** (task 8.5, D-231):
  `parent_id` nests one level (a parent with a parent, or a franchise with
  children, is refused); one franchise per TMDB collection; a collection's
  *Create* holds every film of it, in release order, adding the ones the
  Ledger lacks as `to_watch`. `franchise_titles.release_ordinal` is
  contiguous 1…N and `chronology_ordinal` 1…M over the titles placed, NULL
  *unplaced*; both are kept so under the franchise row's lock
  (`setMembers`), not by a constraint. Taking a title out deletes its row
  (D-168's rule for shelves). A franchise keeps the row of a title removed
  since, so a reader that lists its titles filters `titles.deleted_at`, as
  `franchise_progress` does.
- **A universe is a fact about the work; following is the user's choice**
  (task 1.15, D-42, D-43). **[notes]** A book is in one universe at most, and
  which books are in it is Calibre's `#superseries` alone (D-90). A follow's
  `state` is authored and stored in the five `*_follows` tables, never derived
  from reads and never on a catalog table; new ones carry no `user_id` (D-91).
  A finish in the app from Reading or Listening (`saveBookStatus`; D-117, D-127,
  D-224, D-226) sets only the narrowest of subseries, series and universe that
  has a live book left to `reading`, in the finish's transaction; if that one
  is `off`, nothing wider is followed. No extract, load or sync follows
  anything (one exception: 5.38b's one-off backfill, D-220). *Not following* is
  a stored `off` on those three, a deleted row for an author or a shelf. *On
  hold* and how much is read are derived (the `*_progress` views, D-118). **A
  reread pass is a day on the follow** (`reread_from`, D-227 (4)), written only
  through `setFollowPass`; its count is derived. Extract makes a group a
  universe only through `UNIVERSE_GROUPS` or a Calibre superseries of that
  name; any other is reported, never guessed.
- `etl/extract.py` is the migration from the workbooks. Changing its output
  format means re-running against both `.xlsx` files and diffing the CSVs.
- **Migrations that drop or retype a column ship a down file.** `drizzle-kit`
  writes forward-only SQL. A migration that drops, retypes or merges columns also
  adds `drizzle/down/<tag>.sql` by hand, and its task test runs up → down → up
  asserting row values, not just that it ran — including that a precision-`none`
  row is still `none` with a NULL date afterwards. `drizzle/down/0004_date_precision.sql`
  shows the file shape but is **not** the standard: it is lossy by design (undated
  reads come back as `exact` `now()`), which was acceptable only because the
  database was disposable. Do not copy that part.
  Hand-edit the generated file when a retype needs `USING`. Verify with
  `npm run test:db:reset`, which runs `drizzle-kit migrate`, not `db:push`.
