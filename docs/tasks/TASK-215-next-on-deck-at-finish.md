---
id: TASK-215
title: 5.36 Finishing a book puts the next one On deck (1 of 2) — the write, its undo and the take-back
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 2ea99faf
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

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the `npm test` half, the chip's write standing in for the chip. TASK-216 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: The finish's response (`POST /api/progress/book`) names the book put On deck, with its id and title, when the finish placed one. It is null for a finish that placed none, for a re-date and for a DNF.
- [x] AC-3: Given the AC-1 fixture after the finish, the take-back route leaves On deck at 1–2. Book 3 is back at Someday as To read (or Unlisted when it was, or with no status row when it had none), and the series stays `reading`. The take-back's undo puts book 3 back at ordinal 3. On a book that is no longer On deck, the take-back answers 409 and writes nothing.
- [x] AC-4: Nothing is placed when: book 3 is already On deck (it keeps its ordinal and no second row is written); book 3 is Reading; the book finished has no series and only a universe; a past read is logged with `logPastRead`; or a Read book is re-dated. A reread finished from Reading follows the same rule as a first read: the next unread book, if nobody has placed it.
- [x] AC-5: An undo payload with a malformed On deck field is refused with 400 and changes nothing. A `BookStatusChange` without the field, as sent before this task, still undoes exactly as before (`test/follows.test.ts` and `test/parked.test.ts` pass unchanged).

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

- TASK-216 reads the names this part chose: `onDeck` on the finish's response, and `POST`/`DELETE /api/plan/decked` with `{ decked }` → docs/tasks/TASK-216-next-on-deck-chip.md § Context (approved at plan)
- Schema review R2 (MINOR): one bulk add that creates status rows for both the finished book and the next one, at the moment of the finish, can still lock the two the other way round → not tracked: it needs two concurrent requests from the one reader, and Postgres aborts one with 40P01 rather than corrupting anything; accepted as is
- Schema review R2 (MINOR): the lock-order tests simulate the park with raw SQL rather than a real `saveBookStatus` park → not tracked: they reproduce the exact cycle (40P01 against the first build); a real-park test would add no new path
- Schema review R2 (MINOR): `decked.ordinal` is recorded before the reread-unplan, so it would be one too high if the finished book still had its own reread On deck → not tracked: that row comes off when the reread is started (5.39), so a book finished from Reading has none; and nothing reads the ordinal back as authority (`stillDecked` and the take-back use the current one)
- Schema review R2 (MINOR): a follow turned `off` between `deckNext` and `followFinish`, in the same instant, still lets the book be placed → not tracked: harmless (the follow stays `off`, the chip takes the book back), and it needs a concurrent request from the one reader
- Spec review R1: no test finishes from Listening, and none covers the Calibre sync placing nothing → not tracked: Listening takes the same `IN_PROGRESS` branch Reading does, and the sync's exclusion is `deck` defaulting to false (`saveBookStatusIn`); neither is an AC
- Spec review R1: the roadmap's *Which book* says "`follow_next`'s book", but `follow_next` skips a Parked book, which this task treats as next (placing nothing) → not tracked: the Check ("with book 3 … Parked, On deck is unchanged") and D-127 ("neither read nor DNF") already pin the behaviour built
- Verify R2: `test/books-dashboard.test.ts` timed out once (5 s) in a 630 s run on a loaded machine; it passed alone and in Verify R3 → not tracked: no code of this task's in that render, not a CI failure
- Rejected in review round 1: a savepoint with a short `lock_timeout` around the placement (placing nothing on contention) → not tracked: the task Context asks for the park's lock order, which Plan Revision 1 builds

## Plan

Approved 2026-12-08 with the recommended answers to the two plan-time questions: **no Settings switch**
(D-115; the chip and *Not following* are the opt-outs), and **the finish's Undo refuses with 409, changing
nothing, when the placed book has moved since** (left On deck, gained another plan row, or is no longer To read:
started, parked, read), as 5.18's undos refuse rather than take back a later action.

