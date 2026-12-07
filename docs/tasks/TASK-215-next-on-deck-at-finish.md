---
id: TASK-215
title: 5.36 Finishing a book puts the next one On deck (1 of 2) — the write, its undo and the take-back
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-215 — 5.36 Finishing a book puts the next one On deck (1 of 2) — the write, its undo and the take-back

## Goal

When you finish a series book in the app, the next unread book of that series joins the end of On deck by itself, unless you've already put it somewhere. The finish's Undo takes it back off, and so can a separate take-back that leaves the series followed.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.36 Finishing a book puts the next one On deck (M17; owner intake 2026-12-07). D-218. Depends on 2.2h, 2.2d and 5.33 (all done). Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`): a write inside the finish's transaction, its undo and a take-back route; then the toast's chip and the mockup. This part is the data and the API. TASK-216 draws the chip, and **its merge ticks 5.36**.
- **Why:** On deck is the list 5.34 plans each quarter from (D-210), and today only you fill it. A finish already follows the book's series, subseries and universe (2.2h, `followFinish` in `src/db/writes.ts`), so the series is known to be one you're reading.
- **When.** Only the finish 2.2h follows on: `saveBookStatusIn` appends a read and the status before was Reading or Listening (`IN_PROGRESS`). That excludes `logPastRead` (1.17c), a re-date of a Read book, a DNF, extract and load, and 4.4's Calibre sync (`src/db/calibre-sync.ts`).
- **Which book.** The narrowest of the book's subseries, then series, that is followed `reading` after `followFinish` runs (newly followed or already `reading`; never `off`). Its next book is the first live book neither read nor DNF, in position order, as `follow_next` picks one (`etl/views.sql`). Never a universe's (2.10c: a universe's later series start fresh).
- **Only a book nobody has placed:** To read at Someday, Unlisted or no status row. An Unlisted or status-less book moves to To read, as an add to On deck moves it (1.21, `promote` and `writeDestination` in `src/db/writes.ts`). A book already in a quarter, a year or On deck, in hand, read, DNF or Parked is left alone. It joins On deck's end through `placeInPlan` (5.33's rank), under `inPlan`, inside the finish's transaction. The park branch of `saveBookStatusIn` already takes the plan lock after the book's lock: follow that lock order.
- **The change records it.** `BookStatusChange` gains a field for the placement: the book, its ordinal, and the status it had (to_read, unlisted or none). Proposed name `decked`. `undoBookStatus` takes it off On deck (the gap closes) and puts its status back. `validChange` in `src/app/api/progress/book/route.ts` validates the field as it does `follows` and `unplanned`. A change sent before this task has no field and undoes as today.
- **The finish answers it.** The route's response names the book put On deck (id and title) next to `offer`, so TASK-216's chip can say *On deck: The Alloy of Law*. It is null when no book was placed.
- **The take-back** (the chip's write): takes the book back off On deck and restores the status it had, leaving the series' follow as it is. It has its own undo, which puts the book back at its ordinal. Proposed: a route beside the plan's (`src/app/api/plan/…`), or a verb on an existing one. The plan names it.
- **Stop and ask at plan time:**
  1. Whether a Settings switch turns this off. Proposed no (the roadmap entry's question).
  2. What the finish's Undo does when the placed book has moved since: moved out of On deck, started, or parked. Proposed: it refuses, changing nothing (409), as the undos 5.18 lists refuse rather than take back a later action. The alternative is to undo the finish and leave the book where it is now.
- Data model: `docs/03-data-model.md` § 2. Decisions; `.claude/rules/schema.md` (the four levels, Unlisted, Parked, follows). Architecture: `docs/02-architecture.md` § 5. Routes and data access (a new route).
- Decisions: D-218, D-117, D-127, D-210, D-37, D-86, D-105, D-183. Hard rules 2, 3 and 4.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the `npm test` half, the chip's write standing in for the chip. TASK-216 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with two books already On deck, finishing book 2 of 4 of an
unfollowed series puts book 3 On deck at ordinal 3 and never book 4; the
finish's Undo leaves On deck at 1–2, no follow row and book 2 Reading; the
chip takes book 3 off and leaves the series `reading`; with book 3 in
2027-Q1, or Parked, On deck is unchanged; with the series at `off`, On deck
is unchanged; an Unlisted book 3 goes On deck as To read in the finish's
transaction and the chip puts it back Unlisted; a subseries' next book is
chosen over the series'; finishing book 4 of 4, a DNF and a read loaded
through the ETL add nothing. In the browser (0.11) at 390 and 1280px: the
chip is reachable by keyboard, nothing resolves to `--danger`, axe passes.
- [ ] AC-2: The finish's response (`POST /api/progress/book`) names the book put On deck, with its id and title, when the finish placed one. It is null for a finish that placed none, for a re-date and for a DNF.
- [ ] AC-3: Given the AC-1 fixture after the finish, the take-back route leaves On deck at 1–2. Book 3 is back at Someday as To read (or Unlisted when it was, or with no status row when it had none), and the series stays `reading`. The take-back's undo puts book 3 back at ordinal 3. On a book that is no longer On deck, the take-back answers 409 and writes nothing.
- [ ] AC-4: Nothing is placed when: book 3 is already On deck (it keeps its ordinal and no second row is written); book 3 is Reading; the book finished has no series and only a universe; a past read is logged with `logPastRead`; or a Read book is re-dated. A reread finished from Reading follows the same rule as a first read: the next unread book, if nobody has placed it.
- [ ] AC-5: An undo payload with a malformed On deck field is refused with 400 and changes nothing. A `BookStatusChange` without the field, as sent before this task, still undoes exactly as before (`test/follows.test.ts` and `test/parked.test.ts` pass unchanged).

## Out of scope

- The toast's chip, its place among the capped toast's chips, and the `finishoffer` frames (TASK-216).
- The review of the series started before the app (5.37, TASK-217 and TASK-218).
- Putting a universe's next series On deck, or an author's next book.
- A Settings switch, unless the owner asks for one at the plan gate.
- Changing which things a finish follows (2.2h).

## Files likely touched

- `src/db/writes.ts`: the placement in `saveBookStatusIn` after `followFinish`; `decked` on `BookStatusChange`; its undo in `undoBookStatus`; the take-back and its undo
- `src/app/api/progress/book/route.ts`: the change's new field in `validChange`; the response names the placed book
- `src/app/api/plan/route.ts` or a new route beside it: the take-back and its undo, as the plan decides
- `src/db/queries.ts`: if the placed book's title is read for the response here rather than in the write
- `docs/02-architecture.md` § 5. Routes and data access: the take-back's route
- `test/on-deck-next.test.ts` (new): AC-1's `npm test` half, AC-2 to AC-5

## Verification

- Automated: `test/on-deck-next.test.ts`; `test/follows.test.ts`, `test/on-deck-rank.test.ts`, `test/parked.test.ts`, `test/plan-reread.test.ts` and `test/unlisted.test.ts` still pass.
- Manual: on the test database with a fixture of an unfollowed series (book 2 Reading, books 3–4 To read), finish book 2 in the Library → `GET /books/status?tab=next` lists book 3 last in On deck; the toast's Undo → book 3 is gone from On deck and book 2 is Reading again.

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
