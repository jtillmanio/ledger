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
plan_status: approved
planned_at_commit: 4b67f350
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

_Planned on 2026-12-31 against `main` at `4b67f350`. The owner approves it by merging the PR that adds it, before any code._

**What changes:** the rule Progress uses today becomes the one order for a series: books by position, except that a novella you are past goes behind the main books still open. It moves into `etl/views.sql`, and every screen that names a series' next book reads it there.

**Two views, nothing stored** (names may change)

- `series_main_books`: per user and series, how many main books are listed, read, unread and open, how far you've read, whether the series is done, its main-book total and how many are missing. These are today's `series_main` and `series_facts` in `src/db/book-progress-queries.ts`, moved unchanged.
- `series_order`: per user, series and live book, its place in the order. This is today's `series_next` order, moved unchanged. It ranks every live book, read or not, and each reader keeps choosing its own statuses.

**Every reader of the order**

| Reader | Today | After |
|---|---|---|
| Progress, `bookProgress` | the rule | the same, from the views |
| A series' page, `seriesPage` | first unread by position | the shared order |
| The Series list, `seriesList` | first unread by position | the shared order, so it still agrees with the page |
| *Series you've started*, `started_series()` | first by position | the shared order |
| What a finish puts On deck, `deckNext`, series level | first by position | the shared order |

**Unchanged:** `follow_queue`, `follow_next` and `reread_next`, so *Or keep going* (D-228), Now's *Next in* and the plan sheet stay as they are. `deckNext`'s subseries level keeps its own positions. The list of books on a series' page stays in position order; only *Next up* moves.

**When there is no next.** The page and the list say none today once books read reach the total. They take Progress's rule: none when every main book listed is read and the series is done. So a novella no longer fills in for an unread main book in the count, and a finished series with only a novella left names none on both.

**Steps**

1. Write the tests below and see them fail. Run `test/progress-page.test.ts` first: its novella tests are the rule's record and must pass unedited after step 2.
2. `etl/views.sql`: add the two views before `started_series()`. `book-progress-queries.ts` reads them in place of its own named parts; no row changes.
3. `started_series()`: `nexts` orders by the shared place. Same columns, no `DROP`.
4. `seriesPage` and `seriesList` in `src/db/grouping-queries.ts`: the next book comes from the same statement as the page. In a reread pass still going on (`reading`, fewer reread than the pass holds) `seriesPage` names `reread_next`'s book, and none while that one is in hand, as Progress does. The list's sort is unchanged.
5. `deckNext` in `src/db/follow-writes.ts`: the series level orders by the shared place. What it refuses to place is unchanged.
6. *main books*: a new true-or-false field on `ProgressRow`, true for a series whose own section is waiting or completed and which has a novella listed. All three pieces (books, comics, watch) give the column, in the same place. `ProgressRows.tsx` prints *4 / 4 main books* when it is true, and exactly today's text when not.
7. `design/mockups.html` § `progress`: one row with the words, then `npm run mockups:index`. `docs/03-data-model.md`: a row for each view.

**Files not in the list above, and why:** `src/db/book-progress-queries.ts` (where the rule lives since 6.82), `src/db/comics-queries.ts` (`comicsProgress`) and `src/db/watch-progress-queries.ts` (one column each), `src/db/follow-writes.ts` (the finish, D-296), `design/mockups.html`, `design/mockups-index.md`, `docs/03-data-model.md`, and `test/fixtures/progress-recorded.json` only to add the new field.

**Tests**

- AC-1, `test/series-page.test.ts`: "past a novella, Progress, the page, the list and *Started* all name book 4"; "with book 4 read, all name the novella, or none once the series is done". `test/progress-page.test.ts` and `test/progress-rows.test.tsx`: *main books* on a waiting and a completed series with a novella; not on one without, nor on one in the middle.
- AC-2, same file: "a novella not yet passed is next in its place".
- AC-3, same file: "in a pass both name the pass's next, and none while it is in hand"; a paused pass is as with no pass.
- AC-4, same file: one test each for a next book that is parked, in hand and not out, stating what each screen says. Write these against today's code first and record what it says; they must pass before and after.
- The finish, `test/on-deck-next.test.ts`: "finishing book 3 with 1.5 unread puts book 4 On deck".
- *Started*, `test/started-series.test.ts`: "a passed novella isn't the next book".
- One home for the rule, `test/query-fragments.test.ts`: the novella rule's words are in `etl/views.sql` and in no `src/db` file.
- AC-5: `test/query-budget.test.ts`, same counts, unedited.
- AC-6: `test/e2e/progress.spec.ts`: the words fit at 360px and axe passes; screenshots at each width.
- `test/follow-next.test.ts` passes unedited.

**Risks**

- The views run for every series on Progress and the list. Keep user and series in the window's partition so a filter reaches it, and compare the timing of both pages before and after on the test database.
- A finish suggests a different book from today in the novella case. The owner agreed that (D-296).
- TASK-405 changes `started_series()`'s total and TASK-320 changes `deckNext`: whichever comes second builds on the first.

**Size:** M, about 14 files. **Follow-ups:** subseries keep plain position order; none is planned.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
