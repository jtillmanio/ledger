---
id: TASK-420
title: 6.106 A button that goes away hands the keyboard's place on (3 of 3) — books
status: Ready
depends_on: [TASK-418, TASK-372]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-420 — 6.106 A button that goes away hands the keyboard's place on (3 of 3) — books

## Goal

On the books screens, planning, finishing or moving one book after another needs no trip back from the top.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.106 (M21; screen audit, batch X). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Every watch screen* (SA-84) and *Every screen* (SA-93), checked on `main` at `ef0dad9f`. Each with its *Undo*:
  - *Finished it* on the dashboard (`ThumbBar.tsx`); *Plan* on *On deck* (`OnDeckRow.tsx`); *Move* on Plan, to a quarter or Someday (`PlanQuarterRows.tsx`, `PlanPicker.tsx`); *Park* in the Library when the book leaves the filtered list (`BookStatus.tsx`); *Got it* on *Collection* when it fails, and the *Undo* of *Want it* (`CollectionList.tsx`).
  - The headings of *Coming out* (`books/releases/page.tsx`) and *Collection* (`Collection.tsx`) can't take focus, for when the last book goes.
- Use TASK-418's helper. A move made from a sheet also has the sheet's own return of focus: where the control that opened it has gone, the helper's target wins.
- On the dashboard no row is left behind: focus goes to the bar's new main button, or the heading.
- TASK-241 changes `ThumbBar.tsx`, TASK-311 `PlanPicker.tsx`, TASK-321 `CollectionList.tsx`, `BookStatus.tsx` and `Collection.tsx`.
- *From TASK-416 (6.104, PR #746):* a *Coming out* row's line for a failed *Got it* or *Remove* (`GotIt.tsx`) is now always on the page (`role="status"`, `sr-only` while empty), so it is announced: keep it mounted. In *Rank it*, both cards and *Try again* stay through a save and a failure, so focus stays on the button pressed (`ThisOrThat.tsx`).
- *From TASK-418 (6.106, PR #748):* the helper is `src/components/HandOn.tsx`. Draw a row's button as `HandOnButton`, or wrap a control that keeps its own ref in `HandOn`, with a `focusId` unique to the row and a `to` that is a module constant (`HandOnTo`: the `kind` the rows share, and `rest`, selectors inside `main` for when no row is left). Call `comesBack(focusId)` in the write's Undo once it is answered; a control that isn't a row takes it with `useArrival`. A heading named in `rest` needs `tabIndex={-1}`. A mouse or finger press moves nothing. In browser tests press with `focus()` and `keyboard.press` (`click()` is a mouse press); for a mouse test assert `document.activeElement` is the body, and set `overflow-anchor: none` where a row coming back above would move the page. *Finished it* on In flight already uses it (`FinishBook.tsx`).
- *From TASK-418 (6.106, PR #748):* `ThumbBar.tsx`'s Watch mark (`WatchVerb`) takes the helper's `useHandOn` ref through `MarkButton`'s `ref`, with an id for the bar and one for the header. The books verbs still use `useRefocus`.
- *From TASK-419 (6.106, PR #749):* `test/headings-take-focus.test.ts` lists *Coming out* and *Collection* as waiting: take each out when its heading gets `tabIndex={-1}`.
- *From TASK-419 (6.106, PR #749):* the last book off *Listen next* (`ListenNext.tsx`) leaves focus on nothing: pass `ReorderList`'s new `rest`, as `QueueList` does.
- *From TASK-419 (6.106, PR #749):* *Retry* after a failed *Done reviewing* (`ParkedDone.tsx`) goes when pressed and takes the keyboard's place with it.
- *From TASK-419 (6.106, PR #749):* flat buttons show no focus ring. `.rel-got .btn`, `.qrow .btn.sm` (comics' *Start* in *Your queue* too), `.slot-head .btn` (the comics dashboard's *All N* too) and `.shelf .start` set `box-shadow:none`, which is the ring `.btn:focus-visible` draws; write each as `:not(:focus-visible)`, as `.queue-verbs .btn` now is.
- *From TASK-419 (6.106, PR #749):* a page read again after a write can draw something above the list and push the handed-on button off a phone's screen. Where a books write does that, scroll it back as `QueueButton.tsx` does.
- *From TASK-419 (6.106, PR #749):* at 1024px and up, a full-page screenshot of a page taller than the window makes Chromium drop the emulated width for an instant, and a render then redraws the Plan rail as the sheet and back, losing its filters. It failed CI once, in `test/e2e/plan-sheet.spec.ts`'s 5.58 AC-6, which now makes the window hold the page for each shot. A spec of yours that shoots the rail and goes on using it does the same.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the books clauses, TASK-418 and TASK-419 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [ ] AC-2: Given three books *On deck*, planning each with the keyboard needs no Tab past the next row's *Plan*.
- [ ] AC-3: Given a book moved to another quarter on Plan, focus goes to the next book in the quarter it left; after *Undo*, to the book that came back.
- [ ] AC-4: Given a refused *Got it*, focus is on that row's *Got it*.
- [ ] AC-5: Given the last book gone from *Coming out* or *Collection*, focus is on the heading, and after *Undo* on the row that came back.
- [ ] AC-6: The changed lists meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- *Finished* on Status, which already hands focus on.
- Reordering by drag.

## Files likely touched

- `src/components/ThumbBar.tsx`, `src/components/OnDeckRow.tsx`, `src/components/PlanQuarterRows.tsx`, `src/components/PlanPicker.tsx`, `src/components/BookStatus.tsx`, `src/components/CollectionList.tsx`
- `src/components/Collection.tsx`, `src/app/books/releases/page.tsx`

## Verification

- Automated: `test/e2e/on-deck-next.spec.ts`, `test/e2e/plan-quarters.spec.ts`, `test/e2e/collection.spec.ts`, `test/e2e/releases.spec.ts`, `test/e2e/thumb-bar.spec.ts`.
- Manual: on Status → *Up next*, press *Plan* on two books in a row with the keyboard → expected: no Tab needed in between but the row's own.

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
