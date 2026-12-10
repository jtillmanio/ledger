---
id: TASK-251
title: 5.43 Caught up (1 of 2) — Hardcover's main-book count and completion for each series
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the Hardcover data behind the `npm test` clause's fixtures (*Hardcover giving 5 main books, not complete*). TASK-252 proves the sections and the browser half): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: Given a recorded Hardcover response (fixture) for a book whose featured series reports 5 main books and not complete, the parser in `src/lib/hardcover.ts` answers `{ mainBooks: 5, complete: false }` for that series, and `etl/enrich_books.py`'s parser answers the same from the same fixture.
- [ ] AC-3: Given the backfill run against a mocked Hardcover, a series with a live book gets `hardcover_main_books` and `hardcover_complete` written; a series Hardcover doesn't know keeps NULL; a series' `total_books` is never changed.
- [ ] AC-4: Given `etl/data/book_details.csv` carrying the two fields for a series, `etl/extract.py` writes them into `seed/book_series.csv`, and a series without them gets empty cells; `npm run db:generate` produces one migration adding the two nullable columns.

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

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
