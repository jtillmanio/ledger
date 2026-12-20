---
id: TASK-283
title: 5.54 Collection: the copies you want and the ones you own (2 of 3) — Add books adds to *Want*
status: Ready
depends_on: [TASK-278, TASK-282]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-283 — 5.54 Collection: the copies you want and the ones you own (2 of 3) — Add books adds to *Want*

## Goal

From Add books, a book from Search, by hand or a pasted list can go straight onto your *Want* list.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.54 Collection: the copies you want and the ones you own (M17; owner intake 2026-12-18). Feature F-73. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3** (`workflow.splitPolicy: split`). TASK-282 built the write; TASK-284 builds the page.
- **The destination** joins `Target`, `destinationOf`, `targetName` and `parseDestination` in `src/lib/book-add.ts` beside `{ kind: "owned", format }` (5.17, 5.17b), and `writeDestination` / `undoAddBooks` in `src/db/writes.ts`. A created book gets no status; a book you have keeps its own.
- **The review and the toast** say what was already there: a copy you already want, and one you already own in that format (*already owned on paper*, as 5.17b's does). Either writes nothing.
- Four copy chips in *Add to* is a crowd on the phone: follow TASK-278's frame.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-249, D-132, D-152, D-61. Rules: `.claude/rules/ui.md`, `.claude/rules/schema.md`. Design: `design/mockups.html` § `add` (TASK-278). Hard rule 6.
- *From TASK-278 (5.53, PR #508):* *Add to* is drawn as two rows (`add`): *Add to*, the plan's places, then *Or a copy*, *Physical copy · Audiobook · Want on paper · Want the audiobook*. It is still one choice across both. The pasted list's review says *Already own the audiobook.* (today's string) and *Already want the audiobook.*
- *From TASK-279 (5.53, PR #509), open question for the plan:* the undo of an add to Someday, a plan period or a shelf doesn't look at the created book's copies (`undoInside`; so since 5.17), though the undos of an owned add and of *Coming out* refuse once it has another. Marking the new book owned or wanted and then undoing the add removes the book with its copy. Should it refuse too (proposed yes)?
- *From TASK-282 (5.54, PR #517):* wanting a copy is `wantCopy` in `src/db/writes.ts`. It refuses an unnamed copy of a format you own under any name (`{ unnamed }`) and a name in use (`{ taken }`, with its `state`).
- *From TASK-282 (5.54, PR #517):* an add to *Physical copy* or *Audiobook* writes nothing for a book whose *unnamed* copy is wanted, because that row holds the unique key, and it isn't in `added` (`writeDestination`). It should use the wanted copy up as `makeOwned` does (D-260), with a book of no status made Unlisted, and the add's Undo (`undoOwned`, which deletes by book and format) should make it wanted again. `.claude/rules/schema.md` says *gets nothing yet (TASK-283 …)*: correct it with the change.
- *From TASK-282 (5.54, PR #517):* `undoOwned` deletes a created book's Unlisted status without looking at its start or place (`started_on`, `position_percent`), which a book read, parked and unlisted since keeps; `wantAgain` checks both.
- *From TASK-282 (5.54, PR #517), open question for the plan:* *Remove* on *Coming out* (`removeWanted`) soft-deletes a book with no status even when you want or own a copy of it, so it leaves *Want* too. Should it refuse (proposed yes)?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the Hardcover add to *Want on paper* and its Undo):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with a series of five live books, 1 to 3 owned on paper and 4
wanted on paper, *Own* on *Paper* answers the series with 3 of 5 and books
4 and 5 as gaps, 4 marked wanted; *Want* answers book 4 alone. *Got it* on
4 makes it 4 of 5 and empties *Want*, and Undo restores both. Wanting a
copy changes no `book_status` or `reading_plan` row, and no wanted copy is
in the Library's *Physical* filter or in the sync's `#owned`. A Hardcover
result added to *Want on paper* creates one book with no status and one
wanted copy, and Undo removes both. In the browser (0.11) at 390 and
1280px: the page is reached from the books nav, the tab and the format
survive a reload, *Want it* on a gap moves it to *Want*; axe passes.
- [ ] AC-2: Given a pasted list of three lines to *Want the audiobook*, one wanted already, one owned as an audiobook and one new, the review counts one to add, and the add creates one book and one wanted copy.
- [ ] AC-3: Given a book with a status, adding it to *Want on paper* from Search changes no status.
- [ ] AC-4: The choice of destination survives switching between Search, *Paste a list* and *By hand*.
- [ ] AC-5: *Add to*: the UX floor (`docs/04-design.md` § 10) is met: the new choices are real buttons with `aria-pressed`, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Naming a copy at the add: name it on the sheet (TASK-280).
- Adding several results at once (5.55).

## Files likely touched

- `src/lib/book-add.ts`: the destination
- `src/db/writes.ts`: `writeDestination` and its undo
- `src/app/api/books/route.ts`, `src/app/api/books/bulk/route.ts`: accept it
- `src/components/AddBooks.tsx`, `src/components/PasteBooks.tsx`
- `test/add-book.test.ts`, `test/books-bulk.test.ts`, `test/e2e/add-books-owned.spec.ts`

## Verification

- Automated: `test/add-book.test.ts`, `test/books-bulk.test.ts`; one browser test in `test/e2e/add-books-owned.spec.ts`.
- Manual: in `npm run dev`, Add books → *Want on paper* → add a result → expected: the toast names it, Undo removes it.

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
