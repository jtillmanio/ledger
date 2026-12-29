---
id: TASK-380
title: 6.79 `writes.ts` is split by subject (7 of 7) — importers use the modules, and the old file goes
status: Ready
depends_on: [TASK-379]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-380 — 6.79 `writes.ts` is split by subject (7 of 7) — importers use the modules, and the old file goes

## Goal

Each screen and route names the module it depends on, and the old file is gone.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2 and § Decisions to change. Decision: D-282.
- **Split, 7 of 7**, and this part ticks 6.79.
- **Only import lines change** in `src` and `test`: 67 files in `src` and 42 tests at `266c378d`. Do it with a script that reads `docs/review/db-split-map.md`, then let the type-check find what it missed. Over eight files for that reason.
- **Merge when nothing else is open:** it touches a line in many files, so any open branch will conflict.
- **Documents that name the file as where things are** change: `.claude/kit.json` (`largeFiles`: this file goes, and any module over about 50 KB joins), `.claude/project/spec-reviewer.md`, `.claude/rules/schema.md`, `.claude/rules/ui.md`, `docs/schema-notes.md`, `docs/02-architecture.md` § 4, `docs/03-data-model.md`, `docs/HANDOFF.md`, `docs/DIAGRAMS.md`, `README.md`, open entries in `docs/05-roadmap.md` (never a **Check:** line), and open task files. Reviews, decisions, Done entries and `docs/archive/` are history and stay.
- D-48, D-57 and D-69 already point at the new homes (D-282).
- *From TASK-379 (6.79, PR #704):*
  - `writes.ts` is 66 lines of named re-exports, so its lists are also the script's map from a name to its module.
  - 70 files in `src` import it, five of them in `src/db`: `music-writes`, `queries` and `watch-writes` as `./writes`, `calibre-sync` and `carry` as `@/db/writes`. A few more name it in a comment.
  - 42 tests load it while they run (`await import("../src/db/writes")`, often into one variable typed `typeof import(…)`), so a script that only rewrites `import … from` lines misses them. `test/collection.test.ts` takes a type from it.
  - In `test/db-split.test.ts`, the test "src/db/writes.ts holds only named re-exports" and the re-export test for its modules go with the file.
  - In `test/module-boundaries.test.ts`, `writes` leaves `SHARED` (a test fails while it lists a module that is gone), and the made-up `src/db/writes.ts` in its cases needs another name. `test/write-rules.test.ts` has a made-up one too.
  - Also naming it, and not listed above: `docs/STATUS.md` and three comments in `etl/views.sql`.
  - For `largeFiles`: `book-add-writes.ts` is the largest of the new modules, at 49.6 KB.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the end state: the file gone, no mention but history, no circular import, and every suite green):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [ ] AC-2: `git grep` for `writes.ts` and for an import of the old module finds nothing in `src`, `test`, `scripts`, `.claude` or an open task; the PR lists each remaining mention and why it is history.
- [ ] AC-3: `test/db-split.test.ts` fails if `src/db/writes.ts` exists again.

## Out of scope

- Any change to a function.
- Sending a comics-only change to the comics browser tests alone (it would change D-173).

## Files likely touched

- `src/db/writes.ts` (deleted)
- the importers in `src` and `test`; the documents above
- `test/db-split.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`; `npm run test:no-e2e`; the whole browser suite in CI.
- Manual: `npm run dev`, open each medium's dashboard, a book, a run and `/plan` → expected: as before.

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
