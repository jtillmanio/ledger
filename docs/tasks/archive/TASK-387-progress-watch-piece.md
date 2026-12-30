---
id: TASK-387
title: 6.82 Each medium owns its part of `/progress` (1 of 2) — watch and franchises
status: Done
depends_on: [TASK-384]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 3ab028b5
---

# TASK-387 — 6.82 Each medium owns its part of `/progress` (1 of 2) — watch and franchises

## Goal

What `/progress` and the parked review show for films and shows is decided in watch's own code.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.82 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-6. Decision: D-282.
- **Split, 1 of 2.** TASK-388 is comics and books, and ticks 6.82.
- **Capture first:** before changing anything, commit a test that records `/progress`'s rows over the fixtures, in every sort order and both directions, and the parked review. It passes on the old code and must pass unchanged at the end.
- The statement stays one statement, with one sort at the end and the same number of round trips. Each medium gives its named parts and a final `SELECT` with the same columns. Merging in TypeScript was ruled out: its name order can differ from Postgres's.
- **Here:** shows and seasons (with `nextSeasonSql`, which then has no user outside watch), and franchises with their members. `parkedReview`'s count of titles is a piece too; its answer keeps the shape it has.
- Take `nextSeasonSql` off TASK-364's named list.
- Best before TASK-244 adds artists, though that needn't wait.
- *From TASK-384 (6.80, PR #724):* `progress-queries.ts` is on `SHARED` (`test/module-boundaries.test.ts`) with `["books"]`, and the named import to take off is `src/db/progress-queries.ts imports nextSeasonSql from src/db/watch-queries.ts`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves it for watch and franchises; TASK-388 for comics and books):
`npm test`: over the test fixtures, `/progress` and the parked review give the same
rows before and after, in every sort order and both directions; and
`src/db`'s shared modules import nothing from watch but its pieces.
- [x] AC-2: `progress-queries.ts` and `shared-queries.ts` name no watch table, and TASK-364's test lists only the pieces they import.
- [x] AC-3: `/progress` and the parked review make the same number of queries as before.

## Out of scope

- Artists on `/progress` (TASK-244) and music's parked group (TASK-234).
- Any change to what a row says or its order.

## Files likely touched

- `src/db/progress-queries.ts`, `src/db/shared-queries.ts`, `src/db/watch-queries.ts`, `src/db/franchise-queries.ts`
- `test/progress-page.test.ts`, `test/parked-review.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: the recorded rows, `test/query-budget.test.ts`, `test/list-sort.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run dev`, open `/progress` and sort each way, then `/parked` → expected: the same rows in the same order.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Comics and books: the shape of a piece, the recording that is already there, and what the boundary test needs → `docs/tasks/TASK-388-progress-books-comics-pieces.md` § Context
- Artists on `/progress`: a piece in music's own module → `docs/tasks/TASK-244-music-on-progress.md` § Context
- Music's count of parked albums: a piece, as watch's count of titles is → `docs/tasks/TASK-234-music-parked.md` § Context

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `3ab028b5`, and checked by an agent that did not write it (one change: `SqlPart` in `test/db-split.test.ts`)._

### Steps

1. **Capture, in a commit of its own, before any change in `src`.** It passes on the old code, and nothing in it changes after.
   - `test/progress-page.test.ts`: a new describe block, one fixture of every kind of row, books and comics too, so TASK-388 has its recording. The watch half reaches each branch of the SQL that moves: a show under way out of order, not begun next, undated, touched last by a start and by a logged watch alone, caught up, finished, dropped, parked, not begun, with no season, removed; a franchise in the middle whose next is a film, a show (*Andor S2*) and nothing (the rest dropped), with a dropped and a removed title, a title with no place last, a film watched twice and one with no log row, completed, waiting, one title, none watched; two rows of one name, and names that differ by case.
     It records each row whole (every field), and for each of `LIST_CHOICES.progress`'s four sorts in both directions the order of each section. Every order must also hold the same whole rows.
   - The recorder at the top of that file counts a `sql` call. A piece of a statement is a `sql` call too but is never sent, so it counts what is **sent**, as `test/query-budget.test.ts` does (its `handle` wrapper), and keeps the text of every call for the "a read only" check. The two `toHaveLength(1)` stay as they are.
   - `test/parked-review.test.ts`: one fixture of parked books, films and shows, with a removed one of each and other statuses beside them. It records `parkedReview`, `parkedBooks` and `parkedTitles` whole, `parkedReview` on each cadence.
2. **The boundary tests first** (`test/module-boundaries.test.ts`), seen to fail: `ACROSS_MEDIA` becomes the two pieces below, and a new test says `progress-queries.ts` and `shared-queries.ts` name no watch table or view. It reads their code without comments (`code()` in `test/db-source.ts`) and looks for each name as a whole word; every name on its list must be in `schema.ts` or `etl/views.sql`, so a misspelt one can't pass.
3. **`src/db/query-parts.ts`**: export the `SqlPart` type, which moves from `own` to `shared` in `test/db-split.test.ts`. **`src/db/progress-queries.ts`**: a type `ProgressPiece = { parts: SqlPart; rows: SqlPart }`: `parts` the medium's named parts (CTEs, no `WITH`, no comma at the end), `rows` its final `SELECT`s, with the columns of `listed` in order, which its comment lists.
4. **`src/db/watch-progress-queries.ts`** (new): `watchProgress(): ProgressPiece`, the text of `show_touch`, `show_rows`, `franchise_members`, `franchise_next`, `franchise_rows`, `franchise_sections` and the two final `SELECT`s, moved as they are, with `nextSeasonSql` from `watch-queries.ts`. The doc comment's *Watch needs no follow either* part moves with it. `progressRows` puts `parts` before `listed` and `rows` at the end of its union; its order, its columns and its one statement don't change.
5. **`src/db/watch-queries.ts`**: `parkedTitleCount()`, the count of live parked titles, beside `parkedTitles`; `parkedReview` puts it where the count was. And `trackedTitles`, which reads only watch tables, moves here from `progress-queries.ts`: without that, AC-2 can't hold. Its three routes import it from here, `queries.ts` stops re-exporting it, and `test/db-split.test.ts` takes it off that module's names. The function itself doesn't change.
6. `nextSeasonSql` stays exported for its sibling module, and its comment says who uses it.
7. `/verify`: `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`.

### Files

- `src/db/watch-progress-queries.ts` (new): watch's piece. Not in the task's list: TASK-388 plans the same for books (`book-progress-queries.ts`), franchises need the shows' last touch, and `watch-queries.ts` is already the largest reads module
- `src/db/progress-queries.ts`, `src/db/shared-queries.ts`: take the pieces
- `src/db/watch-queries.ts`: `parkedTitleCount`, `trackedTitles`
- `src/db/query-parts.ts`: one `export` (not in the list)
- `src/db/queries.ts`, `src/app/api/watch/search/route.ts`, `src/app/api/watch/titles/route.ts`, `src/app/api/watch/person/[id]/route.ts`, `test/db-split.test.ts`: one import or name each, for `trackedTitles`, and `SqlPart` in the last (not in the list)
- `test/progress-page.test.ts`, `test/parked-review.test.ts`, `test/module-boundaries.test.ts`
- `src/db/franchise-queries.ts` doesn't change: its rows on `/progress` are in the watch piece

**Level** 2: `src/db/**`, `src/app/api/**`, `test/**`, `docs/**`. **Size check:** 12 code files, over eight, but five of them change one line; splitting would leave AC-2 unmet in either half. No schema, view or migration, no screen, no stored date or meaning changes.

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | `test/progress-page.test.ts` "every row, recorded …" and "… in each sort and direction"; `test/parked-review.test.ts` "the parked review, recorded …": committed first, green on the old code, unchanged after. They are meant to pass on both sides. That they can fail is shown by breaks in the moved SQL (the season under way, the set-aside rule, the last touch, `NULLS LAST`, the parked count's `deleted_at`), each seen to fail and put back. "Imports nothing from watch but its pieces": `test/module-boundaries.test.ts` "hold: …", with `ACROSS_MEDIA` naming only `watchProgress` and `parkedTitleCount` |
| AC-2 | `test/module-boundaries.test.ts`: the new test on watch's tables, which fails on the old code, and "are read from the real files: …" |
| AC-3 | `test/query-budget.test.ts` `/progress` (1 query) and `/parked` (3), unchanged; "one statement, a read, …" and "rows beside books and comics are one statement …" in `test/progress-page.test.ts` |

`trackedTitles`: its existing tests (the search, add and person routes) pass unchanged.

**Test-audit findings:** none on a function this changes. U3-parked-title is `parkedBooks`' order, which this doesn't touch.

### Risks

- **PR #729 (TASK-385) deletes `queries.ts`.** It merged before this branch was pushed, so the edit to `src/db/queries.ts` in step 5 and *Files* fell away: the file stays deleted, and the three routes take `trackedTitles` from `@/db/watch-queries`.
- **A piece is sent only inside a statement.** A `sql` piece awaited by itself would be a query of its own; the budget test would count it.

**Open questions:** none.

## Review log

Rebased on #729 first | Verify R1 PASS | Spec R1 CHANGES (two text gaps: the columns a piece gives, the plan's line on #729) → fixed | Schema R1 APPROVE (since then only a comment and a space changed in `src/db`) | Verify R2 PASS | Audit R1 PASS (32 breaks, 27 caught; of the five missed, three now have a test of their own, one changes no row, and one only orders two titles of one place in a franchise by case) → four tests added (the fourth: a franchise with no day), each seen to fail on its own break | Spec R2 APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`queries.ts` was already deleted by #729)
