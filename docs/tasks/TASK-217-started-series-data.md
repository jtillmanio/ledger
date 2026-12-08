---
id: TASK-217
title: 5.37 The series you were partway through (1 of 2) — the list, the reviewed record, On deck and Skip
status: Review
depends_on: [TASK-215]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: a5a70bd5
---

# TASK-217 — 5.37 The series you were partway through (1 of 2) — the list, the reviewed record, On deck and Skip

## Goal

The Ledger can list every series you've read some of whose next book nobody has placed, grouped by when you last read it. Choosing *On deck* or *Skip* on a series settles it for good, and either can be undone.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.37 The series you were partway through: one review, to On deck (M17; owner intake 2026-12-07). D-218. Depends on 5.36 (TASK-215), 5.33 and 1.15 (done). Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`): a new table, a derived list, two writes with undos and a route; then the page or sheet, the Inbox row and the mockup. This part is the data and the API. TASK-218 draws the review, and **its merge ticks 5.37**.
- **Why:** almost every read so far came in through the books cutover's load, and 2.2h follows only a finish in the app. So most series you're partway through follow nothing, and neither 5.36 nor 2.10b's *Next in a series you're reading* offers their next book.
- **What's listed.** Each series with at least one read live book and a next book that nobody has placed. The next book is the first live book neither read nor DNF, in position order. *Nobody has placed* is TASK-215's rule: To read at Someday, Unlisted or no status row. The series' follow must not be `off`, and the series must not be reviewed yet. A series followed `reading` or `tracking` is listed like an unfollowed one. Proposed: a function `started_series()` in `etl/views.sql` (derived, hard rule 2), read by one query in `src/db/queries.ts`. It answers each series' name, universe, read and total (live books), next book (id, title, words with the estimated flag as 2.2b marks it, Unlisted or not), last dated finish and group. It also answers the count for the Inbox row.
- **Groups.** By the series' latest dated finish (`book_reads`), in Eastern years (D-67), with today passed in as `plan_capacity_on` takes it (D-203): *This year*, *Last year*, *Earlier*, *No date*, each newest first.
- **On deck** reuses TASK-215's placement (On deck's end through `placeInPlan`; an Unlisted or status-less next book moves to To read) and sets the series to `reading` (`setFollow`), all in one transaction. **Skip** writes no plan or status row. Each records the series as reviewed. Each undo puts back exactly what its write changed: the plan row, the status, the follow's prior state (no row or `tracking`) and the reviewed record.
- **Stop and ask at plan time** (a new table, CLAUDE.md): where a reviewed series is kept. Proposed `series_reviewed(series_id PRIMARY KEY REFERENCES book_series, decision text CHECK IN ('on_deck','skip'), reviewed_on date)`, no `user_id` (D-91), added to `src/db/export-tables.ts` in this PR (hard rule 7). A follow state can't do it: the series loaded from the sheet are all `tracking` (1.15), and `off` would stop 2.2h following the series at your next finish. A new table drops and retypes nothing, so no down file is required.
- **A stale decision is refused.** *On deck* on a series whose next book has changed since the list was read (placed, started, read, or a different book now first) answers 409 and writes nothing, as does a decision on a series already reviewed. The plan decides how the request names what it saw (proposed: the series and its next book's id).
- Data model: `docs/03-data-model.md` § 2. Decisions, § 4. Proposed additions (the table, until it lands); `.claude/rules/schema.md` (follows, the four levels, Unlisted, soft delete, the export). Architecture: `docs/02-architecture.md` § 5. Routes and data access (the new route).
- Decisions: D-218, D-117, D-118, D-108, D-210, D-37, D-86, D-91, D-67, D-203. Hard rules 2, 3, 4 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the whole `npm test` half, the route standing in for the buttons. TASK-218 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series A (book 1 read in 2025, books 2–3 To read), B
(books 1–2 read, book 3 Unlisted), C (book 1 read, book 2 in 2026-Q4), D
(books 1–3 read), E (`off`, book 1 read, book 2 To read) and F (`tracking`,
book 1 read, book 2 To read), the list holds A with book 2, B with book 3
tagged *Unlisted*, and F, and not C, D or E; A is under *Last year*. *On
deck* on A puts book 2 at the end of On deck, sets A `reading` and takes A
off the list; its Undo puts back all three. *Skip* on F writes no plan or
status row and F stays off the list after a reload; its Undo lists it
again. In the browser (0.11) at 390 and 1280px: the Inbox row opens the
list, each button works by keyboard, nothing resolves to `--danger`, axe
passes.
- [x] AC-2: With today pinned to 2026-12-07 and series last read on 2026-03-01, 2025-06-01 and 2022-01-01, plus one whose reads have no date, the four fall under *This year*, *Last year*, *Earlier* and *No date* in that order. Within a group, the later finish comes first. The query's count equals the number of rows listed.
- [x] AC-3: *On deck* on B moves book 3 from Unlisted to To read at On deck's end, in one transaction. Its Undo puts book 3 back Unlisted with no plan row, B back to its prior follow state, and B back on the list.
- [x] AC-4: *On deck* on A after book 2 was placed in 2026-Q4 since the list was read answers 409 and writes nothing. A second decision on a reviewed series answers 409 and writes nothing.
- [x] AC-5: A soft-deleted book counts neither as read nor as the next book. A series whose only read book is soft-deleted is not listed. The reviewed table has no `user_id`, and `test/export-tables.test.ts` passes with it.

## Out of scope

- The page or sheet, its buttons and toasts, the Inbox row and the mockup (TASK-218).
- Putting every listed series On deck at once (D-218, not chosen).
- 5.20's To-read list of series you mean to start before any book of them is in the Ledger.
- Reviewing subseries or universes on their own: the list is by series.

## Files likely touched

- `src/db/schema.ts`, `drizzle/0045_<tag>.sql` and `drizzle/meta/`: the reviewed table (after the plan gate)
- `src/db/export-tables.ts`: the new table
- `etl/views.sql`: `started_series()`
- `src/db/queries.ts`: the list and its count
- `src/db/writes.ts`: *On deck* and *Skip*, and their undos, reusing TASK-215's placement
- `src/app/api/books/started/route.ts` (new, or as the plan names it): GET the list, POST a decision and its undo
- `docs/02-architecture.md` § 5. Routes and data access; `docs/03-data-model.md` § 2. Decisions (the table's decision)
- `test/started-series.test.ts` (new): AC-1's `npm test` half, AC-2 to AC-5

## Verification

- Automated: `test/started-series.test.ts`, pinning today; `test/export-tables.test.ts`; `npm run test:db:reset` applies the migration and `etl/views.sql`; `test/follows.test.ts` and `test/on-deck-rank.test.ts` still pass.
- Manual: on the test database with AC-1's fixture, `GET` the route → A, B and F with their groups; `POST` *On deck* on A → `GET /books/status?tab=next` lists A's book 2 last in On deck.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-218 draws the review on this route: its request and answer shapes, and `startedSeriesCount` for the Inbox row (approved at plan) → docs/tasks/TASK-218-started-series-review.md § Context
- A series whose first unread book is Parked isn't listed (5.36's *never a book Parked*, which the next-book rule follows; spec review R1): a question for the owner if a Parked book should be passed over instead → docs/tasks/TASK-218-started-series-review.md § Context
- `stillStarted` judges the next book before `placeDecked`'s locks, so a position edit landing in between could deck a book no longer first (schema review R1, MINOR) → not tracked: single user, and `placeDecked` rechecks status and plan under its locks

## Plan

Approved by the owner with the recommendations, 2026-12-08 (the stop-and-ask on the table: `series_reviewed` as proposed).

**Steps**
1. Table `series_reviewed(series_id text PRIMARY KEY REFERENCES book_series ON DELETE CASCADE, decision text NOT NULL
   CHECK IN ('on_deck','skip'), reviewed_on date NOT NULL)`, no `user_id` (D-91), in `src/db/schema.ts`;
   `npm run db:generate` → `drizzle/0045_*.sql` + meta; `CATALOG_TABLES` in `src/db/export-tables.ts` (no
   `user_id`, so exported whole, as `quarter_planned`). Drops and retypes nothing: no down file.
2. `started_series(p_today date)` in `etl/views.sql`, SQL STABLE: per user and series, read (live books Read) ≥ 1,
   total (live books), the next book (first live book neither read nor DNF, by `series_position NULLS LAST`, title,
   id: `deckNext`'s order) unplaced (no status row, or To read or Unlisted with no plan row: TASK-215's rule),
   the series' follow not `off`, no `series_reviewed` row. Columns: name, universe (the next book's, 2.2j),
   read, total, the next book's id, title, words and `estimated` (`parkedBooks`' formula), `unlisted`,
   `last_read_on` (latest dated finish over the live books, `book_reads`), `grp` (`this_year`, `last_year`,
   `earlier`, `no_date`: the Eastern year of `last_read_on` against `p_today`'s, D-67, D-203) and its order.
3. `startedSeries(userId, day)` (group, then `last_read_on` DESC, name, id) and `startedSeriesCount(userId, day)`
   in `src/db/queries.ts`.
4. `src/db/writes.ts`: `deckStartedSeries` (the series still listed with the named next book, read through
   `started_series` itself, so a stale or reviewed decision is refused; then `placeDecked`, TASK-215's lock
   order; then the follow set `reading` under its row lock, prior kept; then the reviewed row), `skipStartedSeries`
   (the same check, then the reviewed row alone; a stale Skip is refused too), `undoStartedSeries` (On deck:
   `stillDecked`, the follow still `reading` and the reviewed row still `on_deck`, then `undeck`, the follow's
   prior back, no row or `tracking`, and the reviewed row deleted; Skip: the `skip` row deleted). Each refusal
   writes nothing.
5. `src/app/api/books/started/route.ts`: GET `{ series, count }`; POST `{ seriesId, bookId, decision }` →
   `{ ok, undo }` or 409; DELETE `{ undo }` → `{ ok }` or 409; 400 for a bad body.
6. Docs: `docs/02-architecture.md` § 5. Routes and data access (the route); `docs/03-data-model.md` § 2.
   Decisions (2.23, the table).

**Files**: the eight in *Files likely touched* (the migration as `drizzle/0045_series_reviewed.sql`), and the
TASK-218 follow-up note below. None beyond the list.

**Test strategy**: `test/started-series.test.ts`: AC-1 (the six series through the route: GET, POST, DELETE),
AC-2 (four groups with today pinned to 2026-12-07, order within a group, count = rows), AC-3 (B's Unlisted book
and its undo, the follow's prior), AC-4 (409 after book 2 is placed in 2026-Q4, 409 on a second decision, nothing
written), AC-5 (soft-deleted books, no `user_id`); `test/export-tables.test.ts` for the export.

**Plan revisions after approval**
1. `test/comics-load.test.ts` (not in the list): its every-table test sorts each table into comics or books, so
   `series_reviewed` joins `BOOK_TABLES` (the comics load never touches it). A direct consequence of the new table.
2. `undoStartedSeries` refuses an On deck undo whose book isn't the named series' own (schema-reviewer R1, MINOR),
   with a test in AC-4's group.

**Risks**: `started_series` is a function, so a later change to its columns needs `DROP FUNCTION … CASCADE` first;
lock order follows `placeDecked`'s (book, status, plan), then follow, then the reviewed row, as in each undo.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (169 files, 3398 tests) | Spec R1 APPROVE (comics-load outside the file list: Plan revision 1) | Schema R1 APPROVE (2 MINOR: the undo's series check, fixed as Plan revision 2; the pre-lock stale check, accepted) | CI R1 cancelled by the R2 push
- Audit R1 PASS | Spec R2 APPROVE | Schema R2 APPROVE | UI n/a (no UI; TASK-218)
- Verify R2 PASS (169 files, 3399 tests) | CI R2 PASS (every area, run 48078980736) | Vercel preview PASS | Lighthouse skipped (switch off) | Drift R1 merge as-is | Follow-ups check APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (both PASS; R2 after the review fix)
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
