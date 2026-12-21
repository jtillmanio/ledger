---
id: TASK-299
title: 5.60 A quarter recipe: the mix you want (2 of 2) — making a recipe, and its slots on the sheet
status: Ready
depends_on: [TASK-296, TASK-298]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-299 — 5.60 A quarter recipe: the mix you want (2 of 2) — making a recipe, and its slots on the sheet

## Goal

You set the mix you want, and the planning sheet shows which parts are filled and which are open.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.60 A quarter recipe: the mix you want (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2** (`workflow.splitPolicy: split`). Its merge ticks 5.60.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **The slots** sit by the budget line: a filled one names its book, an open one is a button that sets the sheet's filters to it (TASK-296's state). *A reread* and *A new author* aren't filters: ask at plan time (proposed: they filter the same way, unlisted among the controls).
- **The editor** adds, counts, reorders and removes slots (`Stepper.tsx`, `ReorderList.tsx`). With no recipe, one quiet line offers it.
- Slots follow each placement and Undo without a reload. A year target shows none.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-210, D-222. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rule 6.
- *From TASK-296 (5.58, PR #519):* the filters are state in `PlanBody` (`src/components/PlanSheet.tsx`): `filters` (a `PlanFilters` from `src/lib/plan-filters.ts`, one choice each) and `genreName`. `src/components/PlanFilters.tsx` is controlled: `PlanFilters({ target, filters, genreName, onFilters, matches })`, so an open slot sets the sheet's filters by calling `changeFilters(next, name?)`, which also starts the epoch that drops late answers. A genre's *name* (its `genre` is the dotted path) comes from `/api/plan/filters`' counts or from the choice made, so pass the name when you set a genre from a slot. Setting filters from a slot opens nothing by itself: the *Filters in force* chips and *Clear* show them.
- *From TASK-298 (5.60, PR #524):* the data is in. `GET /api/plan/recipe?period=2027-Q1` answers `{ slots, fill }`: `fill` is `recipeFill`'s `FilledSlot[]` (`src/lib/plan-recipe.ts`), each slot `{ kind, value, count, position, books: [{ id, title, … }], open }`, empty with no recipe. `PUT /api/plan/recipe { slots, expect? }` replaces the whole recipe and answers `{ ok, before, after }`. Its Undo is `PUT { slots: before, expect: after }`, a 409 once the recipe has changed since; 400 for a bad slot or a genre no book has. The kinds' words are `RECIPE_KIND_WORDS`; a length's are 5.58's `PLAN_LENGTH_WORDS`. The slot-to-filter map is: length → `length`, genre → `genre` (pass its name), `owned_paper` → `own: physical`, `owned_audio` → `own: audio`; `reread` and `new_author` have no 5.58 filter, the plan-time question above. **A known gap** (D-263): finishing a planned reread takes its row out of the quarter (D-206), so its *A reread* slot reopens; say so on the slot, or ask at plan time. `test/db.ts`' `truncateAll` doesn't empty `plan_recipe`: a test that saves one runs `TRUNCATE plan_recipe` itself.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with the recipe *1 long, 2 short, 1 new author* and a 2027-Q1
holding a 200k and a 50k book by authors you've read and a 60k book by one
you haven't, in that order, the long slot and both short slots are
filled and *new author* is open; a second book by an unread author fills
it; a 60k book fills one slot, never two. Taking the 200k book out of the
quarter reopens the long slot. The recipe is the same for 2027-Q2, and
with none saved the sheet draws no slots. In the browser (0.11) at 390 and
1280px: a recipe is made and changed by keyboard, an open slot sets the
filters; nothing resolves to `--danger`; axe passes.
- [ ] AC-2: Given *2 short* and one short book planned, the sheet says one is filled and one open, in words.
- [ ] AC-3: Given a placed book that fills an open slot, the slot names it at once, and Undo reopens it.
- [ ] AC-4: Given a failed save, the editor keeps what you typed and says so in the neutral error style.
- [ ] AC-5: Given every slot filled, the sheet says the mix is complete once, with no celebration.
- [ ] AC-6: The slots and the editor: the UX floor (`docs/04-design.md` § 10) is met: a list a screen reader can follow, each open slot a button named for what it wants, 44px on the phone, open in grey; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- *Draft my quarter* (5.61).
- The recipe on the dashboard or the rail.

## Files likely touched

- `src/components/` (new): the slots and the editor
- `src/components/PlanSheet.tsx`: where they sit
- `src/app/globals.css`: styles, tokens only
- a new component test, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: a component test (filled, open, editing, a failed save), one flow in `test/e2e/plan-sheet.spec.ts` with axe.
- Manual: in `npm run dev`, set *1 long, 2 short* → tap the open *short* → expected: the sheet shows short books; place one, the slot names it.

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
