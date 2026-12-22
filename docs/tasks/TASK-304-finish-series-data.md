---
id: TASK-304
title: 5.63 Finish a series: what's left, and how long it takes (1 of 2) — what's left, and planning it
status: Ready
depends_on: [TASK-300]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a series of six 100k books, 1 read and 5 planned in bare 2027,
with 250k of room in 2027-Q1: four books and 400k words are left to plan;
the offer is 2 and 3 in 2027-Q1 and 4 and 6 in 2027. Accepting writes
those four rows, leaves 5's as it was, and one Undo removes the four. With
none of them planned and 2027-Q4 the target, the rest go in 2028. With no
room, all go in the year. In the
browser (0.11) at 390 and 1280px: it opens from the series page and from
the sheet, moving the line by keyboard changes both figures; axe passes.
- [ ] AC-2: Given the line moved by the owner, the write takes the split sent, refusing one that isn't in series order.
- [ ] AC-3: Given a third book too long for the room and a fourth that would fit, both go in the year.
- [ ] AC-4: Given a book with no word count, it is listed as *length unknown*, adds nothing to the total, and goes in the year with everything after it.
- [ ] AC-5: Given a series with nothing left, the answer is empty and says whether you are waiting for a book.
- [ ] AC-6: Given a book On deck, accepting moves it to its period, and Undo puts it back at its place.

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
