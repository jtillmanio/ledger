---
id: TASK-254
title: 5.45 A book in hand you didn't plan takes room in the quarter you're in
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-254 — 5.45 A book in hand you didn't plan takes room in the quarter you're in

## Goal

A book you're reading that you never planned counts its words left against the quarter you're in, so the room left on the plan and the dashboard is what the time ahead can really hold.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.45 A book in hand you didn't plan takes room in the quarter you're in (M17; owner intake 2026-12-10). D-224 (7). Depends on 5.21 and 1.9b (done). Feature F-21. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `plan_book_words` (`etl/views.sql`) counts a book only through a `plan_period` row outside On deck, with status `to_read` or `reading` (or read, as a text read or a planned reread). `plan_capacity_on(p_today)` sums it per year and quarter; the quarter and year you're in get the days left × the rate plus the words already read there (5.21, D-203). `plan_overage_on` runs the quarter's ranked books against that room. *Or keep going*'s **Start** (`StartBook`) and every other start write no plan row, so an unplanned book in hand is in none of them.
- **The change (derived, never stored, hard rule 2):** a book `reading` (text: a listen takes no reading time, as `plan_book_words` reads it; `listening` stays out) with no `reading_plan` row in a quarter or a year counts against the quarter `p_today` is in and its year: its `book_position.words_left` (1.9b) where a position is stored, else its words as a planned book's are (stated, else pages × `words_per_page`). In `plan_overage_on` it takes room ahead of the quarter's ranked books. An On deck row doesn't count as planned (On deck counts against nothing, D-37). A year with no planned book still gets its rows when an unplanned book is in hand.
- **Asked at the plan gate (the roadmap's Stop and ask):** whether a planned book in hand also moves to its words left (proposed no); whether the rail draws the unplanned book (proposed a grey row at the top of the quarter you're in, a follow-up if yes).
- `plan_capacity_on` and `plan_overage_on` are functions: a change to their columns is `DROP FUNCTION … CASCADE` first (views.sql's own note), so the plan keeps their columns as they are. `docs/03-data-model.md` § 2 and the views.sql comments say what counts.
- Data model: `.claude/rules/schema.md`; `docs/02-architecture.md` § 7 (performance budget: the plan's reads). Decisions: D-224, D-203, D-37, D-115. Hard rule 2.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with today 2026-11-15, Q4 2026 planned with one To read book
of 100,000 words, and book U Reading at 40% of 200,000 words with no plan
row, `plan_capacity_on('2026-11-15')` gives 2026-Q4 and 2026
`planned_words` 220,000 (100,000 + U's 120,000 left) where they gave
100,000 before; with U's position cleared, 300,000; with U Listening
instead, 100,000; with U planned in 2027-Q1, 2026-Q4 is 100,000 and
2027-Q1 counts U as now; `plan_overage_on` puts U's words ahead of the
planned book's in the running total; no `reading_plan` row is written.
- [ ] AC-2: Given U On deck (an `on_deck` row only) and Reading at 40%, `plan_capacity_on('2026-11-15')` counts U's 120,000 in 2026-Q4 as in AC-1.
- [ ] AC-3: Given nothing planned in 2026 and U Reading at 40%, `plan_capacity_on('2026-11-15')` has a 2026-Q4 row and a 2026 row, each with `planned_words` 120,000 and `books` 1.
- [ ] AC-4: Given U Reading with no word count and no page count, U adds 0 words and counts in `unknown_books`, as a planned book of unknown words does.

## Out of scope

- Planning the book for you (D-224: nothing is planned for you).
- Planned books in hand moving to their words left (asked at the gate; proposed no).
- Drawing the unplanned book on the plan rail.
- Audiobooks' listening time (no capacity of its own).

## Files likely touched

- `etl/views.sql`: `plan_book_words` (or a sibling the two functions read), `plan_capacity_on`, `plan_overage_on`, and their comments
- `test/capacity.test.ts`: AC-1 to AC-4
- `etl/test_views.sql`: only if a view's columns change

## Verification

- Automated: `test/capacity.test.ts`; the plan, rebalance and pace tests still pass (`test/plan-*.test.ts`, the 5.27 pace line's).
- Manual: in `npm run dev`, start a book from *Or keep going* that isn't planned → the dashboard's *This quarter* room left drops by its words left; Undo the start → it comes back.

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
