---
id: TASK-343
title: 6.56 What a quarter is, is decided in one place (1 of 2) — the rule
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-343 — 6.56 What a quarter is, is decided in one place (1 of 2) — the rule

## Goal

One small module says what a year, a quarter and a plan period are, and the database reads use it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.56 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-21, TD-30. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- The narrow range (1900 to 2999) is the right one: the comment beside `TARGET` in `src/db/queries.ts` says why.
- `src/lib/plan-open.ts` and `src/lib/book-add.ts` (`PLAN_PERIOD`, `YEAR_OR_QUARTER`) are imported by screens: keep them free of server code.
- The database's own CHECKs stay as they are: changing one is a schema change.
- `src/lib/inbox.ts`, `look-back.ts` and `plan-rail.ts` read a quarter that is already valid: leave them.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: every plan route, sent `0000-Q1` and `0000`, answers 400 and writes
nothing; every plan test that was there passes; and a test fails when a file
under `src/app/api/plan` or `src/db/queries.ts` spells out a quarter's pattern
itself.
- [x] AC-2: `PLAN_PERIOD` and `YEAR_OR_QUARTER` refuse `0000`, `0000-Q1` and `1899-Q4` and accept `1900`, `2027-Q1` and `2999-Q4`; `PLAN_PERIOD` accepts `on_deck`.

## Out of scope

- The routes: part 2.

## Files likely touched

- `src/lib/quarter.ts` (new)
- `src/lib/book-add.ts`, `src/lib/plan-open.ts`
- `src/db/queries.ts`
- `test/quarter.test.ts` (new)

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
- AC-2: `PLAN_PERIOD` and `YEAR_OR_QUARTER` are gone, because a pattern can't check a range. `isPlanPeriod` and `isYearOrQuarter` (`src/lib/quarter.ts`) refuse and accept the values it lists.
- A move to year `0000` used to be saved. It is refused now.
- Merged as f0d8565f (PR #619). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
