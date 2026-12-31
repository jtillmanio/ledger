---
id: TASK-320
title: 5.52 A reread pass carries through a finish and Now
status: Ready
depends_on: [TASK-261, TASK-262, TASK-319]
size: M
model: opus
autonomy: attended
ui: true
lane: books
merge: owner
plan_status: approved
planned_at_commit: 4b67f350
---

# TASK-320 — 5.52 A reread pass carries through a finish and Now

## Goal

While you reread a series, finishing a book leads to the pass's next book everywhere, and never starts you on something wider.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.52 (M17; from TASK-261 and TASK-262, PR #477 and PR #478). Feature F-68. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finish** is `followFinish` (`src/db/follow-writes.ts`): it counts a level as having a book left only when one is neither read nor DNF. In a pass (`reread_from` set on the follow), a live book not DNF with no read finished on or after that day counts too.
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* a finish in a pass puts the pass's next book On deck by itself, as any finish in a series does (5.36). It is the book Now names, so a Parked one is passed over. That book is usually Read, so it goes On deck as a reread (5.39: a `reading_plan` row with `reread` set, and the book stays Read).
- **What stands in the way today:** `deckNext` looks only for a book neither read nor DNF, `placeDecked` places only a To read, Unlisted or no-status book, and `stillDecked` and `undeck` (the toast's *On deck* chip and the finish's undo) refuse a reread's row. A Read book's plan row without `reread` says where it was finished (D-206), so it doesn't count as placed.
- **Now** is `booksInHand`'s `next_in` (`src/db/book-dashboard-queries.ts`): it reads `follow_queue`, which holds a pass's books, then keeps only To read, Unlisted and no-status ones.
- **One next:** `reread_next` (`etl/views.sql`) counts a Parked book and `follow_queue` skips it. The comments on both views say so and change too. `/progress` reads `reread_next`: the plan says what its row shows when only Parked books are left in a pass.
- Size M, not the roadmap's S: a write, a query and a view.
- Decisions: D-227 (4) and (5), D-224, D-226, D-105. Rules: `.claude/rules/schema.md` (*A reread pass is a day on the follow*). Hard rule 2.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S of books 1 to 3 inside universe U, every book
of S Read and U with an unread book, S followed `reading` in a pass and
U not followed, finishing book 1 from Reading (a reread) leaves U with
no follow row and S `reading`; after book 1's reread, book 2 started
and finished, `booksInHand` names book 3 as *Next in* S; with book 2 Parked
in the pass, `reread_next` and `follow_next` both name book 3.
- [ ] AC-2: Given the last book of S's pass finished, the pass is over, and the finish follows what it would with no pass.
- [ ] AC-3: Given a series with no pass, what a finish follows, *Next in* and `/progress`'s next are unchanged.
- [ ] AC-4: Given a pass whose only book left is Parked, `/progress`, *Or keep going* and Now name no next book, and the page draws without error.
- [ ] AC-5: Given a book of S finished as a reread and then undone, U's and S's follows are as they were before it.
- [ ] AC-6: Now's *Next in* line for a reread meets the UX floor (`docs/04-design.md` § 10): the book's name is a link, the line fits at 360px, nothing resolves to `--danger`; screenshots at each `ui.viewports` width.
- [ ] AC-7 (the owner's answer, D-296): Given S in a pass, finishing book 1 as a reread puts book 2 at the end of On deck, tagged *Reread*, with book 2 still Read. The toast's *On deck* chip and the finish's undo each take it off again and leave its status and its other plan rows as they were. Given book 2 already planned as a reread, On deck or in a year or a quarter, the finish places nothing.

## Out of scope

- Starting or ending a pass (5.50), or offering a pass's next in planning (5.51).
- Author and shelf follows, which have no pass.

## Files likely touched

- `src/db/follow-writes.ts`: `followFinish`, `deckNext`, `placeDecked`, `stillDecked`, `undeck`
- `src/db/book-status-writes.ts`: the finish's undo, if it needs to know a reread was placed
- `src/db/book-dashboard-queries.ts`: `booksInHand`
- `etl/views.sql`: `reread_next`
- `.claude/rules/schema.md`: the finish rule
- `test/follows.test.ts`, `test/follow-next.test.ts`, `test/on-deck-next.test.ts`

## Verification

- Automated: `test/follows.test.ts` (the finish), `test/follow-next.test.ts` (`reread_next` against `follow_next`), `test/books-dashboard.test.ts` (Now).
- Manual: in `npm run dev`, start a reread of a finished series and finish its first book → expected: Now names the second as next, it is On deck tagged *Reread*, and the universe isn't followed.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Planned on 2026-12-31 against `main` at `4b67f350`. The owner approves it by merging the PR that adds it, before any code._

**What changes:** while a series is being reread, a finish treats the books still to reread as books left. So it follows nothing wider, and it puts the pass's next book On deck as a reread. Now names that same book, and a Parked one is passed over everywhere.

**One reading of AC-1 to know about.** It says that after book 2 is *started and finished*, `booksInHand` names book 3. `booksInHand` lists only books you are reading now, so once book 2 is finished it has no line for S. The plan proves it at both moments: while book 2 is being read, `booksInHand` names book 3; once it is finished, `follow_next` names book 3 and book 3 is On deck. The words of the **Check:** aren't changed.

**Steps**

1. Write the tests below and see them fail.
2. `etl/views.sql`: `reread_next` skips a Parked book as it skips a DNF one, so it agrees with `follow_queue`. The comments on both views change. No column changes, no migration. How many a pass holds (`pass_total`) doesn't change, so with only Parked books left `/progress` still says *Rereading* and names no next book.
3. `src/db/follow-writes.ts`, one shared test, used as `leftAt` is: in a pass, a live book not DNF with no read finished on or after the pass's day is still left. A Parked one counts as left, so the finish doesn't widen past it.
4. `followFinish`: a level with a pass (`reread_from` set, not *Not following*) uses that test. With none left the pass is over and today's rule applies. A pass on hold goes back to `reading`, as any follow does at a finish.
5. `deckNext`, for a subseries or a series in a pass: the next is the first still to reread by position, skipping DNF and Parked, never the book just finished, and never one that isn't out.
   - Read: placed as a reread (`reading_plan.reread`), and its status stays Read.
   - To read, Unlisted or no status: placed as today.
   - Being read, or nothing but Parked left: nothing is placed.
   - Already planned as a reread anywhere: nothing is placed.
6. `placeDecked`: the reread case takes the same locks in the same order (book, status row, plan), checks the book is still Read, then calls `placeInPlan` with its reread flag. The token's `prior` gains `"read"`.
7. Taking it back: `stillDecked`, `undeck`, `takeBackDecked` and `undoTakeBack` handle a token whose `prior` is `"read"`. They touch only the reread row, leave the status and the row that says where the book was read, and refuse once the book has moved on. The finish's undo and `POST`/`DELETE /api/plan/decked` go through them. *Series you've started* never makes such a token, and its check keeps refusing one.
8. `booksInHand` (`src/db/book-dashboard-queries.ts`): *Next in* also accepts a Read book when the follow is in a pass.
9. `.claude/rules/schema.md` and its section in `docs/schema-notes.md`: the finish rule gains the pass. `docs/03-data-model.md`: the `reread_next` row.

**Files not in the list above, and why:** `src/app/api/plan/decked/route.ts` (its comment, and what it accepts), `docs/schema-notes.md` and `docs/03-data-model.md` (the same rule), `test/books-dashboard.test.ts`, `test/progress-page.test.ts`, `test/e2e/on-deck-next.spec.ts`. `src/db/book-status-writes.ts` changes only if its undo needs the type.

**Tests**

- AC-1: `test/follows.test.ts`, "a finish in a pass keeps to the series" (U has no follow row, S is `reading`). `test/books-dashboard.test.ts`, "while book 2 is reread, Now names book 3". `test/follow-next.test.ts`, "with book 2 Parked, `reread_next` and `follow_next` both name book 3", and once book 2 is finished, `follow_next` names 3.
- AC-2: `test/follows.test.ts`, "the pass's last book follows what it would with no pass".
- AC-3: every existing test in `follows`, `follow-next`, `on-deck-next` and `books-dashboard` passes unedited.
- AC-4: `test/progress-page.test.ts` and `test/books-dashboard.test.ts`, "only a Parked book left": still *Rereading*, no next on any of the three, and the row renders.
- AC-5: `test/follows.test.ts`, "undoing a reread's finish puts both follows back", also with a pass that was on hold.
- AC-6: `test/e2e/on-deck-next.spec.ts` or `books-dashboard.spec.ts`, whichever has the fixture: the line fits at 360px, the name is a link, axe passes; screenshots at each width.
- AC-7: `test/on-deck-next.test.ts`, one test each: placed at the end tagged *Reread* and still Read; the chip takes it off and its Undo puts it back as a reread; the finish's undo takes it off; the row that says where it was read is untouched; already planned as a reread On deck, in a year and in a quarter places nothing.

**Risks**

- A finish dated before the pass's day doesn't count for the pass, so the book just finished could be offered again. Step 5 excludes it, with a test.
- A book finished from On deck may still have its old On deck row. `placeInPlan` then places nothing, as the plan sheet does today. A test states it.
- TASK-424 changes the order in `deckNext` for a series that isn't in a pass. A pass keeps position order. Whichever comes second builds on the first.

**Size:** M, about 14 files. **Follow-ups:** none expected.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
