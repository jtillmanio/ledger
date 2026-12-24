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

- **Derived data is never stored.** Readiness, completion percentages, track
  rollups, and capacity live in `etl/views.sql`. If you find yourself adding a
  `completed_count` column, stop — it belongs in a view.
- **A run's series text and years are derived, never stored.** `runs` has no
  `series_issues`, `start_year` or `end_year`. The `run_span` view builds the
  series text from the issue labels (grouped by series and volume, ranges
  collapsed) and the years from the earliest and latest `issues.cover_date`.
  Read them through `run_span`; never format them in the app and never add them
  back as columns. `dated_issues < issue_count` means the span is incomplete.
- **Issue metadata and whys come from sidecar files, not the workbook.** They sit
  beside `etl/data/volume_map.csv` and survive every re-extract:
  `cover_dates.csv` (label; `source` metron|hand; the on-sale `store_date` with
  `store_date_source`, a full day, task 3.5), `issue_details.csv` (label;
  story title with `story_title_source`, story arc with `story_arc_source`,
  cover URL), `issue_credits.csv` (label,
  creator, role; `source` metron|hand), `label_review.csv` (label → proposed
  label; `decision` accept|reject), `why_review.csv` (run id; `decision`
  accept|edit|keep) and `creator_aliases.csv` (alias → the creator name credits
  use, hand-kept: `Walt Simonson,Walter Simonson`; extract resolves credits and
  the sheet-writer check through it, and `sidecars:fix` gives an aliased hand
  credit Metron's id and spelling). `npm run sidecars` also writes
  `creator_review.csv`: hand credits and sheet writers whose name is close to a
  Metron creator, `decision` accept|reject; an accepted row counts as an alias,
  and nothing is matched on similarity alone. `etl/enrich_comics.py` writes the
  first four and never overwrites a `hand` value; a `(label, role)` pair with
  any hand credit is left alone entirely.
- **A label changes only through an accepted label review.** Enrich proposes
  Metron's canonical label; extract applies a rename only when `decision` is
  `accept`, and enrich rekeys every sidecar to the new label on its next run.
  Nothing ever writes back to the workbook.
- **A book is its title and author; two merge only through a merge decision**
  (task 1.13, D-25a, D-68). Extract compares both after `clean()` and `key()`,
  so one title under two authors is two books. `etl/data/book_review.csv`
  (`kind` book|author|series, `a`, `b`, authors, tabs, `reason` same title|
  similar, `similarity`, `keep`, `decision` merge|separate) is written by
  `npm run extract`: it proposes pairs (≥ 0.5 trigram similarity, D-92, never names
  that differ only by a number), keeps every decision, and applies only `merge`,
  before the load, so the merged-away spelling never becomes a row. Books by
  two authors pair only on an identical title (`same title`), where `keep`
  names the surviving author. `keep` counts only with a `decision`: an
  undecided row is rebuilt each run, and a decided row whose names have left
  the workbook stays and is reported as `stale review`. A title seen with no
  author joins the one authored book with that title, stays a book of its own
  when there is none, and is reported in `unresolved.csv` when there are
  several. A title cell is read as the text typed: a cell Excel stored as a
  date is `m/d/yy` (*11/22/63*), a number has no `.0` (task 1.14).
  `etl/data/book_details.csv` (title, author → `hardcover_id`, `page_count`,
  `edition_page_count`, `cover_url`, `published_year`; `source` hardcover|hand;
  `hardcover_series`, `hardcover_main_books`, `hardcover_complete` for a book
  in a series, task 5.43; 1.14's
  `open_library_id` and `openlibrary` rows until a run replaces them) is
  written by `npm run enrich:books` (task 1.14b, D-94, D-99) from Hardcover,
  found by the book's Calibre ISBN, else one title-and-author search, and
  folded in by extract into `books.hardcover_id` and the rest:
  `published_year` fills only where the workbook has none, and a page count
  never becomes a word count. A `compilation` never matches. A near spelling
  Hardcover finds (≥ 0.5 trigram similarity, or a `: subtitle`, never the same
  words reordered; D-92, D-99) is a `book` row with `reason = hardcover` (`a`
  the workbook's spelling, `b` Hardcover's), kept undecided while the workbook
  has `a`, as 1.14's `open library` rows were; `merge` renames the book, and
  the next enrich run rekeys `book_details.csv`. A book two Hardcover books
  match is never ranked: `etl/data/hardcover_review.csv` lists each candidate,
  and the owner's `pick` makes the next run match it (D-99). The workbook loads no
  read state (D-41): `seed/workbook_reads.csv` lists its reads for hand entry
  and is not loaded, with one exception (task 3.4b, D-150): a Top Books rank
  goes onto that book's read in that year in `seed/read_events.csv`
  (Calibre's reads; the title found as any authorless sighting is, the year
  by the finish), each year renumbered 1…N, and a rank that finds no book,
  several books, no read or two is reported in `unresolved.csv`, never
  dropped. **A rank belongs to a read** (`read_events.year_rank`, D-101): a
  year's ranks are contiguous from 1 over its ranked reads, written only
  through the rank helpers in `src/db/writes.ts`: `rankRead`, and a re-date
  that moves a ranked read to another year or to no date, which takes it out
  of its old year in the re-date's transaction (`leaveYear`, task 3.4c,
  D-169). Every write that can move a rank takes the per-user ranking lock
  first, then the book's (`inTx`); a read with no date has none. A To-Read tab for 2028 or later is speculative and loads
  nothing (`SPECULATIVE_FROM`, owner 2026-10-19): no book, status or plan row;
  `seed/workbook_plans.csv` lists its titles and is not loaded. A placeholder
  title (`Untitled`, `Untitled 2`, `TBA`, `TBD`; `PLACEHOLDER_RE`, owner
  2026-10-26) is no book either, wherever a book would load (the master list,
  the To-Read tabs before 2028, Coming Out; the author tabs load no books
  since D-201, and only follow what they are):
  `seed/workbook_placeholders.csv` lists each such sighting and is not loaded.
