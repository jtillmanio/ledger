---
id: TASK-286
title: 5.55 Add several at once, and a whole series or author (2 of 3) — many books in one add
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-286 — 5.55 Add several at once, and a whole series or author (2 of 3) — many books in one add

## Goal

Any mix of library books and Hardcover results can be added to one place in one step, and undone in one step.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.55 Add several at once, and a whole series or author (M17; owner intake 2026-12-18). Feature F-15. D-250. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3** (`workflow.splitPolicy: split`). TASK-285 lists a series, TASK-287 is the screen.
- **Today** `POST /api/books` adds one `AddBookItem` (`use`, `hardcover` or `hand`; `addBook`), and `POST /api/books/bulk` adds many `BookItem`s from a paste (`addBooks`), which carry no Hardcover details. Both end in `writeDestination`, and one `AddedEntry` undoes either through `DELETE /api/books`.
- **Extend the bulk add to take Hardcover items**, matched as `addBook` matches one (D-61) and created with its details, all under the one `addLock`. Ask at plan time whether `addBook` becomes the one-item case of it (proposed, if the diff stays small).
- 5.53 (TASK-279) is not waited for: read what you own from `owned_copies` as it is, or from `own` copies if TASK-279 has landed. `writeDestination` writes a copy either way.
- **Limits:** 100 for this path; a paste keeps `MAX_LINES` (500). *Coming out* takes one date today: here each item carries its own (5.57 fills it), and the plan says what the undo checks, since `undoRelease` compares one date.
- Two items that turn out to be one book (the same Hardcover id, or title and author) are written once.
- Decisions: D-250, D-61, D-94, D-152, D-211. Rules: `.claude/rules/schema.md`. Hard rules 3 and 4.
- *From TASK-285 (5.55, PR #510):* a single add saves no series for a Hardcover result today (`HardcoverItem` in `src/db/writes.ts` carries none, and `newBookRow` writes `series: null`), so AC-2's *one series* needs the item to carry it. A listed book has `series` and `position`: in a series list, the series that was opened.
- *From TASK-283 (5.54, PR #520):* `writeDestination` takes a `want` destination (`{ kind: "want", format }`), and an add to *Own* answers `got` (`[{ bookId, unlisted }]`), the unnamed wanted copies it used up, which the Undo entry carries back to `undoCopies` (`src/db/writes.ts`). Adding many at once must carry both: the destination's `want` shape in the request, and `got` in the `AddedEntry` the Undo sends.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves adding the five with one Undo, and the 101-book refusal):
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
- [ ] AC-2: Given four new Hardcover books of one new series, added to Someday, four books and one series are created, with covers, pages and estimated words as a single add saves them.
- [ ] AC-3: Given a list to a quarter, the books join its end in the order sent; to a closed quarter it is a 409 that writes nothing (D-211).
- [ ] AC-4: Given one item whose library book was removed meanwhile, nothing is written and the answer names it.
- [ ] AC-5: Given the add undone after one created book was started, the undo is refused and changes nothing, as a paste's is.
- [ ] AC-6: Adding 100 books takes a fixed number of queries, not one per book (counted in the test).

## Out of scope

- The screen (TASK-287).
- Changing what a paste does.

## Files likely touched

- `src/db/writes.ts`: `addBooks`, its items and undo
- `src/app/api/books/bulk/route.ts`: the items it takes
- `src/lib/book-add.ts`: the shared shapes and the limit
- `test/books-bulk.test.ts`, `test/add-book.test.ts`

## Verification

- Automated: `test/books-bulk.test.ts`, `test/add-book.test.ts`.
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
