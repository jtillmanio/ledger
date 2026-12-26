---
id: TASK-348
title: 6.59 Parked rows and the rebalance sheets are written once
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-348 — 6.59 Parked rows and the rebalance sheets are written once

## Goal

A change to a parked row or a rebalance sheet is made once. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.59 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-40, TD-41. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `ParkedRow` and `ParkedTitleRow`; `WatchNow` and `WatchMarkButton`; the two sheets in `RebalanceSheet.tsx`.
- TASK-234 adds a third parked row.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: the parked, *Mark watched* and rebalance tests pass with their
expected values unchanged, and a new test shows that both rebalance sheets draw
their list, save and refuse through the same code.
- [x] AC-2: Every message, label and focus target on these rows and sheets is the one it has today.

## Out of scope

- Any change to what they say (questions 4 and 6 of the report).

## Files likely touched

- `src/components/ParkedRow.tsx`, `ParkedTitleRow.tsx`, `WatchNow.tsx`, `WatchMarkButton.tsx`, `RebalanceSheet.tsx`
- `src/components/useParkedRow.ts` (new)

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The wording test turns red whenever a finished message moves → docs/tasks/TASK-361-copy-pass-test.md

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify: 5,651 passed and 1 failed (`copy-pass`: two sentences had moved, TASK-348), fixed and rerun with the tests around it, then whole in CI | Spec notes on #621 fixed
- Audit R1 FAIL (AC-2 unproven for the parked rows) → `test/failure-lines.test.tsx`, passing on the old and the new components; not audited again | CI PASS
- Merged as dadd5a60 (PR #621). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
