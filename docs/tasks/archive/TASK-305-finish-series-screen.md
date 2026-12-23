---
id: TASK-305
title: 5.63 Finish a series: what's left, and how long it takes (2 of 2) — the sheet, from a series and from planning
status: Done
depends_on: [TASK-294, TASK-301, TASK-304]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ca2c2b4b
---

# TASK-305 — 5.63 Finish a series: what's left, and how long it takes (2 of 2) — the sheet, from a series and from planning

## Goal

From a series' page or the planning sheet you see what finishing it takes, and plan it in one tap.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.63 Finish a series: what's left, and how long it takes (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2** (`workflow.splitPolicy: split`). Its merge ticks 5.63.
- **Two ways in:** a button on `src/app/books/series/[id]/page.tsx`, and *Finish this series* from a planning row whose book is in a series. From planning it replaces the sheet's body and *Back* returns to it: two stacked sheets are not the app's pattern (D-230 makes the second a hop).
- **The list** draws the line between the quarter and the year as a control: *Read more this quarter* and *Read fewer*, or a step on each row; TASK-294's frame says which. Both totals follow.
- The button on the page says both halves in words: *Put 2 in Q1 2027 and 3 in 2027*.
- The series page is measured (0.14e): load the sheet's code when it opens.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- *From TASK-304 (5.63, PR #534):* `GET /api/plan/series?series=&period=` answers `SeriesFinish` (`src/db/queries.ts`): `books` with a `state` and `notOut`, `left`, `toPlan`, `split`, `outOfOrder`, `quarters` and `waiting`. `POST` takes `{ series, period, quarter, year }`, every book left to plan in series order; its undo is `DELETE /api/plan/draft`. A closed quarter, or a series changed since, is a 409. As the line moves, call `outOfOrder` and `finishTotal` (`src/lib/finish-series.ts`, no database import).
- *From TASK-304 (5.63, PR #534):* `outOfOrder` names each planned book once, with only the first earlier book it comes before. `quarters` counts every book left to read, the planned ones too, so its words are `left`'s, not `toPlan`'s.
- Decisions: D-253, D-34, D-144, D-210, D-230. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rule 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a series of six 100k books, 1 read and 5 planned in bare 2027,
with 250k of room in 2027-Q1: four books and 400k words are left to plan;
the offer is 2 and 3 in 2027-Q1 and 4 and 6 in 2027. Accepting writes
those four rows, leaves 5's as it was, and one Undo removes the four. With
none of them planned and 2027-Q4 the target, the rest go in 2028. With no
room, all go in the year. In the
browser (0.11) at 390 and 1280px: it opens from the series page and from
the sheet, moving the line by keyboard changes both figures; axe passes.
- [x] AC-2: Given every book in the year, the button says so and names no quarter.
- [x] AC-3: Given a book planned out of order, its row says so in words.
- [x] AC-4: Given a series fully read, the page has no *Finish this series*; with one book left it reads *Plan the last one*.
- [x] AC-5: Given an accept from the series page, the page's rows show their new periods without a reload, and Undo takes them back.
- [x] AC-6: The sheet: the UX floor (`docs/04-design.md` § 10) is met: focus on its heading when it opens and back on the button when it closes, the line's control worked by keyboard and announced with both totals, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- A date you'll finish by.
- Progress or meters on this sheet.

## Files likely touched

- `src/components/` (new): the sheet's body
- `src/app/books/series/[id]/page.tsx`: the button
- `src/components/PlanSheet.tsx`: the way in and back
- `src/app/globals.css`: styles, tokens only
- a new component test, `test/e2e/series.spec.ts`

## Verification

- Automated: a component test (moving the line, the words on the button), one flow in `test/e2e/series.spec.ts` with axe.
- Manual: in `npm run dev`, a series you're partway through → *Finish this series* → expected: the books and words left match its page; accept, then Undo.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- ui-verifier can't sign in to the development server: a deny rule refuses the passcode read → not tracked: already in docs/OWNER-CHECKLIST.md § Actions from follow-ups (from TASK-299, PR #527)
- On the phone the series page's *Reread* is 33.5px tall, under the 44px beside it (UI walk; from 5.9) → not tracked: over the 24px floor (`.claude/rules/ui.md`), which asks 44px only of thumb-bar and icon buttons
- At either end the line's held button gives no reason of its own (spec review, not blocking) → not tracked: accepted as is; the emptied half reads *0 books* beside it
- An expected edge of AC-4: one book left that is already planned reads *Finish this series* → not tracked: as planned and drawn in the mockup's note

## Plan

_Approved by the owner in session, 2026-12-23 ("approve plan with recommendations", sent before the plan was drafted, with "no input needed from me"). Built in an Opus session though the task says `sonnet`, for the same reason._

**Steps**

1. `src/lib/finish-series.ts`: `finishOffer(books)` (*Plan the last one*, *Finish this series* or no button), `moveLine(split, by)`. `src/lib/plan-open.ts`: `openQuarter(today, weeks)`, the quarter you plan: the next once it is open, else the one you're in. `reminderQuarter` uses it.
2. `seriesFinish` also answers `read`, `total` (`series_progress`, as the page says them) and `capacity`, for the drawn *You've read 1 of 7* and *673k of 760k*. Derived, nothing stored.
3. `src/components/FinishSeries.tsx`: the body (loading, failed, nothing to plan, the two halves, the line's two buttons, the one primary button, a 409 with *Look again*), and `FinishSeriesSheet`, the same in the shared `Sheet`.
4. `FinishSeriesButton` in the series page's side block, which loads the sheet's code on the tap. The page reads `seriesToFinish` for the label.
5. `PlanSheet`: a row's ⋯ with *Finish this series*; the host swaps the heading and body and draws *‹ Back to planning*. The planning body stays mounted, hidden, so its search, filters and placed rows survive. `Sheet` gains `lead` (above the heading) and a step (`useSheetStep`): browser Back unwinds to planning, every close leaves whole (D-34, D-230).
6. Styles, the mockup's frames, tests.

**Recommendations taken**

- The quarter: a quarter's sheet uses its own; the series page uses the quarter you plan (step 1); a year's sheet uses the last open quarter in that year, and offers nothing when the year has none.
- The button follows the mockup's *Put 2 in Q1 and 3 in 2027*, which the roadmap also says; the task's Context has *Q1 2027*, and the mockup wins on copy. The heading above names the year.
- AC-3 puts the out-of-order words on the book's own row, where the mockup had a line under the list; the frame is redrawn.
- With everything planned the button stays (it says what is left, and focus has somewhere to return after an accept); with only books in hand, Parked or not out it goes.
- The words figure is what is left to plan. The quarters count everything left to read, so when the two differ the sentence says so.

**Files**: `src/components/FinishSeries.tsx`, `FinishSeriesButton.tsx` (new); `SeriesBooks.tsx`, `PlanSheet.tsx`, `Sheet.tsx`; `src/app/books/series/[id]/page.tsx`, `loading.tsx`; `src/app/globals.css`; `src/lib/finish-series.ts`, `src/lib/plan-open.ts`, `src/db/queries.ts`; `design/mockups.html`; `test/finish-series-screen.test.tsx` (new), `test/finish-series.test.ts`, `test/plan-open.test.ts`, `test/series-books.test.tsx`, `test/e2e/series.spec.ts`.

**Revision 1, while building**: `loading.tsx` (the button's skeleton) and `test/plan-open.test.ts` joined the files. The planning link's `?plan=` now comes off the address through the router, not `history.replaceState`: the router's tree kept the parameter, so on the phone a refresh after the step's Back reloaded the document and lost the *Planned* line and its Undo. `positionText` moved to `src/lib/format.ts` (one builder of `#n`), `design/mockups-index.md` has its line ranges again, and `test/query-budget.test.ts` allows the page its two new reads, still in one wave (`docs/02-architecture.md` says so).

**Test strategy**

- AC-1: `test/finish-series.test.ts` (TASK-304's data half, with the new fields); `test/e2e/series.spec.ts`, *5.63 Check*, at 390 and 1280px from both ways in.
- AC-2, AC-3: `test/finish-series-screen.test.tsx`, the button's words and the row's.
- AC-4: `test/finish-series-screen.test.tsx` (`finishOffer`), `test/series-books.test.tsx` (the page).
- AC-5: the *5.63 Check* spec: rows change without a reload, Undo takes them back.
- AC-6: the *5.63 AC-6* spec: every width, light and dark, targets, contrast, axe, screenshots; focus in both.

**Risks**: the shared `Sheet` changes, so every sheet's focus and Back must hold: the step and the lead do nothing unless used.

**Size**: over 8 files, no migration. This is already the second half of a split, and its two ways in share one body, so it stays whole.

**Follow-ups**: none found at planning.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL (6: `#n` built outside `format.ts`, three mockup index ranges, the page's query budget, one timeout under load) → R2 PASS | R3 PASS (after the review and CI fixes)
- Spec R1 CHANGES (AC-6: an emptied half was announced as "none with a count") → fixed | Schema R1 APPROVE (the budget's line in `docs/02-architecture.md`, fixed) | Audit R1 PASS
- PR review: Undo in a year's sheet dropped focus → fixed | CI R1 FAIL (`series.spec.ts`, 5.63 Check, w390-light: focus went to the ⋯ and not the line's Undo in a production build) → fixed
- UI R1 NOT RUN on the development data (the passcode read was denied) → R2 PASS, on the test database with seeded series: all six ACs, 360 to 1280px, light and dark. Fixed from it and the screenshots: the page button's size, the gap under *Back to planning*, a planned row's title muted as drawn; the mockup's *Finish this series* moved under *Reread*
- Spec R2 APPROVE (code; the close-out wording it asked for is in)
- CI R2 PASS (`6880b0f9`) | Drift R1 update first (behind 1, PR #536; conflict in `design/mockups-index.md`, line numbers only) → rebased, ranges recomputed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 1 (AC-6)
- Plan revisions after approval: 1
