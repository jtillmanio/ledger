---
id: TASK-384
title: 6.80 `queries.ts` is split by subject (4 of 5) — the books dashboard, matching before an add, and `/progress`
status: Ready
depends_on: [TASK-383]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-384 — 6.80 `queries.ts` is split by subject (4 of 5) — the books dashboard, matching before an add, and `/progress`

## Goal

The last three subjects have modules of their own, and the old file holds no code.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 4 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Three modules, about 1,060 lines, one commit each.
- `progress-queries.ts` takes the `nextSeasonSql` import with it, so its entry on TASK-364's named list changes file. TASK-387 removes it.
- After this `queries.ts` is only a list of named re-exports.
- *From TASK-383 (6.80, PR #721):* the scripts are in that PR's body. `STAY` has to name the `Raw SQL against the views…` comment for `book-add-queries.ts`, whose first read is under it, and for any module moved after that one (`progress-queries.ts` in the map's order), since the comment then sits above its first read. `FREE` has to name the headings that go along: `add issues` for `book-add-queries.ts`, *The books dashboard* and *Next in what you follow as Reading* for `book-dashboard-queries.ts`, *In the middle of, and completed* for `progress-queries.ts`. The dashboard has two, so `found !== 1` has to allow it.
- *From TASK-383 (6.80, PR #721):* `progress-queries.ts` matches no pattern in `MEDIUM` (`test/module-boundaries.test.ts`), so it needs a place there or in `SHARED` (there with `["books"]`, since it takes `listOrder` from `library-queries.ts`). `book-add-` and `book-dashboard-` already match.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-385 proves the rest. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [ ] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [ ] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.
- [ ] AC-4: `src/db/queries.ts` holds only named re-exports.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/book-dashboard-queries.ts`, `src/db/book-add-queries.ts`, `src/db/progress-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/progress-page.test.ts`, the dashboard and book-match suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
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
