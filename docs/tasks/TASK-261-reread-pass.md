---
id: TASK-261
title: 5.50 Reread a series, a subseries or a universe
status: Review
depends_on: [TASK-252, TASK-258]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 85940cb3
---

# TASK-261 — 5.50 Reread a series, a subseries or a universe

## Goal

Starting a reread of a finished series (Harry Potter, A Song of Ice and Fire), subseries or universe makes Progress track the new pass, *Rereading · 2 of 7*, with the next book to reread named.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.50 Reread a series, a subseries or a universe (M17; owner intake 2026-12-12). D-227 (4), **schema approved**: the pass's day on `series_follows`, `subseries_follows` and `universe_follows`. Depends on 2.2c, 2.2h (done), 5.43 (TASK-252, *Waiting*) and 5.47 (TASK-258, both change `progressRows`). Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** every book read means the level is *Completed* (or *Waiting*, 5.43) with nothing next, and a reread lives only per book: a Read book's reread planned (5.26's `reading_plan.reread`), On deck (5.39), and *Read again* starting a `read_events` row with `reread_of` (1.5). The follow control (`src/components/FollowOptions.tsx`, a radiogroup *Reading · Tracking/On hold · Not following*; `setFollow` in `src/db/writes.ts`; `/api/follows`) stores `state` only. `series_progress`, `subseries_progress` and `universe_progress` (`etl/views.sql`) count `books_read` over live books.
- **The change:**
  - **Storage:** one nullable `date` per follow table, the Eastern day the pass began (D-67), NULL with no pass. Added columns, no down file; no new table (export unchanged). **Asked at the plan gate (the roadmap's Stop and ask):** the column's name (proposed `reread_from`), and whether *On hold* during a pass keeps the day (proposed yes, a paused pass). *Not following* clears it.
  - **Start:** the follow control offers *Reread* on a level with a live book Read; choosing it writes `state = 'reading'` and the day in one write with an Undo (the follow control's existing toast pattern). Choosing it again after a pass ends stores a new day.
  - **Count:** a book counts as reread when it has a `book_reads` row finished on or after the day (a listen counts; an undated read doesn't). The three progress views add the pass's count beside `books_read` (NULL with no pass), so the series, subseries and universe pages keep their own counts. The pass covers every live book in the level, an unread one included; a DNF book is left out of the pass's total.
  - **Progress:** a level with a pass on, followed *Reading*, and a book not yet reread is under *In the middle of*, named *Rereading* in text with the pass's `read / total`; its next is the first live book in the level's order (`follow_queue`'s) not reread in the pass and not DNF. Once every such book has a read in the pass, the row is where it would be without the pass, derived (hard rule 2).
  - What *Or keep going* and the plan sheet offer for a pass is 5.51 (TASK-262), not here: `follow_next` is unchanged in this task.
- Design: `design/mockups.html` § `series` (the follow control), § `progress` (a *Rereading* row). The mockup draws both at 390 and 1280px before it is built (`ui.redrawFiles`).
- Decisions: D-227, D-108 (a follow is authored, never derived from reads), D-118, D-224, D-67. Hard rules 2, 3, 5, 6. A follow table's new column carries no `user_id` of its own (D-91).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S of books 1 to 3, each Read with a finish in
2024, and S followed `tracking`, *Reread* sets S's follow `reading` with
the pass's day today (Eastern); `series_progress` then gives S's pass 0
of 3 and `books_read` 3, and `progressRows` lists S under *In the middle
of* as *Rereading* with book 1 next; book 1 read again today makes the
pass 1 of 3 with book 2 next; a read of book 2 dated before the pass's
day, or undated, doesn't count; once all three have a read on or after
the day, S is *Completed* and not *Rereading*; *Not following* clears
the day; the same holds for a subseries and a universe. In the browser
(0.11) at 390 and 1280px: a finished series' page offers *Reread* in its
follow control, after which `/progress` shows the series as *Rereading ·
0 of 3* with book 1 next; axe passes.
- [x] AC-2: Given *Reread*'s Undo, the follow's state and day go back to what they were (a stored day included), in one write.
- [x] AC-3: Given a level with no book Read, the follow control offers no *Reread*; given a series in a pass rolled up under its universe (5.41), the universe row holds it and the series' row reads *Rereading*.
- [x] AC-4: The follow control and the row meet the UX floor (`docs/04-design.md` § 10): *Reread* is a real, labelled control reachable by keyboard, *Rereading* is text, never colour alone or a hover, nothing resolves to `--danger`.

## Out of scope

- *Or keep going* and the plan sheet offering the pass's next book (5.51, TASK-262).
- A reread of an author or a shelf.
- Comics runs (a reread inside a run stays a note on the placement, D-19).
- A history of past passes: only the current pass's day is kept.

## Files likely touched

- `src/db/schema.ts`, `drizzle/<tag>.sql` (generated): the day on the three follow tables
- `etl/views.sql`: the three progress views' pass count
- `src/db/writes.ts`: `setFollow` writes and clears the day; its undo
- `src/app/api/follows/route.ts`: the *Reread* body
- `src/db/queries.ts`: `progressRows` (the pass's section, count and next)
- `src/components/FollowOptions.tsx`, `src/components/ProgressRows.tsx` (and `src/lib/progress.ts`' labels): *Reread*, *Rereading*
- `design/mockups.html`: § `series`, § `progress`

## Verification

- Automated: `test/follows.test.ts` (the write, the undo, *Not following*), `test/progress-page.test.ts` (AC-1's database half, AC-3), `test/e2e/follows.spec.ts` or `test/e2e/progress.spec.ts` (the browser half at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, on a finished series' page choose *Reread* → `/progress` shows *Rereading · 0 of n* with book 1 next; finish book 1 again → *1 of n*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A finish during a pass still walks 5.41's levels: rereading a book of a finished series in a universe with unread books follows that universe *Reading*. Open question for 5.51's plan: should a level in a pass with a book not yet reread count as having a book left, so the walk stops at it? (approved at plan) → `docs/tasks/TASK-262-plan-keeps-offering-next.md` § Context
- `.claude/rules/schema.md` (the follow paragraph) and `docs/03-data-model.md` (the follows' decision) say nothing of the pass's day: add a sentence each. (approved at plan) → `.claude/rules/schema.md` § the follows paragraph (*A reread pass is a day on the follow*); `docs/03-data-model.md` § 4.1 By task, row 5.50
- The *Follow…* sheet's *Reread* (the subseries path, `FollowSheet.tsx`) and the universe page's (`GroupingBooks.tsx`) have no render or browser test of their own (test audit advisory); the series page's button is the same `FollowOptions` and is tested at both widths, and the database half covers all three kinds → not tracked: the shared component is covered, and a spec per surface would grow the e2e budget for no new behaviour

## Plan

Approved 2026-12-13 (owner's standing instruction: approve the plan with its recommendations). Plan-gate answers, by recommendation: the column is `reread_from date`; *On hold* during a pass keeps the day (a paused pass); *Reread* is a button beside the radiogroup (an action, not a state); the task stays whole although it touches more than 8 files and schema with UI, because its one Check spans both halves and the column has no path without the control (`autonomy: attended` already).

**Steps**
1. `src/db/schema.ts`: nullable `reread_from date` (mode string) on `series_follows`, `subseries_follows`, `universe_follows`; `npm run db:generate` → `drizzle/0053_*.sql` (three ADD COLUMNs; no down file, no table, export unchanged).
2. `etl/views.sql`: `series_progress`, `subseries_progress`, `universe_progress` append `reread_from`, `pass_read`, `pass_total` (last, so CREATE OR REPLACE takes them on a live view), NULL with no pass or an `off` follow: `pass_total` the live books not DNF, `pass_read` those with a `book_reads` finish on or after the day. New view `reread_next`: each pass's first live book in the level's order (`follow_queue`'s positions, NULLS last, title, id) neither DNF nor reread in the pass, with its status.
3. `src/db/writes.ts`: `setFollowPass(userId, kind, id, state, pass?)`, `pass` `"start"` (today, Eastern, D-67) or `{ from }` (the undo's exact day), omitted to keep the day; `off` clears it, `null` drops the row; answers `{ prior, priorFrom }` in one transaction. `setFollow` keeps its signature and answer (callers unchanged).
4. `src/app/api/follows/route.ts` + `src/db/queries.ts` (`rereadable`, `followPass`): `reread: true` writes `reading` and today, refused (400) on an author or shelf or a level with no live book Read, and answers the new pass; `rereadFrom` (a day or null) restores a day for the undo, refused on an author or shelf; every answer carries `priorFrom`.
5. `src/lib/follow-offer.ts`, `src/components/FollowOptions.tsx`: `postFollow` sends and answers the day; `followEntry`'s Undo puts back state and day; a real **Reread** button (`btn sec sm`) below the radios on a series, subseries or universe with a book Read; during a pass grey text instead, *Rereading · 1 of 3* (*Reread on hold · 1 of 3* while On hold). `Grouping.pass` (optional) from `bookGroupings`, `seriesPage` and `groupingPage`; `SeriesBooks.tsx`, `GroupingBooks.tsx` pass it on.
6. `progressRows`: a level with a pass on, followed Reading, and a book not reread is `middle`, its `read / total` the pass's, `rereading: true`, its next `reread_next`'s book unless in hand; once every book is reread, as without the pass. `ProgressRows.tsx`: the grey line *Rereading · 0 of 3*.
7. `design/mockups.html` § `series` (the series page's phone and desktop frames: **Reread**) and § `progress` (a *Rereading* row in the phone and desktop frames), notes entries; `design/mockups-index.md` rows.

**Files**: the above, plus `drizzle/meta/*` (generated), `.claude/rules/schema.md` and `docs/03-data-model.md` (approved follow-up), and possibly `src/app/globals.css` (a class for the pass line, tokens only). Not in "Files likely touched": `src/lib/follow-offer.ts`, `src/components/SeriesBooks.tsx`, `src/components/GroupingBooks.tsx`, `design/mockups-index.md`. Added in the build (spec review R1 note): `src/components/FollowSheet.tsx`, since a subseries has no page and the *Follow…* sheet is the only follow control its *Reread* can sit in (the Check's "wherever that control is"). Step 4's `rereadable` was not needed: `followPass(...).read` makes the same refusal.

**Test strategy**
- AC-1 (database half): `test/progress-page.test.ts` › *a reread pass* (series, subseries, universe: 0 of 3 with book 1 next, 1 of 3 with book 2, an earlier or undated read not counting, Completed once all three, Not following clears).
- AC-1 (browser half), AC-4: `test/e2e/series.spec.ts` › *Reread* at w390-light and w1280-light: the button by role and name, then `/progress` *Rereading · 0 of 3* with book 1 next; axe.
- AC-2: `test/follows.test.ts` › the Reread undo puts back state and day (a stored day included), and *Not following*'s undo puts the day back.
- AC-3: `test/follows.test.ts` › Reread refused with no book Read, on an author and on a shelf; `test/progress-page.test.ts` › a series in a pass under its universe.

**Plan revision 1 (Verify R1)**: the progress views now read `book_reads`, and `drizzle/down/0011_dated_reading_log.sql` drops `book_reads` with its dependents named first, so 0007's and 0011's up → down → up tests failed (`cannot drop view book_reads`). The down file names `reread_next` and the three progress views before it, as 2.1, 2.2d and 2.7 each added theirs (nothing but `follow_queue` and `reread_next` reads those views). Also `etl/test_views.sql`, which pins `series_progress`' column list. Neither file was in the plan.

**Risks**: a pass that ended reopens if a new live book joins the level (it covers every live book); derived, as specified. Production lags `main`: the migration only adds columns, and views.sql appends, so an older production is fine.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(4: 0011's down file dropped `book_reads` under the new views; plan revision 1) → R2 PASS (3758 passed, 11 skipped) → R3 PASS on the head after the review fixes
- Schema R1 APPROVE (2 minors fixed: the pass sub-select skipped with no pass; `rereadFrom` must be a real day, a 400 not a 500) | Spec R1 APPROVE (notes: `FollowSheet.tsx` recorded in the plan's files; step 4's `rereadable` folded into `followPass`)
- Audit R1 PASS (24 tests fail on the base; advisory fixed: the test's *yesterday* from the Eastern day; the per-surface render advisory → Follow-ups)
- UI R1 PASS at 390, 834 and 1280 (light, dark at 390), axe 0, nothing red, on the TEST database (the dev database lacks 0053 until it is migrated); its note fixed: focus moves to the pass line after *Reread* (asserted in the browser test). The walk's Undo was not exercised in the browser (it navigated away from the toast); the Undo's write is `test/follows.test.ts`' and its post `test/undo.test.tsx`'s

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3 (1 FAIL)
- Review rounds: 1 (schema, spec, audit, UI each R1)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
