---
id: TASK-300
title: 5.61 Draft my quarter (1 of 2) — the draft, and placing many at once
status: Review
depends_on: [TASK-295, TASK-297, TASK-298]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: ba48f6a6
---

# TASK-300 — 5.61 Draft my quarter (1 of 2) — the draft, and placing many at once

## Goal

The app can propose a quarter that fits your budget and your recipe, and put a whole list of books in it in one step.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.61 Draft my quarter (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`). TASK-301 is the screen and ticks 5.61.
- **The draft** is a function of the target, the filters, the recipe, the books kept, the books dropped and a seed. Its pool is the suggestions and *Everything that matches* (TASK-295). Worked out on request, never stored (hard rule 2). The seed orders books within a tie and picks among the top few of a group; the plan says how many, so *Reshuffle* changes something and still reads as *recommended*.
- **Limits, in order:** the room left (a book of unknown length is never drafted), series order with the draft's own books counted as placed (5.51's `placed`), two books a series, one an author outside a series. Slots come first: one that can't be filled stays open and is reported.
- **Swap** answers the next book for one pick's place, same slot, fitting the room the pick leaves.
- **Placing many** is a new write TASK-304 reuses: each book to a period, under the one plan lock, in one transaction, promoting an Unlisted or Parked one as the sheet does now (through an add, `write()` in `PlanSheet.tsx`), a reread as 5.26's row. One answer undoes it all. `undoPlanMoves` undoes a list of moves and `undoAddBooks` an add: the plan says how one undo covers both.
- A book placed or started since the draft was made is reported and nothing is written, so the sheet can redraw.
- `plan_suggestions` is a function: changed columns need its `DROP FUNCTION` (the file's note, D-203). Keep its cost near today's (about 26 ms at 1.4k books, by the `held` note in `etl/views.sql`) and say the new figure in the PR.
- Decisions: D-253, D-37, D-104, D-206, D-211, D-220. Rules: `.claude/rules/schema.md` § A to-read book sits at one of four levels (write periods only through the plan helpers). Hard rules 2 and 3.
- *From TASK-295 (5.58, PR #518):* the pool, the suggestions and *Everything that matches* together, is one `plan_sheet(…, true)` call (`etl/views.sql`), with `meets(filters, …)` in `src/db/queries.ts` for the filters in force and `PLAN_LENGTHS` (`src/lib/plan-filters.ts`) for the lengths. It takes 79 ms at 4,400 books.
- *From TASK-295 (5.58, PR #518), open question for the plan:* `placed` and the held rule live inside `plan_sheet`, so book 3 isn't in the pool until book 2 is placed. Drafting books 2 and 3 in one go (AC-3) needs the held books too: an argument that counts the draft's books as placed, or a separate read of the series' later books?
- *From TASK-299 (5.60, PR #527):* `plan_sheet` holds no Read book but a reread On deck, so for *A reread* `sheetPool` in `src/db/queries.ts` (not exported) adds your Read books not planned in the target when the filter `slot` is `reread`; `meets(filters, …)` then narrows the rows to the slot, `new_author` by the fill's own rule (`newAuthor`). `slotFilters(slot)` in `src/lib/plan-recipe.ts` maps every kind to its filter (D-265).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with 500k of room and a recipe of one long and two short, the
draft fills those slots first, totals at most 500k, holds no book twice,
none already planned, Read (but a reread slot's), DNF or Parked, and no
book whose series has an earlier unread one outside the draft. The same
seed gives the same draft; another seed with two books kept returns both.
*Swap* answers a book not in the draft that fits the room. With too few
books the slot stays open and the draft says so. Drafting writes nothing;
accepting six writes six plan rows at the quarter's end in the draft's
order, promoting an Unlisted one, and one Undo restores the quarter and
the status. A closed quarter is a 409. In the browser (0.11) at 390 and
1280px: draft, keep two, reshuffle, swap one, accept, Undo; the changes
are announced; axe passes.
- [x] AC-2: Given two kept books over the room between them, the draft holds those two, adds none and says it is over.
- [x] AC-3: Given a series with books 2, 3 and 4 unread and next, the draft may hold 2 and 3, in that order, and never 3 without 2.
- [x] AC-4: Given *Genre: Horror* in force, every pick is Horror, and a slot for another genre stays open.
- [x] AC-5: Given an Unlisted book, a To read book On deck and a reread accepted together, all are in the quarter, and one Undo puts back the Unlisted status, the On deck place and no reread row.
- [x] AC-6: Given an accepted list where one book was planned elsewhere since, it is a 409 that names the book and writes nothing.

## Out of scope

- The screen (TASK-301).
- Drafting a year.
- AI picks (D-104; L-14).

## Files likely touched

- `src/lib/plan-draft.ts` (new): the draft
- `src/db/queries.ts`: its pool
- `src/db/writes.ts`: placing many, and its undo
- `src/app/api/plan/draft/route.ts` (new)
- `test/plan-draft.test.ts`, `test/plan-place-many.test.ts` (new)

## Verification

- Automated: `test/plan-draft.test.ts`, `test/plan-place-many.test.ts`, `test/plan-closed-writes.test.ts`.
- Manual: none beyond the tests: no screen yet.

## Follow-ups

- The draft route's shape; *Reshuffle* may need to try further seeds; `after`, `takenOut` and `unkept` need saying; a rare slot left open → docs/tasks/TASK-301-quarter-draft-screen.md § Context
- `placeMany` takes a period per book and has one undo for any batch; it refuses a book already planned → docs/tasks/TASK-304-finish-series-data.md § Context
- Decision: how a draft picks, and how a batch is placed and undone → docs/review/decisions.md § D-266 (approved at plan)
- `plan_placed` and `plan_waiting` in the data model → docs/03-data-model.md § 3. Views (approved at plan)
- `placeMany` among the plan helpers → .claude/rules/schema.md § A to-read book sits at one of four levels (approved at plan)
- The Check says "no book whose series has an earlier unread one outside the draft"; D-266 (2) counts an earlier book On deck as placed, as the sheet does (5.51). The Check is the owner's to reword → not tracked: raised in the PR for the owner
- Undoing a batch ignores a read added since to an Unlisted book that already had one → not tracked: accepted, documented on `readBefore` in `src/db/writes.ts`
- Test audit, optional: no test fails if `draftPool` lets Read books in without a reread slot (picks still leave them out), and the "write nothing" test doesn't check the swap's status → not tracked: no AC asks for either, and the audit passed

## Plan

Approved 2026-12-22 (owner, in the session's instructions: "approve plan with recommendations").

**Steps**

1. **`etl/views.sql`: one series rule.** `plan_sheet`'s `placed` and `waiting` CTEs become two SQL functions, `plan_placed(p_user, p_target)` and `plan_waiting(p_user, p_target)`, which `plan_sheet` reads. Its columns, rows and signature don't change. This answers TASK-295's open question: neither an argument (a call per pick, about 80 ms each) nor a copy of the rule.
2. **`src/db/queries.ts`: `draftPool(userId, period, today, filters, slots)`**, one read: `sheetPool`'s rows, plus the To read and Unlisted books the sheet holds back, each with `waitsFor`, the earlier unread books of its series or subseries not placed (`plan_waiting`). Read books are in only when the recipe has a *reread* slot. Out: a book planned in any year or quarter (On deck is in), and one the filters in force don't leave. `recipeFill`'s books become `recipeBooks`, which the draft reads too.
3. **`src/lib/plan-draft.ts` (new, no database import).** `draftQuarter`: the kept books first, then open slots in the recipe's order, then *Recommended*'s order, then the other groups' order, then the rest in an order the seed gives. At each place the seed picks among the **top 3** that fit. Limits as the task lists them. A slot's pick leaves room for the smallest books the slots still open could take, when any does. `swapPick`: the next book after the pick in that order, wrapping round, same slot, fitting the room it leaves.
   - Keeping a book keeps the earlier books it waits for; one whose earlier book was dropped, or that can't be drafted any more, is let go and the answer says which and why (`unkept`), so there is never a 3 without its 2.
   - Swapping out a book others in the draft wait for takes those out too, and says so (`left`).
   - Each pick names the earlier books in the draft it follows (`after`), so the screen can do the same on *Drop*.
4. **`src/db/writes.ts`: `placeMany(userId, places)`**, each `{ bookId, period, reread? }`: one transaction (book rows in id order, statuses, then the plan lock), Unlisted and Parked promoted and a status written where there is none, each book then `planMove`d from On deck or Someday in the order sent. A book planned in a year or quarter, started, finished, given up or removed since throws `PlacedSince`, naming each. Answers `{ moves, statused, promoted, unparked }`; `undoPlaceMany` takes that back all or nothing.
5. **`src/app/api/plan/draft/route.ts` (new).** GET `?period=&seed=&keep=&drop=` and the filters drafts; with `draft=` and `swap=` it swaps. POST `{ period, books: [{ id, reread }] }` accepts; DELETE `{ undo }`. A closed quarter is a 409 for GET and POST.
6. **Rules:** `.claude/rules/schema.md` lists `placeMany` among the plan helpers.

**Files:** `etl/views.sql`, `etl/test_views.sql`, `src/db/queries.ts`, `src/db/writes.ts`, `src/lib/plan-draft.ts` (new), `src/app/api/plan/draft/route.ts` (new), `test/plan-draft.test.ts` (new), `test/plan-place-many.test.ts` (new), `test/plan-closed-writes.test.ts`, `.claude/rules/schema.md`. Not in "Files likely touched": the two `etl/` files (step 1) and the rules file (step 6).

**Test strategy**

- AC-1: `test/plan-draft.test.ts` (slots first and the room; nobody twice, planned, Read, DNF or Parked; the series rule; same seed, another seed with two kept; *Swap*; an open slot; writes nothing) and `test/plan-place-many.test.ts` (six rows in order, the Unlisted one, one Undo); `test/plan-closed-writes.test.ts` (the 409).
- AC-2 to AC-4: `test/plan-draft.test.ts`. AC-5, AC-6: `test/plan-place-many.test.ts`.
- `etl/test_views.sql`: `plan_waiting` and `plan_placed` on `plan_sheet`'s fixture.

**Revisions after approval:** `newAuthor` (5.60's rule, `src/db/queries.ts`) is worked out as set lookups, because a recipe with a *new author* slot took 2.2 s a draft; the answers are the same. `docs/03-data-model.md` and `docs/review/decisions.md` (D-266) joined the files.

**Risks:** `plan_sheet`'s cost (measured before and after, in the PR). An earlier book On deck counts as placed (5.51, as the sheet does), so book 3 can be drafted while 2 is On deck; the Check's "outside the draft" is read with that rule.

**Size:** 10 files, no UI and no schema column; already 1 of 2 of a split, so it stays whole.

## Review log

Verify R1 PASS → R2 PASS (4,915 tests) | Spec R1 CHANGES (AC-3: book 3 above a book 2 On deck) → R2 APPROVE | Schema R1 CHANGES (1 blocker, 3 minor) → R2 APPROVE | Audit R1 PASS | UI n/a | CI R1 PASS → R2 PASS (whole browser suite, `bac4bced`)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 1 (AC-3)
- Plan revisions after approval: 1
