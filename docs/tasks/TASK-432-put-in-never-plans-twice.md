---
id: TASK-432
title: 5.66 A row's *Put in Q1* never plans a book twice
status: Ready
depends_on: [TASK-306]
size: S
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-432 — 5.66 A row's *Put in Q1* never plans a book twice

## Goal

Pressing *Put in Q1* on a book planned elsewhere since tells you where it is, instead of planning it a second time.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.66 (M17). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The path:** `write` in `src/components/PlanSheet.tsx` sends an Unlisted book, one with no status and a Parked one through `POST /api/books`. `writeDrawn`, beside it, places *Surprise me*'s book through `POST /api/plan/draft` (`placeMany`), which refuses with a sentence naming the quarter (`PlacedSince`, D-267 (5)).
- Proposed: the row uses that same write. `undoPlaceMany` already gives an Unlisted book its status back, and a Parked one its day.
- Today the row tells three answers apart: placed, *moved* and *already*. A book already in the quarter asked for is *already*, with no Undo: keep what the row says then.
- TASK-373 (6.78) changes how this file sends, and TASK-313 its search label. Design: `design/mockups.html` § `moveplan` and the planning sheet's own frame. Rules: `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with an Unlisted book listed on the sheet for 2027-Q1, then
placed in 2027-Q2, *Put in Q1* on its row is refused, the row names Q2,
and the book has one plan row, in Q2. One planned nowhere is placed and
To read, as today, and its Undo makes it Unlisted again.
- [ ] AC-2: The same refusal holds for a book with no status and for a Parked one found by the search; a Parked book placed and undone is Parked again on its old day.
- [ ] AC-3: Given the refusal, the row stays, its sentence is announced, focus stays on the button, and the quarter's totals don't change.
- [ ] AC-4: Given a book On deck since, it moves from On deck and has one plan row.
- [ ] AC-5: Given a book already in the quarter asked for, nothing is written and the row says what it says today.
- [ ] AC-6: The refused row meets the UX floor (`docs/04-design.md` § 10): the sentence is text in a neutral colour, targets stay 44px; screenshots at each `ui.viewports` width.

## Out of scope

- The add from Add books to a quarter.
- Refreshing the sheet when another tab changes the plan.

## Files likely touched

- `src/components/PlanSheet.tsx`
- `src/app/api/plan/draft/route.ts`, only if its body must change
- `test/plan-place-many.test.ts`, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: `test/plan-place-many.test.ts` and a component test of the row's refusal.
- Manual: open the sheet in two tabs, place an Unlisted book in Q2 in one, press *Put in Q1* in the other → expected: the row names Q2 and nothing is added.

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
