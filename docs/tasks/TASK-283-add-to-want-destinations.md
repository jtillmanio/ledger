---
id: TASK-283
title: 5.54 Collection: the copies you want and the ones you own (2 of 3) — Add books adds to *Want*
status: Review
depends_on: [TASK-278, TASK-282]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: eab85b9c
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the Hardcover add to *Want on paper* and its Undo):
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
- [x] AC-2: Given a pasted list of three lines to *Want the audiobook*, one wanted already, one owned as an audiobook and one new, the review counts one to add, and the add creates one book and one wanted copy.
- [x] AC-3: Given a book with a status, adding it to *Want on paper* from Search changes no status.
- [x] AC-4: The choice of destination survives switching between Search, *Paste a list* and *By hand*.
- [x] AC-5: *Add to*: the UX floor (`docs/04-design.md` § 10) is met: the new choices are real buttons with `aria-pressed`, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- A paste to *Want* lands on the Library until the Collection page exists; TASK-284 sends it to `/books/collection` → docs/tasks/TASK-284-collection-page.md § Context
- Adding many books at once must carry the `want` destination and the Undo entry's `got` → docs/tasks/TASK-286-add-many-search-results.md § Context
- The *Add to* chips are 44px on the phone from this task, so 6.34 no longer has to ask about them → docs/05-roadmap.md § 6.34
- The owner's answers 1 to 4, and the want add's rules, are D-261 → docs/review/decisions.md § D-261 (approved at plan)
- The development database lacks migration 0057 (`book_copies`), so the ui-verifier could not run the live paste dry run (`POST /api/books/bulk` answered 500); the client review was checked with mocked data. Migrating it asks the owner first → not tracked: an owner action on the development database, not a code change; the PR says so
- The *already wanted* toast wording (`WANT_HAVE`) has no component test; the add's `has` answer is covered in `test/add-book.test.ts` → not tracked: the wording is one constant and the route test proves the answer

## Plan

_Approved by the owner 2026-12-20, with every recommended answer below, the follow-up placements above, and Sonnet to build it (the plan was written in an Opus session)._

**Where:** worktree `.claude/worktrees/task-283`, branch `task/5.54-add-to-want-destinations`, set up already (`npm ci`, `.env`, `ledger_test_9`, port 3207).

### The owner's answers

1. The undo of an add to Someday, a plan period or a shelf refuses once the book it created has any copy, owned or wanted.
2. *Remove* on Coming out refuses while you own or want a copy of the book, and says why.
3. Any wanted copy of the format, named or not, counts as already wanted: the add writes nothing.
4. Every *Add to* chip is 44px tall below 768px. This replaces the 32px kept at TASK-123; AC-5 stands as written.
5. After a paste to *Want*, the full page goes to `/books/list` until TASK-284.

### Steps

1. **The destination** (`src/lib/book-add.ts`). `{ kind: "want", format }` joins `Target`, `destinationOf`, `targetName`, `parseDestination` and `destinationShapes` (a `want` option, as `owned` has). Names: *Want on paper*, *Want the audiobook*. Toast words for an add that wrote nothing: *already wanted on paper*, *already want the audiobook*; `OWNED_HAVE` when you own it. `POST` and `DELETE /api/books` and `POST /api/books/bulk` accept it; their doc comments say so.
2. **The want write** (`writeDestination` in `src/db/writes.ts`). Lock the books in id order (`for no key update`, as `undoOwned` does), skip each with an owned copy of the format under any name or any wanted one, and insert one unnamed `want` copy for the rest. No status, not even for a created book: `statused` is empty. `addBook`'s answer says which it found when it wrote nothing (`has: "own" | "want"`, own first), for the toast.
3. **An owned add uses up an unnamed wanted copy** (same function). Under the same locks, after the created books' Unlisted statuses, call `makeOwned` on the book's unnamed wanted copy; the book is in `added`. The entry gains `got?: { bookId, unlisted }[]`, which goes through both routes' answers, `undoAdd`, `PasteBooks`' entry and the `DELETE` parser (validated as `unparked` is). A named wanted copy stays wanted.
4. **The undo.** One function for both copy destinations, from `undoOwned`: the written state is `own` or `want`; for `want`, `statused` must be empty and a created book must have no status row. A `got` book's copy goes back through `wantAgain({ name: null, unlisted })` instead of being deleted, and a false there throws `refused`. `got` books must be in `added`, once each, and `unlisted` is never true for a created one. The Unlisted check also requires `started_on` and `position_percent` to be NULL.
5. **Answer 1** (`undoInside`): a copy on a created book refuses; lock the created books `for update` in id order, since a copy's write takes the book's lock and not the add lock.
6. **Answer 2** (`removeWanted` only, not `undoRemoveWanted`, so a book removed earlier with a copy can still come back): refused inside the book's lock. `/api/releases` answers 409 with its own words (*You own or want a copy of that book.*), apart from *That book is on your list now.*; `GotIt.tsx` already shows the server's words.
7. **The paste review.** `bookMatches` answers `wanted` formats beside `owned` (the same one statement), and `buildBookReview` takes the want format. Lines: *Already own the audiobook.* / *Already owned on paper.* first, then *Already want the audiobook.* / *Already wanted on paper.*, both skipped and not counted; a book you have reads *In your library: adds its paper copy to Want.* (or *its audiobook*); a new one *New: creates the book, with no status.* The button is *Add 1 book to Want the audiobook*.
8. **The screen** (`AddBooks.tsx`, `globals.css`). Two sibling groups, *Add to* and *Or a copy* (`aria-labelledby` each), one choice across both; the *Shelf…* picker and the new shelf's name stay under the first row, above the second; check the mockup's shelf frame. Chips `min-height:44px` below 768px, 32px from there, *Your shelves* included. No colour but today's tokens (hard rule 6). `pasted` sends a `want` paste to `/books/list`.
9. **The rule** (`.claude/rules/schema.md`): replace *gets nothing yet (TASK-283 …)*, and say what `want` adds, `undoInside` and `removeWanted` do.

