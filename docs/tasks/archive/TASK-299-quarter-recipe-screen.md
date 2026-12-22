---
id: TASK-299
title: 5.60 A quarter recipe: the mix you want (2 of 2) — making a recipe, and its slots on the sheet
status: Done
depends_on: [TASK-296, TASK-298]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 2c7f324f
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [x] AC-2: Given *2 short* and one short book planned, the sheet says one is filled and one open, in words.
- [x] AC-3: Given a placed book that fills an open slot, the slot names it at once, and Undo reopens it.
- [x] AC-4: Given a failed save, the editor keeps what you typed and says so in the neutral error style.
- [x] AC-5: Given every slot filled, the sheet says the mix is complete once, with no celebration.
- [x] AC-6: The slots and the editor: the UX floor (`docs/04-design.md` § 10) is met: a list a screen reader can follow, each open slot a button named for what it wants, 44px on the phone, open in grey; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- Decision: the recipe's screen choices, R1 to R6 in the Plan (approved at plan) → docs/review/decisions.md § D-265
- *Draft my quarter* fills *A reread* and *A new author* slots from the `slot` filter's pool (approved at plan) → docs/tasks/TASK-300-quarter-draft-and-batch-placing.md § Context
- The `plan_recipe` row said "The screen is TASK-299's" (approved at plan) → docs/03-data-model.md § 4. Proposed additions
- The ui-verifier couldn't sign in from a worktree: a deny rule blocked its passcode read → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The editor's *The lowest is 1* under each count of 1 is the shared `Stepper`'s rule (D-123), which the mockup doesn't draw → not tracked: the owner judges it on the preview walk

## Plan

_Approved by the owner with the task's start: "approve plan with recommendations"._

**Choices taken (recommendations)**

- R1. *A reread* and *A new author* are one more filter, `slot` (`reread` | `new_author` | null), last in `PLAN_FILTER_KEYS`. It is never drawn in the Filter panel; it shows among *Filters in force*, counts in *Filter · n*, and *Clear* takes it off.
- R2. `slot=new_author` is `recipeFill`'s rule for a candidate: the book has an author, with no live read in `book_reads` finished before the target starts (an undated read counts as before). One shared SQL fragment, so the filter and the fill can't disagree. For a year target, before 1 January.
- R3. `slot=reread` lists Read books. The suggestions and *Everything that matches* hold To read and Unlisted books only, so with this filter the pool is `plan_sheet`'s rows that are Read, plus every other live Read book not planned in the target by `planSearch`'s own test, as `everything` rows. One pool helper for `planEverything` and `planFilterChoices`, so the count equals the list (D-259). No change to `etl/views.sql`.
- R4. An open slot replaces the filters in force with its own one (never merges).
- R5. The editor moves and removes with the `Menu` on `⋯`, as the mockup draws it, not `ReorderList` (which writes on every move; this editor has one *Save recipe*). The mockup beats the task's note.
- R6. A finished planned reread leaves the quarter (D-206), so its slot opens again: the editor says so in one line while *A reread* is in the draft. The fill rule is unchanged.

**Steps**

