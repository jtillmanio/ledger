---
id: TASK-347
title: 6.58 A plan move is sent by one function
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-347 — 6.58 A plan move is sent by one function

## Goal

Moving a book in the plan, from any screen, goes through one function. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.58 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-38, TD-39. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `PlanPicker`, `PlaceThem`, `RailDrag`, `PlanSheet`, `OnDeckRow` and `PlanQuarter` in `src/components`.
- The pattern: `franchiseWrite` in `src/lib/franchise-client.ts`.
- The add's undo by hand: `PlanSheet` and `BookShelves`; the shared one is `undoAdd` in `src/lib/book-add.ts`.
- TASK-311 and TASK-313 change two of these components: whichever goes second rebases.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a test fails when a component calls `/api/plan` with its own
`fetch`; the plan picker's, sheet's, rail's and On deck row's tests pass with
their expected values unchanged.
- [ ] AC-2: Each screen's message for a move that failed or was refused is the one it has today.

## Out of scope

- The other 90 or so hand-written requests: they move when their file is open.

## Files likely touched

- `src/lib/plan-client.ts` (new)
- the six components and `BookShelves`

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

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