### Files

Source: `src/lib/book-add.ts`, `src/lib/book-review.ts`*, `src/db/writes.ts`, `src/db/queries.ts`*, `src/app/api/books/route.ts`, `src/app/api/books/bulk/route.ts`, `src/app/api/releases/route.ts`*, `src/components/AddBooks.tsx`, `src/components/PasteBooks.tsx`, `src/app/globals.css`*, `.claude/rules/schema.md`*; `src/app/books/add/loading.tsx`* only if the skeleton jumps. (* not under "Files likely touched".) The frames are drawn already (TASK-278): no redraw.

**Size:** over 8 files, no schema change; kept whole (owner), being part 2 of 3.

### Test strategy

- AC-1: `test/add-book.test.ts`, *a Hardcover result to Want on paper creates one book with no status and one wanted copy; Undo removes both*; and once in the browser, `test/e2e/add-books-owned.spec.ts`.
- AC-2: `test/books-bulk.test.ts` (check, then the add: one book, one wanted copy) and `test/book-review.test.ts` (the count and the three lines).
- AC-3: `test/add-book.test.ts`, for both formats, the plan row unchanged too.
- AC-4: `test/paste-books.test.tsx`, beside the 5.17 one.
- AC-5: the floor test in `test/e2e/add-books-owned.spec.ts`, widened to both groups and 44px below 768px. Only one new browser test (D-161).
- Step 3 and 4: `test/book-copies.test.ts`: an owned add (one book and a paste) uses the wanted copy up, its Undo makes it wanted again and takes Unlisted away, and refuses once the status, its start or its place has changed; a want Undo refuses once the book has a status or another copy.
- Answers 1 and 2: `test/book-copies.test.ts` (each of Someday, a quarter, a shelf) and `test/releases.test.ts`.
- Likely to need their chip lookups updated: `add-books-owned.spec.ts`, `paste-books.spec.ts`, `paste-books.test.tsx` (`addto-label`), `add-book-sheet.test.tsx` (`.addto > .chip`). TASK-123's CI also failed on `add-books-loading.spec.ts` (the skeleton) and `e2e-shards.test.ts` (the shard balance): run both.

### Risks

- Lock order: the add lock, then books in id order, then their rows, as `undoOwned` has it.
- A restored book (*Remove*d, then added again) keeps its release, so the want Undo can't refuse on a release.

## Review log

Verify R1 PASS | CI R1 FAIL (shard 2/10: `new-shelf.spec.ts:252` at w390, `paste-books.spec.ts:169` and `:220` at w1280; axe `target-size`, the extra *Or a copy* row left a sticky bar over a control in the test's scroll position) → fixed in 8f26d8d1 | Audit R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | UI R1 PASS (live paste check not run: development database lacks migration 0057)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (+ 1 CI fix round)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (step 8: the shelves picker, the new shelf's name field and the release date come after both rows of chips, as mockup `add` draws them (D-1), not between them; `Skeleton.tsx` draws the two rows)
