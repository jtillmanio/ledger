---
id: TASK-287
title: 5.55 Add several at once, and a whole series or author (3 of 3) — check several, and the whole series or author
status: Review
depends_on: [TASK-285, TASK-286]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 2c7f324f
---

# TASK-287 — 5.55 Add several at once, and a whole series or author (3 of 3) — check several, and the whole series or author

## Goal

In Add books you tick the books you want, or open a whole series and tick it all, and add them in one tap.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.55 Add several at once, and a whole series or author (M17; owner intake 2026-12-18). Feature F-15. D-250. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3** (`workflow.splitPolicy: split`). Its merge ticks 5.55.
- **Today** `src/components/BookSearch.tsx` lists results with one *Add to …* button each, and `AddBooks.tsx` holds the destination and the toasts.
- **Draw it first** in the `add` frame (phone, tablet, desktop): a checked result, the bar, *Whole series: …* and *Everything by …*, and the opened list with *Novellas and extras*. `design/mockups-index.md` § `add` names it.
- **The choice** is kept while the sheet is open, across searches and lists, and the bar counts all of it, with a way to see and clear it. Changing the destination keeps it.
- **Select all** leaves out what the destination already has: an owned format for a copy, a place on that shelf, a status for Someday. It says what it left (*38 of 41 · 3 already owned*).
- Add books opens on several pages, so load the list as the plan picker is loaded, only when opened (`PlanPickerBody`'s `dynamic`, the JS budget).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-250, D-84, D-94, D-144. Rules: `.claude/rules/ui.md` (a search is a submit or a pause, never a render). Design: `design/mockups.html` § `add`. Hard rule 6.
- *From TASK-285 (5.55, PR #510):* the list is `POST /api/books/search/list` with `{ series: id }` or `{ author: id }`, the ids a search result carries (`seriesId`; `authorIds`, one per author, null for a narrator; either is null too in a search cached before this: offer no list for a null). It answers `{ status, retryIn?, name, books, extras, more, wordsPerPage }`; each book has `library: { id, title, status, owned } | null`. `more` is true when the list was cut (200 of a series, an author's 100 most read), so the screen should say so. `name: null` with `ok` means Hardcover has no such id.
- *From TASK-285 (5.55, PR #510), open question for the plan:* announced books are listed with their year (*Untitled Stormlight Archive #6*, 2031; Hardcover counts them as main books, D-224). Should *Select all* leave out a book not out yet? Proposed: yes for a copy (you can't own it), and say so in the count.
- *From TASK-286 (5.55, PR #523):* the add is `POST /api/books/bulk { picked, destination }`, 1 to 100 items (`MAX_PICKED` in `src/lib/book-add.ts`; 101 is a 400), each `{ use: bookId }` (a book whose `library` is set) or `{ hardcover: <the search or list book as it came> }` (its `series` and `position` are saved), with an optional `releaseDate`. Every *Add to* destination is taken, `want` and a new shelf included. It answers the undo's entry plus `books: [{ bookId, title, reused }]` in the order sent and, to *Own* or *Want*, `has: [{ bookId, has: 'own' | 'want' }]` for books left as they were (*1 already owned*); `undoAdd` sends it back as it is (`got`, `dates` included). A library book removed meanwhile is a 409 whose `error` names it, with `missing: [{ id, title }]`; a closed quarter the usual 409 `{ reason: 'closed' }`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with invented Hardcover answers: a series of five main books,
one novella, one boxed set and a second record of book 2 lists five books
in order and the novella apart, and neither the boxed set nor the second
record; asking again makes no request. With book 1 owned on paper and book
2 in the library unowned, adding all five to *Physical copy* creates three
books, writes four copies and answers book 1 as already owned; one Undo
removes the three books and the four copies and leaves books 1 and 2 as
they were. 101 books is a 400 that writes nothing. In the browser (0.11)
at 390 and 1280px: two results checked in one search and one in the next
add together; *Whole series* then *Select all* checks only what isn't
owned; each checkbox is named for its book and 44px on the phone; axe
passes.
- [x] AC-2: Given two checked results and a new search, both stay checked and the bar says how many; unchecking the last one takes the bar away.
- [x] AC-3: Given a series opened by keyboard, focus lands on its heading, *Select all* is announced with its count, and going back returns to the results with focus on the series' button.
- [x] AC-4: Given the add fails, the choice is kept and *Try again* sends it once.
- [x] AC-5: Given *Whole series* when Hardcover is busy, the list shows the rate-limited state and the search results stay.
- [x] AC-6: Search with a choice, and the opened list: the UX floor (`docs/04-design.md` § 10) is met: real checkboxes named *title by author*, 44px on the phone, the bar clear of the thumb bar and never over the last row, loading, empty and error states; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Checkboxes in *Paste a list*, whose review already adds many.
- A date per book for *Coming out* (TASK-292).
- Issue search for comics (3.10).

## Files likely touched

- `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`: the choice and the bar
- `src/components/` (new): the series or author list
- `src/app/globals.css`: styles, tokens only
- `design/mockups.html`, `design/mockups-index.md`: § `add`
- `test/add-book-sheet.test.tsx`, `test/e2e/book-search.spec.ts`

## Verification

- Automated: `test/add-book-sheet.test.tsx` (the choice across searches, *Select all*'s count, a failed add), `test/e2e/book-search.spec.ts` (one flow at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, search *Discworld* → *Whole series* → *Select all* → *Add to Physical copy* → expected: one toast with the count; Undo takes them all back.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Adding several books from an inbox note's *Resolve* leaves the note open: `POST /api/books/bulk { picked }` takes no `note`, as the single add does (approved at plan) → docs/05-roadmap.md § 5.55b (new)
- A result's own *Add to …* sends no `series` or `position`, though adding several does, so the same book is saved with its series or without → docs/05-roadmap.md § 5.55b (new)
- From 1024px any long sheet but Add books' runs past the bottom of a window under 1040px tall → docs/05-roadmap.md § 6.45 (new)
- *Coming out* gives every checked book one date; `WholeList` and `ChoiceBar` are where a date each would go (approved at plan) → docs/tasks/TASK-292-coming-out-add-with-date.md § Context

## Plan

_Approved by the owner in session, 2026-12-22 ("approve plan with recommendations"), before it was written: every recommendation below stands. Planned on Opus; the owner asked for Sonnet after planning._

**Findings that shape it**

- A search's `hardcover` list leaves out books you have, so the offers can't come from it: a series you mostly own would be offered never. The search route names them from every Hardcover book it found, before that filter. No extra request.
- A listed book's `library` says only `status` and `owned`. *Select all* must also know a shelf, a wanted copy, a plan row and a release, so `libraryMatches` answers those too, in its one query. Reads only: no column, no view.

**Steps**

1. **Mockup first.** `design/mockups.html` § `add`: new phone, tablet and desktop frames with two results checked, the bar, *Whole series: …* and *Everything by …*; and a phone frame of the opened list with *Select all*, its count and *Novellas and extras*. A note cites 5.55, D-250. `design/mockups-index.md` § `add` names them. Append; change no existing frame's copy.
2. **Data the screen reads.**
   - `BookSearchAnswer.offers: { series: { id, name }[]; authors: { id, name }[] }`, from all of `found`, null ids skipped, most often named first, ties in result order, at most 2 of each. Empty unless `status` is `ok`.
   - `LibraryMatch` gains `wanted: ("physical" | "audio")[]`, `shelves: string[]` (this user's live shelves), `planned: boolean` (any `reading_plan` row), `releasing: boolean` (a `releases` row). Still one query.
3. **`src/lib/book-choice.ts` (new, pure, no database import).**
   - `Chosen = { key, title, author, item }`, `item` being `{ use }` or `{ hardcover }` with only the fields the route saves. The key is `lib:<bookId>` for a book you have, from a search or a list, else `hc:<hardcoverId>`, so one book checked in two places is one choice.
   - `hasAlready(target, library)`: owned → that format owned; want → owned or wanted; shelf → on it; someday → any status but Unlisted and Parked (the add moves those); On deck, year, quarter → a status but To read, Unlisted and Parked, or already planned anywhere; Coming out → any status, or a release; new shelf → never.
   - `selectable(books, target, year)`: what *Select all* checks, how many it left as had, and how many as not out yet (a year after this one, for an owned format only).
4. **The choice** lives in `AddBooks`, so it lasts across searches, lists, modes and destinations. At `MAX_PICKED` (100) an unchecked box is `aria-disabled` and the bar says *100 books at most*; *Select all* checks the first that fit.
5. **`BookSearch`**: a real checkbox on each result, named *title by author*, in a 44px label (32px or more from 768px); the single *Add to …* stays. The offers sit above the results as buttons.
6. **`src/components/WholeList.tsx` (new)**, loaded with `dynamic` on the first open. It posts to `/api/books/search/list` once per opening. Results and search box are hidden, not unmounted. Heading takes focus; *‹ Results* returns focus to the offer. Main books, then *Novellas and extras*; each row its checkbox, position or year, and what you have (*Owned on paper*, *To read*). *Select all* is a button beside a `role="status"` count (*38 of 41 · 3 already owned · 1 not out yet*); with all of them checked it is *Unselect all*. States: loading skeleton, empty (no such id, or no books), rate-limited with a countdown and one retry, error with *Try again*, not set up; `more` says the list was cut. After an add or its undo it asks again quietly (cached, no Hardcover request), so what it says you have is right.
7. **`src/components/ChoiceBar.tsx` (new)**: a sticky `.actionbar` at the foot of the Search pane, only while something is checked: *Add 4 to Physical copy*, *4 checked* (`aria-expanded`: the list, each with a remove button), *Clear*. Sticky and in flow, so it never covers the last row; clear of the sheet's foot, the toast and any thumb bar. Unchecking the last one takes it away, and focus must not be lost to the body.
8. **The add**: `POST /api/books/bulk { picked, destination }`, guarded so one tap sends once. It reuses the single add's checks (a release date, a new shelf's name) and its follow-through (*Back to <shelf>*, a made shelf). Success clears the choice, marks the results, and pushes one toast with the count (*Added 4 to Physical copy*, *1 already owned*) whose Undo is `undoAdd`. Nothing written is a notice, not an undo. A failure keeps the choice and shows *Try again*; a 409 shows the route's own `error`.
9. **Styles** in `globals.css`, tokens only.

**Files**

- `design/mockups.html`, `design/mockups-index.md`: the frames (in "likely touched")
- `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`, `src/app/globals.css` (likely touched)
- `src/components/WholeList.tsx`, `src/components/ChoiceBar.tsx` (new)
- `src/lib/book-choice.ts` (new; **not in "likely touched"**): the rules, testable without a screen
- `src/app/api/books/search/route.ts` (**not in "likely touched"**): `offers`
- `src/db/queries.ts` (**not in "likely touched"**): `LibraryMatch`'s new fields
- Tests: `test/book-choice.test.ts` (new), `test/add-book-sheet.test.tsx`, `test/hardcover-search.test.ts`, `test/hardcover-series.test.ts`, `test/lazy-imports.test.ts`, `test/e2e/book-search.spec.ts`; an exact-match assertion elsewhere that the new answer fields break
- `docs/02-architecture.md` only if it lists either answer's fields

**Test strategy**

- AC-1, data half: proved by TASK-285 and TASK-286 (`test/hardcover-series.test.ts`, `test/books-picked.test.ts`); re-run, not rewritten. Browser half: `test/e2e/book-search.spec.ts`, one flow at w390-light and w1280-light: two checked in one search, one in the next, added together, undone; then *Whole series* → *Select all* checks only what isn't owned; names, 44px, axe.
- AC-2, AC-4, AC-5: `test/add-book-sheet.test.tsx`: the choice across searches and a changed destination; the last uncheck; a failed add kept, *Try again* sending exactly one request; a rate-limited list with the results still there.
- AC-3: the same file for the heading's focus, the announced count and focus back; the e2e flow opens the list by keyboard.
- *Select all*'s rules, per destination: `test/book-choice.test.ts`. The new library fields and `offers`: `test/hardcover-series.test.ts`, `test/hardcover-search.test.ts`.
- AC-6: a floor test in the e2e file for the choice and the opened list (axe, contrast in both themes, no `--danger`, last row clear of the bar), and ui-verifier's screenshots at each `ui.viewports` width.

**Risks and answers**

- Announced books (TASK-285's question): *Select all* leaves them out for a copy you own, and says so. They can still be checked by hand.
- A book already planned elsewhere is left out of *Select all* for a year, quarter or On deck: the add would give it a second plan row.
- *Coming out* gives every checked book the one date chosen; a date each is TASK-292.
- The bulk route takes no inbox note, so adding several from a note's *Resolve* leaves the note open (follow-up).
- The browser suite's budget (D-161): one flow and one floor test, no more. Claude never adds `e2e-growth`; it asks.
- **Size:** 10 files besides tests, no schema change. It is already the last of three parts, and the choice, the bar and the list prove nothing apart, so it stays whole.

## Review log

Verify R1 FAIL (lint 2, format.test.ts, paste-books.test.tsx counts) → R2 PASS | own read of the diff: an add dropped a book checked while it was in flight → fixed with tests, Verify R3 PASS | CI R1 PASS (cfea4d17) | Claude PR review: no issues | Spec R1 APPROVE (4 notes) | Schema R1 APPROVE | Audit R1 CHANGES (AC-6: the list's loading and not-set-up states untested) → tests, and focus kept on *Try again*; Verify R4 PASS | Audit R2 PASS | CI R2 PASS (f8a028bb) | UI R1 NOT RUN (a deny rule blocks reading the dev passcode in `.env`) → walked in the browser-test harness on the test database instead, 360 to 1280px, light and dark, by the implementing agent, its screenshots read by the main session: not an independent review | walk: 4 faults (extras heading unstyled in the sheet, a long shelf name cut, the sheet's bar clipped at 1280×800, covers not lined up with the top) → fixed with assertions, Verify R5 PASS | Spec R2 APPROVE (the fixes) | Follow-ups R1 APPROVE | Drift R1 merge as-is | CI R3 FAIL (add-books-loading.spec.ts:45, w1024-light and w1280-light: the new height cap missed the loading skeleton) → skeleton capped too; the 40 specs that open a sheet or dialog pass at both widths, Verify R6 PASS

Changed outside the plan's list: `test/mockup-copies.test.ts` and `test/paste-books.test.tsx`, which pin counts the new frames change; and `src/components/Skeleton.tsx`, so the loading sheet has the loaded one's height. The task is `model: sonnet`: planned on Opus, built and reviewed on Sonnet.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 6
- Review rounds: 2 (test-auditor; the others 1)
- First-pass AC FAILs: 1 (AC-6)
- Plan revisions after approval: 0
