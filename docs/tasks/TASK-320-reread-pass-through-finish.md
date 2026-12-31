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
plan_status: none
planned_at_commit:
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
