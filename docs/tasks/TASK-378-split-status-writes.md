---
id: TASK-378
title: 6.79 `writes.ts` is split by subject (5 of 7) — follows, book status, and closing a quarter
status: Ready
depends_on: [TASK-377]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-378 — 6.79 `writes.ts` is split by subject (5 of 7) — follows, book status, and closing a quarter

## Goal

Following a series, changing a book's status and closing a quarter each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 5 of 7.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/writes.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/writes.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Three modules, about 1,550 lines, in three commits: follows, then status, then quarter.
- `saveBookStatus` takes the most locks of any write and calls reads, plan, listen and follows. It moves whole.
- `isDecked` and its types go with the follows. TASK-377's `import type` lines from `writes.ts` now point at the real modules.
- *From TASK-377 (6.79, PR #698):*
  - PR #698's body holds the move script as it is now, and a second one that compares every line, so a lost heading shows; PR #661's compares the declarations. Give the move script each module's header (`HEAD`) and headings (`FREE`).
  - The one line to re-point is in `book-read-writes.ts`: `AutoKind` comes from `follow-writes.ts`; `ReadDates`, `BookRedate` and `BookRedateInput` from `book-status-writes.ts`. The type-check won't ask for it, since `writes.ts` still re-exports all four.
  - Three headings set apart by a blank line go with `plan-quarter-writes.ts`, each above its own functions: *rebalance and the stretch year*, *the quarter recipe* and *closing a quarter*. The script puts one heading at the top of a module, so the other two need a rule.
  - `test/module-boundaries.test.ts` has no medium for `follow-writes.ts` yet. `plan-…` counts as books'.
  - The map finds imports by name, so it can list a value that is only a field or a local. The script drops those and prints "pruned".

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

- `src/db/follow-writes.ts`, `src/db/book-status-writes.ts`, `src/db/plan-quarter-writes.ts` (new), `src/db/writes.ts`, `src/db/book-read-writes.ts` (type imports)
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the status, follows, started-series, quarter and rebalance suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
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
