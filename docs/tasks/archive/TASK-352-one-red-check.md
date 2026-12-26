---
id: TASK-352
title: '6.62 "Nothing is red" is one check'
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-352 — 6.62 "Nothing is red" is one check

## Goal

A red mark anywhere on a dashboard fails the same check on every screen.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.62 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-64. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- The general version: `colouredWith` in `test/e2e/watch-dashboard.spec.ts`.
- The others: `books-dashboard`, `dashboard-covers`, `parked-review`, `started-series`, `watch-detail`, `watch-list`, and `quarter-pace`, which checks six properties.
- Hard rule 6. TASK-234 changes `parked-review`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
the browser suite: the eight specs use one scan from `test/e2e/helpers.ts`, and
its own test shows it finds the danger colour as a text, a fill, a side border,
an outline and an icon, and ignores a border or outline that isn't drawn.
- [x] AC-2: Each of the eight specs checks the same part of the page it checks today.

## Out of scope

- The short versions: they move when their file is open, because the wider check may find red that is allowed.

## Files likely touched

- `test/e2e/helpers.ts`
- `test/e2e/harness.spec.ts`
- the eight specs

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

- Verify PASS, 5,609 passed (all of #620) | Spec notes on #620 fixed
- Audit PASS | CI PASS
- Merged as ea539f4a (PR #620). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
