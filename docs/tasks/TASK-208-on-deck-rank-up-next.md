---
id: TASK-208
title: 5.33 Rank On deck (2 of 2) — reorder On deck on Up next, and read it in rank order
status: Review
depends_on: [TASK-207]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 262dd644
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half at 390 and 1280px: *Move up* on the On deck group, the dashboard's order after a reload, no reorder control with a genre chip chosen, and axe. TASK-207 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: three books put On deck in turn hold ordinals 1–3; moving
the third to first leaves them at 1–3 in the new order; moving the
second into 2027-Q1 leaves On deck at 1–2, and Undo puts it back second;
a bare-year row with an ordinal is still refused; after up → down → up
On deck is 1…N. `onDeck` returns rank order. In the browser (0.11) at
390 and 1280px: the Up next tab's On deck group reorders with *Move
up*, and after a reload the dashboard's On deck lists the new order;
with a genre chip chosen no reorder control shows; axe passes.
- [x] AC-2: Given On deck books A, B and C ranked 1–3 and no genre chip chosen, each On deck row on Up next has a drag handle (fine pointer) and a ⋯ menu with *Move to top · Move up · Move down*. *Move up* on B lists B, A, C, and the toast's Undo lists A, B, C again. A reload keeps whichever order was last saved.
- [x] AC-3: Given A (Fantasy), B (Sci-Fi) and C (Fantasy) ranked 1–3, choosing *Fantasy* lists A then C with no handle and no reorder menu. With *All*, the Fantasy section lists A then C and the Sci-Fi section lists B: rank order inside each section, not title order.
- [x] AC-4: After AC-2's *Move up*, the books dashboard's On deck lists B before A after a reload.
- [x] AC-5: `design/mockups.html`'s `status` frames draw the On deck group with the handle and ⋯ menu at phone and desktop widths, and `design/mockups-index.md` notes the redraw (task 5.33).
- [x] AC-6: The Up next tab's On deck group meets the UX floor (`docs/04-design.md` § 10): every handle and menu item is a real control named for its book and *On deck*, ≥ 24px (44px on a phone row); reduced motion turns off the drag animation; contrast holds in light and dark; screenshots at each `ui.viewports` width.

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

- Roadmap 1.9's table and 4.5b's *Nothing is stored* bullet still call On deck unordered (approved at plan) → not tracked: a roadmap item's text is never edited; D-210 records the amendment
- `status.spec.ts`'s 2.2f test *AC-4: by keyboard focus goes to the next row* failed once locally (focus not on the long-titled row's Finished) in the first full run of the file, then passed in four later runs and in CI; In flight is untouched here → not tracked: did not reproduce; if CI shows it again it gets its own fix (a test reading focus after a move)

## Plan

Approved by the owner with the recommendations below (2026-12-05, in the `/implement-task` arguments).

### Steps

1. `src/components/StatusBookRow.tsx`: export the row's inner content (the 6.37 28×42 cover, the 3.5 title link, the place line, the status control) as `StatusBookContent`, so a reorder row can draw the same On deck row; `StatusBookRow` itself renders unchanged.
2. `src/components/PlanQuarter.tsx`: `period="on_deck"` names the list *On deck* (or *On deck, Fantasy* inside a genre section, `section` prop), gives each list its own help id, and draws the On deck row's own content (step 1) in place of the quarter body. `PATCH /api/plan` already takes `on_deck` (TASK-207).
3. `src/app/books/status/page.tsx`: with no genre chip chosen, each On deck section (one list when no book has a genre) is a `PlanQuarter` with `period="on_deck"`; with a chip chosen, plain `StatusBookRow`s, no handle and no ⋯.
4. `src/lib/on-deck.ts`: the comment says the sections keep the rows' rank order (D-210 amends D-37); the code already keeps the input order.
5. `src/app/globals.css`: On deck's ⋯ is 44px on a phone (AC-6); the cover top-aligned in the reorder row.
6. `design/mockups.html` § `status`: the desktop frame's On deck rows and a new On deck group in the 360 *Up next* frame draw the handle and ⋯; the notes and the rail drop *On deck has no order* and say sections run by rank (D-210); `design/mockups-index.md` notes the redraw (task 5.33).
7. Tests: a new *On deck ranked (5.33)* describe at the end of `test/e2e/status.spec.ts` (revised in Phase 3: a new spec file has no recorded shard time and tipped `test/e2e-shards.test.ts`'s 8-shard balance past 3%; the task file allows either), and its 4.5b block's comment says rank order; `test/e2e/status-covers.spec.ts` finds the On deck row as an `li.qrow`; `test/status.test.ts` rank order inside sections.
8. `src/components/ReorderList.tsx` (revised after ui-verifier R1, not in the Files list): a list's only row with no *Remove* draws no ⋯, where it drew one that opened an empty menu. On deck's genre sections make a one-book list common; a one-book quarter and a one-book Top books *Best of* year (no *Remove* either) had the same empty menu.

### Open questions, settled by recommendation

- Under *All*, each genre section reorders inside itself; a move lands on the neighbour's stored ordinal (`ReorderList` already sends the landing row's ordinal), so books in other sections keep their relative order. A handle is named *Reorder X, position i of n in On deck, Fantasy*.
- On deck rows keep their own content (6.37 cover, 3.5 title link) and gain the handle and ⋯, rather than taking the quarter row's look.
- Size: 11 files, UI only, already a split (2 of 2); four are test or doc touch-ups the change forces. Kept whole.

### Test strategy

- AC-1, AC-2, AC-4, AC-6: `test/e2e/status.spec.ts` § *On deck ranked (5.33)*, run once in w390-light and walking 390 and 1280 (the floor at every `ui.viewports` width): *Move up* on B, the toast's Undo, the reload, the dashboard's order after a reload, the handle and menu names and sizes, reduced motion, axe and contrast in light and dark, screenshots at each `ui.viewports` width.
- AC-3: the same spec (*Fantasy* chip: A then C, no `.drag`, no ⋯; *All*: sections in rank order) and `test/status.test.ts` (`deckSections` keeps rank order inside each section).
- AC-5: manual review of the `status` frames; `design/mockups-index.md` row.

### Risks

- Other specs read On deck's rows as `article.row` (status-covers, 4.5b): updated in step 7.

## Review log

Verify R1 FAIL(6: the new spec had no `@area` line; a new spec file tipped the 8-shard balance) → moved into status.spec.ts → R2 PASS | CI R1 cancelled (superseded) | Spec R1 CHANGES (AC-6 dark untested, chip test at 390 only) → fixed → R2 APPROVE | Audit R1 PASS | CI R2 PASS | UI R1 CHANGES (a one-book list opened an empty ⋯; reorder flows not walkable, the dev DB has one On deck book: the e2e fixtures cover them) → ReorderList fix (plan step 8) → Verify R3 PASS → Spec R3 APPROVE → UI R2 PASS | Lighthouse skipped (LIGHTHOUSE_MODE off)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 3 (spec), 2 (UI), 1 (audit)
- First-pass AC FAILs: 2 (AC-1 chip at 1280 and AC-6 dark untested; AC-6 empty menu on a one-book list)
- Plan revisions after approval: 2 (tests moved into status.spec.ts; ReorderList draws no empty ⋯)