1. `src/lib/plan-filters.ts`: the `slot` key, its words (`PLAN_SLOT_WORDS`, which `RECIPE_KIND_WORDS` reuses), parse, count, query. `src/lib/plan-recipe.ts`: `slotFilters(slot)` (length → length, genre → genre, owned_paper → own physical, owned_audio → own audio, reread/new_author → slot) and `slotWord(slot, names)`.
2. `src/db/queries.ts`: R2 and R3; `planEverything` answers `reread` from the status; `recipeGenreNames(slots)` from `book_genre_levels`. `GET /api/plan/recipe` adds `names: { [path]: name }`. Route comments name the new filter.
3. `src/components/PlanRecipe.tsx` (new): the read (loading skeleton, neutral error with *Try again*, a late answer dropped), the slots, the editor. In `PlanSheet.tsx` it sits between `Budget` and `PlanFilters`, for a quarter only, and reads again after every placement, row Undo, toast Undo and *Left from* decision.
4. The slots: heading *Your recipe* with *2 of 6 filled*; filled ones a list, each *✓ Long: Morning Star*; open ones one dashed grey button a slot in a group *Open slots* (*Short*, or *Short · 2 open*), named *…open: show books that fill it*. All filled: *The mix is complete.* in one polite status line, nothing else. None saved: the quiet line and *Make a recipe*.
5. The editor in the recipe's place: a row a slot with `Stepper` (1 up to what 12 books leave) and `⋯` (*Move to top · Move up · Move down · Remove*, Remove not red: nothing is lost before Save); *Add a slot* chips for the kinds not used and *A genre…* (a `ChipMenu` over `GET /api/plan/filters`' genres); at 12 books the chips are `aria-disabled` with the reason. *Cancel*, *Save recipe*. Focus: opening goes to the editor's heading, a move stays on the row's `⋯`, a removal goes to the next row's `⋯` or the first chip, closing goes to *Change recipe* / *Make a recipe*. Esc cancels the editor, not the sheet, unless a menu or a stepper's field took it. Save is `PUT { slots }` with an Undo of `PUT { slots: before, expect: after }`; an unchanged draft just closes; a failed save keeps the draft and says so in the neutral error style.
6. `src/app/globals.css`: `.pr-*` rules after `.pf-*`, tokens only, from the mockup's `.pq-*`; 44px below 1024px, 32px from it, as `.pf-*` do.

**Files**

- `src/lib/plan-filters.ts`, `src/lib/plan-recipe.ts`, `src/db/queries.ts`, `src/app/api/plan/recipe/route.ts` (not in "Files likely touched": R1 to R3 and genre names), comments only in `src/app/api/plan/{filters,search,suggestions}/route.ts`
- `src/components/PlanRecipe.tsx` (new), `src/components/PlanSheet.tsx`, `src/components/PlanFilters.tsx` (*Clear* uses `NO_PLAN_FILTERS`), `src/app/globals.css`
- Tests: `test/plan-recipe-screen.test.tsx` (new), `test/plan-filters.test.ts`, `test/plan-recipe.test.ts`, `test/e2e/plan-sheet.spec.ts`, and the fetch mocks of the component tests that open a quarter's sheet

**Test strategy**

- AC-1: the `npm test` half is `test/plan-recipe.test.ts` (TASK-298's) and "no recipe: no slots" in `plan-recipe-screen.test.tsx`; the filter half is `plan-filters.test.ts` (`slot=new_author`, `slot=reread`, count equals list, a bad word is a 400); the browser half is one keyboard flow in `plan-sheet.spec.ts` at w390-light and w1280-light with axe and `noDanger`.
- AC-2 to AC-5: `plan-recipe-screen.test.tsx`, one named test each.
- AC-6: one `plan-sheet.spec.ts` test at w390-light over the six widths, light and dark, two states (slots, editor), with screenshots.

**Size**: over 8 files, kept whole: it is already half of a split, has no schema change, and AC-1 needs the filter and the screen together.

**Risks**: other specs and component tests that open a quarter's sheet now also fetch the recipe; `plan_recipe` is one global row set, so a spec that saves one empties it after.

## Review log

Verify R1 PASS | PR review PASS | CI R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE (3 minor, 2 taken) | Verify R2 PASS | CI R2 PASS
Audit R1 CHANGES (the toast's Undo test couldn't fail) → fixed, seen failing without the re-read; the colour check it suggested found the open slots drawn solid, not dashed (`.chip` won) → fixed | Verify R3 PASS | Audit R2 PASS | Follow-ups check APPROVE
CI R3 FAIL (owner-checklist.test.ts: the new item gave no *after the switch:* reason; the browser suite passed) → fixed | CI R4 PASS (3d6bc7d4)
UI R1 NOT RUN (sign-in: a deny rule blocked the passcode read) → its flow added to `plan-sheet.spec.ts` (5.60 AC-3, AC-5) on the test database; not an independent walk, and the `npm run dev` step is the owner's
Lighthouse skipped: `LIGHTHOUSE_MODE` isn't set (D-158)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (two deviations: the recipe is also read again when the quarter's figures change; one type line in `test/plan-suggestions.test.ts`)
