---
id: TASK-291
title: 5.57 Coming out takes Hardcover's release date, and keeps it current (1 of 3) — where a release date came from
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 99b84b2f
---

# TASK-291 — 5.57 Coming out takes Hardcover's release date, and keeps it current (1 of 3) — where a release date came from

## Goal

A release date knows whether Hardcover gave it or you typed it, and the add can carry Hardcover's.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57 Coming out takes Hardcover's release date, and keeps it current (M17; owner intake 2026-12-18). Feature F-37. D-252. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-292 is the add screen, TASK-293 the weekly check and the page; its merge ticks 5.57.
- **Today** `releases(book_id, release_date text)`: an ISO date, or NULL for *no date yet*. The add's destination carries one date (`{ kind: "release", date }`, `src/lib/book-add.ts`), and `undoRelease` takes the row back only while its date is the one the add wrote.
- **Hardcover:** a `HardcoverBook` gains its release date from the search and from an ISBN's edition. The code reads `release_year` only. Hardcover's public docs refuse automated reads (checked 2026-12-18), so confirm each new field against the live API in a dry run before writing the plan, as TASK-251 did. Committed fixtures are invented, never a recorded answer.
- **Stop and ask at plan time** (schema, and how a date is written; CLAUDE.md). Proposed: `releases.source` (`hardcover` or `hand`, NULL with no date), `releases.was_date`, `releases.moved_on`; today's dates become `hand`. Show the owner, from the dry run, how many of the books on Coming out Hardcover dates on 1 January or 31 December, and ask what such a date means (proposed: kept, and shown as the year alone).
- **Every reader of `release_date`** keeps working: `wantedReleases`, `plan_suggestions`' *Coming out* (it compares the text) and the dashboard's line. The add of a removed book (`restoreRemoved`, 5.7b) takes the new date and source; 5.7c is open and touches the same undo. Production is only as new as the last Release: drop dependent views by `pg_depend` and test the migration against the oldest live `etl/views.sql`.
- **The request says which it is:** a date with its source, or an explicit *no date yet*. A missing choice is a 400. Keep `undoAdd`'s entry able to put back exactly what was there.
- Decisions: D-252, D-35, D-67, D-94, D-185. Rules: `.claude/rules/schema.md`. Hard rule 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves adding with Hardcover's date, with a typed one, and the refusal with neither):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with invented Hardcover answers: adding a result dated
2027-05-04 to *Coming out* writes that date with source `hardcover`; a
date typed over it writes `hand`; a result with no date and no choice is a
400 that writes nothing. A check that answers 2027-06-01 saves it and
keeps 2027-05-04 as the old date; one that fills an empty date marks no
move; a `hand` date is unchanged and the difference is reported; a book
asked less than 7 days ago makes no request; a 429 stops the run and keeps
every date. In the browser (0.11) at 390 and 1280px: the date shows before
the add; the dateless result asks for a date or *No date yet*; a moved
book's row reads *was 4 May*; nothing resolves to `--danger`; axe passes.
- [x] AC-2: Given the migration over releases with and without dates, every date is unchanged and marked typed, and an undated one has no source.
- [x] AC-3: Given an edition found by ISBN with a date of its own and a book-level date, the edition's is used (proposed; the plan settles it).
- [x] AC-4: Given a malformed date from Hardcover, it counts as no date and nothing fails.
- [x] AC-5: Given an add of Hardcover's date undone, the `releases` row goes, and a book the add had restored from *Remove* ends as it does today (5.7b).
- [x] AC-6: `docs/03-data-model.md` § 4.1's 5.57 row says *Built* with its migration.

## Out of scope

- The add screen (TASK-292).
- The weekly check (TASK-293).
- A month or a quarter as a release date: the column stays a day or nothing.
- Comics' releases (5.8).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`
- `src/lib/hardcover.ts`: the date
- `src/lib/book-add.ts`, `src/app/api/books/route.ts`: the destination's shape
- `src/db/writes.ts`: the release write, its undo, a restored book
- `test/releases.test.ts`, `test/hardcover-search.test.ts`, `test/add-book.test.ts`
- `docs/03-data-model.md`

