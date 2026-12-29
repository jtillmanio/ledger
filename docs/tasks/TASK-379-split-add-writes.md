---
id: TASK-379
title: 6.79 `writes.ts` is split by subject (6 of 7) — adding a book, and its undo
status: Ready
depends_on: [TASK-378]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-379 — 6.79 `writes.ts` is split by subject (6 of 7) — adding a book, and its undo

## Goal

Every way a book is added, and the undo, have a module of their own, and the old file holds no code.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 6 of 7.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/writes.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/writes.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Two modules, about 1,230 lines, in two commits: the adds, then the undo, which uses them.
- After this `writes.ts` is only a list of named re-exports.
- The add's lock comes first in the order; nothing moves within a function.
- *From TASK-378 (6.79, PR #702):*
  - PR #702's body holds the move script and the line script as they are now; PR #661's compares the declarations. For this part, change the move script's module headers (`HEAD`), headings (`FREE`) and the count of headings it expects, and the files the line script reads at the base commit and now.
  - No heading set apart by a blank line is left in `writes.ts`.
  - The second move leaves no declaration in `writes.ts`. The script has never been run to that end, so read what it leaves of the imports and the header comment.
  - `writes.ts` ends with one blank line too many; it goes with this part.
  - `test/module-boundaries.test.ts` already places `book-…` modules with books.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-380 proves the rest):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [ ] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [ ] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.
- [ ] AC-4: `src/db/writes.ts` holds only named re-exports.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/book-add-writes.ts`, `src/db/book-add-undo.ts` (new), `src/db/writes.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the add, bulk-add and copy suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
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
