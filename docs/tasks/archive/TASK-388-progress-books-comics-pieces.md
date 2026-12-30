---
id: TASK-388
title: 6.82 Each medium owns its part of `/progress` (2 of 2) — comics and books
status: Done
depends_on: [TASK-387]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: ac5b5a66
---

# TASK-388 — 6.82 Each medium owns its part of `/progress` (2 of 2) — comics and books

## Goal

Every medium decides its own rows on `/progress`, so adding artists or games adds a piece and edits no other medium's.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.82 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-6. Decision: D-282.
- **Split, 2 of 2**, and this part ticks 6.82. TASK-387 set the pattern and the recorded rows.
- **Capture first:** before changing anything, commit a test that records `/progress`'s rows over the fixtures, in every sort order and both directions, and the parked review. It passes on the old code and must pass unchanged at the end.
- The statement stays one statement, with one sort at the end and the same number of round trips. Each medium gives its named parts and a final `SELECT` with the same columns. Merging in TypeScript was ruled out: its name order can differ from Postgres's.
- **Here:** runs and tracks (comics), and series, sub-series, universes, authors and shelves (books). The books part is over half the statement, and its named parts feed each other: move it as one piece.
- `parkedReview`'s count of books is a piece too.
- *From TASK-384 (6.80, PR #724):* `progress-queries` is on `SHARED` (`test/module-boundaries.test.ts`) with `["books"]`: it needs `"comics"` too once it takes the comics piece from `comics-queries.ts`.
- *From TASK-387 (6.82, PR #734):* the pattern is `watchProgress()` (`src/db/watch-progress-queries.ts`), which returns a `ProgressPiece` (`src/db/progress-queries.ts`): `parts`, the named parts with no `WITH` and no comma at the end, and `rows`, the `SELECT`s with `listed`'s 15 columns in order. `progressRows` puts `parts` before `listed` and `rows` in its union. The module takes the type with `import type`, so there is no circle. `parkedTitleCount()` (`src/db/watch-queries.ts`) is the pattern for the count of parked books. **The recording is there already:** `test/fixtures/progress-recorded.json`, read by the last block of `test/progress-page.test.ts`, holds books and comics too, and `test/parked-review.test.ts` holds the parked review; neither changes. In that fixture the franchise named *undated* has a day (its film's status row), so add a new row beside it, not a changed one, if you need one with none. In `test/module-boundaries.test.ts`, naming the comics piece on `ACROSS_MEDIA`, as watch's two are, allows less than putting `"comics"` on `SHARED`. `"books"` stays on `SHARED` while the two modules take `listOrder` and `bookListOrder` from `library-queries.ts`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves it for comics and books):
`npm test`: over the test fixtures, `/progress` and the parked review give the same
rows before and after, in every sort order and both directions; and
`src/db`'s shared modules import nothing from watch but its pieces.
- [x] AC-2: `progress-queries.ts` names no medium's table: it joins the pieces and sorts.
- [x] AC-3: `/progress` and the parked review make the same number of queries as before.

## Out of scope

- Artists on `/progress` (TASK-244).
- Any change to what a row says or its order, or making the query faster.

## Files likely touched

- `src/db/progress-queries.ts`, `src/db/shared-queries.ts`, `src/db/comics-queries.ts`, and a books module for its piece (`src/db/book-progress-queries.ts`, new)
- `test/progress-page.test.ts`, `test/parked-review.test.ts`

## Verification

- Automated: the recorded rows, `test/query-budget.test.ts`, `test/list-sort.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run dev`, open `/progress` and sort each way → expected: the same rows in the same order.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- One next book: the SQL it changes is now in `src/db/book-progress-queries.ts`, and new tests pin what it does today → `docs/tasks/TASK-424-one-next-book.md` § Context
- A stopped run leaves *In the middle of*: that read is now in `src/db/comics-queries.ts` → `docs/tasks/TASK-394-stop-a-run-storage.md` § Context
- Artists on `/progress`: music's piece goes after the books one → `docs/tasks/TASK-244-music-on-progress.md` § Context

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `ac5b5a66`, and checked by an agent that did not write it (two changes: how `parkedReview` is read, and the note to TASK-394)._

### Steps

1. **The capture is on `main` already** (TASK-387): `test/fixtures/progress-recorded.json` with the last block of `test/progress-page.test.ts`, and the block "as it was before each medium gave its own count" in `test/parked-review.test.ts`. Both hold books and comics, pass on the old code (run 2026-12-30: 185 tests in four files) and don't change.
2. **The boundary tests first** (`test/module-boundaries.test.ts`), seen to fail:
   - `ACROSS_MEDIA` gains `src/db/progress-queries.ts imports comicsProgress from src/db/comics-queries.ts`. `"books"` stays on `SHARED` for both modules, which take `listOrder` and `bookListOrder` from `library-queries.ts`.
   - A new test: `progress-queries.ts` names no table of `schema.ts` and no view of `etl/views.sql`, and the function `parkedReview` reads none but `reading_settings`: there only a name after `FROM` or `JOIN` counts, since `books` is also a field of its answer. The names are read from those two files, so a new table is covered without a list. The code is read without its comments.
3. **`src/db/book-progress-queries.ts`** (new): `bookProgress(userId): ProgressPiece`, the text of the named parts from `members` to `pass_next` and the books `SELECT` of `listed`, moved as they are, in one piece. The books part of `progressRows`' doc comment moves with it.
4. **`src/db/comics-queries.ts`**: `comicsProgress(userId): ProgressPiece`, the text of `run_rows` and `track_rows` and their two `SELECT`s, moved as they are, with the comics part of the comment.
5. **`src/db/progress-queries.ts`**: `progressRows` puts the three pieces in, in today's order (books, comics, watch), and keeps the one sort and the final `SELECT`. Books stay first: the first `SELECT` of a union names its columns and settles their types, and `ProgressPiece`'s comment says so.
6. **`src/db/library-queries.ts`**: `parkedBookCount(userId)`, the count of live Parked books, which `parkedReview` (`src/db/shared-queries.ts`) puts where the count was. `shared-queries.ts` imports from that module already. `book-status-queries.ts`, the nearer home, would close a circle: it imports `plan-queries.ts`, which imports `shared-queries.ts`. `listCounts`, in the same module, held a second copy of this count, word for word: it takes the piece too (found while building).
7. `/verify`: `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`.

### Files

- `src/db/book-progress-queries.ts` (new): the books piece
- `src/db/progress-queries.ts`, `src/db/shared-queries.ts`: take the pieces
- `src/db/comics-queries.ts`: `comicsProgress`
- `src/db/library-queries.ts`: `parkedBookCount` (not in the task's list; step 6 says why)
- `test/module-boundaries.test.ts` (not in the list; the task's Context names it)
- `test/progress-page.test.ts`, `test/parked-review.test.ts`: change only if the audit finds a gap, and then only by adding tests

**Level** 2: `src/db/**`, `test/**`, `docs/**`. **Size check:** six code files. No schema, view or migration, no screen, no stored date or meaning changes.

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | `test/progress-page.test.ts` "the page with no sort named: …" and "by %s, %s: each list in its recorded order, …" (every sort, both directions); `test/parked-review.test.ts` "%s, reviewed %i days ago: two live books and three live titles, …". They pass on both sides by design. That they can fail is shown by breaks in the moved SQL, each seen to fail and put back. "Imports nothing from watch but its pieces": `test/module-boundaries.test.ts` "hold: …" and "the shared modules name no watch table or view: …" |
| AC-2 | `test/module-boundaries.test.ts`: the new test, which fails on the old code |
| AC-3 | `test/query-budget.test.ts` `/progress` (1 query, 1 wave) and `/parked` (3), unchanged; "one statement, a read, …" in `test/progress-page.test.ts` |

**Test-audit findings:** P6-unlisted-genres, on `listCounts` (in the diff since step 6): two tests catch its break already, so it is closed here. U3-parked-title is `parkedBooks`' order, which this doesn't touch.

### Risks

- A piece is sent only inside a statement. Awaited by itself it would be a query of its own, which the budget test counts.

**Open questions:** none.

## Review log

Verify R1 PASS (vitest 7,310, Python 446) | Schema R1 APPROVE | Spec R1 CHANGES (P6-unlisted-genres is on `listCounts`) → both tests seen to fail on its break, closed | Audit R1 PASS (53 breaks, 27 caught; 3 of the other 26 change no row) → 18 tests added for the 23 that can | Audit R2 PASS (all 23 caught) | CI R1 PASS on the first commit; Claude's review: no issues | Spec R2 (close-out) APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`listCounts` takes the parked count's piece)
