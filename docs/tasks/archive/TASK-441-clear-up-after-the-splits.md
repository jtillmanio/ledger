---
id: TASK-441
title: 6.83 What the split's tests found is cleared up
status: Done
depends_on: [TASK-380, TASK-385]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: a928c6c7
---

# TASK-441 — 6.83 What the split's tests found is cleared up

## Goal

A rule about books has one home, and no database function is kept only for its tests.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.83 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The two rules**, as the tests name them today: the match of a title and an author, in `booksNamed` and `bookMatches` (`test/write-rules.test.ts`); and the join for a book's latest read, in `latestRead` and `holdingsFor` (`test/query-fragments.test.ts`). `holdingsFor` is the Calibre sync's.
- **The first question for the plan:** one copy of each pair runs through Drizzle and the other through postgres.js. Can they share a piece of SQL text? If not, a test runs both over the same books, as the Check allows.
- **The five functions**, checked on `main` at `43e31874`, are called by tests alone: `planSuggestions`, `saveAlbumTracks`, `saveArtist`, `saveTitle`, `watchViewList`. The app calls a sibling of most of them inside its own transaction. The open music tasks may come to call `saveAlbumTracks`: read them before it goes.
- `removeIssueFromRun` stays (D-281 (1)); its comment should give that answer.
- The list is `KEPT` in `test/write-rules.test.ts`. By then 6.79 and 6.80 have split both files, so the names are looked up afresh.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: `test/query-fragments.test.ts` and `test/write-rules.test.ts` find each
of the two rules in one declaration, or a test runs both copies over the same
books and gets the same answers; the list of functions nothing calls holds only
names whose comment gives the task or the owner's answer that keeps them; and
no test's expected answer changes.
- [x] AC-2: Given a title differing only in case, two authors with one title, and a removed book, the check before an add and the add itself agree on every one.
- [x] AC-3: Given a book with an undated read, two reads on one day and a reread, the Library and the Calibre sync name the same latest read.
- [x] AC-4: Each test that called a function now gone calls what the app runs, with its expected values untouched; the PR lists old call and new call.
- [x] AC-5: The number of tests doesn't drop, bar a test that only proved a function now gone, each named in the PR.

## Out of scope

- Any change to what a rule answers.
- Functions outside `src/db`.

## Files likely touched

- the modules under `src/db` that hold these functions after 6.79 and 6.80
- `src/db/calibre-sync.ts`, `src/db/music-catalog.ts`, `src/db/watch-catalog.ts`, `src/db/watch-queries.ts`
- `test/write-rules.test.ts`, `test/query-fragments.test.ts` and the tests that call the five

## Verification

- Automated: `test/write-rules.test.ts`, `test/query-fragments.test.ts`, and the suites that call the five.
- Manual: none beyond reading the PR's list of moved calls.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The comment above `plan_sheet` in `etl/views.sql` still names `planSuggestions`, which is gone (`planRoom` does what it says). Editing that file would make this PR level 4 → docs/tasks/TASK-430-year-alone-everywhere.md § Context
- `latestRead`, `readBefore` and `readSortsAfter` (`book-read-writes.ts`), `latestReadId` (`calibre-sync.ts`) and `bookReads` keep their own sort for the latest read → not tracked: the roadmap's rule is the join, and the comment on `latestRead` names each of them

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `a928c6c7`._

**The first question: yes, they can share SQL text.** Neither rule's text holds a parameter, so each becomes a string constant in `src/db/query-parts.ts` (every module may import it; it imports no other medium). postgres.js holds it with `sql.unsafe(…)`, as the reads already do with `TOP_GENRES` and `PASS_JSON`; Drizzle with `sql.raw(…)`. The text is a constant in the code, never input.

**None of the five functions stays.** `saveAlbumTracks`: TASK-233 and TASK-235 name `loadAlbumTracks` instead, which calls `writeAlbumTracks` in its own transaction, and TASK-273 changes `writeArtist`'s and `writeAlbumTracks`' fields. No open task names any of the five.

### Steps

1. **Tests first, seen to fail.** `write-rules`: `KEPT` is `removeIssueFromRun` alone, its comment the owner's answer (D-281 (1)); the title-and-author match is written in `["SAME_BOOK"]`, by today's pattern and by a wider one, any comparison with `lower(a.name)` on either side. `query-fragments`: the latest-read text is written in `["LATEST_READ"]`, and no raw SQL join on `read_events` spells its own order (`[]`).
2. **`SAME_BOOK`** in `query-parts.ts`: `lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)`. Today's pattern finds two copies; there are five, the other three worded so that it misses them. All five hold it:
   - `bookMatches` and `booksNamed`, as they are.
   - `libraryMatches`: the condition moves from its two inner joins to a `WHERE`.
   - `librarySearch`: its list is named `q(title, author)`, not `o(t, au)`.
   - `nameTaken` (`src/db/book-name-writes.ts`): its two parameters become a one-row `q`.
