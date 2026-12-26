---
id: TASK-335
title: 6.50 No database code is kept only for its tests (1 of 2) — functions
status: Done
depends_on: [TASK-334]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-335 — 6.50 No database code is kept only for its tests (1 of 2) — functions

## Goal

The tests prove the code the app really runs. The three write functions that only tests call are gone, or kept because you said a screen will need one.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.50 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2; doesn't tick 6.50.** Findings: `docs/review/tech-debt.md` § TD-03, TD-07. Line numbers in the report are at `6225ef53`, and PR #569 has moved some since: find each place by its function's name.
- **Stop and ask at plan time:** will a screen ever remove one issue from a run? Proposed: no caller today, so delete `removeIssueFromRun`, and write it again with that screen.
- **`moveToTop`:** the app uses `moveInQuarter`, whose position 1 is the top. It answers a position or null where `moveToTop` answers true or false. 11 calls in 7 test files.
- **`addIssueToRun`** doesn't lock the run; the app's `insertIssuesIntoRun` does. It has 4 calls and `removeIssueFromRun` has 3, in `test/soft-delete.test.ts` and `test/placement-progress.test.ts`. `test/bulk-insert.test.ts` › *restores a placement removed from this run* already covers one case through the app's path.
- Over 8 files, but most are one-line edits to tests.
- Decisions: D-69 names `moveToTop` among the plan's helpers. Findings held by these tests: R3-06, S-07. Hard rule 4.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part does the functions, and TASK-336 the fields):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a test fails for a function exported from `src/db/writes.ts`
that nothing in `src/` calls (`removeIssueFromRun` aside, if the owner
keeps it); a removed placement still keeps its read mark and still comes
back with it, and is restored, never duplicated (R3-06, S-07); the six
fields TD-12 lists are in no query's or write's answer.
- [x] AC-2: Every case in `test/soft-delete.test.ts` and `test/placement-progress.test.ts` that called one of these functions still has a test, now through `insertIssuesIntoRun` or a row marked removed by the test; the PR lists each old case and where it went.
- [x] AC-3: Given a book third in a quarter, and another third on *On deck*, `moveInQuarter` to position 1 puts each first and the rest keep their order.
- [x] AC-4: D-69's row and `docs/schema-notes.md` no longer name `moveToTop` as a helper.

## Out of scope

- The unread fields and needless exports (TASK-336).
- A screen that removes an issue from a run.
- Roadmap 3.11 (arranging issues in a run).

## Files likely touched

- `src/db/writes.ts`
- `docs/review/decisions.md` (a note on D-69), `docs/schema-notes.md`
- `test/on-deck-next.test.ts`, `test/on-deck-rank.test.ts`, `test/plan-added-at.test.ts`, `test/plan-period.test.ts`, `test/plan-rail.test.ts`, `test/plan-reread.test.ts`, `test/reread-on-deck.test.ts` — `moveToTop`
- `test/soft-delete.test.ts`, `test/placement-progress.test.ts` — the other two
- `test/write-rules.test.ts` (TASK-334) — no exported function without a caller

## Verification

- Automated: the new test fails on today's `writes.ts`, naming the three functions; `npm test`.
- Manual: none; no screen calls them.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS, 5,627 passed | Schema R1 CHANGES (the uncalled-function test counted a name in an error message as a call) → rewritten on the syntax tree
- Audit PASS | CI PASS
- AC-1: `removeIssueFromRun` stays, as the one exception (D-281). The test also found `setFollow`, which is gone, and `movePlan`, which is private now.
- Merged as f7cd833f (PR #622). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
