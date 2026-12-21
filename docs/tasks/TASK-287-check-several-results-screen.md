---
id: TASK-287
title: 5.55 Add several at once, and a whole series or author (3 of 3) — check several, and the whole series or author
status: Ready
depends_on: [TASK-285, TASK-286]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [ ] AC-2: Given two checked results and a new search, both stay checked and the bar says how many; unchecking the last one takes the bar away.
- [ ] AC-3: Given a series opened by keyboard, focus lands on its heading, *Select all* is announced with its count, and going back returns to the results with focus on the series' button.
- [ ] AC-4: Given the add fails, the choice is kept and *Try again* sends it once.
- [ ] AC-5: Given *Whole series* when Hardcover is busy, the list shows the rate-limited state and the search results stay.
- [ ] AC-6: Search with a choice, and the opened list: the UX floor (`docs/04-design.md` § 10) is met: real checkboxes named *title by author*, 44px on the phone, the bar clear of the thumb bar and never over the last row, loading, empty and error states; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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
