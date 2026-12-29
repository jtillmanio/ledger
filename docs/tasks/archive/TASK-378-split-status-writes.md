---
id: TASK-378
title: 6.79 `writes.ts` is split by subject (5 of 7) — follows, book status, and closing a quarter
status: Done
depends_on: [TASK-377]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 61ef719f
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
- [x] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [x] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.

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

- What the next part needs: the scripts as they are now, what they were not tried on, and the blank line left at the end of `writes.ts` → docs/tasks/TASK-379-split-add-writes.md § Context
- `.claude/rules/schema.md` and other documents still name `src/db/writes.ts` for functions that moved → not tracked: already TASK-380's; the names are still exported from there
- U3-carry-order, U3-rest-order-move, E2-planned-no-figures, U3-deck-sub-order, U3-deck-deleted and P9-pos-undo-status in `docs/review/test-audit.md` are open on code that moved, and still name `src/db/writes.ts` → not tracked: they stay open there, and the next change to those functions finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `writes.ts` at `61ef719f`: no declaration is missing from it, and none it lists for these three modules is gone.

**Steps**

1. `test/db-split.test.ts`: the three modules and their names, from `db-split-map.md`. Nine new tests, which fail while the modules don't exist.
2. `follow-writes.ts`: 41 statements, moved by PR #698's script (it cuts by syntax tree, each declaration with its own comment). `writes.ts` imports what it still uses and re-exports, by name, what it exported before; the five names shared with siblings are on no list. `book-read-writes.ts` takes the `AutoKind` type from it. `test/module-boundaries.test.ts` places `follow-…` modules with books: every follow is of books.
3. `book-status-writes.ts`: 15 statements, the same way. `book-read-writes.ts` takes `ReadDates`, `BookRedate` and `BookRedateInput` from it, so none of the split's modules imports from `writes.ts` any more. The other files in `src/db` that do are TASK-380's.
4. `plan-quarter-writes.ts`: 28 statements, the same way, with its three headings (*rebalance and the stretch year*, *the quarter recipe*, *closing a quarter*), each above the declaration it is above now. The script's rule for headings changes for that.
5. One commit a module, each type-checking alone. Extra blank lines the cuts leave in `writes.ts` go.
6. PR #661's script compares every declaration in `src/db` with the base commit's, and PR #698's compares every line.

**Files**

- `src/db/follow-writes.ts`, `src/db/book-status-writes.ts`, `src/db/plan-quarter-writes.ts` (new), `src/db/writes.ts`, `src/db/book-read-writes.ts` (its type import)
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`
- `docs/tasks/TASK-379-*.md`: a note in Context, at close-out

**Test strategy**

- AC-1: this part's share is AC-2's script; `npm run test:no-e2e` is green with no expected value changed, and `test/module-boundaries.test.ts` "hold: …circles in src/db…" finds no circular import.
- AC-2: the comparison script's output, in the PR. `test/db-split.test.ts` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `test/db-split.test.ts`, "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the three modules; all fail before the move.

**Test-audit findings:** none taken. U3-carry-order, U3-rest-order-move, E2-planned-no-figures, U3-deck-sub-order, U3-deck-deleted and P9-pos-undo-status are open on code that moves, but no function changes.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it. `saveBookStatusIn` takes the most locks of any write; it moves whole, so their order can't change. The type import in `book-read-writes.ts` runs against the value imports of `book-status-writes.ts`: types only, erased at build, so no circle.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is.

**Follow-ups:** a note for TASK-379 (the script, what it finds left). Documents that name `writes.ts` are TASK-380's already.

## Review log

Plan check PASS | Verify R1 PASS (7,002 vitest, 446 Python) | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS (all nine new tests fail on the code before)

ui-verifier doesn't apply: nothing on screen changes. AC-1 stays unticked: TASK-380 proves its end state.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (schema), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
