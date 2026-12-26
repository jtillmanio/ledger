---
id: TASK-363
title: 6.76 Moving an item in a list is one function
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-363 — 6.76 Moving an item in a list is one function

## Goal

Moving a book on a shelf, a title on a shelf and a book in a quarter follow one tested rule, so artist lists and games use it instead of adding a third copy.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.76 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Review: `docs/review/architecture-review.md` § AR-4; `docs/review/tech-debt.md` § TD-10. Decision: D-282. **TASK-267 waits for this.**
- **Today:** `moveOnShelf` (`src/db/writes.ts`) and `moveOnTitleShelf` (`src/db/title-shelf-writes.ts`) are the same steps: the place counts live items only, and a removed item's row keeps its place among its neighbours. `moveInQuarter` (`src/db/writes.ts`) counts every row, hidden ones too. The function must keep both behaviours.
- **The function is pure:** it takes the order, the item, the place and which items are live, and answers the new order. Reading, locking, writing the positions and the undo stay in each module, with the lock order unchanged.
- **Two join tables stay** (data model 2.5e), and nothing takes a table as an argument.
- `src/db/writes.ts` is split by 6.79. If this lands after that, the same functions are in the shelf and plan modules.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: the function's own tests cover the first, last and out-of-range
places, an item that isn't in the list, and a removed item keeping its place;
`moveOnShelf`, `moveOnTitleShelf` and `moveInQuarter` all call it; and the
shelf, title shelf and plan order tests pass with their expected values
unchanged.
- [ ] AC-2: A move's undo on each of the three lists puts back the exact order before it, and is refused once the list has changed since, as today.

## Out of scope

- The run queue and the listen queue, which shift a range of positions.
- The rest of TD-10: the shelves' shared lock, name check and description.
- Year ranking (`rerank`).
- Artist lists (TASK-267).

## Files likely touched

- `src/lib/order.ts` (new)
- `src/db/writes.ts`, `src/db/title-shelf-writes.ts`
- `test/order.test.ts` (new)

## Verification

- Automated: `test/order.test.ts`, `test/shelves.test.ts`, `test/title-shelves.test.ts`, `test/plan-period.test.ts`, `test/plan-rail.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run dev`, move a book on a shelf and a book in a quarter, then Undo each → expected: the order changes, then is exactly as it was.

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
