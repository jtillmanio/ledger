---
id: TASK-261
title: 5.50 Reread a series, a subseries or a universe
status: Ready
depends_on: [TASK-252, TASK-258]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: Given *Reread*'s Undo, the follow's state and day go back to what they were (a stored day included), in one write.
- [ ] AC-3: Given a level with no book Read, the follow control offers no *Reread*; given a series in a pass rolled up under its universe (5.41), the universe row holds it and the series' row reads *Rereading*.
- [ ] AC-4: The follow control and the row meet the UX floor (`docs/04-design.md` § 10): *Reread* is a real, labelled control reachable by keyboard, *Rereading* is text, never colour alone or a hover, nothing resolves to `--danger`.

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
