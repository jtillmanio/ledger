---
id: TASK-397
title: 6.88 Small faults on the books screens (1 of 2) — Plan and *This quarter*
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-397 — 6.88 Small faults on the books screens (1 of 2) — Plan and *This quarter*

## Goal

Plan's words match what it holds and what its buttons do, and *This quarter* fits a small phone.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.88 (M21; screen audit, batch F). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: the batch touches 14 files). TASK-398 does the Library, Status and a book's record, and ticks 6.88.
- **The findings**, in `docs/review/screen-audit.md` § *2. Books, daily use*, checked on `main` at `ef0dad9f`:
  - SA-17: at 360px over capacity, `QuarterStrip`'s three figures break over two lines each, and the last block's label pokes out past the strip at 360 and 390px.
  - SA-18: `src/app/books/plan/page.tsx` says *including these. Placing them won't change that*, and `PlaceThem.tsx`'s button says *Place them*, for one book too. Status has the same button beside *1 unplaced*.
  - SA-23 (owner: match the others): `.plan-place .btnrow` lets that button run about 700px wide at 1280px; the cards beside it have about 255px.
  - SA-68: `YearDecision.tsx` and `RebalanceSheet.tsx` say *against 50k a year* of what is left of this one (D-203). Say *against 50k left in 2026* for the year you're in; a later year keeps *a year*.
  - SA-71 (owner: *Move*): `RebalanceSheet.tsx` has `Drop ${books(count)}` twice, for books that go to On deck. The mockup (`rebalance`) uses both words: make its frames say *Move*.
  - SA-106: `PlanPicker.tsx` says *Moved to …* and *Couldn't move it.* for a book that had no plan.
- One message, *That book has moved. Close this and try again.*, stays: it is about another device.
- TASK-311 (Ready) changes `PlanPicker.tsx`; TASK-373 (Ready) changes how `RebalanceSheet.tsx` sends. Whichever is built later rebases. Tests assert *Drop N books* and *Place them*: grep for both.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `plan`, `rebalance`, `bdash`. Decisions: D-203, D-283 (the Rebalance sheet keeps whole thousands).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the clauses on Plan, TASK-398 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: with one book in the year and no
quarter, Plan's card and button say *it*, not *them*; *Rebalance* offers *Move 4
books*; a first plan's message is *Planned for Q1 2027*; a Library row with no
year starts its count with no dot; a filter with no match offers one way back; a
chosen genre is in view on load; a future day is never *Saved as*; *On hold*'s
message says *On hold*; and axe passes on each screen.
- [ ] AC-2: At 360px, given a quarter over capacity, each figure under *This quarter* is on one line, and at 360 and 390px no block's label passes the end of the strip. At 1280px *Place them* is no wider than the buttons on the cards above and below it.
- [ ] AC-3: Given today in 2026 and that year over, the card and the Rebalance sheet say *left in 2026*; given 2027 over, *a year*.
- [ ] AC-4: Both Rebalance sheets say *Move N books*; with none to move the button is `aria-disabled` with its reason, as now; no frame of `rebalance` says *Drop*.
- [ ] AC-5: Moving a book that had a quarter still says *Moved to …*, and a reread keeps its own words.
- [ ] AC-6: The changed parts meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- *Move* on a book in hand, and room in ended quarters (TASK-396).
- What Rebalance does, or any figure it shows.
- The skeletons (TASK-331).

## Files likely touched

- `src/app/books/plan/page.tsx`, `src/app/books/status/page.tsx`
- `src/components/PlaceThem.tsx`, `src/components/YearDecision.tsx`, `src/components/RebalanceSheet.tsx`, `src/components/PlanPicker.tsx`, `src/components/QuarterStrip.tsx`
- `src/app/globals.css`, `design/mockups.html`

## Verification

- Automated: `test/e2e/place-them.spec.ts`, `test/e2e/rebalance.spec.ts`, `test/e2e/plan-picker.spec.ts`, `test/e2e/books-dashboard.spec.ts` (the strip at 360px).
- Manual: put one book in a year with no quarter and open Plan → expected: *Place it*.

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
