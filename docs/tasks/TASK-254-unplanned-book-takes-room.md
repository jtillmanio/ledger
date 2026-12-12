---
id: TASK-254
title: 5.45 A book in hand you didn't plan takes room in the quarter you're in
status: Review
depends_on: []
size: S
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: bb88131a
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with today 2026-11-15, Q4 2026 planned with one To read book
of 100,000 words, and book U Reading at 40% of 200,000 words with no plan
row, `plan_capacity_on('2026-11-15')` gives 2026-Q4 and 2026
`planned_words` 220,000 (100,000 + U's 120,000 left) where they gave
100,000 before; with U's position cleared, 300,000; with U Listening
instead, 100,000; with U planned in 2027-Q1, 2026-Q4 is 100,000 and
2027-Q1 counts U as now; `plan_overage_on` puts U's words ahead of the
planned book's in the running total; no `reading_plan` row is written.
- [x] AC-2: Given U On deck (an `on_deck` row only) and Reading at 40%, `plan_capacity_on('2026-11-15')` counts U's 120,000 in 2026-Q4 as in AC-1.
- [x] AC-3: Given nothing planned in 2026 and U Reading at 40%, `plan_capacity_on('2026-11-15')` has a 2026-Q4 row and a 2026 row, each with `planned_words` 120,000 and `books` 1.
- [x] AC-4: Given U Reading with no word count and no page count, U adds 0 words and counts in `unknown_books`, as a planned book of unknown words does.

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

- (approved at plan) The plan rail, the dashboard strip, the planning page's quarter rows and the even-out preview (`quarterBlocks`, `planRail`, the rebalance route's `even`) don't draw the unplanned book: their figures (words, and `books`: the strip's *1 of 4 read*, Plan's *4 books*) include it, their rows and `even` don't, and once finished it leaves the quarter's count without joining its reads. The gate question answered "no, a follow-up": draw it as a grey row at the top of the quarter you're in, and have *Even out*'s delta line count it → docs/05-roadmap.md § 5.45b (new); docs/06-tasklist.md § M17 (and § Coverage counts, § Features → milestones: F-21)
- (approved at plan) `docs/03-data-model.md` § Views names `plan_book_words` and `plan_capacity` as counting planned books only → docs/03-data-model.md § 3. Views (rows `plan_capacity`, `plan_overage`, and a new `plan_hand_on(day)` row)
- The test auditor's minor: AC-1's *Listening 100k* and *planned in 2027-Q1* clauses sit in the same `it` as the discriminating ones, so on the pre-task views they never ran → not tracked: they are negative controls (the pre-task views give the same figures), and they pass on the branch

## Plan

_Re-planned on Opus 2026-12-12 and approved by the owner at the invocation ("redo the plan … approving the plan with recommendations"). planned_at_commit is main's head (origin/main has nothing newer). Changes from the first draft: the counts AC-3/AC-4 fix (`books`, `unknown_books`) are explicit, and `test/e2e/books-dashboard.spec.ts` is added: its "reading" fixture holds the hero Reading with no plan row (146k), so its hard-coded 222k strip figures become 368k._

**Approach.** One new SQL function, `plan_hand_on(p_today)` in `etl/views.sql`: the books *in hand and unplanned*, as rows shaped like `plan_book_words` (same columns, `reread` false), all in the quarter and year `p_today` is in. Derived, never stored (hard rule 2); no schema column, no `reading_plan` write, no migration (views.sql only; the functions keep their columns, so no `DROP FUNCTION … CASCADE`).

A row is: `book_status.status = 'reading'` (text only; `listening` stays out), book live (`deleted_at IS NULL`), and **no `reading_plan` row with `period <> 'on_deck'`** (so an On deck row doesn't count as planned, D-37; a book planned in any quarter or year, 2027-Q1 included, is `plan_book_words`'s and not here). Its words are `plan_book_words`'s own rule (stated, else a stored estimate, else pages ≥ 50 × `words_per_page` default 275, else NULL / unknown); with a stored position, that figure × (100 − `position_percent`) / 100, rounded: for a stated count exactly `book_position.words_left`.

