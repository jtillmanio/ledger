---
id: TASK-344
title: 6.56 What a quarter is, is decided in one place (2 of 2) — the plan routes
status: Done
depends_on: [TASK-343]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-344 — 6.56 What a quarter is, is decided in one place (2 of 2) — the plan routes

## Goal

Every plan route accepts and refuses the same periods.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.56 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-21, TD-30. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- Nine routes under `src/app/api/plan` hold a pattern; `isEnd` is in `close`, `draft`, `rebalance` and the plan route itself.
- `plan/planned` answers 400 where others answer 409, and a test says so: leave it.
- TASK-316 also changes `plan/close`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: every plan route, sent `0000-Q1` and `0000`, answers 400 and writes
nothing; every plan test that was there passes; and a test fails when a file
under `src/app/api/plan` or `src/db/queries.ts` spells out a quarter's pattern
itself.
- [x] AC-2: Each route's message for a refused period is the one it has today.

## Out of scope

- The body readers (6.16).

## Files likely touched

- `src/app/api/plan/**/route.ts` (one or two lines each)
- `test/quarter-routes.test.ts` (new)

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS, 5,788 passed (all of #619) | Spec APPROVE
- Audit R1 FAIL (AC-2 unproven) → `test/quarter.test.ts` holds the words of all 27 refusals; not audited again | CI PASS
- Merged as f0d8565f (PR #619). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
