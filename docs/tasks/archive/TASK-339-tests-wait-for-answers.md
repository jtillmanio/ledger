---
id: TASK-339
title: 6.53 A component test waits for its answer, not for a fixed time
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-339 — 6.53 A component test waits for its answer, not for a fixed time

## Goal

A slow CI machine no longer turns an unrelated PR red.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.53 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-63. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- The pattern: `settle` and `inFlight` in `test/watch-taps.test.tsx`.
- Tests are sorted into groups by whether their own text names the test database, so the shared helper holds no database code.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
with every request in `spine-marks`, `reorder-moves`, `add-issues-run` and
`watch-taps` held back 600 ms, `npm test` on those four files passes; the same
delay on the files as they were fails at least one test in each of the first
three.
- [x] AC-2: `spine-marks`' check that only one request was sent still fails when a second one is.
- [x] AC-3: The four files take no longer than they did, within 10%, with nothing held back.

## Out of scope

- The browser suite's waits, and converting component tests that fake their answers.

## Files likely touched

- `test/in-flight.ts` (new)
- `test/spine-marks.test.tsx`, `test/reorder-moves.test.tsx`, `test/add-issues-run.test.tsx`, `test/watch-taps.test.tsx`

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

- Verify PASS, 5,608 passed | Spec APPROVE
- Audit PASS (read, not run; the timings are in the PR only) | CI PASS
- Merged as 8960e9c2 (PR #593). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
