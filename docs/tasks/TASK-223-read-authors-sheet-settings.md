---
id: TASK-223
title: 5.38 Suggestions from authors you've read lately (2 of 2) — the group in the sheet, Settings' field and the frames
status: Ready
depends_on: [TASK-219]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-223 — 5.38 Suggestions from authors you've read lately (2 of 2) — the group in the sheet, Settings' field and the frames

## Goal

The planning sheet shows *From authors you've read* with each book's reason line, and Settings lets you choose how many years back an author counts. The sheet's empty state names authors you've read among where suggestions come from.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38 Suggestions from authors you've read lately (M17). D-220. Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-219 built the column `reading_settings.suggest_author_years`, its `PATCH /api/settings` key, the `from_read_author` group in `plan_suggestions`, and the one `GROUP_NAMES` line the types need. This part is the screens. **Its merge ticks 5.38.**
- **The sheet** (`src/components/PlanSheet.tsx`): the group renders as every group does (`section.ps-group[data-reason]`, an `h3` heading, rows with *Put in Q2* and *Not now*), so no new component. The empty-state line (*Suggestions come from what you follow as Reading, On deck, releases and your to-read list.*) gains *authors you’ve read*. 5.34's reminder still puts *On deck* first (`groupOrder`).
- **Settings' field:** *Suggest authors read in the past N years*, a number field in the plan settings beside *Open the next quarter: N weeks before* (`src/components/PlanOpensSetting.tsx`, `src/app/settings/page.tsx`), saving through `PATCH /api/settings` with the key and range TASK-219 chose; its error shows as the plan setting's does. The field copies `PlanOpensSetting`.
- Design: `design/mockups.html` § `plan` (the planning sheet's 2.10b frames at phone, 834px and desktop) gains the group with a reason line, after *From authors you're reading*; § `settings` gains the field. `design/mockups-index.md` rows `plan` and `settings` note it (task 5.38, D-220). Screen inventory: `design/mockups-index.md`.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-220, D-104, D-210. Hard rule 6.
- *From TASK-219 (5.38, PR #443):* the range is 1–20 (`SUGGEST_AUTHOR_YEARS_BOUNDS` and `DEFAULT_SUGGEST_AUTHOR_YEARS` = 3 in `src/lib/settings.ts`; the column's CHECK matches). `readingSettings()` and the `PATCH /api/settings` answer carry `suggestAuthorYears`, so the Settings page can pass it to the field as `PlanOpensSetting` takes `planOpensWeeks`. A value out of range answers 400 `suggestAuthorYears is a whole number from 1 to 20`. `GROUP_NAMES.from_read_author` already reads *From authors you’ve read*. The detail line is *You've read N by <author> · last in <year>*, with a straight apostrophe as the other details have.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-219 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with X at 3 and today 2026-12-08, unfollowed author A with a
read finished 2025-03-01 (book 1 of series S) and books 2 and 3 of S To
read is listed under *From authors you've read* with book 2, not book 3,
and the reason *You've read 1 by A · last in 2025*; author B, last read
2022-06-01, is not listed, and is once X is 5; author W followed `reading`
is under *From authors you're reading* only; an Unlisted book of A is
tagged; a Parked book is never listed; A's book On deck stays under *On
deck*; no book is listed twice. In the browser (0.11) at 390px the group's
heading and reason line show, Settings saves X, axe passes.
- [ ] AC-2: Given an unfollowed author read last year with one To read book, the planning sheet at 390px shows a section whose heading reads *From authors you’ve read*, after *From authors you’re reading* when both have rows, and the book's row shows the reason *You've read 1 by <author> · last in <year>* and a *Put in Q…* button that places it.
- [ ] AC-3: In Settings, setting *Suggest authors read in the past N years* to 5 and leaving the field saves it: a reload shows 5, and an author last read four years ago now appears in the sheet's group. A value outside the range shows the field's error and saves nothing.
- [ ] AC-4: With nothing to suggest, the sheet's empty state reads *Suggestions come from what you follow as Reading, authors you’ve read, On deck, releases and your to-read list.*
- [ ] AC-5: `design/mockups.html` § `plan` draws the group with a reason line in the 2.10b sheet frames at phone, 834px and desktop, and § `settings` draws the field; `design/mockups-index.md` rows `plan` and `settings` note it (task 5.38, D-220).
- [ ] AC-6: The sheet's new group and the Settings field meet the UX floor (`docs/04-design.md` § 10): the group's heading is an `h3` like the others; each row's *Put in* button is a real button named for its book, ≥ 44px on a phone; the field has a visible label; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Which authors and books the group lists, and its order (TASK-219).
- The *Recommended* view (5.38c, TASK-225, TASK-226) and the backfill (5.38b, TASK-224).
- Any dashboard change.

## Files likely touched

- `src/components/PlanSheet.tsx`: the empty-state line
- `src/components/` (a new setting field copying `PlanOpensSetting.tsx`) and `src/app/settings/page.tsx`: Settings' field
- `design/mockups.html`, `design/mockups-index.md`: the group in the `plan` sheet's frames, the field in `settings`
- `test/e2e/plan-sheet.spec.ts`: AC-1's browser half, AC-2, AC-4, AC-6 (an unfollowed author with reads in its fixture)
- `test/e2e/settings.spec.ts`: AC-3
- `test/settings.test.tsx` or a new component test: the field's save and error

## Verification

- Automated: `test/e2e/plan-sheet.spec.ts` and `test/e2e/settings.spec.ts` at w390-light, plus their `@floor` tests for axe and contrast; the field's component test.
- Manual: in `npm run dev` with an unfollowed author read within three years and one To read book → *Plan this quarter…* lists that book under *From authors you've read*, reading *You've read N by <author> · last in <year>*; Settings → set the years to 1 → the author read two years ago leaves the group.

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
