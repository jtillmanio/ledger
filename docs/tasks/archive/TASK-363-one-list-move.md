---
id: TASK-363
title: 6.76 Moving an item in a list is one function
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 49f32565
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

- [x] AC-1 (roadmap **Check:**, verbatim):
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

- A quarter's move has no undo token: its Undo sends the book back to the place it had, and still lands once another book has moved, where a shelf's Undo is refused. AC-2 reads as if all three refuse. Kept as today; whether the quarter should refuse too is the owner's to say → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- TD-10's ordering part is done, and the rest of it is still open → docs/review/tech-debt.md § TD-10

## Plan

Approved by the owner's instruction with the command ("approve plan with recommendations", 2026-12-26).

1. `test/order.test.ts` first: the rule's own tests.
2. `src/lib/order.ts`: `moveTo(order, id, place, live?)`, pure. Answers the new order, or null when the item isn't in
   the list or isn't live. `live` left out means every row counts, which is the quarter's rule.
3. `test/list-moves.test.ts`: each move takes its order from `moveTo` (the real function, watched), and each undo.
4. `moveOnShelf` and `moveInQuarter` (`src/db/writes.ts`) and `moveOnTitleShelf` (`src/db/title-shelf-writes.ts`) call
   it. Reads, locks, writes of positions and undo stay where they are.

**Files:** `src/lib/order.ts` (new), `src/db/writes.ts`, `src/db/title-shelf-writes.ts`, `test/order.test.ts` (new),
`test/list-moves.test.ts` (new; not in *Files likely touched*: it needs the database, and the rule's own tests don't).

**Test strategy**

- AC-1: `test/order.test.ts` (first, last, out of range, not in the list, removed item keeps its place);
  `test/list-moves.test.ts` "the three moves take their order from moveTo"; the existing shelf, title shelf and plan
  tests, unedited.
- AC-2: `test/list-moves.test.ts` "a move's undo".

**AC-2 and the code.** AC-2 says each of the three undos "is refused once the list has changed since, as today". The
shelves' are. A quarter's isn't today: `ReorderList` sends the book back to the place it had, through the same `PATCH`,
and only a book that has left the quarter is refused. *As today*, *Nothing on screen changes* and "the undo stays in
each module" all say to keep that, so it is kept and pinned by a test. The AC's words are unchanged; the question is in
the owner checklist.

**Test-audit findings:** none. The open ones on `src/db/writes.ts` and `src/db/title-shelf-writes.ts` are in other
functions.

**Size check:** 5 files, no schema, no UI.

## Review log

Verify R1: lint, typecheck, Python, SQL views and 268 of 269 vitest files PASS; `test/e2e-guard.test.ts` FAIL once
(Playwright's `--list`, seven at once beside the other suites) → passes on its own, 4 of 4, no change made | Schema R1
APPROVE | Spec R1 CHANGES (no code change; AC-2 is a SPEC GAP: a quarter's undo isn't refused today) → AC-2 left unticked
for the owner, and queued in the owner checklist | Audit R1 PASS (the three "takes its order" tests fail on the old
code; 18 breaks tried, all caught but one that changes nothing) | CI R1 PASS | Drift R1 merge as-is | Follow-ups check APPROVE | Accepted on the
owner's instruction given with the command, 2026-12-26; the AC-2 question was still open

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1, with one file rerun
- Review rounds: 1
- First-pass AC FAILs: 0 (AC-2 has a spec gap)
- Plan revisions after approval: 0
