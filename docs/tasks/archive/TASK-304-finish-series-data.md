---
id: TASK-304
title: 5.63 Finish a series: what's left, and how long it takes (1 of 2) — what's left, and planning it
status: Done
depends_on: [TASK-300]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 75697f7d
---

# TASK-304 — 5.63 Finish a series: what's left, and how long it takes (1 of 2) — what's left, and planning it

## Goal

For any series the app can say what is left, how much reading it is, and plan it in one step.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.63 Finish a series: what's left, and how long it takes (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`). TASK-305 is the screen and ticks 5.63.
- **What's left:** the series' live books neither read nor DNF, in `series_position` order, novellas included in their place; words by `plan_book_words`' rule. Parked books are listed as that and not planned (5.18). During a reread pass (5.50) it is the pass's books: ask at plan time (proposed: leave passes out).
- **The split:** walk the books in order while they fit the target's room; the first that doesn't, and all after it, go in the bare year, so the order holds. A fourth quarter's rest goes in the next year. *About 3 quarters* is the words left over a full quarter's capacity (`plan_capacity_on`), rounded up, and says *if you read nothing else*.
- **Out of order:** a book already planned stays put; answer each one that would come before an earlier book.
- **Waiting:** `series_progress` and 5.43 (D-228) say whether the series has a book still to come.
- **The write** is TASK-300's *placing many*, each book with its own period, one Undo.
- Decisions: D-253, D-37, D-210, D-211, D-224, D-228. Rules: `.claude/rules/schema.md`. Worked out on request, never stored (hard rule 2).
- *From TASK-300 (5.61, PR #529):* the write is `placeMany(userId, places)` in `src/db/writes.ts`, each place `{ bookId, period, reread? }`, so one call covers the quarter and the year. `undoPlaceMany` takes the batch back all or nothing, and `DELETE /api/plan/draft` accepts any batch's undo. It refuses the whole batch (`PlacedSince`) when a book is already planned in a year or quarter, so leave those out of the list.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a series of six 100k books, 1 read and 5 planned in bare 2027,
with 250k of room in 2027-Q1: four books and 400k words are left to plan;
the offer is 2 and 3 in 2027-Q1 and 4 and 6 in 2027. Accepting writes
those four rows, leaves 5's as it was, and one Undo removes the four. With
none of them planned and 2027-Q4 the target, the rest go in 2028. With no
room, all go in the year. In the
browser (0.11) at 390 and 1280px: it opens from the series page and from
the sheet, moving the line by keyboard changes both figures; axe passes.
- [x] AC-2: Given the line moved by the owner, the write takes the split sent, refusing one that isn't in series order.
- [x] AC-3: Given a third book too long for the room and a fourth that would fit, both go in the year.
- [x] AC-4: Given a book with no word count, it is listed as *length unknown*, adds nothing to the total, and goes in the year with everything after it.
- [x] AC-5: Given a series with nothing left, the answer is empty and says whether you are waiting for a book.
- [x] AC-6: Given a book On deck, accepting moves it to its period, and Undo puts it back at its place.

## Out of scope

- The screen (TASK-305).
- Universes, subseries and shelves (a follow-up if wanted).
- Opening a later quarter early (D-210).

## Files likely touched

- `src/db/queries.ts`: what's left and the split
- `src/app/api/plan/series/route.ts` (new)
- `src/lib/` (new): the split, pure
- `test/finish-series.test.ts` (new)

## Verification

- Automated: `test/finish-series.test.ts`, `test/plan-place-many.test.ts`.
- Manual: none beyond the tests: no screen yet.

## Follow-ups

- Decision: what finishing a series counts, plans and leaves out → docs/review/decisions.md § D-270 (approved at plan)
- The route's shape, and the pure functions the line's control needs → docs/tasks/TASK-305-finish-series-screen.md § Context (approved at plan)
- The 409 says the same sentence once for each book that has left the series → not tracked: rare, and it still says what happened

## Plan

Approved 2026-12-22 (owner, in the session's instructions: "approve plan with recommendations").

**Steps**

1. **`src/lib/finish-series.ts` (new, no database import).** `splitSeries`: the books to plan in series order while they fit the room; the first that doesn't, or has no word count, and all after it go in the bare year (`restYear`: the next year for a fourth quarter). `outOfOrder`: each planned book that would come before an earlier one, for any line, so TASK-305 can call it as the line moves. `waitsForMore`: D-228's *done*, asked of the books listed. `splitProblem`: a sent split against the series as it is now.
2. **`src/db/queries.ts`: `seriesFinish(userId, seriesId, period, today)`.** One read of the series' live books with their state, words (`bookWords`) and earliest plan row, plus `planRoom`. Answers the books left, the split, the totals (left to read, and left to plan), the quarters it takes at a full quarter's capacity, and whether a book is still to come. Null for no such series.
3. **`src/app/api/plan/series/route.ts` (new).** GET `?series=&period=`; POST `{ series, period, quarter: [ids], year: [ids] }` checks the split, then `placeMany`. A closed quarter, or a series changed since, is a 409; out of series order is a 400. Undo is `DELETE /api/plan/draft`.

**Readings**

- A reread pass is left out (the task's proposal).
- A book in hand is listed and counts as left to read, never planned. A Parked one is listed and counts in neither total.
- A book not out yet (a release date after today, or on Coming out with no date) is listed as that, not planned, in neither total, and makes the series one you wait for.
- Periods order as `plan_placed` orders them: a bare year after its own quarters. In one quarter a planned book comes before the ones that join its end.

**Files:** `src/lib/finish-series.ts` (new), `src/db/queries.ts`, `src/app/api/plan/series/route.ts` (new), `test/finish-series.test.ts` (new), `test/plan-closed-writes.test.ts` (not in "Files likely touched": the new write keeps to 5.34's rule).

**Test strategy:** AC-1 to AC-6 in `test/finish-series.test.ts`, through the route against the TEST database, and the pure rules on plain books; the closed quarter in `test/plan-closed-writes.test.ts`.

**Revisions after approval** (from the reviews): a planned or Parked book that isn't out counts as one you wait for, and in neither total (`notOut`, apart from its state). `placeMany` (`src/db/writes.ts`, a file added to the plan) takes `unpark: false`, so a book parked between the read and the write is refused under the locks. Accepting checks the quarter is open even when every book goes in the year.

**Risks:** `src/db/queries.ts` is also in PR #532 (TASK-301): a rebase may be needed.

**Size:** 7 files with the revision (`src/db/writes.ts`, `test/plan-place-many.test.ts`), no UI, no schema change.

## Review log

Verify R1 PASS (5,005 tests) → R2 PASS (5,065 tests) | Drift R1 update first (behind 1, #532; an import conflict in `src/db/queries.ts`) → rebased | Spec R1 CHANGES (a planned book not out yet) → R2 APPROVE | Schema R1 CHANGES (the same, 2 minor) → R2 APPROVE | Audit R1 PASS (3 optional gaps closed at close-out) | UI n/a | CI R1 PASS (97fdfdfa) → R2 PASS (cea8f4d1)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
