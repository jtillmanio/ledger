---
id: TASK-377
title: 6.79 `writes.ts` is split by subject (4 of 7) — the read log with its rankings, and the plan
status: Ready
depends_on: [TASK-376]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-377 — 6.79 `writes.ts` is split by subject (4 of 7) — the read log with its rankings, and the plan

## Goal

The read log and the plan each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 4 of 7.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/writes.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/writes.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Two modules, about 1,480 lines, in two commits: reads first, then plan.
- **Reads and rankings stay together:** they call each other, because re-dating a read changes its year's ranking.
- `toRead`, `promote`, `SOMEDAY` and their types go with the plan, though they sit among the adds today. `StartAfterFinish` goes with the reads.
- **Types only from code that hasn't moved** (`AutoKind`, `BookRedate`): `import type` from `writes.ts` until TASK-378, which is erased at build and makes no loop.
- D-69: plan rows are written only through these helpers. Its new home is `plan-writes.ts` (D-282).
- *From TASK-376 (6.79, PR #664):* PR #661's comparison script skips a comment set apart by a blank line, so check by hand that section headings survive: *the plan* goes with the plan; *rebalance and the stretch year* stays in `writes.ts` for TASK-378, whose functions it heads (only the `Acceptance` type under it moves here). Pass this on to TASK-378. The script that moves one subject a run, imports and re-export list included, is in PR #664's body; give it the module's header and heading.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-380 proves the rest):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [ ] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [ ] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/book-read-writes.ts`, `src/db/plan-writes.ts` (new), `src/db/writes.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the plan, reading-log and year-rank suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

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
