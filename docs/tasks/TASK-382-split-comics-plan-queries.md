---
id: TASK-382
title: 6.80 `queries.ts` is split by subject (2 of 5) — comics and the plan
status: Ready
depends_on: [TASK-381]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-382 — 6.80 `queries.ts` is split by subject (2 of 5) — comics and the plan

## Goal

The comics reads and the three kinds of plan read each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 2 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Four modules, about 2,030 lines, one commit each: comics, plan, picks (suggestions and search), then recipe (with the draft, the surprise and finishing a series).
- `RunRow` goes with comics.
- *From TASK-381 (6.80, PR #709):* the scripts (`move.mjs`, `lines.mjs`, `compare.mjs`) are in that PR's body; start from its `move.mjs` and change `HEAD`, `STAY`, `HOME` and the files `lines.mjs` reads.
- *From TASK-381 (6.80, PR #709):* the types `queries.ts` uses from the write modules now come from the module that declares each (TASK-380). A new module names that file (the script's `HOME`): `BookCopy`, `CopyState` and `OwnedFormat` in `book-copy-writes.ts`; `AutoKind`, `FollowKind` and `FollowState` in `follow-writes.ts`.
- *From TASK-381 (6.80, PR #709):* when a section heading stays in `queries.ts`, the script's cut leaves two blank lines under it; take one out.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-385 proves the rest. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [ ] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [ ] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/comics-queries.ts`, `src/db/plan-queries.ts`, `src/db/plan-pick-queries.ts`, `src/db/plan-recipe-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the plan and run suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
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
