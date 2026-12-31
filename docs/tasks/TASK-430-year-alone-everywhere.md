---
id: TASK-430
title: 5.57c A year alone everywhere else
status: Ready
depends_on: [TASK-324, TASK-325]
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-430 — 5.57c A year alone everywhere else

## Goal

A book Hardcover knows only the year of reads as that year on every screen, and never as out on 1 January.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57c (M17). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The rule's homes:** `isYearAlone`, `isReleased` and `releaseShort` in `src/lib/release-date.ts`, with `YEAR_ALONE` for SQL. In the views, `books_not_out` (`etl/views.sql`) already reads a year alone as not out until that year is over (D-280).
- **What still reads it as a day**, checked on `main` at `43e31874`: the Collection (`src/db/collection-queries.ts`, the row's `release_date`, drawn by `CollectionList.tsx` with `releaseDay`); `seriesToFinish` (`src/db/plan-recipe-queries.ts`); and `plan_suggestions` in `etl/views.sql`, in three places: *Coming out*'s group 9, `new_book` for *Catch up*, and `catch_up`'s own check that the earlier book is out.
- The Collection's row needs the date's source as well as the date, or it can't tell Hardcover's 1 January from yours.
- **The question was:** does a year-alone book leave the *Coming out* and *Catch up* reasons altogether, or show there with the year (*Out 2027*)? The Check asks only that no reason calls it out or says *1 Jan*. Proposed: it leaves both, since it has no day to plan by.
- The function changes with `CREATE OR REPLACE`, no column. Roadmap 6.80 may have moved the queries. Design: `design/mockups.html` § `releases` for how a year alone reads. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`.
- *Settled in the lanes PR, and again by the owner on 2026-12-31 (D-296), so don't ask again:* a year-alone book leaves both reasons, *Coming out* and *Catch up*.
- *From TASK-441 (6.83, PR #736):* the comment above `plan_sheet` in `etl/views.sql` (*What the planning sheet suggests…*) says `planSuggestions` reads the room left. That function is gone; `planRoom` reads it. Correct the comment while you edit the file.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with a book dated 2027-01-01 by Hardcover and today
2027-02-01, the Collection says *2027*, *Finish this series* counts it as
not out, and no suggestion reason calls it out or says *1 Jan*; the same
date typed reads as it does now.
- [ ] AC-2: Given the same book dated 2027-12-31 by Hardcover, each of those places answers as it does for 2027-01-01; on 2028-01-01 *Finish this series* counts it as out.
- [ ] AC-3: Given an earlier book of a series dated 2027-01-01 by Hardcover and today 2027-02-01, *Catch up* doesn't suggest reading it before the next one.
- [ ] AC-4: The pattern for a year alone is written once in TypeScript and once in `etl/views.sql`, and a test fails if the two differ.
- [ ] AC-5: The Collection's row meets the UX floor (`docs/04-design.md` § 10): the year keeps the date's place and contrast; screenshots at each `ui.viewports` width.

## Out of scope

- *Coming out* itself, and an ISBN's own date (5.57b).
- Which books the draft takes (5.65).

## Files likely touched

- `src/db/collection-queries.ts` (the Collection's rows), `src/db/plan-recipe-queries.ts` (`seriesToFinish`)
- `etl/views.sql` (`plan_suggestions`)
- `src/components/CollectionList.tsx`

## Verification

- Automated: `test/release-date.test.ts`, `test/plan-suggestions.test.ts`, and the Collection's and *Finish this series*' own tests; `npm run test:views`.
- Manual: on `/books/collection`, find a book Hardcover dates 1 January → expected: *Out 2027*, no day.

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
