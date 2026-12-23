---
id: TASK-305
title: 5.63 Finish a series: what's left, and how long it takes (2 of 2) — the sheet, from a series and from planning
status: Ready
depends_on: [TASK-294, TASK-301, TASK-304]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a series of six 100k books, 1 read and 5 planned in bare 2027,
with 250k of room in 2027-Q1: four books and 400k words are left to plan;
the offer is 2 and 3 in 2027-Q1 and 4 and 6 in 2027. Accepting writes
those four rows, leaves 5's as it was, and one Undo removes the four. With
none of them planned and 2027-Q4 the target, the rest go in 2028. With no
room, all go in the year. In the
browser (0.11) at 390 and 1280px: it opens from the series page and from
the sheet, moving the line by keyboard changes both figures; axe passes.
- [ ] AC-2: Given every book in the year, the button says so and names no quarter.
- [ ] AC-3: Given a book planned out of order, its row says so in words.
- [ ] AC-4: Given a series fully read, the page has no *Finish this series*; with one book left it reads *Plan the last one*.
- [ ] AC-5: Given an accept from the series page, the page's rows show their new periods without a reload, and Undo takes them back.
- [ ] AC-6: The sheet: the UX floor (`docs/04-design.md` § 10) is met: focus on its heading when it opens and back on the button when it closes, the line's control worked by keyboard and announced with both totals, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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
