---
id: TASK-388
title: 6.82 Each medium owns its part of `/progress` (2 of 2) — comics and books
status: Ready
depends_on: [TASK-387]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves it for comics and books):
`npm test`: over the test fixtures, `/progress` and the parked review give the same
rows before and after, in every sort order and both directions; and
`src/db`'s shared modules import nothing from watch but its pieces.
- [ ] AC-2: `progress-queries.ts` names no medium's table: it joins the pieces and sorts.
- [ ] AC-3: `/progress` and the parked review make the same number of queries as before.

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
