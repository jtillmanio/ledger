---
id: TASK-405
title: 6.94 One total for a series
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: true
lane: books
merge: 4
plan_status: approved
planned_at_commit: 4b67f350
---

# TASK-405 — 6.94 One total for a series

## Goal

A series has one length, whichever screen you read it on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.94 (M21; screen audit, batch L). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-33 in `docs/review/screen-audit.md` § *Started series and series pages*, checked on `main` at `ef0dad9f`: `started_series()` in `etl/views.sql` returns `COUNT(*)` of the live books as `total`; `series_progress` says `COALESCE(bs.total_books, COUNT(b.id))`. The owner chose the second everywhere.
- **Only the total changes.** Which series are listed still depends on the next unread book in the Library, so a series with nothing left to read there stays off the list even when its total is higher.
- The function keeps its columns, so `CREATE OR REPLACE` is enough: no migration and no `DROP FUNCTION`. The Release's views step takes it live.
- The words may need care: *read 1 of 5* beside three listed books. The series page already says how many are missing; the plan says whether `StartedSeries.tsx` should.
- **For the plan gate:** nothing else reads `started_series().total`; confirm by grep, and say so.
- *The owner agreed the change, 2026-12-31 (D-296).* No question is open; the plan still needs their approval.
- TASK-372 changes `StartedSeries.tsx`. Progress's *main books* count is roadmap 6.109.
- Rules: `.claude/rules/schema.md`, hard rules 2 and 4; `docs/03-data-model.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
given a series with a recorded total of 5, 3 books in the Library and 1 read,
*Series you've started*, its own page and *Finish this series* all say 1 of 5;
with no recorded total they all say 1 of 3; and the same series are listed on
*Started*, in the same groups, as before.
- [ ] AC-2: Given a series whose recorded total is lower than the books listed, *Started* still says what its page says.
- [ ] AC-3: A soft-deleted book counts for nothing in either figure.
- [ ] AC-4: `test/started-series.test.ts` compares the function's `read` and `total` with `series_progress` for every series it lists.

## Out of scope

- Which book is next, and Progress's counts (roadmap 6.109).
- Correcting a recorded total.

## Files likely touched

- `etl/views.sql`, `test/started-series.test.ts`
- `src/components/StartedSeries.tsx`, only if the words change

## Verification

- Automated: `test/started-series.test.ts`, `test/views-real-data.test.ts`; `test/started-series-screens.test.tsx` if the words change.
- Manual: open Books → *Series you've started*, then one of its series → expected: the same two numbers.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Planned on 2026-12-31 against `main` at `4b67f350`. The owner approves it by merging the PR that adds it, before any code._

**What changes:** *Series you've started* takes a series' length from the same place its page does: the recorded total, else the live books counted. Nothing else about the list changes.

**Steps**

1. Add the tests below to `test/started-series.test.ts` and see AC-1, AC-2 and AC-4 fail.
2. `etl/views.sql`, `started_series()`: the final SELECT returns `COALESCE(bs.total_books, c.total)` for `total`, the expression `series_progress` uses. `bs` is joined there already. The comment above the function says what `total` is now. Same columns, so `CREATE OR REPLACE` is enough: no `DROP FUNCTION`, no migration.
3. `src/db/follow-queries.ts`: the type comment on `startedSeries`' `total` (*live books in all*) says the recorded total, else the live books.
4. `docs/03-data-model.md`, the `started_series(p_today)` row, if it says how `total` is counted.

**Who reads `total`** (grepped): only `startedSeries`, which `StartedSeries.tsx` prints as *read 1 of 5*. `startedSeriesCount` and `stillStarted` don't. Which series are listed, their groups and their next book come from other columns.

**The words stay:** the series' page already says how many books are missing, so `StartedSeries.tsx` isn't touched.

**Files:** `etl/views.sql`, `test/started-series.test.ts`; and `src/db/follow-queries.ts` and `docs/03-data-model.md`, not in the list above, for a comment and a sentence each.

**Tests**, in `test/started-series.test.ts`

- AC-1: "a recorded total of 5 with 3 listed and 1 read is 1 of 5 on *Started*, the page and *Finish this series*", and the same with no recorded total, 1 of 3. A second test sets a recorded total on some listed series and expects the same series, in the same groups and order, as without it.
- AC-2: "a recorded total below the books listed": *Started* says what `seriesPage` says.
- AC-3: "a soft-deleted book is in neither number", with and without a recorded total.
- AC-4: "every listed series has `series_progress`' read and total", over the file's whole fixture.
- `test/views-real-data.test.ts` runs as it is.

**Risk:** a recorded total can be lower than the books read, so a row could say *read 4 of 3*, as the page does today. Correcting a recorded total is out of scope.

**Size:** 4 files. **Follow-ups:** none expected.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
