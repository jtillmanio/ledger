---
id: TASK-422
title: 6.107 A sheet that can't load says so where you pressed (2 of 2) — Plan, a book, series, ranking and Watch
status: Ready
depends_on: [TASK-421]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-422 — 6.107 A sheet that can't load says so where you pressed (2 of 2) — Plan, a book, series, ranking and Watch

## Goal

Every sheet in the app survives a lost connection the same way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.107 (M21; screen audit, batch Y). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-96 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`. Watch's three weren't tried there, and are written the same way.
- **This task's files:** `PlanQuarterRows.tsx`, `PlanRail.tsx`, `PlanSheet.tsx` (Plan); `BookStatus.tsx` (*Add a past read*, and its hand-made version of the same thing); `FinishSeriesButton.tsx`, `FollowOffer.tsx`, `RankSorter.tsx`; `AddToFranchise.tsx`, `AddToTitleShelf.tsx`, `WatchViews.tsx`.
- **More than eight files, on purpose:** each swaps `lazy` or `dynamic` for TASK-421's helper, a line or two. Splitting would leave the test below with a list of exceptions.
- `PlanSheet.tsx` loads *Finish this series* inside an open sheet: the message goes in its place and the sheet stays open.
- *From PR #753:*
  - `PlanRail.tsx` and `PlanQuarterRows.tsx` are done there (the owner, issue #751), so eight files are left here; those two are proved in `test/e2e/sheet-load.spec.ts`, whose `CONTROLS` list takes each new control; `look` names the one of a place whose line is looked at for the UX floor. A failed press costs about 0.6 s (the bundler retries once) and a PR may add 60 s of browser time, so prefer one page load a control, and give `opensBy: "press"` to a control that shares its line with one that proves *Retry*.
  - The pattern is in `src/components/SheetCode.tsx`: `const X = sheetCode(() => import("…"))`, an `onFail` that closes what the press opened, and `<LoadFailed what to onRetry />` beside the control. A named export is `sheetCode(async () => ({ default: (await import("…")).Name }))`: a `.then()` doesn't type.
  - Traps: inside a `Sheet`, close through `useSheetClose()` and show the line only once the sheet is gone, or Back has a dead press; keep the line out of another live region and out of `.row-more` (absolute); let it go when its control is redrawn (`to.isConnected`, or the props it was pressed on, as the rail does); a flex row needs `flex-wrap`.
  - Empty `NOT_YET` in `test/lazy-imports.test.ts`. Measure the pages' scripts and CSS before and after on a production build (TASK-421's AC-4 row says how).
- TASK-311, TASK-313, TASK-321, TASK-371, TASK-372 and TASK-373 change some of these files.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves it for the sheets it names, and the test over the whole app):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), on a production build: with no connection, pressing each
control that opens a sheet for the first time leaves the page as it was, says
beside the control that it couldn't load, and offers *Retry*; back online,
pressing it again, or *Retry*, opens the sheet with no reload; a test fails when
a sheet's code is fetched any other way.
- [ ] AC-2: With the chunk's request blocked, pressing each control named above leaves the page in place with a message and *Retry*; unblocked, it opens without a reload.
- [ ] AC-3: `test/lazy-imports.test.ts` fails on any `lazy(` or `dynamic(` in `src/` outside the helper, and names the file.
- [ ] AC-4: `BookStatus.tsx` has no way of its own left, and says what it said before.
- [ ] AC-5: The messages meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Changing what any sheet does once open.

## Files likely touched

- The ten components in Context
- `test/lazy-imports.test.ts`

## Verification

- Automated: `test/lazy-imports.test.ts`; a browser test that blocks the chunk on Plan and on a film's sheet.
- Manual: open Plan, turn off the network, press *Move* → expected: Plan stays, with a line by the button.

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