**Steps.**
1. Tests first (`test/capacity.test.ts`, a new describe, fixed day 2026-11-15): AC-1 (every clause: 220,000; position cleared 300,000; Listening 100,000; planned 2027-Q1 gives 2026-Q4 100,000 and 2027-Q1 counts it as now; `plan_overage_on` end_words 220,000 for the planned book; `reading_plan` row count unchanged), AC-2 (On deck row only), AC-3 (nothing planned: 2026-Q4 and 2026 rows, 120,000, books 1), AC-4 (no words: 0 words, `unknown_books` 1). Plus: `quarter_pace_on` left_words includes it with fits_words unchanged, and `quarter_rest_on` runs its books after its words; a soft-deleted book counts nothing. Confirm each fails first.
2. `plan_hand_on` in `etl/views.sql`, placed after `book_position`/`plan_book_words`.
3. `plan_capacity_on`: the years are `plan_book_words`' years plus the year of `p_today` while `plan_hand_on` has a row for the reader; its lateral sum reads `plan_book_words UNION ALL plan_hand_on(p_today)`. Keep the year pushdown (the two EXPLAIN tests in `test/capacity.test.ts` must still pass).
4. `plan_overage_on`: `end_words` gains the in-hand words of that reader's quarter (the offset, not a row), so the ranked books are still the ones offered to move; the unplanned book is never listed.
5. `quarter_pace_on`: `left_words` reads the same union (its `capacity − (planned − left)` stays right, since the book is in both). `quarter_rest_on`: running `end_words` gains the same offset. Update the four comments (views.sql's own note on what counts).
6. `test/e2e/books-dashboard.spec.ts` ("reading" describe): the strip's figure test and the move-a-block test expect the hero's 146k too (222k → 368k, 130k → 276k, *1 of 3 read* → *1 of 4*, *1 of 2* → *1 of 3*), which also proves the change in the browser. Run the plan-reading specs locally in w390-light (books-dashboard, quarter-pace, plan-sheet, plan-rail, rebalance, place-them, plan-picker, book-position, on-deck-next) before pushing; most read `plan_capacity` live and adjust themselves.
7. Grep `test/`, `etl/test_*` for the consumers (done: `plan-period`, `plan-reread`, `plan-search`, `plan-suggestions`, `reread-on-deck`, `plan-acceptance` (its overage EXPLAIN), rebalance/pace tests); `etl/test_views.sql` reads per reader and no fixture reader has an unplanned book Reading, so it is unchanged unless the audit asks for a SQL-level pin.
8. `docs/03-data-model.md` views table (rows `plan_book_words`/`plan_capacity`/`plan_overage` and one for `plan_hand_on`), approved at plan. Roadmap tick for 5.45, follow-up 5.45b, and the task list Done cell at close-out.

**Files.** `etl/views.sql`, `test/capacity.test.ts` (listed); `test/e2e/books-dashboard.spec.ts` (not listed: its fixture is the case); `docs/03-data-model.md`, `docs/05-roadmap.md` (follow-up, tick), `docs/06-tasklist.md` (Done cell). No `src/` change: `capacityRows`, `planOverage`, `quarterPace`, `quarterRest` read the functions as they are, so the dashboard's *This quarter* room, the plan sheet's and the rail's footers move with it.

**Test strategy.** AC-1…AC-4 → the new describe in `test/capacity.test.ts` (one `it` per AC, AC-1's clauses each asserted). Plus the pace/rest consistency and a soft-deleted book. Browser: books-dashboard's strip figure. Manual: start an unplanned book from *Or keep going* on the dev server; room left drops by its words left; Undo restores it.

**Decisions taken with the recommendations.** (a) A planned book in hand stays at its planned words: no. (b) The rail doesn't draw the unplanned book here; follow-up 5.45b. (c) With a stored position and only an estimated count, apply the percent to the estimate, so a position never makes the book count *more* than its words left would; the Check's cases are stated counts and unchanged. (d) It counts in `books` and, unknown, in `unknown_books`, as AC-3/AC-4 say; it is never `read_books`.

**Risks.** The strip's *N of M read*, Plan's quarter *N books* and the rail's Q4 footer count the book in hand while no row draws it, and *Even out*'s delta line reads `plannedWords` (with it) beside `even` (without): off by that one book in the quarter you're in, until 5.45b. `quarter_pace_on` now has a row for a reader with only a book in hand (the pace line may appear where nothing is planned): its warn is the same arithmetic as before. `plan_capacity_on`'s year pushdown through the union is the one performance risk: the two EXPLAIN tests (and plan-acceptance's overage one) catch it.

**Size check.** 5 files with docs, no schema, no `src/`: fine whole.

**Plan revision 1 (2026-12-12, after the first local browser run).** The dashboard strip scaled to `max(plannedWords, capacity)` but draws only the planned books, so the hero's 146k in the figure shrank every block: books-dashboard's two `@feel` floor tests failed at w360 (Two's 30k block 23.98px wide, under the 24px floor), and its hatching no longer matched `plan_overage_on`. Fix: `stripFrame(cap, drawn)` in `src/lib/plan-rail.ts` lays the strip's blocks against the capacity left after the undrawn in-hand words (`plannedWords − drawn`, exact because `quarterBlocks` adds up to the rest of `plan_capacity`) and scales to the larger of the plan and that room; `PlanRail`'s strip branch uses it. With nothing unplanned in hand the strip is unchanged. Unit test: `test/plan-rail.test.ts` › *the strip runs after a book in hand you didn't plan*; the two floor tests are the browser proof. Files added: `src/lib/plan-rail.ts`, `src/components/PlanRail.tsx`, `test/plan-rail.test.ts`; this makes the task touch UI, so ui-verifier and the owner's preview walk apply. Taken under the owner's standing approval at the invocation; the column rail (fixed scale, no floor risk) is left to 5.45b.

## Review log

_Filled by /implement-task. One line per round._

- Re-planned on Opus 2026-12-12 (the first plan was Sonnet's; approved with recommendations at the invocation).
- Local browser R1 (10 plan-reading specs, w390/w360-light): 3 FAIL (books-dashboard :577 and :1467 @feel at w360, a strip block 23.98px under the 24px floor; plan-sheet :811 timeout) → plan revision 1 (`stripFrame`) | R2 books-dashboard + plan-sheet 85 PASS (the plan-sheet timeout didn't reproduce).
- Verify R1 PASS | PR #470 opened ready (D-145).
- Spec R1 CHANGES (ui: true; two follow-up bullets' destinations; `PR #<n>`) | Schema R1 APPROVE (2 minors: the in-hand offset as one grouped join; NULL position comment) → both taken.
- Drift R1 update first (behind 1; conflict in docs/06-tasklist.md's two count lines, both sides prepended) → rebased, resolved keeping both | Verify R2 PASS | Spec R2 APPROVE.
- CI R1 (127915aa, every area, every width and theme) PASS | Vercel PASS | Lighthouse skipped (`LIGHTHOUSE_MODE` off, D-158).
- Audit R1 CHANGES (1 NON-DISCRIMINATING: *a removed book and a finished one take no room*) → it now asserts U's 220k before each change, which the audit's base run gives as 100k; every AC PROVEN and discriminating.
- UI R1 PASS (360, 390, 768, 1280: Elsecaller, unplanned, started → strip +20,759 words and *0 of 2 read*, no new block, no scroll, nothing red; Undo restores; data left as found). The dev data has one planned block, so the floor is proven by the unit test and the CI @feel tests, not the walk. Development database: `npm run db:views` applied this branch's views (the owner's standing approval at the invocation).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (and 2 local browser rounds)
- Review rounds: spec 2, schema 1, audit 1 (+ fix), UI 1
- First-pass AC FAILs: 0 (one floor failure in the browser, outside the ACs: plan revision 1)
- Plan revisions after approval: 1
