---
id: TASK-336
title: 6.50 No database code is kept only for its tests (2 of 2) — fields
status: Done
depends_on: [TASK-333, TASK-335]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-336 — 6.50 No database code is kept only for its tests (2 of 2) — fields

## Goal

The database is asked only for what a screen shows, and what a module exports is what others use. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.50 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2; ticks 6.50.** Findings: `docs/review/tech-debt.md` § TD-12 (the six fields, and which tests name each) and TD-19 (the 15 exports). Line numbers in the report are at `6225ef53`, and PR #569 has moved some since: find each place by its function's name.
- The sorts still use the dates in SQL (`last_read_on`, `last_on`): only the returned fields go. A test that reads a field as its proof checks the order, or the table, instead.
- `newIssues` is also in the answer of `POST /api/runs/[runId]/issues`; no screen reads it.
- The `runs.spine` column stays: dropping it is a schema change and the owner's question 2 in the report.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; with this part it holds for all of them):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a test fails for a function exported from `src/db/writes.ts`
that nothing in `src/` calls (`removeIssueFromRun` aside, if the owner
keeps it); a removed placement still keeps its read mark and still comes
back with it, and is restored, never duplicated (R3-06, S-07); the six
fields TD-12 lists are in no query's or write's answer.
- [x] AC-2: `npx tsc --noEmit` passes, and none of the six fields is in the types TD-12 names.
- [x] AC-3: Given series last read on different days, *Started series* and *Progress* list them in the same order as before, latest first and undated last.
- [x] AC-4: None of the 15 values TD-19 lists is exported, unless something outside its file has come to use it since; the PR names any that has.

## Out of scope

- Exported types, and the music modules, which open tasks may import from.
- Dropping `runs.spine`.
- Unused exports in `src/lib` and `src/components`: their own sessions of the review.

## Files likely touched

- `src/db/queries.ts`, `src/db/watch-queries.ts`, `src/db/writes.ts` — fields and exports
- `src/db/calibre-sync.ts`, `src/db/franchise-writes.ts`, `src/db/watch-writes.ts` — exports
- `test/resume-pointer.test.ts`, `test/started-series.test.ts`, `test/progress-page.test.ts`, `test/bulk-insert.test.ts`, and the fixtures that name a field

## Verification

- Automated: tests of the answers' keys that fail today; `npx tsc --noEmit`; `npm test`.
- Manual: open Comics, *Started series* and Progress in `npm run dev` → expected: the same rows in the same order.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS, 5,627 passed (with TASK-335)
- Audit PASS | CI PASS
- AC-4: 14 of the 15 values are no longer exported; the fifteenth, `setFollow`, was deleted by TASK-335. `runs.spine` stays (D-281).
- Merged as f7cd833f (PR #622). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