3. **`LATEST_READ`** beside it: `e.book_id = b.id ORDER BY e.finished_on DESC NULLS LAST, e.id DESC LIMIT 1`, after whatever each reader filters by first. `latestRead` and both joins of `holdingsFor` (the latest read; the latest listen, the same order over `audio` reads) hold it. The roadmap's rule is the join: the reads of one book through Drizzle's builder (`latestRead` and `readBefore` in `book-read-writes.ts`, `latestReadId` in the sync) keep their own `orderBy`, and the test doesn't look for them.
4. **The five go**: `planSuggestions`, `saveAlbumTracks`, `saveArtist`, `saveTitle`, `watchViewList`, with the imports only they used and every comment that names them. One comment stays: `etl/views.sql`'s, since editing that file makes the PR level 4 (a follow-up). `removeIssueFromRun`'s comment gives D-281 (1).
5. **The tests that called them** call what the app runs. Expected values are untouched.

   | Old call | New call |
   |---|---|
   | `planSuggestions(…)` | `(await planSuggestionViews(…)).byReason`, the route's call |
   | `saveArtist(…)`, `saveAlbumTracks(…)`, `saveTitle(…)` | `db.transaction((tx) => writeArtist(tx, …))`, `writeAlbumTracks`, `writeTitle`, as the add and the album load do |
   | `watchViewList(id)` | the view from `watchViews()`, then `watchViewRows(view)`, as `/watch/list?view=` does; no such view is `null` |

   `plan-suggestions.test.ts` also uses `typeof q.planSuggestions` as a type; it takes the helper's. One assertion only compared `planSuggestions` with the call it wrapped (`plan-recommended.test.ts`, *By reason*). It compares with the route's `suggestions` instead. Five test titles name `planSuggestions` (`on-deck-rank`, `parked` twice, `plan-page`, `plan-recommended`): they say "the suggestions" instead, and the PR lists them.
6. **The two new tests** (AC-2, AC-3), then `/verify`.
7. **Breaks**, one at a time, each put back: `SAME_BOOK` without `lower` on the title, without the author; `LATEST_READ` with `NULLS FIRST`, without `id DESC`, ascending. Each fails its test.

### Files

- `src/db/query-parts.ts`, `book-add-queries.ts`, `book-add-writes.ts`, `book-name-writes.ts`, `calibre-sync.ts`: the shared text
- `src/db/plan-pick-queries.ts`, `music-catalog.ts`, `watch-catalog.ts`, `watch-queries.ts`: the five go
- Comments only: `src/db/comics-writes.ts`, `src/db/watch-view-writes.ts`, `src/db/book-read-writes.ts`, `src/lib/plan-open.ts`, `src/app/api/plan/suggestions/route.ts`
- `test/write-rules.test.ts`, `test/query-fragments.test.ts`: steps 1 and 6
- `test/db-split.test.ts`: `planSuggestions` comes off its list of what `plan-pick-queries.ts` declares
- Moved calls: `test/` `capacity`, `on-deck-rank`, `parked`, `plan-filters`, `plan-page`, `plan-recommended`, `plan-suggestions`, `releases`, `reread-on-deck`, `settings`, `shelves`, `musicbrainz`, `tmdb`, `watch-filters`, `watch-views`; a comment in `query-budget`

**Size.** Over 8 files, but the code is four modules' worth: the rest is one call renamed in each test that made it. Splitting would leave the list of uncalled functions half done, so it stays one task.

**Level 2:** `src/db` without `schema.ts`, `src/lib`, `src/app/api`, tests and docs. No schema, view, stored date or ranking changes: the SQL that runs asks the same thing, in the shapes step 2 names.

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | `write-rules` "the match of a title and an author to a book", "no function is exported that nothing in src/ calls…"; `query-fragments` "the latest read: …". All three fail before the change |
| AC-2 | `write-rules`, new: "the check before an add and the add name the same book: another letter case, two authors with one title, a removed book" runs `bookMatches`, then `addBooks`, on four lines: a live book in capitals, one title by each of two authors, and a book *Remove* took off Coming out (soft-deleted, its `releases` row kept). Literal answers: the check names `twice`, `one-au`, `one-ot` and null; the add answers those three as `matched` and restores the fourth (`created: ["taken-off"]`), so no second row. The other three places have tests that stay as they are: `hardcover-series` (`libraryMatches`), `book-name` (`nameTaken`), and `audiobooks` (`librarySearch`) |
| AC-3 | `query-fragments`, new: "the Library and the Calibre sync name the same latest read: an undated one, two on one day, a reread" runs `listBooks` and `syncCalibre` over books with status `read`. The expected read of each book is a literal. The Library names it by `started_on` (its `finished_on` is the status row's, so it proves nothing); the sync by its holding's `finishedOn` and `precision`, which differ between the two reads on one day |
| AC-4 | The 15 moved files pass; `git diff` shows only call lines and the helpers; the PR has the table above |
| AC-5 | `npx vitest list` before (5,404 tests) and after (5,406): two more, none gone but the five renamed |

AC-2 and AC-3 pin behaviour that already holds, so they pass on the old code too; step 7's breaks show they can fail.

**Test-audit findings:** none open on a function this changes (U4-search-removed, U4-catalog-year, U2-draft-deleted and U2-genre-order are in others; U6-cs-owned-wanted, U8-artist-update and U8-tracks-update are fixed; P9-name-undo-taken's break is in `undoBookName`, which only calls `nameTaken`).

**Follow-ups:** the comment above `plan_suggestions` in `etl/views.sql` names `planSuggestions` → `docs/tasks/TASK-430-year-alone-everywhere.md` § Context (it edits that function, at level 4).

## Review log

- Plan check R1 CHANGES (5 points) → R2 PASS.
- Breaks: 5 of 5 failed their test, each put back.
- Verify R1 PASS (7,330 vitest, 20 skipped; Python 446) → R2 PASS on `d0fe5a7a`, after a final newline was put back.
- Spec R1 APPROVE | Schema R1 APPROVE (2 minor: the comment on `latestRead` left out `latestReadId`, fixed; `etl/views.sql`'s comment, a follow-up) | Audit R1 PASS (7 breaks of its own, two of them on one side only) | ui-verifier: not applicable.
- Verify R3 PASS, after the comment fix (the same counts).
- Follow-ups check R1 APPROVE (minor: the note to TASK-430 named `plan_suggestions`; the comment is above `plan_sheet`, fixed).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
