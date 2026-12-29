---
id: TASK-386
title: 6.81 The comics mark is written in `src/db`
status: Ready
depends_on: [TASK-376]
size: S
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-386 — 6.81 The comics mark is written in `src/db`

## Goal

Marking an issue read or unread is written where every other write is, and works exactly as before.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.81 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-8. Decision: D-282.
- **Today** `POST` in `src/app/api/progress/issue/route.ts` deletes and inserts `issue_progress` itself. `redateIssue`, which `PATCH` calls, is already in `comics-writes.ts` (TASK-376); the mark joins it.
- **What must not change:** the read belongs to the placement (hard rule 3), only a placement the app still shows can be marked (404), `prior` is read in the same transaction as the write, and its date travels as Postgres text so that Undo is exact to the microsecond.
- The route keeps the body check, the answers and the status codes, a date Postgres can't read (400) included. `validPrior` moves with its type.
- TASK-354 (6.64) strengthens these tests. Better after it.
- Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
`npm test`: a test fails when a route under `src/app/api/progress` writes a table
itself, and the issue-progress route tests pass with their expected answers
and status codes unchanged.
- [ ] AC-2: Given a read dated to the microsecond, marking it unread and undoing gives back the same `completed_at` and precision.
- [ ] AC-3: Given a placement removed from its run, or whose issue or run is deleted, marking it read answers 404 and writes nothing.

## Out of scope

- What a mark does, and its date rules.
- Range marking, which is already in `src/db`.

## Files likely touched

- `src/app/api/progress/issue/route.ts`, `src/db/comics-writes.ts`
- `test/placement-progress.test.ts`, and the source check beside it

## Verification

- Automated: `test/placement-progress.test.ts`; the source check fails on today's code; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark an issue read, Undo, mark it again, change its date, Undo → expected: each step as before.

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
