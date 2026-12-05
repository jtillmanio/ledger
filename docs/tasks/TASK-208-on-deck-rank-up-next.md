---
id: TASK-208
title: 5.33 Rank On deck (2 of 2) — reorder On deck on Up next, and read it in rank order
status: Ready
depends_on: [TASK-207]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-208 — 5.33 Rank On deck (2 of 2) — reorder On deck on Up next, and read it in rank order

## Goal

On Status → *Up next*, the On deck group can be reordered the way a quarter is, and every screen that lists On deck shows the order you gave it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.33 Rank On deck (M17), *Reordered where a quarter is* and *Read in rank order* bullets. D-210, amending D-37. Feature F-18. Its **Check:** is the contract.
- **Split, 2 of 2.** TASK-207 stores On deck's order and makes every plan write keep it, including `PATCH /api/plan` with `period: "on_deck"`. This part draws it, and **its merge ticks 5.33**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **The controls.** A quarter on Up next is `PlanQuarter` (`src/components/PlanQuarter.tsx`, on `ReorderList`): a drag handle with a fine pointer and a ⋯ menu of *Move to top · Move up · Move down*, each one `PATCH /api/plan` with an Undo. The On deck group (`src/app/books/status/page.tsx`, `g.kind === "on_deck"`) draws `StatusBookRow`s inside 4.5b's genre sections (`deckSections`, `src/lib/on-deck.ts`) with no reorder. With no genre chip chosen it gains `PlanQuarter`'s controls, its handle naming *On deck*.
- **A genre chip chosen** (4.5b): the rows keep the one order and no reorder control shows, because a move within a filtered list is ambiguous. Inside each genre section the books run by rank, not by series then title (`on-deck.ts`'s comment says *D-37: On deck has no order of its own*; it changes with D-210).
- **Read in rank order:** the dashboard's On deck (`src/app/books/page.tsx`, `OnDeckRow`), the Library's `sort=plan` and 2.10b's *On deck* group already get rank order from TASK-207's queries; this task checks the screens show it.
- Design: `design/mockups.html` § `status` (the On deck group gains the handle and ⋯ menu; `ui.redrawFiles`: the frame is redrawn in the same PR, and `design/mockups-index.md` says so); § `bdash` (On deck). `docs/04-design.md` § 10 The UX floor. `.claude/rules/ui.md`.
- Decisions: D-210, D-37, D-124 (4.5b), D-40.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half at 390 and 1280px: *Move up* on the On deck group, the dashboard's order after a reload, no reorder control with a genre chip chosen, and axe. TASK-207 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: three books put On deck in turn hold ordinals 1–3; moving
the third to first leaves them at 1–3 in the new order; moving the
second into 2027-Q1 leaves On deck at 1–2, and Undo puts it back second;
a bare-year row with an ordinal is still refused; after up → down → up
On deck is 1…N. `onDeck` returns rank order. In the browser (0.11) at
390 and 1280px: the Up next tab's On deck group reorders with *Move
up*, and after a reload the dashboard's On deck lists the new order;
with a genre chip chosen no reorder control shows; axe passes.
- [ ] AC-2: Given On deck books A, B and C ranked 1–3 and no genre chip chosen, each On deck row on Up next has a drag handle (fine pointer) and a ⋯ menu with *Move to top · Move up · Move down*. *Move up* on B lists B, A, C, and the toast's Undo lists A, B, C again. A reload keeps whichever order was last saved.
- [ ] AC-3: Given A (Fantasy), B (Sci-Fi) and C (Fantasy) ranked 1–3, choosing *Fantasy* lists A then C with no handle and no reorder menu. With *All*, the Fantasy section lists A then C and the Sci-Fi section lists B: rank order inside each section, not title order.
- [ ] AC-4: After AC-2's *Move up*, the books dashboard's On deck lists B before A after a reload.
- [ ] AC-5: `design/mockups.html`'s `status` frames draw the On deck group with the handle and ⋯ menu at phone and desktop widths, and `design/mockups-index.md` notes the redraw (task 5.33).
- [ ] AC-6: The Up next tab's On deck group meets the UX floor (`docs/04-design.md` § 10): every handle and menu item is a real control named for its book and *On deck*, ≥ 24px (44px on a phone row); reduced motion turns off the drag animation; contrast holds in light and dark; screenshots at each `ui.viewports` width.

## Out of scope

- The order's storage, the constraint and the API (TASK-207).
- A reorder control on the dashboard's On deck card or in the Library: Up next is where On deck is reordered, as it is for a quarter.
- Planning a quarter from On deck (5.34).

## Files likely touched

- `src/app/books/status/page.tsx` — the On deck group draws `PlanQuarter`'s controls when no genre is chosen
- `src/components/PlanQuarter.tsx` — names *On deck* in its handle and help line, takes `on_deck` as its period
- `src/lib/on-deck.ts` — sections in rank order; its D-37 comment
- `design/mockups.html`, `design/mockups-index.md` — the `status` redraw
- `test/e2e/status.spec.ts` (or a new `test/e2e/on-deck-rank.spec.ts`) — AC-1's browser half, AC-2 to AC-4
- `test/status.test.ts` — `deckSections` keeps rank order inside sections (AC-3)

## Verification

- Automated: the e2e spec above at w390-light and w1280-light with axe; `test/status.test.ts` for rank order inside sections.
- Manual: `npm run dev`, Status → *Up next*, put three books On deck, *Move up* the second → the order changes and Undo puts it back; choose a genre chip → no handles show.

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