**Steps**

1. `test/on-deck-next.test.ts` first (fails before the change): the AC-1 fixture is a four-book series with a
   two-book subseries over books 3–4 for the subseries case, two other books already On deck, finishes and undos
   through `POST`/`DELETE /api/progress/book`, the take-back through the new route.
2. `src/db/writes.ts`:
   - `Decked = { bookId, ordinal, prior: "to_read" | "unlisted" | null }`; `BookStatusChange.decked?: Decked | null`
     (missing = a change sent before 5.36, undone as today).
   - `deckNext(tx, userId, bookId)`: the narrowest of the book's subseries, then series, whose follow is `reading`
     after `followFinish` *and* that still has a live book neither read nor DNF (a subseries with none falls through
     to the series; never a universe). Its first such book in position order (`subseries_position` /
     `series_position` NULLS LAST, title, id), as `follow_queue` orders. Placed only when that book is To read with no
     plan row, Unlisted, or has no status row; anything else (Reading, Listening, Parked, planned anywhere) places
     nothing. Locks: that book's lock (`lockBook`), its status row `FOR UPDATE`, then the plan lock (`inPlan`), the
     order a status write and a park take them. Writes `to_read` (insert or update), then `placeInPlan(…, "on_deck")`,
     and answers the `Decked` with the ordinal it got and the title for the response.
   - Called from `saveBookStatus` (the app's write) after `saveBookStatusIn`, in the same transaction, only when the
     write appended a read and the status before was Reading or Listening. `saveBookStatusIn` itself is unchanged,
     so 4.4's Calibre sync (which calls it directly), `logPastRead`, a re-date, a DNF, extract and load place nothing.
     `SavedStatus` gains `onDeck: { id, title } | null` (not part of the change).
   - `undoBookStatus`: with `decked`, after the status check and before any write, lock the placed book, read its
     status `FOR UPDATE` and its plan rows under the plan lock; refuse unless it is `to_read` with exactly one plan
     row, a non-reread `on_deck` row. Then take it out (`takeOutOfPlan`, On deck closes up) and put its status back:
     `unlisted`, kept `to_read`, or no row (deleted when it has no rating or note, else left `to_read`, as the
     existing no-prior branch does).
   - `takeBackDecked(userId, decked)` (the chip's write): the same check and restore, leaving every follow; answers
     the `Decked` it undid with the ordinal it was taken from (it may have been reordered) and the status it left
     (`to_read` when a status-less book's row had to stay), or null (409). `undoTakeBack(userId, decked)`: refuses
     unless the book is still exactly as the take-back left it (that status, or no row, and no plan row); then
     `to_read` and `restoreToPlan(…, "on_deck", ordinal)`.
3. `src/app/api/progress/book/route.ts`: `validDecked` in `validChange` (a book id other than the change's, a
   positive ordinal, a prior of `to_read`, `unlisted` or null; only on a `read` change that appended a read); the
   POST answers `onDeck` next to `offer`, null when nothing was placed.
4. `src/app/api/plan/decked/route.ts` (new, beside the plan's): `POST { decked }` takes it back (`{ ok, decked }`),
   `DELETE { decked }` is that take-back's undo; 400 for a malformed body, 409 when the book has moved since.
5. `docs/02-architecture.md` § 5. Routes and data access: the new route.

**Files**: `src/db/writes.ts`, `src/app/api/progress/book/route.ts`, `src/app/api/plan/decked/route.ts` (new),
`docs/02-architecture.md`, `test/on-deck-next.test.ts` (new). `src/db/queries.ts` is not touched: the title comes
from the write's own read. No schema, view or UI change.

**Test strategy** (all in `test/on-deck-next.test.ts`)

- AC-1: `describe("the roadmap Check's npm test half")`, one `it` per clause: book 3 at ordinal 3, never book 4; the
  finish's Undo (deck 1–2, no follow row, book 2 Reading); the take-back leaves the series `reading`; book 3 in
  2027-Q1 or Parked; series `off`; Unlisted book 3 goes To read and the take-back puts it back Unlisted; the
  subseries' next over the series'; book 4 of 4, a DNF and a read written as the load writes it add nothing.
- AC-2: the POST's `onDeck` (id, title) for a placing finish; null for a finish placing none, a re-date, a DNF.
- AC-3: the take-back (deck 1–2, book 3 back To read / Unlisted / no status row, series `reading`), its undo (book 3
  at 3), 409 and nothing written on a book no longer On deck; plus the finish's Undo refusing (409) once book 3 has
  been started or moved.
- AC-4: book 3 already On deck (keeps its ordinal, one row), Reading, a universe-only book, `logPastRead`, a
  re-date; a reread finished from Reading places the next unread book.
- AC-5: malformed `decked` → 400, nothing changed; `test/follows.test.ts`, `test/parked.test.ts` unchanged and green.

**Risks**: lock order (book 2 → book 3 → plan) matches a park and an add, so no new deadlock path; a reread
finish's `unplanned` takes the plan lock too (advisory locks re-enter in one transaction).

**Revision 1 (review round 1, the spec and schema reviewers' lock-order finding).** As first built, `deckNext`
ran in `saveBookStatus` after `saveBookStatusIn` returned. By then every finish from Reading holds the plan lock
(the reread-unplan `inPlan`) and the listen queue's, so book 3 was locked after the plan: a park or add of book 3,
or a finish of it, could deadlock (40P01, a 500). Now:
- `saveBookStatusIn(…, deck = false)` places the next book itself, right after the book is saved as read and
  before the plan and listen locks; `saveBookStatus` passes `deck = true`, the Calibre sync never does.
- `deckNext` runs before `followFinish` (which keeps taking the follow rows after the plan lock, as every undo
  does), so it reads the follow without its lock and judges what `followFinish` will leave: a level with a book
  left is `reading` afterwards unless it is `off`.
- `placeDecked` reads book 3's status once without a lock and passes a book in hand without waiting on it (two
  finishes in one series lock their books the other way round); Unlisted or no row becomes To read before the
  plan lock (an insert that conflicts with an add's places nothing).
- `undoTakeBack` throws, rolling back, if `restoreToPlan` ever refuses after the status write.
- Two concurrency tests (`describe("lock order…")`): each deadlocks with 40P01 against the first build.

**Follow-ups** (approved at plan): TASK-216's Context gets the names this part chose (`onDeck` on the finish's
response; `POST`/`DELETE /api/plan/decked` with `{ decked }`).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (53a250a1) | CI R1 PASS
- Spec R1 CHANGES (plan gap: the next book locked after the plan and listen locks) | Schema R1 CHANGES (MAJOR, the same lock order; MINOR, `undoTakeBack` could write then answer false; MINOR, no concurrency test) → Plan Revision 1
- Verify R2 PASS but one timeout (`test/books-dashboard.test.ts`, 5 s, in a 630 s run on a loaded machine; 59/59 alone) (37084396) | CI R2 cancelled (superseded by the next push)
- Spec R2 APPROVE | Schema R2 APPROVE (four MINORs, none acted on: see Follow-ups)
- Audit R1 CHANGES (AC-1's ETL clause UNPROVEN, vacuous) → the trigger guard, plus the Parked and Reading negatives tightened (0e6e6826) | Audit R2 PASS
- Verify R3 PASS (0e6e6826) | CI R3 PASS (run 48008043755)
- ui-verifier not run: no UI change (`ui: false`)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2 (spec, schema); audit 2
- First-pass AC FAILs: 0 (one plan gap, the lock order; one UNPROVEN test clause)
- Plan revisions after approval: 1 (the placement moved ahead of the plan and listen locks)
