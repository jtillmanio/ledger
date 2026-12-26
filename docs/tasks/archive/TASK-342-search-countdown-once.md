---
id: TASK-342
title: 6.55 The search countdown is written once
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-342 — 6.55 The search countdown is written once

## Goal

Every search box waits and retries by the same code, ready for music search. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.55 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-37. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `src/lib/use-search.ts` has `hold`, `onSearch` and `onAnswer` for this. The copies: `BookSearch`, `IssueSearch`, `WatchSearch`. `WholeList` counts down without `useSearch`: leave it.
- Three boxes fall back to 60 seconds when no wait is given; `WatchSearch` has none to fall back to.
- Decisions: D-84. TASK-231 and TASK-275 build music search on this.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: the countdown and its one retry are tested once, on `useSearch`: it
counts down to 0, searches again by itself once, not a second time, stops when
you search for something else and when the box closes; and a test fails when a
second `setInterval` countdown is written in the three search boxes.
- [x] AC-2: Every existing test of the three boxes passes with its expected values unchanged.

## Out of scope

- `WholeList`, which asks for a list and not a search.

## Files likely touched

- `src/lib/use-search.ts`
- `src/components/BookSearch.tsx`, `src/components/IssueSearch.tsx`, `src/components/WatchSearch.tsx`
- `test/use-search.test.ts`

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

- Verify: 5,651 passed and 1 failed (`copy-pass`: two sentences had moved, TASK-348), fixed and rerun with the tests around it, then whole in CI | Spec notes on #621 fixed
- Audit PASS | CI PASS
- Not proven by a test that fails on the old code: that the countdown stops when the box closes (`test/use-search.test.ts`, test audit). It holds by reading.
- Merged as dadd5a60 (PR #621). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
