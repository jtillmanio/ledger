---
id: TASK-376
title: 6.79 `writes.ts` is split by subject (3 of 7) — inbox, settings, Calibre, the listen queue, comics, copies, shelves, releases and names
status: In progress
depends_on: [TASK-375]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: e4855982
---

# TASK-376 — 6.79 `writes.ts` is split by subject (3 of 7) — inbox, settings, Calibre, the listen queue, comics, copies, shelves, releases and names

## Goal

Nine subjects that need only the shared base each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 3 of 7.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/writes.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/writes.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Nine modules, about 1,850 lines. Move them one commit at a time, so that each commit reads as one move.
- **Locks:** shelves, copies, names, releases and the listen queue take locks through `addLock`, `lockBook` and their own. The order between them (add, ranking, book row, plan, listen) is in the callers. No call moves within a function.
- TASK-363 (6.76) and TASK-366 (6.75) change code that moves here. If either is open, let it merge first.
- **TASK-386 waits for this**, not for the rest of the split.
- *From TASK-375 (6.79, PR #661):* the script that compares every declaration before and after is in that PR's body. It takes the base commit and the old file, so this part and the later ones, 6.80's too, can run it as it is while the old file exists.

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

- `inbox-writes.ts`, `settings-writes.ts`, `calibre-writes.ts`, `listen-writes.ts`, `comics-writes.ts`, `book-copy-writes.ts`, `book-shelf-writes.ts`, `book-release-writes.ts`, `book-name-writes.ts` (new, in `src/db`)
- `src/db/writes.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/listen-queue.test.ts`, `test/run-queue.test.ts`, `test/shelves.test.ts`; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Approved by the owner in the `/implement-task` request (2026-12-28: "approve plan with recommendations"). The task is `model: sonnet`; it ran on Opus because the owner asked for no stops._

**Steps**

1. `test/db-split.test.ts`: the nine modules and their names, from `db-split-map.md`; the new tests fail while the modules don't exist.
2. Move the nine subjects with a script that cuts by syntax tree, each declaration with its own comment, one commit a subject, in the map's order. `writes.ts` imports what it still uses and re-exports, by name, what it exported before.
3. The three section headings that describe moving code (quick capture, your own title or author, shelves) move to the top of their module.
4. `test/module-boundaries.test.ts`: `listen-writes` is books'; `inbox-writes` and `settings-writes` join `SHARED` and may import from no medium. The rest match a medium's pattern already.
5. PR #661's script compares every declaration in `src/db` with the base commit's.
6. `db-split-map.md`: take out `isRowId`, which TASK-366 moved to `src/lib/row-id.ts` (the map says to correct it).

**Files**

- `inbox-writes.ts`, `settings-writes.ts`, `calibre-writes.ts`, `listen-writes.ts`, `comics-writes.ts`, `book-copy-writes.ts`, `book-shelf-writes.ts`, `book-release-writes.ts`, `book-name-writes.ts` (new, in `src/db`), `src/db/writes.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`
- `docs/review/db-split-map.md` (not in the task's list: step 6)

Over eight files because each subject gets one; the task says so.

**Test strategy**

- AC-1: this part's share is AC-2's script; `npm run test:no-e2e` is green with no expected value changed.
- AC-2: the comparison script's output, in the PR.
- AC-3: `test/db-split.test.ts`, three tests a module, failing before the move.

**Test-audit findings:** none taken. U4-queue-restore-again, U4-queue-lock, P9-name-undo-changed, P9-name-undo-taken and P24-shelf-desc-undo are open on code that moves, but no function changes.

**Risks:** the text matches but a name is taken from the wrong module; the type-check and `write-rules` cover it. The lock order is in the callers, and no call moves within a function.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
