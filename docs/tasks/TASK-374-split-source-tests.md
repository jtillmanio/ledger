---
id: TASK-374
title: 6.79 `writes.ts` is split by subject (1 of 7) — the tests that read the file as text
status: Ready
depends_on: [TASK-364]
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-374 — 6.79 `writes.ts` is split by subject (1 of 7) — the tests that read the file as text

## Goal

The tests that protect the book rules keep protecting them once the code is in many files.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 1 of 7.** TASK-375 to 380 move the code. This part serves 6.80 as well.
- **Four tests read one file by name:** `test/write-rules.test.ts` (each rule once in `writes.ts`, its unused exports, and which names stay private), `test/query-fragments.test.ts` (each rule once in `queries.ts`), `test/quarter.test.ts` (no quarter spelled out) and `test/year-rank-migration.test.ts` (a retired column named nowhere). They read every module in `src/db` instead.
- **Left alone, some would pass without checking anything.** Reading more files may also find a copy that was always there: report it as a finding, and give the test a named exception rather than fixing it here.
- `uncalled` in `write-rules` counts an import from `writes`. It must follow a name through a re-export list and from a sibling module.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part is the tests the moves rely on; TASK-380 proves the rest):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [ ] AC-2: Given a second copy of a rule planted in another `src/db` module, each of the four tests that covers that rule fails; the PR shows it for each.
- [ ] AC-3: Given a function exported from a module and named only on a re-export list, `write-rules` reports it as unused.

## Out of scope

- Moving any code.
- Fixing a copy the wider search finds.

## Files likely touched

- `test/write-rules.test.ts`, `test/query-fragments.test.ts`, `test/quarter.test.ts`, `test/year-rank-migration.test.ts`

## Verification

- Automated: those four, and `npm run test:no-e2e`.
- Manual: none.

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
