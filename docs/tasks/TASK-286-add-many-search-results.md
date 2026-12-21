---
id: TASK-286
title: 5.55 Add several at once, and a whole series or author (2 of 3) — many books in one add
status: In progress
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 9cb33ff5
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

- Automated: `test/books-picked.test.ts` (plan revision 2: every test of this task is there).
- Manual: none beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

Approved 2026-12-21 (owner: "approve plan with recommendations"). Plan-gate answers, as recommended:
`addBook` does **not** become the one-item case: it keeps its note, `has`, `status` and one *Coming out*
date; the D-61 Hardcover match and the new row become batched helpers both call. A search add is its own
request shape (`picked`), so a paste is unchanged and the limit is per path.

**Steps**
1. `src/lib/book-add.ts`: `MAX_PICKED = 100`; `parseHardcover` moves here from `POST /api/books`
   (`parseItem`), now also reading an optional `series` (text) and `position` (0…MAX_POSITION; null
   without a series), which both paths save (TASK-285's note: a single add saved none); `undoAdd`
   sends the entry's `dates` back.
2. `src/db/writes.ts`: `HardcoverItem` gains `series`, `position`. `PickedItem = ({ use } | { hardcover })
   & { releaseDate?: string | null }`. New `addPicked(userId, items, destination)`, one transaction under
   `addLock`: refuse the destination; every `use` live, else `{ reason: "gone", missing: [{ id, title }] }`;
   match every Hardcover item in one pass (`matchHardcover`: live books by `hardcover_id`, then
   `sameBooks` over every item × author, then `removedBooks`), the first author's match winning as
   `addBook`'s does; two items that are one book (same id, same Hardcover id, or title and first author)
   are written once; create the rest with one `createBooks` (one `reading_settings` read for every
   estimate, `newBookRows`); `writeDestination` in the order sent. `addBook` calls `matchHardcover` and
   `newBookRows` for its one item. The answer is an `AddedEntry` plus `books: [{ bookId, title, reused }]`
   in the order sent and, to *Own*/*Want*, `has: [{ bookId, has }]` for books left as they were.
3. *Coming out* per item: `writeDestination`'s release branch takes a date per book (the item's
   `releaseDate`, else the destination's date); the entry carries `dates: [{ bookId, date }]` only for a
   book whose date differs from `destination.date`, and `undoRelease` checks each row against its own date
   (an entry without `dates` checks as today). `DELETE /api/books` parses `dates`.
4. `src/app/api/books/bulk/route.ts`: `POST { picked, destination }`, 1 to 100 items (101 is a 400 that
   writes nothing), every *Add to* destination (owned, want, release, new_shelf); 409s as the paste's, the
   gone answer naming the titles. `items` (a paste) unchanged, 500 lines.
5. Tests, then the docstrings and the route comment.

**Files**: `src/lib/book-add.ts`, `src/db/writes.ts`, `src/app/api/books/bulk/route.ts`,
`src/app/api/books/route.ts` (parse moves out; `dates` on DELETE; not in *Files likely touched*),
`test/books-bulk.test.ts`, `test/add-book.test.ts`, `test/books-picked-queries.test.ts` (new: AC-6's
counter mocks `postgres`, kept out of the other files).

**Test strategy**
- AC-1 → `test/books-bulk.test.ts` › *many results in one add (5.55)* › "five of a series to Physical copy:
  three created, four copies, book 1 already owned; one Undo" and "101 picked is a 400 that writes nothing".
  The listing half of the Check is TASK-285's (`test/hardcover-series.test.ts`); the browser half TASK-287's.
- AC-2 → same file › "four new books of a new series to Someday: four books, one series, covers, pages, estimates".
- AC-3 → "to a quarter they join its end in the order sent; to a closed quarter a 409 that writes nothing".
- AC-4 → "a library book removed meanwhile: nothing written, the answer names it".
- AC-5 → "Undo after a created book was started is refused and changes nothing".
- AC-6 → `test/books-picked-queries.test.ts` › "100 books take as many queries as 2" (Physical copy, Want,
  Someday, a shelf), counted by `postgres`' `debug` hook.
- Duplicates, per-item *Coming out* dates and their undo, and a single add's series → `test/add-book.test.ts`.

**Risks**: a quarter places each book through `placeInPlan` (one query each, shared with a paste), and an
owned add that uses up wanted copies calls `makeOwned` per copy: AC-6 is counted on the batched
destinations; both are follow-ups. The single add now saves a Hardcover series (wanted by TASK-285's note).

**Size**: 7 files, no schema, no UI: whole.

**Revisions after approval** (both small, same scope):
1. `parseHardcover` and `parsePicked` live in a new server-only `src/lib/book-items.ts`, not `book-add.ts`:
   they need `COVERS` from `@/lib/hardcover`, which imports the database, and `book-add.ts` is loaded in the browser.
2. Every test of this task is in one new file, `test/books-picked.test.ts` (AC-1 to AC-6, duplicates, *Coming out*
   days, a single add's series), not split over `books-bulk.test.ts`, `add-book.test.ts` and a queries file: its
   quarter tests fix the clock and AC-6 counts queries by mocking `postgres`, and neither belongs in the paste's files.
   Files are then: `src/lib/book-add.ts`, `src/lib/book-items.ts` (new), `src/db/writes.ts`,
   `src/app/api/books/bulk/route.ts`, `src/app/api/books/route.ts`, `test/books-picked.test.ts` (new).

**Follow-ups (planned)**: batch a quarter's placements (`placeInPlan` per book) → `docs/05-roadmap.md`
§ 5.55 note or not tracked, decided at close-out.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
