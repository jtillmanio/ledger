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
plan_status: none
planned_at_commit:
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