## Verification

- Automated: `test/releases.test.ts`, `test/hardcover-search.test.ts`, `test/add-book.test.ts`.
- Manual: the plan's dry run → expected: the owner sees how many dates Hardcover has, lacks, or gives as a bare year.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- What Hardcover gives (the dry run), the request's new shape and the year-alone rule, for the add screen (approved at plan) → docs/tasks/TASK-292-coming-out-add-with-date.md § Context
- The `releases` columns, the year-alone rule and the books whose Hardcover date is older than yours, for the weekly check (approved at plan) → docs/tasks/TASK-293-release-date-weekly-check.md § Context
- Until the Release promotes the new build, the old one fails one write: adding a removed book again with *No date yet* (schema review) → not tracked: it rolls back whole and lasts only until the promotion; the migration's comment says so

## Plan

_Approved by the owner with its recommendations (2026-12-22)._

**The dry run (2026-12-22; read only, the Coming out list from `seed/`, no database).** `release_date` is a `date` on
`books` and on `editions`, and a field of the search document: always `YYYY-MM-DD` or null. Of the 19 books on Coming
out, all with a Hardcover id, Hardcover gives **13 a full date, 2 a 1 January, none a 31 December, 4 no date**. Of
the 500 most-read books of 2025, 147 are 1 January, so it often stands for the year alone; of 500 not out yet, 15 are
1 January and 3 are 31 December. An edition's date can differ from its book's (2027-02-18 and 2027-02-23).

**Decided:** a 1 January or 31 December from Hardcover is kept as it is, and shown as the year alone (derived when
shown: TASK-292, TASK-293). An ISBN's edition date is used before the book's (AC-3).

**Steps**
1. `releases.source`, `was_date` (text, as `release_date` is) and `moved_on` (date). The migration only adds, then marks
   every dated row `hand`. CHECKs: a source is `hardcover` or `hand` and only beside a date; `was_date` and `moved_on`
   go together. A date with no source is allowed and counts as typed, so the app as last released can still write
   between the migration and the promotion. No down file (nothing dropped or retyped), no export change.
2. `load.ps1` and `load.sh` name `releases`' two CSV columns (a bare `\copy` would fail on five) and mark dates `hand`.
3. `HardcoverBook.releaseDate`: from a search, an ISBN's edition (else its book) and a series' or an author's list. Anything
   that isn't a real day is null.
4. The request: `{ kind: 'release', date, source }`, or `{ kind: 'release', date: null }` for *No date yet*; a picked item's
   `releaseDate` comes with `releaseSource`. A date with no source, a source with no date, and neither, are 400s.
5. The write, its entry and its undo carry the source; a book restored from *Remove* takes the new date and source, and
   its last move is cleared. The screen sends `hand`, as every date there is typed today.
6. `docs/03-data-model.md`, `.claude/rules/schema.md`.

**Files:** those listed as likely, plus `src/lib/book-items.ts` and `src/app/api/books/bulk/route.ts` (the add of several takes
dates too), `etl/load.ps1`, `etl/load.sh`, `.claude/rules/schema.md`, a migration test, and the tests that send a release
date (the request's shape changed). Over 8 files: 5.57 is already split in three, and this part is one write path.

**Tests:** AC-1 `add-book.test.ts` and `books-picked.test.ts` (source written, both 400s); AC-2
`release-source-migration.test.ts`; AC-3, AC-4 `hardcover-search.test.ts`, `hardcover-series.test.ts`; AC-5
`releases.test.ts`, `add-book.test.ts`; AC-6 by reading.

**Risk:** an ISBN, series or author answer cached before this ships has no date for up to 7 days, so it reads as none.

## Review log

Verify R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE (one minor: said in the migration's comment) | Audit R1 PASS | CI R1 PASS | Drift R1 update first (behind 1; both changed src/db/writes.ts) → rebased | Verify R2 PASS | Follow-ups check APPROVE | CI R2 PASS | UI: not run, no UI file changed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
