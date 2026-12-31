---
id: TASK-424
title: 6.109 A series names one next book
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
lane: books
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-424 — 6.109 A series names one next book

## Goal

Whichever screen you ask, the next book of a series is the same one, and a count says what it counts.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.109 (M21; screen audit, batch AA). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-101 in `docs/review/screen-audit.md` § *Progress*, checked on `main` at `ef0dad9f`: `series_next` in `progressRows` (`src/db/progress-queries.ts`) puts a passed novella last; `seriesPage` (`src/db/grouping-queries.ts`) takes the first unread by position. The *read* and *total* of a completed or waiting series on Progress are `main_read` and `main_total`.
- **One rule in one place:** the plan says where (a function or view in `etl/views.sql`, or one query fragment, as `test/query-fragments.test.ts` checks), so the two can't drift again.
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* *Series you've started* follows the same rule. It says *Mike* today. Its order (`started_series()`, `follow_queue`) also picks the book a finish offers next, so what *Finished* suggests changes with it, and the owner knows. The plan lists every reader of that order and gives each a test.
- D-228 left the dashboard's *Or keep going* as it was: leave it.
- 6.94 (TASK-405) settles the totals of *Started* and the series page. *main books* here is a different count, said in words beside it.
- TASK-387 and TASK-388 change Progress's pieces: build on whichever is Done.
- *From TASK-388 (6.82, PR #735):* both are Done. `series_next` and the books totals are now in `bookProgress` (`src/db/book-progress-queries.ts`), and `progress-queries.ts` may name no table or view (`test/module-boundaries.test.ts`). `test/progress-page.test.ts` § *Books: what the recording doesn't reach (6.82)* pins what Progress does today with a passed novella, a book being listened to, one with no position, and two at one position.
- Rules: `.claude/rules/schema.md`, hard rule 2; D-224, D-228.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
given a series with main books 1 to 3 read, a novella at 1.5 unread and book 4
unread, Progress and the series' page both name book 4 next; with book 4 read
too, both name the novella, or both none; a completed or waiting series' count
on Progress says *main books* when novellas are left out of it, and nothing
more when it has none.
- [ ] AC-2: Given a novella you are not yet past, both screens name it in its place in the order.
- [ ] AC-3: Given a series being reread, both follow the pass (5.50) as Progress does today.
- [ ] AC-4: Given a next book that is parked, in hand or not out, both screens still do what each does today, and the test states it.
- [ ] AC-5: `test/query-budget.test.ts` shows no more queries on either page.
- [ ] AC-6: The words meet the UX floor (`docs/04-design.md` § 10): they fit at 360px and are read once; screenshots at each `ui.viewports` width.

## Out of scope

- *Or keep going*'s own choice of what to show (D-228). The plan says whether the shared order reaches it, and asks if it does.
- Universes and authors.

## Files likely touched

- `src/db/grouping-queries.ts` (`seriesPage`), `src/db/progress-queries.ts` (`progressRows`), `etl/views.sql` if the rule goes there
- `src/components/ProgressRows.tsx`

## Verification

- Automated: `test/series-page.test.ts`, `test/progress-page.test.ts`, `test/progress-rows.test.tsx`, `test/follow-next.test.ts` unchanged.
- Manual: open Progress, note a series' *Next*, and open it → expected: the same book is marked *Next up*.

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
