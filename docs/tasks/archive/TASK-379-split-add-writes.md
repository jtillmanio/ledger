---
id: TASK-379
title: 6.79 `writes.ts` is split by subject (6 of 7) — adding a book, and its undo
status: Done
depends_on: [TASK-378]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: d80473d7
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
- [x] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [x] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.
- [x] AC-4: `src/db/writes.ts` holds only named re-exports.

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

- What the last part needs: what `writes.ts` is now, how the tests load it, and what goes with it in two test files → docs/tasks/TASK-380-delete-writes-file.md § Context
- `.claude/rules/schema.md`, `.claude/kit.json` (`largeFiles`) and other documents still name `src/db/writes.ts` → not tracked: already TASK-380's, whose Context lists them

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `writes.ts` at `d80473d7`: every declaration left in it is listed for one of these two modules, and none listed is gone.

**Steps**

1. `test/db-split.test.ts`: the two modules and their names, from `db-split-map.md` (six new tests), and one test that `writes.ts` holds only named re-exports (AC-4). All seven fail on today's code.
2. `book-add-writes.ts`: 38 statements, moved by PR #702's script (it cuts by syntax tree, each declaration with its own comment). `writes.ts` imports what the undo still uses and re-exports, by name, the 20 names it exported before. `plannedIn` and `byDay`, shared with the undo, are on no list.
3. `book-add-undo.ts`: 4 statements, the same way. It takes `plannedIn`, `byDay` and the type `AddedEntry` from `book-add-writes.ts`, which takes nothing from it, so there is no circle.
4. `writes.ts` is then its comment and its lists: the script's leftovers (imports, blank lines at the start and the end) go.
5. One commit a module, each type-checking alone.
6. PR #661's script compares every declaration in `src/db` with the base commit's, and PR #702's compares every line.

**Files**

- `src/db/book-add-writes.ts`, `src/db/book-add-undo.ts` (new), `src/db/writes.ts`
- `test/db-split.test.ts`. `test/module-boundaries.test.ts` needs no change: its `book-.+` already places both modules with books.
- `docs/tasks/TASK-380-*.md`: a note in Context, at close-out

**Test strategy**

- AC-1: this part's share is AC-2's script; `npm run test:no-e2e` is green with no expected value changed, and `test/module-boundaries.test.ts` "hold: …circles in src/db…" finds no circular import.
- AC-2: the comparison script's output, in the PR. `test/db-split.test.ts` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `test/db-split.test.ts`, "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the two modules; all fail before the move.
- AC-4: `test/db-split.test.ts`, "src/db/writes.ts holds only named re-exports": every statement is an `export { … } from "./…"`, so an import, a declaration, an `export *` or an empty file fails it.

**Test-audit findings:** none open on the adds or their undo: the three N1-add-undo findings have a `Fixed:` line.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it. The add's lock is taken inside functions that move whole, so the order can't change. The script has never emptied a file: its result is read by eye, and AC-4's test checks it.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is.

**Follow-ups:** a note for TASK-380 (what `writes.ts` is now, and AC-4's test, which goes with it). Documents that name `writes.ts` are TASK-380's already.

## Review log

Plan check PASS | Verify R1 PASS (7,014 vitest, 446 Python) | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS (all seven new tests fail on the code before)

ui-verifier doesn't apply: nothing on screen changes. AC-1 stays unticked: TASK-380 proves its end state.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (schema), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
