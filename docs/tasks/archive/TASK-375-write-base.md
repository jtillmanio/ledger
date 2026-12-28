---
id: TASK-375
title: 6.79 `writes.ts` is split by subject (2 of 7) — the shared base
status: Done
depends_on: [TASK-374]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: a7b6b5bc
---

# TASK-375 — 6.79 `writes.ts` is split by subject (2 of 7) — the shared base

## Goal

The helpers every medium uses have a module of their own, so watch and music no longer import them from the books file.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 2 of 7.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/writes.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/writes.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- **Write** `test/db-split.test.ts`: the modules moved so far, for either file. Later parts add to its list.
- Point the modules that use only these helpers at `write-base.ts` now: `franchise-writes.ts`, `music-catalog.ts`, `title-shelf-writes.ts`, `watch-catalog.ts`, `watch-seasons.ts`, `watch-view-writes.ts`, and the types in `music-writes.ts` and `watch-writes.ts`. Every other importer waits for the last part.
- `write-base.ts` imports from no sibling. Tell TASK-364's test it belongs to no medium.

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

- `src/db/write-base.ts` (new), `src/db/writes.ts`, and the eight modules above
- `test/db-split.test.ts` (new), `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/write-rules.test.ts`; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The script that compares every declaration before and after a move is in PR #661's body, for the later parts to run as it is → docs/tasks/TASK-376-split-small-writes.md § Context
- A comment in `src/lib/book-add.ts` still says `shelfName` is in `writes.ts` → not tracked: already TASK-380's, whose AC-2 looks for every such mention
- `test/db-split.test.ts` misses a sibling-only name exported through `export { x }` with no `from`, and no test stops `write-base.ts` importing a value from `queries.ts` → not tracked: accepted limits; the code has neither, and each part's comparison script and review would show it

## Plan

_Approved by the owner in the `/implement-task` request (2026-12-27: "approve plan with recommendations"). The task is `model: sonnet`; it ran on Opus because the owner asked for no stops._

**Steps**

1. `test/db-split.test.ts`: the moved names, by old file and module; it fails while `write-base.ts` doesn't exist.
2. Move the 14 declarations of `db-split-map.md` § `write-base.ts` with a script that cuts by syntax tree, each with its own comment. A comment that describes a section (*Shelves*, *the plan*) stays with that section. `writes.ts` imports what it still uses and re-exports, by name, the 11 it exported before.
3. Point the eight modules at `write-base.ts`: six whole, and `Tx` alone in `music-writes.ts` and `watch-writes.ts`.
4. `test/module-boundaries.test.ts`: `write-base` joins `SHARED` and may import from no medium.
5. A second script compares every declaration in `src/db` with the base commit's.

**Files**

- `src/db/write-base.ts` (new), `src/db/writes.ts`
- `franchise-writes.ts`, `music-catalog.ts`, `title-shelf-writes.ts`, `watch-catalog.ts`, `watch-seasons.ts`, `watch-view-writes.ts`, `music-writes.ts`, `watch-writes.ts` (in `src/db`): an import line each
- `test/db-split.test.ts` (new), `test/module-boundaries.test.ts`

Over eight files because each importer changes by one line; the task says so.

**Test strategy**

- AC-1: this part's share is AC-2's script; `npm run test:no-e2e` is green with no expected value changed.
- AC-2: the comparison script's output, in the PR.
- AC-3: `test/db-split.test.ts`, three tests for the module, all failing before the move.

**Test-audit findings:** none on the moved declarations.

**Risks:** the text matches but a name is taken from the wrong module; the type-check and `write-rules` (what is exported, and to whom) cover it.

## Review log

Verify R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | CI R1 PASS (d84ef981) | Audit R1 PASS | CI R2 PASS (34fd2481, docs only) | Drift: up to date with main

Vercel canceled the first preview before it built; an empty commit (61c881b4) asked for it again, and it passed. ui-verifier doesn't apply: nothing on screen changes.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (schema), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