- **Calibre is the source of truth for a book's data and its reads** (task
  1.18, D-73, D-83, D-87, D-88). `npm run calibre` (`etl/calibre.py`) reads a
  temp copy of the library's `metadata.db` read-only, finds custom columns by
  lookup name, and writes one sidecar, `calibre_books.csv`, keyed by Calibre's
  title and author: words, series, index, ISBN, tags, type, the read flag, the
  date read (its Eastern day, or a year) and its precision, and what
  Hardcover said of the series (`confirmed`; `hardcover` where it differs;
  1.14b, D-99).
  **The sync writes back, and only through `calibredb`** (task 4.4, D-133):
  `npm run calibre:sync` (`etl/calibre_sync.py`) reads the same temp copy,
  sends every Calibre book to `POST /api/calibre/sync` (`src/db/calibre-sync.ts`:
  Calibre wins on a book's data; from the books cutover a read's date changed
  on either side goes the side that changed, the Ledger's on both, task 4.4c,
  D-184, compared with what the last run left on both sides in
  `calibre_sync_reads`, keyed on Calibre's id with no foreign key so the
  cutover's load keeps it; a Calibre read on a book the Ledger has none of,
  and a listen Calibre dates that the Ledger lacks, come in once a record says
  the Ledger had none),
  and writes what the Ledger holds into Calibre with `calibredb set_metadata`
  (through the content server on localhost while Calibre is open, else the
  library folder): `#read`, the date-read column (the latest read's finish,
  its day at noon Eastern; a `none` finish clears it; a date Calibre shows as
  a year alone is in step with any Ledger finish in that year, and a day or a
  month-and-year value compares by day, task 4.4b), the date-listened column
  (`#listened_date`, `--listened-column`; the latest `audio` read's finish,
  written as the date read is, cleared when the book has no dated listen; task
  4.4c, D-184), `#ledger_status` and `#owned` (5.17's formats). Never the
  start date, never `metadata.db`
  directly, never a database: it talks only to the app's URL. A column the
  library lacks is named and skipped. Until the books cutover (1.26) the reads,
  the listen's date with them, are not written (`CALIBRE_SYNC_READS`), since
  extract still loads Calibre's.
  Calibre is its only source: no `hand` rows. A changed book is rewritten in
  place, a removed one goes, a new one is appended, a run over an unchanged
  library changes no byte, and each run prints what changed since the last. A
  near spelling (≥ 0.5 trigram similarity, or one title the other plus a
  `: subtitle`; D-89), or one title under
  another author, is a `book_review.csv`
  row with `reason = calibre` (`a` the workbook's, `b` Calibre's, `keep`
  pre-filled with Calibre's), and the Calibre book is held until it is decided:
  the only Calibre decision there is. Extract folds it in after every workbook
  value, and Calibre wins: its `stated` word count and its series replace the
  workbook's (a workbook series left with no book is dropped, or reported if
  it is followed); a book only Calibre has is created at `unlisted` and listed in
  `seed/calibre_created.csv` (not loaded); a book Calibre marks read or dates
  is a `seed/read_events.csv` row and makes the status `read` (a year alone is
  July 1st `approximate`, a date shown without its day `approximate`). What
  disagrees is reported, never dropped (D-93): a workbook count more than
  10% off, a different workbook series, a different book type and Hardcover's different series go to `calibre_changes.csv` (Calibre won; nothing
  to do), and a second read of one book goes to `unresolved.csv` (that read is
  not loaded). `unresolved.csv` lists only what needs the owner. Comics are skipped; comments
  stay out of the CSV. Extract loads no tags or comments: the sync stores
  Calibre's tags as `books.subjects` and its comments, as plain text, as
  `books.summary` (task 3.5, TASK-078; none is NULL, Calibre winning), and
  the ISBN loads nothing until `books.isbn` is approved.
  **A book removed from Coming out comes back** (task 5.7c): where no live book
  matches, the sync looks for a removed one by its Calibre id, its title and
  author (`cleanKey`, not the adds' `lower()`) or a source's name, and restores
  that row. A near spelling of a removed book is not held: it is a new book.
  **The one exception: a title or author you typed** (task 5.56, D-251,
  amending D-87). `books.title_by_hand` and `books.author_by_hand` mark a name
  as yours, and no sync, backfill or refresh replaces it.
  `book_source_names(book_id, source, title, author, hidden)`, `source`
  `hardcover` or `calibre`, no `user_id`, is what each source calls the book,
  kept only for a book with a typed name (owner, at TASK-288's plan gate):
  `hardcover` from the add that typed it (`HardcoverItem.hardcoverTitle`,
  `hardcoverAuthor`), `calibre` from the sync, inserted, or updated only when
  Calibre's name changed, which clears `hidden` (*Keep mine*, written only
  through `keepBookName` and `unkeepBookName`, which hide a source's title and
  author together, TASK-290), and from a name
  typed on a book Calibre has (`setBookName`, from the name it had; a book with
  a Hardcover id that Calibre lacks keeps that name as its `hardcover` row, so
  the sync still finds it, TASK-289). The sync
  matches a Calibre book on those names too, after its Calibre id and an exact
  title and author (an exact one wins over another book's source name, and the
  run's notes name that book; `LedgerIndex`), so your title never makes a
  second book; the book's other data still follows Calibre. Write a name only
  through `setBookName`, `useSourceName` (*Use Hardcover's*, *Use Calibre's*:
  the source's name, its mark cleared, so later syncs update it again) and
  `undoBookName` (`src/db/writes.ts`), under the add lock and the book's; a
  title and author another live book has is refused, naming it (D-61), and so is
  the book's own author spelled another way: an author is one slug, and a name
  write never renames one (TASK-289). Whether
  a name differs is derived, never stored (`bookNameDifferences`,
  `src/db/queries.ts`: a marked field, case aside, `hidden` rows left out).
  Calibre's columns stay D-133's: your title is never written into Calibre.
- **Calibre owns a book's groupings and its id; its page count is
  Hardcover's first** (task 1.18b, D-90, D-91; task 1.14c, D-130).
  `calibre_books.csv` also holds Calibre's `calibre_id`, `pages`, `superseries`
  and `subseries`, each grouping with its index (Calibre series-type columns; `--superseries-column`, `--subseries-column`,
  `--pages-column`). `#superseries` is the universe: `universe_id` and
  `universe_position` come only from it, and the workbook's universe tabs and
  groups only write `universe_follows`. `#subseries` is `book_subseries(id, name,
  series_id)` under the book's series, with `subseries_position`; one name under
  two series stays with the first, and is reported. A book's page count is, in
  order: a `hand` row's in `book_details.csv`; else Hardcover's book-level
  count (`page_count`, its default edition's, usually print); else the count of
  the edition Calibre's ISBN matched (`edition_page_count`); else Calibre's
  `#pages`, which is estimated from the ebook and runs above print. An
  `openlibrary` row's count is no source (Open Library is gone, D-94). Add books
  (1.4f) keeps the same order, the book's count before the edition's, and so
  will 4.4's sync. Word counts stay Calibre's (D-87). `books.calibre_id` is
  unique where set: calibre.py matches a seed book on it first, so a book renamed in Calibre stays one book under the new
  title (a workbook book through a `calibre rename` row in `book_review.csv`,
  decided `merge`, keeping Calibre's spelling). In `unresolved.csv`: a workbook
  universe membership Calibre doesn't share, a followed universe Calibre gives no
  book (the follow stays), a subseries under two series or with no series, and
  two Calibre books on one book (the second loads nothing). A rename back turns
  its `calibre rename` row round in place. A universe no book is in and nobody follows is
  dropped. `etl/data/calibre_missing.csv` (`title, author, tabs, decision`) is
  written by `npm run extract` when Calibre data is given: each workbook book with
  no Calibre id, except one waiting on a `calibre` pair or held for review
  (`book_hold.csv`, task 1.20). `keep` keeps the book
  out of Calibre and survives every run; a book Calibre has now, or the workbook
  no longer lists, leaves the file; the run prints how many are undecided.
- **Calibre owns a book's genres** (task 1.18c, D-90, D-91). `#genre` is
  multi-valued (`--genre-column`): `calibre_books.csv`'s `genres` holds every
  value, the full dotted path as Calibre writes it (`Young
  Adult.Fantasy.Romantasy`), once whatever its case, sorted and joined `; `.
  Extract writes them to `book_genres(book_id, genre)`, one row per pair. A
  book Calibre gives none has no rows. Calibre's genres cascade, and the
  cascade is derived, never stored: `book_genre_tree` (`book_id, genre, depth,
  direct`) lists each book at every level of each path, once, so a book tagged
  `Fantasy.Epic Fantasy` alone is in `Fantasy` too (D-98). Read genres through
  it, never by splitting a path in the app. Every reader takes a book's genres
  through `book_genre_levels` (`book_id, genre, depth, direct, name`; 4.5,
  D-149): `book_genre_tree`'s rows, one spelling per genre whatever its case;
  `name` is a path's last segment, split in SQL. Calibre's genres are a book's
  only ones: 4.5 dropped the workbook's single genre column (TASK-089, D-98),
  so a book Calibre gives none has no genre, on no chip and under NULL in
  `books_by_year`, and extract writes the workbook's genre columns only to the
  listings (`workbook_reads.csv`, `workbook_plans.csv`, `wishlist_review.csv`).
- **A book nothing knows waits for the owner's look** (task 1.20, D-94).
  Extract holds a workbook book with no `hardcover` or `hand` row in
  `book_details.csv` (1.14's `openlibrary` rows don't count) and no Calibre id:
  no `books` row, and none of its status, plan, release, read or genre rows; an
  author or series only held books use waits too, unless a follow names it (an
  author also stays while a series that stays names them). A book Calibre
  created is never held: having it in Calibre is the owner's say-so (TASK-030).
  `etl/data/book_hold.csv` (`title, author, tabs, lookup, decision`;
  `--book-hold`) lists each one, `lookup` naming the Hardcover search
  `enrich:books` makes for it; `keep` loads the book on the next extract and
  survives every run (a kept book gone from the workbook is reported stale), and
  an undecided row is rebuilt each run, so a book that finds a match leaves the
  file and loads. `seed/held_books.csv` (`title, author, series`; not loaded)
  lists the held books for `enrich_books.py` and `calibre.py`, which read it
  beside `seed/books.csv`: a held book is still looked up and matched. The
  hold is extract's, before cutover; a book added in the app is never held.
- **A book with no Hardcover id is backfilled in the app, filling only what is
  empty** (task 4.2, D-94, D-99, D-139; owner, 2026-11-13). `backfillBooks`
  (`src/db/backfill.ts`, `POST /api/books/backfill` inside the gate, a dry run
  unless `dryRun: false`) looks up live books with no `hardcover_id` and an
  author, by the ISBN its caller passes (4.4's sync, from Calibre; `books` has
  no ISBN column), else one title-and-author search decided by 1.14b's rule
  (`src/lib/book-match.ts`, `enrich_books.decide` ported). A match sets
  `hardcover_id`, and `page_count` (the book's count, else the edition's,
  D-130), `cover_url` and `published_year` only where NULL: no column says a
  count was typed, so nothing already there is replaced. A match is written
  only while the book is as it was read: no id since, the same title and
  author, still live. Series and position
  fill nothing (D-87); a differing `series_position` is reported. A proposal or
  two matches fill nothing and are listed. It writes straight into `books`, so
  it reaches the live database only through the deployed app (D-18). The
  Calibre sync calls it after each run (4.4, D-133: by hand or weekly; nightly
  once 4.4d is built); nothing else runs it.
- **Hardcover says how many main books a series has and whether it is
  complete** (task 5.43, D-224). `book_series.hardcover_main_books` (its
  `primary_books_count`: whole-number positions, announced books included)
  and `hardcover_complete` (its `is_completed`, which is true or null: a series
  Hardcover knows is `false` unless it says so) are facts from a source, never
  derived; NULL both means Hardcover doesn't know the series, and
  `total_books`, the workbook's stated total, stays the fallback (set only by
  extract). A Ledger series takes the Hardcover series of its own name, never
  the featured one alone: each book's pick is the series of that name (case
  aside), else the same `seriesKey` (no leading *The*, trailing *Saga*,
  *Series* or *Trilogy*, `&`, punctuation), two such taking the featured one;
  the series takes the pick most of its books share, a tie none
  (`pickBookSeries`, `pickSeries` in `src/lib/hardcover.ts`;
  `pick_book_series` in `etl/enrich_books.py`, the majority in extract's
  `fold_series_facts`). The backfill's last page refreshes every series with
  a live book that has a `hardcover_id`, each book asked at most once a week
  (`hardcover_cache` `book:<id>`), writing only what differs and leaving a
  series with no pick as it is; `enrich:books` writes the three columns into
  `book_details.csv` (`book:<id>` in its cache, a week too) and extract folds
  them into `seed/book_series.csv`, in the table's column order for `\copy`.
- **An add finds a series by its name, never by the slug of it** (task 5.19,
  D-275). `createBooks` (`seriesFor`, `src/db/writes.ts`), which every add
  goes through, compares the name cleaned as the write cleans it, case aside
  (`seriesNameKey`), so *Foo* and *Foo.* are two series though both slug to
  `foo`; a new one takes the slug, or the first `-x` id free. **Two series with
  one name:** the book goes to the one whose author is the book's, when exactly
  one is; else the add is refused, writing nothing (`AmbiguousSeries`, a 409
  with `reason: 'series'`), and *By hand* says why under *Series*. A series
  page's gap row sends its series' id with the name (`handHref`), and that id is
  used only when a series has it under the name sent: a wrong or old id is no
  error, the name decides. The Calibre sync takes the exact name before `key()`,
  which reads the two as one, keeps a book in the series it is in when that fits
  as well, and of two with one name gives any other book the lowest id.
- **A release date says where it came from** (task 5.57, D-252).
  `releases.source` is `hardcover` or `hand` (you typed it), NULL with no
  date; a date with no source counts as typed, and nothing in the app writes
  one. A `hardcover` 1 January or 31 December is the year alone (`YEAR_ALONE`,
  `src/lib/release-date.ts`, task 5.57b): *Coming out* groups it under its
  year, after that year's months, and it is out once the year is over
  (`isReleased`). The stored date is unchanged. An add to *Coming out* names both: `{ kind: 'release', date, source }`,
  or `date: null` alone for *No date yet* (`parseReleaseDay`,
  `src/lib/book-add.ts`); anything else is a 400. The add's undo checks the
  source with the date, and a book restored from *Remove* takes the new date
  and source with no move left from the old one, and that add's undo puts the old
  date, source and move back (`restored` in its entry, task 5.7c). `was_date` and `moved_on`
  are the last move Hardcover made, both or neither. **The weekly check writes
  them** (`refreshReleases`, `src/db/backfill.ts`, TASK-293): on the backfill's
  last page, after the series, and from *Check dates* (`checkReleaseDates`,
  `POST /api/releases/check`), each book on Coming out with a `hardcover_id` is
  asked at most once a week (`hardcover_cache` `release:<id>`, the book's date,
  not an edition's). A moved date is saved with the one before it and the Eastern
  day; a missing one is filled in, no move; none from Hardcover keeps yours. A
  typed date is never written: its difference is derived from the cached answer
  (`wantedReleases`), and only *Use Hardcover's date* (`swapReleaseDate`) takes
  it, marking no move. Every answer is in before a date is written.
  Hardcover's date is an ISBN's edition's before its book's; a malformed one
  is none. A 1 January or 31 December from Hardcover often stands for the year
  alone: it is stored as given, and that it does is derived when shown. `load`
  marks the workbook's dates `hand`.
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
  Write it only through the listen-queue helpers in `src/db/writes.ts`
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
  (ordered), a bare year (unordered, counts against that year), On deck
  (`on_deck`: no year, ordered since task 5.33, D-210) or Someday, which is
  every `to_read` book with no plan row — derived, never stored. Read a book's
  level through `to_read_level`. On deck also lists a Read book's planned
  reread (5.26's `reread` row, task 5.39, D-218), ranked with the rest and
  counting against nothing; `to_read_level` never has it, so a reader that
  lists On deck reads `listed_level` (its rows plus that reread, flagged). The dashboard's
  *Up next* and Status' list a reread planned in a quarter or a year too, in its place (task
  5.32, `STILL_TO_READ` in `src/db/queries.ts`). **A move off Read takes the reread row out**
  (`saveBookStatus`, D-274): To read or DNF from any period, *Read again* from On deck alone
  (in a quarter or a year it stays, 5.26); the period closes up and the undo puts it back. Quarters and On deck are ordered:
  `reading_plan.ordinal` is contiguous from 1 within a quarter and within On
  deck, NULL exactly on a bare year (`reading_plan_ordinal_check`), authored and
  stored like the queue's. A book joins the end of the quarter or On deck it is placed in;
  write periods and ordinals only through the plan helpers in `src/db/writes.ts`
  (`placeInPlan`, `movePlan`, `takeOutOfPlan`, `reorderQuarter`, `moveInQuarter`,
  `moveToTop`, `moveToSomeday`, `restoreToPlan`; each serves On deck as a quarter; and `placeMany`, a list of
  books in one transaction with one undo, `undoPlaceMany`, task 5.61). **A book joins a quarter
  only while it is open** (task 5.34, D-210, D-211): the quarter today is in, and the next from
  `reading_settings.plan_opens_weeks` weeks before it starts (`src/lib/plan-open.ts`, derived, never
  stored); `placeInPlan`, and `movePlan` when the book is new to `to`, throw `ClosedQuarter` for any
  later one, and every route that writes the plan answers it with a 409. Undos, reorders and the
  preview's rolled-back move are never refused, and a book already in a now-closed quarter stays.
  *Done planning* is a `quarter_planned(period)` row (task 5.34, TASK-210, D-212), written only for an
  open quarter (`markQuarterPlanned`); whether *Plan the next quarter* is due is derived (`reminderQuarter`,
  read through `planReminder`), never stored. **`reading_plan.added_at` is when a row entered its
  period** (task 5.38c, D-220): the plan helpers stamp `now()` as a book joins a period (`placeInPlan`,
  `movePlan` into a period it isn't in, 5.35's carry), never on a reorder or *Even out*, and every undo
  puts it back through its token's `addedAt`; a loaded row has none. *Recommended* reads it
  (`plan_suggestions`' `rec_*`). **Below Someday sits Unlisted** (task 1.21, D-83, D-86):
  `book_status.status = 'unlisted'`, a book you have but haven't put on your
  list. It is not a to-read level: `to_read_level` reads only `to_read`, so it has no level and
  is on no plan, status screen, dashboard or year total, and the master list's
  *Everything* leaves it out (its own chip, a search and the *Physical*,
  *Audiobook* and *Ebook* owned filters list it; D-152). The progress
  views count it unread. Only an undo writes `unlisted` (and the Calibre
  import, 1.18, and a paste to *Physical copy* or *Audiobook*, which creates
  its new books Unlisted, task 5.17, D-152; and a copy you wanted that you now
  own, for a book with no status row, `makeOwned`, task 5.54; and the Calibre sync, 4.4, for a
  book it creates and for a matched book with no status row that Calibre
  doesn't mark read, so a wanted book leaves Coming out once Calibre has it,
  task 5.7b, D-185), with one status write: the parked
  review's *Unlisted* sets it **from Parked only** (task 5.15, `UNLISTS_FROM`;
  any other status is refused, and its undo puts back `parked` and the day).
  The status control never sets it (`SETTABLE_STATUSES`).
  *Add to Someday*, or an add to Someday or On deck, moves it to `to_read`;
  a shelf leaves it Unlisted. No CHECK constrains the column.
  **Beside it sits Parked** (task 5.15, D-105): `status = 'parked'`, put away
  on purpose, *not now, but not gone*. A status write sets it, and only on a
  book To read, Reading or Listening (`PARKS_FROM`); any other is refused.
  `book_status.parked_on` is the Eastern day it was parked, set exactly while
  Parked (its CHECK), set only by `saveBookStatus`, which also clears it
  (an add's `promote` clears it on an unpark, and the undos put it back). Parking
  takes the book out of every plan row (each quarter closes up) and off the
  listen queue in the status write's transaction, and `undoBookStatus` puts
  each back at its place. The start stays, so *parked mid-read* is derived
  (`isParkedMidRead`), never stored. Like Unlisted it has no level and is on
  no plan, status tab, dashboard, suggestion or *Everything*; its own chip, a
  search and the owned filters (*Not owned* aside) list it, and the progress
  views count it unread. **A Parked book's add to Someday or a plan level
  moves it to `to_read`** and plans it, as it moves an Unlisted one
  (`writeDestination`: `parked_on` cleared with the status, the add's entry
  naming it in `unparked` with its day, the status read again under the plan
  lock so a park that commits meanwhile is kept); the add's undo puts back
  `parked` and the day. The listen queue refuses a Parked book (`queueListen`,
  400). **No undo puts a Parked book back in a plan or on the queue** (task
  5.18): each one that would **refuses, changing nothing** (409), never takes
  the row off, since that row is a later action the undo never recorded.
  `undoInside` (an add's undo) refuses once an unparked book has a
  `listen_queue` row, read under `lockListen` after the status rows and the
  plan lock; `undoBookStatus` back to `parked` (*Unlisted*'s undo, leaving
  Parked's) refuses one with a queue row, read under `lockListen` after
  `lockBook`; `restoreListen` (a queue *Remove* undone) refuses a book parked
  since (`RefusedStatus`, the route's 409); and `undoMoveIn` refuses a book
  gone `parked`, as it refuses `unlisted`. The listen lock is always taken
  last, after any book, status-row or plan lock the undo holds, as a park
  takes them.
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
- **Reads are a log** (task 1.5, product #22). `read_events` holds one row per
  finished read, a book (`book_id`) or a placement (`placement_id`, never the
  issue), exactly one (`num_nonnulls` CHECK); `reread_of` is the same item's
  previous read, the one finished just before it. `book_status` is the current-status projection over it, written
  only through `saveBookStatus`: entering `read` appends a read, `read` on a book
  already read re-dates its latest one, and leaving `read` keeps the finish date.
  **A book's latest read is its latest finish** (task 1.17c, D-191): an undated
  read last, two on one day the later logged (`finished_on DESC NULLS LAST, id
  DESC`), never simply the newest row; every reader of the latest read sorts so,
  and `book_status`'s finish is the latest read's after every write. A past read
  of a book already Read is logged beside its others by `logPastRead`, with no
  rank, and its undo refuses once the book's reads or status have changed.
  Comic reads don't write `read_events` yet; `issue_progress` is their record.
  **A listen is a read** (task 1.23, D-85, data model 2.22): `listening` is
  Reading by ear, one in-progress state with `reading` (switching keeps the
  start), and finishing from it appends `read_events.format = 'audio'`; every
  other read is `text`. Count listens through `book_reads.format`, never a
  stored count.
- **Every table is in the export.** `GET /api/export` reads its tables from
  `src/db/export-tables.ts`. A task that creates a table adds it there in the
  same PR (`USER_TABLES` if it has a `user_id`, which no new table does after
  D-91; `users` stays out, D-17);
  `test/export-tables.test.ts` fails on any table left out.
- **What you own is a fact about your copy, and a book can have several**
  (tasks 5.17, 5.53; D-132, D-152, D-249, D-255). `book_copies(id, book_id,
  format, name, state)`: a row is one copy, `format` `physical` or `audio`,
  whatever the book's status (owning an audiobook is not listening to it), with
  a `name` (*Full cast*; `shelfName`'s form) or NULL; no `user_id`, never a
  column on `books`. Two copies of one format are told apart by name: unique on
  book, format and name, case aside, no name counting as one, whatever the
  state. The ebook is `books.calibre_id` being set (D-90), never a row.
  **What you own counts `state = 'own'` alone, one answer per format** however
  many copies: `listBooks`' filter and line, `bookDetail`, `bookMatches`
  (a paste's *already owned*) and the sync's `#owned`. **`want` is a copy you'd
  like** (task 5.54, D-249): `wantCopy` writes it, and it changes no status, plan
  or count. `makeOwned` turns it into the one you own (*Got it*, `gotCopy`), and
  gives a book with no status `unlisted` in the same transaction; the undo takes
  that back and refuses once the status has changed, the book has a read since
  or a read names the copy.
  **No unnamed wanted copy sits beside an owned one of its format**: no name means
  any will do, so `setOwned` and `addCopy` make it the owned copy (under the
  added name), *Got it* on a named copy deletes it (its undo puts it back with
  its id), `wantCopy` refuses one, and an undo that would leave one refuses;
  a *named* wanted copy stays wanted. `removeCopy` and the undos act on both
  states, `renameCopy` on `own` alone. The Collection page reads both through
  `collection` (`src/db/queries.ts`), its totals the live books, never
  `total_books`.
  Written in `src/db/writes.ts` under the book's lock, so a soft-deleted book
  takes no writes: `addCopy`, `renameCopy` and `removeCopy`, each answering a
  `change` for `undoCopyChange`, and the toggle, `setOwned`, which adds an
  unnamed copy only when the format isn't owned under any name and refuses to
  drop a format with several copies. An add to *Physical copy* or *Audiobook*,
  from *Paste a list* (`addBooks`) or *Search* and *By hand* (`addBook`, task
  5.17b), goes through `writeDestination`: an unnamed copy, once; a book that
  owns the format keeps what it has and it isn't the add's; one whose unnamed
  copy is *wanted* has that copy made the one you own (`makeOwned`, a book with
  no status Unlisted): it is the add's, and the entry's `got` names the book
  and whether the add gave it Unlisted; a created book is Unlisted. **An add to a
  copy you want** (`{ kind: 'want', format }`, TASK-283; every mode) writes an
  unnamed `want` copy for each book with no copy of the format, owned or
  wanted, under any name, and **no status, not even for a book it created**;
  `addBook` answers `has` (`own` or `want`) when it wrote nothing. Both lock
  the books in id order first. The undo of both is `undoCopies`, which deletes
  only the copies the add wrote and refuses once one is named or a read names it;
  a copy in `got` goes back through `wantAgain` (wanted again; its Unlisted
  status goes only while it has no rating, note, finish, start or place), and a
  created book must be a bare Unlisted (owned) or have no status (want). It,
  `undoRelease` and `undoInside`'s other branches (Someday, a plan period, a
  shelf) treat any copy on a book the add created, a wanted one too, as added
  since, and refuse. *Remove* on Coming out (`removeWanted`, not its undo)
  refuses a book you own or want a copy of (`copies`, 409): its soft delete
  would take the copy off the Collection too.
  Removing a copy deletes its row (it is no catalog row).
  **A read can name its copy**: `read_events.copy_id`, NULL when not said,
  emptied when the copy goes (`ON DELETE SET NULL`), so the read stays; the
  removal's undo puts back the copy, its id and the reads that named it. Only
  a listen names one, and only an audiobook copy you own of that book (any
  other is a 400): a finish from Listening (`saveBookStatus`' `copyId`), a past
  listen (`logPastRead`) and *All reads* (`setReadCopy`, `undoReadCopy`),
  each under the book's lock (TASK-281, D-258). Never a rank, a count or a total.
  `load` empties the copies through `books`' `CASCADE`; extract writes
  nothing to them.
- **Soft delete only.** `deleted_at IS NULL` on every read. A hard delete on
  `runs` cascades to issues and prereq edges. That includes `run_issues`
  (R3-06): removing an issue from a run soft-deletes the placement, because a
  hard delete cascades to its `issue_progress` row and drops reading history.
- **`postgres.js` needs `prepare: false`** — Neon runs a transaction-mode pooler.
- Raw SQL in `src/db/queries.ts` for anything joining views; Drizzle builder for
  writes, except a write that must be one round trip and all-or-nothing (the
  range mark), which may be one raw SQL statement in `src/db/writes.ts` (D-57).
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
  (task 1.15, D-42, D-43). `book_universes` and `books.universe_id` are
  catalog, like franchises; a book is in one universe at most. Following a
  series, an author or a universe is a row in `series_follows`,
  `author_follows` or `universe_follows`, keyed `(user_id, <entity>_id)`; a
  shelf (`shelf_follows`, 2.2c) and a subseries (`subseries_follows`, 2.2h)
  have no `user_id` (D-91). `state` is `tracking` or `reading`: authored and
  stored, never derived from reads, and never a column on the catalog table.
  A finish in the app from Reading or Listening (`saveBookStatus`; task 2.2h,
  D-117, D-127; task 5.41, D-224, D-226) sets only the narrowest of the book's
  subseries, series and universe that has a live book neither read nor DNF
  to `reading`, in the finish's transaction: a level with nothing left is
  skipped, whatever its follow; if the narrowest level with a book left is
  set `off`, nothing wider is followed in its place; a wider level is
  followed by hand. Nothing else follows for you (no extract, load or sync),
  except 5.38b's one-off backfill of what you had started, run once at a
  Release (D-220; migration `0047_follow_started_series`, base tables only,
  `ON CONFLICT DO NOTHING`, so a stored `off` or `tracking` stays).
  *Not following* on those three is a stored `off`, which every progress view
  reads as `follow_state` NULL; an author or a shelf has no `off`, and its
  *Not following* deletes the row. *On hold* is `tracking` on something
  part-read, derived at display (D-118). How much is read, and whether it is
  done, come from `series_progress`, `author_progress`, `universe_progress`,
  `subseries_progress` and `shelf_progress`, each with the follow's
  `follow_state`. **A reread pass is a day on the follow** (task 5.50,
  D-227 (4)): `reread_from` on `series_follows`, `subseries_follows` and
  `universe_follows`, the Eastern day *Reread* began it (D-67), NULL with no
  pass; written only through `setFollowPass` (`src/db/writes.ts`), which
  sets it with `reading`, keeps it through *On hold* (a paused pass) and
  clears it with `off`. The pass's count is derived, never stored: the
  three views add `reread_from`, `pass_read` (live books not DNF with a
  `book_reads` finish on or after the day; an undated read never counts)
  and `pass_total` (live books not DNF), and `reread_next` names each pass's
  next book. Extract makes a
  Series-tab group a universe only through `UNIVERSE_GROUPS` (owner,
  2026-10-26) or a Calibre superseries of that name; any other group naming
  nothing is reported, never guessed. Which books are in a universe is
  Calibre's `#superseries` alone (1.18b, D-90).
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
