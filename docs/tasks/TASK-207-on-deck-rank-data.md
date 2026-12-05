---
id: TASK-207
title: 5.33 Rank On deck (1 of 2) — On deck's order, stored and kept by every plan write
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 648e0639
---

# TASK-207 — 5.33 Rank On deck (1 of 2) — On deck's order, stored and kept by every plan write

## Goal

On deck becomes one ordered list, kept the way a quarter's is: a book put On deck joins the end, one that leaves closes the gap, a move inside it keeps every book once, and every query that lists On deck reads that order.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.33 Rank On deck (M17; owner intake 2026-12-04). D-210, which **amends D-37** (D-37 left On deck unordered on purpose). Depends on 1.7, 1.9 and 4.5b (all done). Feature F-18. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: a constraint change and every plan write, then the Up next screen). This part is the data and the API. TASK-208 draws the reorder on Up next, and **its merge ticks 5.33**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **Why:** once 5.34 makes each quarter's plan from On deck, its order says what comes next. Today the dashboard lists On deck by title (`onDeck`, `src/db/queries.ts`) and Status → *Up next* by series, then title (`booksUpNext`'s `ORDER BY`, 4.5b).
- **The constraint.** `reading_plan_ordinal_check` (`src/db/schema.ts`) is `(ordinal IS NULL) = (period !~ '-Q')`: an ordinal only on a quarter row. It would allow one on `on_deck` too, leaving it NULL only on a bare year. `reading_plan_quarter_order` (`UNIQUE (user_id, period, ordinal)`, deferred) already covers `on_deck` once it carries ordinals. **Stop and ask at plan time** (a constraint change; `.claude/rules/schema.md`): the new CHECK, the migration's backfill, a down file and the up → down → up test even though no column is dropped (the down clears On deck's ordinals so the old CHECK holds), and **the starting order** for books already On deck: proposed, series then title, as Status → *Up next* lists them today.
- **The helpers** (`src/db/writes.ts`, task 1.7): `nextOrdinal` gives an ordinal only to a quarter (`CASE WHEN period ~ '-Q'`), `closeGap` renumbers any level that has ordinals, `restoreToPlan` puts a book back at its ordinal, and `reorderQuarter` / `moveInQuarter` / `moveToTop` reorder a quarter. On deck goes through the same helpers; `isQuarter` checks that gate an ordinal (`planMove`'s, `restoreToPlan`'s) learn On deck. Every way into On deck goes through them: 2.3's picker and Move (`POST /api/plan`, `planMove`), the add sheet's *On deck* destination (`src/lib/book-add.ts` → `placeInPlan`), 2.7's *Move it to On deck* (`moveOverage` / `moveQuarterOverage` with `to = 'on_deck'`), 5.15's review *Plan…* (the add path), *Plan for…*.
- **The API.** `PATCH /api/plan` (`src/app/api/plan/route.ts`) takes `{ bookId, period, to }` for a quarter only (`/^\d{4}-Q[1-4]$/`); it takes `on_deck` too.
- **The readers.** `onDeck` (the dashboard's On deck, 2.2), `booksUpNext` (Status → *Up next*'s On deck group, then `deckSections` in `src/lib/on-deck.ts`), `planSuggestions`' *On deck* group (2.10b), and the Library's `sort=plan` (`src/lib/library-sort.ts`, 2.2e) read rank order. `plan_period` / `to_read_level` (`etl/views.sql`) pass `ordinal` through; the plan confirms no view needs a change.
- Data model: `docs/03-data-model.md` § 2. Decisions (2.9, *A to-read book sits at one of four levels*); the plan updates that paragraph. `.claude/rules/schema.md` (the four levels).
- Decisions: D-37 (amended), D-210, D-13, D-91. Hard rules 2, 3 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half: ordinals 1–3, the move to first, the move into 2027-Q1 and its Undo, the bare-year refusal, up → down → up, and `onDeck`'s order. TASK-208 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: three books put On deck in turn hold ordinals 1–3; moving
the third to first leaves them at 1–3 in the new order; moving the
second into 2027-Q1 leaves On deck at 1–2, and Undo puts it back second;
a bare-year row with an ordinal is still refused; after up → down → up
On deck is 1…N. `onDeck` returns rank order. In the browser (0.11) at
390 and 1280px: the Up next tab's On deck group reorders with *Move
up*, and after a reload the dashboard's On deck lists the new order;
with a genre chip chosen no reorder control shows; axe passes.
- [x] AC-2: Given three books already On deck (series A #2, series A #1, a book with no series) when the migration runs, they hold ordinals 1–3 in the starting order the plan approved (proposed: series A #1, series A #2, then the book with no series). After it, an `on_deck` row with a NULL ordinal is refused, a quarter row with a NULL ordinal is refused, and a bare-year row with an ordinal is refused. The down clears On deck's ordinals and restores the old CHECK.
- [x] AC-3: Every way into On deck joins its end, and every way out closes the gap: given On deck at 1–2, adding a book through the add flow with destination *On deck*, `planMove` from 2027-Q1, and 2.7's overage move to On deck each give the new book ordinal 3. Taking the 1st to Someday, to 2027, or parking it leaves On deck at 1–N with no gap. The undo of each puts every book back at its exact ordinal.
- [x] AC-4: `PATCH /api/plan` with `{ period: "on_deck", to: 1 }` moves that book to first and answers its new ordinal. With a book that isn't On deck it answers 404 and writes nothing. With `period: "2027"` it answers 400. Two concurrent reorders of On deck never leave a duplicate or missing ordinal.
- [x] AC-5: Given On deck ranked C, A, B (titles in reverse order), `onDeck`, `booksUpNext`'s On deck rows, `planSuggestions`' *On deck* group and the Library's `sort=plan` all list C, A, B. `onDeck`'s rows carry their ordinal, not NULL.

## Out of scope

- The reorder controls on Status → *Up next* and the genre chip's behaviour (TASK-208).
- An order on the bare-year lane: it stays unordered (D-37 still holds there, D-210).
- Planning a quarter from On deck, closed quarters or the reminder (5.34, TASK-209 to TASK-212).
- Moving 4.5b's genre sections to rank order on screen (TASK-208; this task only returns rows in rank order).

## Files likely touched

- `src/db/schema.ts` — `reading_plan_ordinal_check`
- `drizzle/0040_<tag>.sql`, `drizzle/meta/` — the generated migration, with the backfill (`npm run db:generate`)
- `drizzle/down/0040_<tag>.sql` — clears On deck's ordinals, restores the CHECK
- `src/db/writes.ts` — `nextOrdinal`, the reorder helpers and the `isQuarter` gates learn On deck
- `src/app/api/plan/route.ts` — `PATCH` accepts `on_deck`
- `src/db/queries.ts` — `onDeck`, `booksUpNext`, `planSuggestions` order by rank
- `src/lib/library-sort.ts` — `sort=plan` reads On deck's rank
- `test/on-deck-rank.test.ts` (new) and `test/on-deck-rank-migration.test.ts` (new, up → down → up, as `test/plan-period-migration.test.ts`)

## Verification

- Automated: `test/on-deck-rank.test.ts` (AC-1's `npm test` half, AC-3, AC-4, AC-5); `test/on-deck-rank-migration.test.ts` (AC-2, up → down → up); `test/plan-period.test.ts` and `test/plan-period-migration.test.ts` still pass with the new CHECK.
- Manual: on the dev database, put three books On deck from the add sheet → `SELECT book_id, ordinal FROM reading_plan WHERE period = 'on_deck' ORDER BY ordinal` shows 1–3 in the order added.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `src/lib/on-deck.ts` still says *D-37: On deck has no order of its own* until TASK-208 sorts its sections by rank (already listed there; nothing written) → docs/tasks/TASK-208-on-deck-rank-up-next.md § Files likely touched
- The starting order D-210 left to this plan gate (series, position, title, id; owner, 2026-12-05) is recorded where the schema's reasons live → docs/03-data-model.md § 2.9
- Between Release's migrate and promote, the old build's put-On-deck fails the new CHECK (23514, nothing lost, a retry after promote works) → not tracked: accepted at the plan gate and by schema review; the PR's after-merge check names it
- `plan-sheet.spec.ts` AC-5 (12 widths and themes, axe on each) can run out its 30s under `next dev` locally; it passes on CI's build → not tracked: unchanged by this task and green where the suite is judged (D-141)

## Plan

_Approved by the owner 2026-12-05 (starting order, constraint change and branch as proposed; 5.33 to 5.35 stay separate branches)._

**Steps**
1. `src/db/schema.ts`: `reading_plan_ordinal_check` becomes `(ordinal IS NULL) = (period ~ '^[0-9]{4}$')`: NULL only on a bare year.
2. `drizzle/0040_*.sql` (`npm run db:generate`, hand-edited): before the new CHECK, number each user's `on_deck` rows 1…N by series name (no series last), series position (none last), title, book id, as Status → *Up next* lists them today; soft-deleted books' rows too. `drizzle/down/0040_*.sql`: drop the new CHECK, clear On deck's ordinals, add the old one back. No view depends on the CHECK.
3. `src/db/writes.ts`: `nextOrdinal` gives On deck its end; `isRanked` (a quarter or On deck) gates `restoreToPlan`; `previewPlanMove` keeps `isQuarter` (quarter capacity). `closeGap`, `reorderQuarter`, `moveInQuarter`, `moveToTop` already work on any level with ordinals.
4. `src/app/api/plan/route.ts`: `PATCH` takes `period: "on_deck"`; a bare year stays 400, a book not On deck 404.
5. Readers: `onDeck` orders by `l.ordinal` and returns it; `booksUpNext` drops On deck's series/title order (`pp.ordinal` orders it); the Library's `sort=plan` (`LIBRARY_KEYS` in `src/db/queries.ts`) puts `(level = 'someday')` before `tl.ordinal` so *Last to first* keeps Someday before On deck; `etl/views.sql` `plan_suggestions`' On deck group orders by `l.ordinal` (the task file expected no view change), and its comments stop saying ordinal is NULL outside quarters.
6. Docs: `docs/03-data-model.md` 2.9 and `.claude/rules/schema.md` (four levels).

**Files**: `src/db/schema.ts`; `drizzle/0040_*.sql`, `drizzle/meta/`; `drizzle/down/0040_*.sql`; `src/db/writes.ts`; `src/app/api/plan/route.ts`; `src/db/queries.ts` (also the `sort=plan` keys: `src/lib/library-sort.ts` needn't change); `etl/views.sql` (not in the list); `docs/03-data-model.md`; `.claude/rules/schema.md` (not in the list); `test/on-deck-rank.test.ts`, `test/on-deck-rank-migration.test.ts` (new); fixtures that plant On deck with a NULL ordinal or expect one (about 20 unit tests, 6 browser specs, `etl/test_views.sql`; not in the list), each given ordinals.

**Size**: over 8 files; already part 1 of a split, and the fixture edits can't leave the constraint's PR, so kept whole.

**Test strategy**
- AC-1 (`npm test` half), AC-3, AC-4, AC-5: `test/on-deck-rank.test.ts` (three placed hold 1–3; move to first; into 2027-Q1 and Undo; bare-year refusal; add flow, `planMove`, overage move join the end; Someday, 2027, Park close up, each undo exact; PATCH 200/404/400; two concurrent reorders; the four readers C, A, B; `onDeck` ordinals).
- AC-2 and up → down → up: `test/on-deck-rank-migration.test.ts` (as `test/open-library-drop-migration.test.ts`).

**Revision 1 (owner, 2026-12-05, after the browser specs):** `src/components/OnDeckRow.tsx`: the dashboard's *Plan* Undo sends `DELETE /api/plan` with the move POST answered (`undoPlanMove`), not a move back, which now lands at On deck's end; `test/books-dashboard.test.ts`'s Undo test uses the DELETE with a second On deck book; `books-dashboard.spec.ts` (Deck A first after Undo) is the browser proof.

**Risks**: between Release's migrate and the new build, the old build's put-On-deck fails the CHECK (short window). A book in a year and On deck holds an On deck ordinal but lists in the year (`to_read_level`); On deck stays contiguous, its screen just skips it.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | Touched specs R1 FAIL(3): books-dashboard.spec.ts:633 and :1683 (dashboard Plan's Undo put Deck A last) → plan revision 1; plan-sheet.spec.ts AC-5 timeout under next dev (unchanged loop) | Touched specs R2: both dashboard tests PASS, plan-sheet AC-5 still times out locally | Verify R2 PASS
- PR #413 | CI R1 PASS (e2e full 10/10, tests, check, Vercel, e2e-budget; plan-sheet AC-5 passes on the build) | Claude PR review: no issues
- Schema R1 APPROVE (2 minor notes, no change: the Release window, the down's lossy order) | Spec R1 CHANGES (task file's Plan step 1 damaged by a `$'` replace) → fixed → R2 APPROVE | Audit R1 PASS
- ui-verifier not run: the one UI change is OnDeckRow's Undo, proved at every width by books-dashboard.spec.ts in CI, which the auditor showed fails without it

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec), 1 (schema)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (OnDeckRow's Undo)
