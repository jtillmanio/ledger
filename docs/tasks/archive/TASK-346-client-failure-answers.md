---
id: TASK-346
title: 6.57 The outside clients share their plumbing (2 of 2) — the routes
status: Done
depends_on: [TASK-345]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-346 — 6.57 The outside clients share their plumbing (2 of 2) — the routes

## Goal

Nine routes answer an outside service's failure through one function.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.57 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-20. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- The routes under `src/app/api/music` and `src/app/api/watch` that import `failureStatus`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: one test says how a `Retry-After` is read (seconds, missing, not a
number, below 1, each client's own default) and which status each failure
answers with; every client's and route's own tests pass with their expected
values unchanged; and a test fails when a client reads the header itself.
- [x] AC-2: Each route's status, body and `Retry-After` header are what they are today.

## Out of scope

- Routes that answer a failure as data on purpose.

## Files likely touched

- the routes that import `failureStatus` (a few lines each)
- `src/lib/outside.ts`, `test/outside.test.ts`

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
- Audit PASS (read, not run) | CI PASS
- Merged as f0d8565f (PR #619). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
