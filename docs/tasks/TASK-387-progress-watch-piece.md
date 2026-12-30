---
id: TASK-387
title: 6.82 Each medium owns its part of `/progress` (1 of 2) — watch and franchises
status: Ready
depends_on: [TASK-384]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves it for watch and franchises; TASK-388 for comics and books):
`npm test`: over the test fixtures, `/progress` and the parked review give the same
rows before and after, in every sort order and both directions; and
`src/db`'s shared modules import nothing from watch but its pieces.
- [ ] AC-2: `progress-queries.ts` and `shared-queries.ts` name no watch table, and TASK-364's test lists only the pieces they import.
- [ ] AC-3: `/progress` and the parked review make the same number of queries as before.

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
