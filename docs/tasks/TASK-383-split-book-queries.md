---
id: TASK-383
title: 6.80 `queries.ts` is split by subject (3 of 5) — status, a book, the Collection, follows, groupings, shelves and Top books
status: Ready
depends_on: [TASK-382]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-383 — 6.80 `queries.ts` is split by subject (3 of 5) — status, a book, the Collection, follows, groupings, shelves and Top books

## Goal

Seven kinds of books read each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 3 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Seven modules, about 1,360 lines, one commit each. The Collection comes before a book's own page, and follows before groupings, since the later one uses the earlier.
- *From TASK-381 (6.80, PR #709):* `library-queries.ts` takes the type `ToReadLevel` from `./queries`. Point it at `book-status-queries.ts` when that exists; the type-check won't ask for it, since `queries.ts` will still re-export the name.
- *From TASK-382 (6.80, PR #715):* `plan-queries.ts` and `plan-pick-queries.ts` take the type `ToReadLevel` from `./queries` too. Point all three at `book-status-queries.ts` together.
- *From TASK-382 (6.80, PR #715):* the scripts are in that PR's body, with a `FREE` that is used and `found !== 1`. `TO_READ_LEVELS` sits under both the `Raw SQL against the views…` comment and the `books` heading, so `STAY` has to name both when it moves.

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

- `src/db/book-status-queries.ts`, `book-detail-queries.ts`, `collection-queries.ts`, `follow-queries.ts`, `grouping-queries.ts`, `shelf-queries.ts`, `book-top-queries.ts` (new, in `src/db`)
- `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the status, series, shelves and follows suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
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
