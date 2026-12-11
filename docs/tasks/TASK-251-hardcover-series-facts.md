---
id: TASK-251
title: 5.43 Caught up (1 of 2) — Hardcover's main-book count and completion for each series
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 4fdec191
---

# TASK-251 — 5.43 Caught up (1 of 2) — Hardcover's main-book count and completion for each series

## Goal

Each series knows, from Hardcover, how many main books it has and whether it is complete, kept current by the sync, so the app can tell a finished series from one still being written without a hand-kept total.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.43 Caught up: waiting for the next one (M17; owner intake 2026-12-10). D-224 (3). Depends on 5.41 (TASK-248, TASK-249) and 4.2 (done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first. TASK-252 is the other half (the *Waiting for the next one* group).
- **Today:** the only thing that says a series is done is `book_series.total_books` (`src/db/schema.ts`), which `etl/extract.py` fills from the workbook's Series tab (`idx.series[eid]["total_books"]`) and nothing in the app edits; every series since has none.
- **Hardcover already gives each book's series:** `src/lib/hardcover.ts` and `etl/enrich_books.py` ask `book_series { position featured series { name } }`. The proposal reads two more series fields there: its count of main (whole-numbered) books and whether it is complete (believed `primary_books_count` and `is_completed`; **unverified**).
- **Stop and ask at the plan gate** (CLAUDE.md, a schema column): first a dry run against the API (`npm run enrich:books -- --dry-run`, or one GraphQL call) shows the real field names and a sample; then the columns, proposed `book_series.hardcover_main_books int` and `book_series.hardcover_complete boolean`, both nullable (no data = NULL). They are facts from a source, like `total_books`, not derived (hard rule 2). A new column on an existing table needs no `export-tables.ts` change and no down file (nothing dropped or retyped).
- **Where they're written:** the extract path (`etl/enrich_books.py` → `etl/data/book_details.csv` → `etl/extract.py` → `seed/book_series.csv`) for the seed, and the app's Hardcover backfill (`src/db/backfill.ts`, `/api/books/backfill`, run by the Calibre sync's backfill step, 4.4) so new series and changes arrive nightly (4.4d). Which series the backfill refreshes and how often is the plan's (proposed: every series with a live book, at most once a week each).
- Architecture: `docs/02-architecture.md` (outside services); `docs/SERVICES.md` (Hardcover; no new key). Data model: `.claude/rules/schema.md`. Decisions: D-224, D-130, D-133.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the Hardcover data behind the `npm test` clause's fixtures (*Hardcover giving 5 main books, not complete*). TASK-252 proves the sections and the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S followed `reading` at positions 1, 2, 2.1 and
3, where 1, 2 and 3 are read and 2.1 is To read, and Hardcover giving 5
main books, not complete, S is under *Waiting for the next one* and in
neither *In the middle of* nor *Completed*; with Hardcover giving 3 main
books, complete, S is *Completed*; with no Hardcover data and a stated
total of 3, *Completed*; with neither, *Waiting*; a live book added at
position 4, To read, puts S under *In the middle of* with it next. In the
browser (0.11) at 390 and 1280px: *Waiting for the next one* is a
collapsed group under *In the middle of* that opens by keyboard, nothing
resolves to `--danger`, axe passes.
- [x] AC-2: Given a recorded Hardcover response (fixture) for a book whose featured series reports 5 main books and not complete, the parser in `src/lib/hardcover.ts` answers `{ mainBooks: 5, complete: false }` for that series, and `etl/enrich_books.py`'s parser answers the same from the same fixture.
- [x] AC-3: Given the backfill run against a mocked Hardcover, a series with a live book gets `hardcover_main_books` and `hardcover_complete` written; a series Hardcover doesn't know keeps NULL; a series' `total_books` is never changed.
- [x] AC-4: Given `etl/data/book_details.csv` carrying the two fields for a series, `etl/extract.py` writes them into `seed/book_series.csv`, and a series without them gets empty cells; `npm run db:generate` produces one migration adding the two nullable columns.

## Out of scope

- The *Waiting for the next one* group and the *Completed* rule (TASK-252).
- Removing `total_books` or the workbook's Series tab read (it stays the fallback).
- Editing a total by hand (D-224, not chosen).

## Files likely touched

- `src/db/schema.ts` and one `drizzle/` migration: the two columns (asks first)
- `src/lib/hardcover.ts`: the query and the parser
- `src/db/backfill.ts`: write the series fields
- `etl/enrich_books.py`, `etl/extract.py`: the seed path
- `test/hardcover-backfill.test.ts`, `etl/test_enrich_books.py`, `etl/test_extract.py`: AC-2 to AC-4

## Verification

- Automated: the tests above; `etl/test_views.sql` and the schema snapshot tests still pass.
- Manual: `npm run enrich:books -- --dry-run` prints the two fields for a known series (The Stormlight Archive: not complete).

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Two `book_details.csv` matches are wrong: *Guards! Guards!* matched Hardcover 469704, "Guards! Guards!: The Play", and *The Eye of the World* matched 474308, "The Eye of the World, Part 2 of 2: To The Blight". 1.14b's `: subtitle` rule (D-99) takes a stage adaptation or a split volume as the book, which skews its page count and cover → docs/05-roadmap.md § 4.7 (new; approved at plan), placed in docs/06-tasklist.md § M16
- What TASK-252 needs to know of the columns: NULL both = no Hardcover data (test `hardcover_complete IS NULL`, since Hardcover sends complete or nothing); `hardcover_main_books` counts announced books (Stormlight 10, five published), so "how many aren't in the Library" is honest only for a complete series; when the columns fill on production and development → docs/tasks/TASK-252-progress-waiting.md § Context
- `.claude/rules/schema.md`'s backfill bullet said "nothing runs it on a schedule", but the Calibre sync calls it after each run (4.4) → .claude/rules/schema.md § A book with no Hardcover id is backfilled in the app (fixed in this PR; approved at close-out)
- Schema review R1 (MINOR): a book Hardcover's answer omits is cached as no series for a week → not tracked: the ids are the Ledger's own matched Hardcover ids, so an omission means Hardcover no longer has the book, not a transient gap
- Schema review R1 (MINOR): a series that loses its pick (a tie, a renamed series) keeps its last facts, and the refresh's write doesn't re-check the stored values → not tracked: documented behaviour ("left as it is"); the values are source facts and the write is idempotent
- Spec and schema review R2 (info): when one Hardcover series' books disagree on its count, extract takes the most common facts and the app the first book's; two Hardcover series of one name count as one in extract → not tracked: only between two refreshes, and the nightly backfill settles the live data
- `seed/book_series.csv`'s new columns are empty until the owner's next `npm run enrich:books` (book_details.csv carries no series facts yet); production fills at the sync's first backfill after Release → not tracked: in the PR's How it was verified and the final report

## Plan

Approved 2026-12-11 (owner, at the plan gate: the columns as proposed, the task kept whole, the follow-up as a new roadmap item).

**The dry run (2026-12-11, one GraphQL call; nothing written).** Hardcover's `series` type has `primary_books_count` and `is_completed` (also `books_count`, `canonical_id`). `is_completed` is `true` or `null`, never `false`: The Stormlight Archive and A Song of Ice and Fire are `null`; The Lord of the Rings, The Wheel of Time and The Mistborn Saga: The Original Trilogy are `true`. `primary_books_count` counts announced books too (Stormlight 10, five published). A book is in several Hardcover series (*The Final Empire*: The Mistborn Saga, The Original Trilogy, The Cosmere), so a Ledger series takes the Hardcover series whose name is its own: over the enrich cache, 627 of the 729 series with data match a name exactly and 53 more once normalized; the 49 left differ for real and keep NULL, falling back to `total_books`.

**Steps**
1. `src/db/schema.ts`: `book_series.hardcover_main_books integer` and `hardcover_complete boolean`, both nullable; `npm run db:generate` → `drizzle/0051_*.sql` + meta. NULL = Hardcover doesn't know the series; a known series: `mainBooks = primary_books_count`, `complete = is_completed === true` (false, never NULL). `etl/test_views.sql`'s catalog-columns pin gains both.
2. `src/lib/hardcover.ts`: a books-by-id query (`books(where: {id: {_in: $ids}}) { id book_series { position featured series { id name primary_books_count is_completed } } }`); each book's answer cached as `book:<id>`, fresh 7 days; the parser `seriesOf()` → `{ seriesId, name, position, featured, mainBooks, complete }`, and the pick rule the ETL shares: per book, an exact name match (case-insensitive) beats a normalized one (`&`→and, punctuation, a leading *The*, a trailing *Series*/*Saga*/*Trilogy*), several → the featured one, else none; per series, the Hardcover series most of its books picked, a tie → none.
3. `src/db/backfill.ts`: on a run's last page (`next` null), refresh every series with a live book that has a `hardcover_id`: the stale books asked 50 to a request through the same pacing and 429 handling (`Stop` resumes as now); write the two columns only where they differ, never `total_books`; a series with no pick is left as it is. A dry run reports (`report.series`) and writes nothing. The sync and the route are unchanged: the sync already pages to the end.
4. `etl/enrich_books.py`: the same query for every matched book (cache `book:<id>`, re-asked after 7 days), each book's pick against its Ledger series name (`seed/books.csv` → `seed/book_series.csv`; a held book's `series`), written as `hardcover_series`, `hardcover_main_books`, `hardcover_complete` in `book_details.csv`; a dry run prints each series' facts.
5. `etl/extract.py`: `BOOK_DETAILS_COLUMNS` gains the three; each series takes its books' majority pick into `seed/book_series.csv` (`id,name,author_id,total_books,hardcover_main_books,hardcover_complete`, table order, so `\copy … CSV HEADER` loads it); none → empty cells.
6. `.claude/rules/schema.md`: the backfill and `book_details.csv` bullets say what fills the two columns.

**Files**: `src/db/schema.ts`, `drizzle/0051_*.sql` + `drizzle/meta/*` (generated), `src/lib/hardcover.ts`, `src/db/backfill.ts`, `etl/enrich_books.py`, `etl/extract.py`, `etl/test_views.sql` (the pin), `.claude/rules/schema.md` (not in Files likely touched: the rule's home), `test/fixtures/hardcover-series.json` (new), `test/hardcover-series.test.ts` (new), `test/hardcover-backfill.test.ts`, `etl/test_enrich_books.py`, `etl/test_extract.py`.

**Test strategy**
- AC-1: this task's half is the Hardcover data its fixtures name (5 main books not complete; 3 complete): AC-2's and AC-3's tests. TASK-252 proves the sections.
- AC-2: `test/fixtures/hardcover-series.json`, one recorded-shape books-by-id answer; `test/hardcover-series.test.ts` "reads 5 main books, not complete, for the featured series" and the pick rule; `etl/test_enrich_books.py` the same answer from the same file.
- AC-3: `test/hardcover-backfill.test.ts` "the series refresh": writes both columns for a series with a live book, a series Hardcover doesn't know keeps NULL, `total_books` unchanged, a fresh `book:` row isn't asked again, a dry run writes nothing.
- AC-4: `etl/test_extract.py`: the fold into `seed/book_series.csv`, empty cells without data; the migration's SQL is two `ADD COLUMN`s (checked on the diff; `npm run test:db:reset` applies it).

**Size**: ~11 hand-written files + 3 generated, over 8; kept whole at the owner's word (no UI; the seed CSV must match the table to load).

**Risks**: the counts are Hardcover's cached counters and can be stale (Discworld Stage Adaptations: 33 primary, 23 books); a series renamed later keeps its last facts until a name matches again.

## Review log

Verify R1 PASS (3636 tests; `test/e2e-guard.test.ts` failed once writing Playwright's shared transform cache in %TEMP%, environment, and passed on rerun) | CI R1 PASS (4d13263a, every area) | Schema R1 APPROVE (3 MINOR, not tracked) | Spec R1 APPROVE (2 advisories: tie rule → fixed in 1ee5f56b; re-extract both workbooks → done, only seed/book_series.csv differs) | Verify R2 PASS (3641 tests) | CI R2 PASS (1ee5f56b) | Schema R2 APPROVE | Spec R2 APPROVE | Audit R1 PASS (every AC PROVEN; "runs only on the last page" a guard) | UI not run (no UI)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (the tie rule's fix stayed inside step 5)
