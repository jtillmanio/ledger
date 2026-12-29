---
id: TASK-377
title: 6.79 `writes.ts` is split by subject (4 of 7) — the read log with its rankings, and the plan
status: Done
depends_on: [TASK-376]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: a08c89cb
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
- [x] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [x] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.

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

- What the next part needs: the scripts as they are now, the `import type` line to re-point, the headings its functions sit under, and the medium of `follow-writes.ts` → docs/tasks/TASK-378-split-status-writes.md § Context
- `.claude/rules/schema.md` still names `src/db/writes.ts` for the rank and plan helpers → not tracked: already TASK-380's, whose Context lists the file; the names are still exported from there
- P23-redate-undo-start and U8-rank-deleted in `docs/review/test-audit.md` are open on code that moved, and still name `src/db/writes.ts` → not tracked: they stay open there, and the next change to those functions finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `writes.ts` at `a08c89cb`: no declaration is missing from it, none it lists for these two modules is gone, and `export` is where it says.

**Steps**

1. `test/db-split.test.ts`: the two modules and their names, from `db-split-map.md`. Six new tests, which fail while the modules don't exist.
2. `book-read-writes.ts`: 49 statements, moved by PR #664's script (it cuts by syntax tree, each declaration with its own comment). `writes.ts` imports what it still uses and re-exports, by name, what it exported before. The 15 names shared with siblings are exported and on no list. `AutoKind`, `ReadDates`, `BookRedate` and `BookRedateInput` come by `import type` from `writes.ts` until TASK-378. One commit, which type-checks alone.
3. `plan-writes.ts`: 43 statements, the same way. It takes nothing from the reads: `readBefore` in it is a field and a local of its own, which the map matched by name. One commit. With it, `test/module-boundaries.test.ts` places `plan-…` modules with books: only books are planned.
4. Headings: *the plan* moves to the top of `plan-writes.ts`. *rebalance and the stretch year* stays in `writes.ts`, though the `Acceptance` type under it moves; the script has a rule for it. A second script checks that every line of the old file is in one of the three, imports and lists aside. Extra blank lines the cuts leave in `writes.ts` go.
5. PR #661's script compares every declaration in `src/db` with the base commit's.

**Files**

- `src/db/book-read-writes.ts`, `src/db/plan-writes.ts` (new), `src/db/writes.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`
- `docs/tasks/TASK-378-split-status-writes.md`: a *From PR* note in Context, at close-out
- `docs/review/db-split-map.md`: `plan-writes.ts` takes no value from `book-read-writes.ts` (the map says to correct it)

**Test strategy**

- AC-1: this part's share is AC-2's script; `npm run test:no-e2e` is green with no expected value changed, and 6.73's test (`test/module-boundaries.test.ts` "hold: …circles in src/db…") finds no circular import.
- AC-2: the comparison script's output, in the PR. `test/db-split.test.ts` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `test/db-split.test.ts`, "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the two modules; all fail before the move.

**Test-audit findings:** none taken. P23-redate-undo-start and U8-rank-deleted are open on code that moves, but no function changes. E2-planned-no-figures, U3-rest-order-move, U3-carry-order, U3-deck-sub-order, U3-deck-deleted and P9-pos-undo-status are on code that stays for later parts.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it. Locks are taken inside functions that move whole, so their order can't change. A circle between the two old halves: types only, erased at build.

**Owner merges list:** nothing on it. No schema, date or ranking rule changes: the ranking code moves with its text as it is.

**Follow-ups:** a note for TASK-378 (the script, the `import type` line it re-points, the heading that stayed). Documents that name `writes.ts` are TASK-380's already.

## Review log

Plan check CHANGES (one wrong fact: `readBefore`) → fixed | Verify R1 PASS (6,925 vitest, 446 Python) | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS (all six new tests fail on the code before)

ui-verifier doesn't apply: nothing on screen changes. AC-1 stays unticked: TASK-380 proves its end state.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (schema), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
