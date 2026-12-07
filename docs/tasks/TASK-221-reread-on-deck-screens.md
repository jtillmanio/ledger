---
id: TASK-221
title: 5.39 A reread can go On deck (2 of 2) — the picker's chip, the Reread tag, the frames
status: Draft
depends_on: [TASK-220]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-221 — 5.39 A reread can go On deck (2 of 2) — the picker's chip, the Reread tag, the frames

## Goal

*Plan for…* on a book you've read offers *On deck*. Once it's there, the dashboard's On deck, Status → *Up next* and the planning sheet show it in its place, tagged *Reread*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.39 A reread can go On deck (M17; owner intake 2026-12-07), *Shown where On deck is* and *Moves keep it a reread* bullets. D-218 (amends D-206). Feature F-23. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-220 lifted `planMove`'s refusal and made `onDeck`, `booksUpNext`, the Library's `sort=plan` and `plan_suggestions`' `on_deck` group read reread rows, each with a `reread` flag. This part is the screens. **Its merge ticks 5.39.**
- **The picker:** `src/components/PlanPicker.tsx` hides the *On deck* chip for a reread (`{!book.reread && …}`, with the comment *On deck lists To read books only*). Show it, and name the outcome as the picker names a reread's other targets (*Reread planned for On deck*). Its heading already reads *Read · reread not planned* / *reread · <period>* (5.26).
- **The tag:** a grey **Reread** badge, as 5.26 draws it on a quarter's row (`bdg dn plan-reread`, `src/components/PlanQuarterRows.tsx`) and the sheet draws it (`bdg dn ps-tag`, `src/components/PlanSheet.tsx`). It goes on the dashboard's On deck row (`src/components/OnDeckRow.tsx`), Status → *Up next*'s On deck rows (`src/app/books/status/page.tsx`, with 5.33's handle and ⋯ menu unchanged) and the sheet's *On deck* group. Grey, never red (hard rule 6).
- **The Library's ⋯:** *Plan for…* in a Read book's `⋯` (`src/components/BookRowMenu.tsx`, 5.26) opens the picker. Nothing changes there beyond the picker.
- Design: `design/mockups.html` § `moveplan` (the picker: a Read book's chips with *On deck*), § `bdash` (an On deck row tagged *Reread*) and § `status` (an *Up next* On deck row tagged *Reread*), at phone, tablet and desktop, redrawn **before** the code. `design/mockups-index.md` rows `moveplan`, `bdash` and `status` note it.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-218, D-206, D-210, D-134. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-220 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with two books On deck, planning Read book R On deck writes one
row at ordinal 3 with `reread` set and leaves R Read with its rank; `onDeck`
lists R third, marked a reread; `plan_capacity` is unchanged; with today
2026-12-20, moving R to 2027-Q1 (open, 5.34) keeps `reread` and leaves On deck at 1–2, and Undo puts it
back third; *Read again* sets R Reading and leaves no plan row. In the
browser (0.11) at 390 and 1280px: *Plan for…* in a Read book's `⋯` in the
Library offers *On deck*, the dashboard's On deck shows R tagged *Reread*,
axe passes.
- [ ] AC-2: Choosing *On deck* in a Read book's picker shows a toast reading *Reread planned for On deck* with Undo. Undo takes it off On deck and the book stays Read. A To read book's picker is unchanged.
- [ ] AC-3: With R On deck, Status → *Up next*'s On deck group lists R tagged *Reread* in its rank, with the drag handle and the ⋯ menu. *Move up* on R moves it up one, and after a reload the dashboard's On deck lists the new order.
- [ ] AC-4: The planning sheet's *On deck* group lists R tagged *Reread*, with *Put in <quarter>*. Putting it in the open quarter moves it off On deck, and the plan page's quarter row shows it tagged *Reread* (5.26).
- [ ] AC-5: `design/mockups.html` § `moveplan`, § `bdash` and § `status` draw the chip and the tag at 360, 834 and desktop. `design/mockups-index.md`'s three rows note it (task 5.39, D-218).
- [ ] AC-6: The picker, the dashboard's On deck and Status → *Up next* meet the UX floor (`docs/04-design.md` § 10): the *On deck* chip is a real button with `aria-pressed`, ≥ 44px on a phone; the tag's text meets contrast in light and dark; no computed colour on the dashboard equals `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The write and the readers (TASK-220).
- Showing a planned reread in Up next's quarter rows (5.32).
- Offering *On deck* for a reread in the quarter-close review (5.35b).

## Files likely touched

- `src/components/PlanPicker.tsx`: the *On deck* chip for a Read book, its outcome's words
- `src/components/OnDeckRow.tsx`: the *Reread* tag
- `src/app/books/status/page.tsx`: the tag on Up next's On deck rows
- `src/components/PlanSheet.tsx`: the tag in the *On deck* group (if not already drawn for a Read book's suggestion)
- `design/mockups.html`, `design/mockups-index.md`: the frames
- `test/e2e/plan-reread.spec.ts`: AC-1's browser half, AC-2 to AC-4, tagged per D-161
- `test/e2e/plan-picker.spec.ts`: the To read picker unchanged

## Verification

- Automated: `test/e2e/plan-reread.spec.ts` at w390-light and w1280-light (plus `@floor` for axe, contrast and sizes); `test/e2e/plan-picker.spec.ts`, `test/e2e/books-dashboard.spec.ts` and `test/e2e/status.spec.ts` still pass.
- Manual: in `npm run dev`, a Read book's `⋯` → *Plan for…* → *On deck* → the dashboard's On deck lists it last, tagged *Reread*; Undo → gone, and the book is still Read with its rank.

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
