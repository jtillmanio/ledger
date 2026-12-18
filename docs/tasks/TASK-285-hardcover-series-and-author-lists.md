---
id: TASK-285
title: 5.55 Add several at once, and a whole series or author (1 of 3) — Hardcover's series and author lists
status: In progress
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 21fd3716
---

# TASK-285 — 5.55 Add several at once, and a whole series or author (1 of 3) — Hardcover's series and author lists

## Goal

The app can list every book of a series or author on Hardcover, cleaned of boxed sets and duplicates.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.55 Add several at once, and a whole series or author (M17; owner intake 2026-12-18). Feature F-15. D-250. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-286 writes many books at once, TASK-287 is the screen and ticks 5.55.
- **Today** `src/lib/hardcover.ts` makes a title search (10 results), an ISBN lookup and `seriesOfBooks` (a book's series with `primary_books_count`). Each answer is cached 7 days in `hardcover_cache` under `search:`, `isbn:` or `book:`, a 429 as the `hold` row.
- **Add** two reads, a series by its Hardcover id and an author by theirs, under new key prefixes. A `HardcoverBook` gains the ids of its series and authors, so the search can offer them with no extra request.
- **Cleaning:** leave out `compilation`; two records at one whole-number position keep the one most read; a fractional position, or none, is *novellas and extras*. 4.7 (a part or an adaptation is never the book) is open: share its rule if it has landed, else put the title test where 4.7 can take it over.
- **Bounds:** one request, at most 100 books for an author, most read first before sorting by year. The plan's dry run lists *Discworld*, *The Stormlight Archive* and Terry Pratchett and shows what was dropped.
- Hardcover's public docs refuse automated reads (checked 2026-12-18), so confirm each new field against the live API in a dry run before writing the plan, as TASK-251 did. Committed fixtures are invented, never a recorded answer.
- Decisions: D-250, D-61, D-62, D-94, D-99, D-224. Rules: `.claude/rules/schema.md`. The token stays on the server: no answer carries it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the series list: order, the novella apart, the boxed set and second record left out, and no second request):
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
- [ ] AC-2: Given an invented author answer with a compilation, two records of one book and a book with no author, the list holds each real book once, by year, a missing year last.
- [ ] AC-3: Each listed book says whether your library has it (by `hardcover_id`, else title and any author, D-61), its status and the formats you own, in one query for the list.
- [ ] AC-4: Given no token, a 429 or a failed request, the route answers `unconfigured`, `rate_limited` with the seconds left, or `error`, as `POST /api/books/search` does, and writes no cache row but the hold.
- [ ] AC-5: The existing search and ISBN answers are unchanged but for the new ids (`test/hardcover-search.test.ts`); an old cached body without them still lists.

## Out of scope

- The screen (TASK-287).
- Following a series or author found this way (1.15 does that for ones you have).
- Filling in details of books you already have (4.2).

## Files likely touched

- `src/lib/hardcover.ts`: the two reads and the ids
- `src/app/api/books/search/route.ts`, or a route beside it: the list
- `src/db/queries.ts`: matching a long list to your library
- `test/hardcover-search.test.ts`, `test/hardcover-series.test.ts`
- `.claude/rules/ui.md`: the add flow's live paths

## Verification

- Automated: `test/hardcover-series.test.ts` and `test/hardcover-search.test.ts`, with invented answers and a counted mock client.
- Manual: the plan's dry run → expected: the three lists look right to the owner.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

Approved 2026-12-18 (owner, with the command: *approve plan with recommendations*).

**The dry run (2026-12-18, GraphQL calls by hand; nothing written).** Fields confirmed on the live API:
a search document's `featured_series.series.id` and `contributions[].author.id` with its role; `series(where: {id})`
with `book_series { position compilation book }`; `books(where: {contributions: {author_id}})`. `books` also has
`canonical_id` (a second record names the one it repeats), `is_partial_book` (null or a boolean) and `compilation`.

| List | Hardcover has | Asked for, filtered | Listed |
|---|---|---|---|
| *Discworld* (1018) | 285 entries | 52 | 41 main books, 7 extras |
| *The Stormlight Archive* (997) | 96 entries | 16 | 10 main books (5 announced), 6 extras |
| Terry Pratchett (227859) | 190 books | the 100 most read | 94 |

Dropped from the filtered answers: *The Illustrated Guards! Guards!*, *Einfach göttlich* and *Monstrous Regiment:
The Play* (second records at #8, #13 and #31), an entry with no author, and six *…: The Play* titles by Pratchett.
*Lords and Ladies* has the subtitle *Play* and is the novel, so the title test never reads the subtitle.

**Steps**
1. Invented fixture and the failing tests.
2. `src/lib/hardcover.ts`: `seriesId` and `authorIds` (one per author, null for a narrator or an old cached body) on
   `HardcoverBook`; `listHardcover(kind, id)`, one request, cached as `series:<id>` or `author:<id>`, through the same
   cache, hold and failure path as a search. The request leaves out compilations, parts and second records, so the caps
   (200 a series, 100 an author) count real books; `toList` drops them again by the same fields, then keeps the most read
   at one whole-number position, and one record of a title.
3. `src/lib/book-match.ts`: `partOrAdaptation(title)`, for 4.7 to take over.
4. `src/db/queries.ts`: `libraryMatches`, one query for the list.
5. `POST /api/books/search/list`, `{ series: id }` or `{ author: id }`.
6. `.claude/rules/ui.md` (the live path) and `docs/02-architecture.md` (F-15's routes).

**Files:** `src/lib/hardcover.ts`, `src/lib/book-match.ts` (not in *Files likely touched*: the title test's home, 4.7),
`src/db/queries.ts`, `src/app/api/books/search/list/route.ts` (new), `test/hardcover-series.test.ts`,
`test/hardcover-search.test.ts`, `test/fixtures/hardcover-lists.json` (new), `.claude/rules/ui.md`,
`docs/02-architecture.md`. `src/app/api/books/search/route.ts` needs no change.

**Test strategy**
- AC-1: `test/hardcover-series.test.ts` "a whole series": five in order, the novella apart, no boxed set, part or second record, one request for two asks.
- AC-2: the same file, "everything by an author": by year, a missing year last, each book once.
- AC-3: the same file, "what your library has": by id, by title and second author, status, formats, one query counted.
- AC-4: the same file, "when Hardcover can't answer": no token, a 429, a throw, a 500, GraphQL errors; the cache rows after each.
- AC-5: `test/hardcover-search.test.ts`: the ids on a search and an ISBN; a cached body without them still lists.

**Choices made** (recommended, approved with the plan): an announced book (*Untitled Stormlight Archive #6*) is listed,
as Hardcover counts it (D-224); a graphic novel is listed; `more` says the list was cut at its cap.

**Risks:** Hardcover's API is in flux (D-94): a renamed field answers `error`, and the search is untouched by it.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
