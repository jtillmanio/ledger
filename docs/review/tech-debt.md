# Technical debt, 2026-12-25

68 findings from `src/`, `etl/`, `scripts/` and `test/`. The next two sections say what
to do about them, and in what order. The rest is the evidence, one area at a time.

## What to do, in order

Ranked over every area by benefit against effort, with work that an open task is about to
build on first. Each row is one roadmap entry.

**All 16 rows are built, merged and accepted** (owner, 2026-12-26; PRs #580, #581, #588,
#593 and #619 to #622), except TD-35, now under *Small*, and the parts of TD-07, TD-12
and TD-26 named below. The findings keep their text as it was found.

| # | Roadmap | Findings | What changes | Size | Do it before |
|---|---|---|---|---|---|
| 1 | 6.48 | TD-01, TD-02, TD-06 | Each books query rule is written once | S | |
| 2 | 6.51 | TD-49, TD-58 | Every guard on live data refuses the same values | M | the comics cutover (1.28) |
| 3 | 6.53 | TD-63 | Three tests wait for the answer, not for a fixed time | M | |
| 4 | 6.52 | TD-55 | Release and backup messages give advice that works | M | |
| 5 | 6.54 | TD-32 | Five pages stop running their main query twice | M | |
| 6 | 6.49 | TD-04, TD-05, TD-08 | Each book-write rule is written once | S | |
| 7 | 6.16 | TD-29 | Every route reads a body and refuses a bad one the same way | M | the music routes (TASK-235, 247, 268, 269, 274, 276) |
| 8 | 6.55 | TD-37 | The search countdown is written once | M | music search (TASK-231, 275) |
| 9 | 6.56 | TD-21, TD-30 | What a quarter is, is decided in one place | M | |
| 10 | 6.57 | TD-20 | The outside clients share their plumbing | M | Spotify (TASK-245, 274, 277) |
| 11 | 6.58 | TD-38, TD-39 | A plan move is sent by one function, and so is an add's undo | M | |
| 12 | 6.59 | TD-40, TD-41 | Parked rows and the rebalance sheets stop repeating themselves | M | TASK-234 |
| 13 | 6.60 | TD-36, TD-61 | The stylesheet loses what nothing uses | M | |
| 14 | 6.50 | TD-03, TD-07, TD-12, TD-19 | No database code is kept only for its tests | M | |
| 15 | 6.61 | TD-26, TD-46, TD-50, TD-60, TD-62 | Unused code goes from the app and the scripts | M | |
| 16 | 6.62 | TD-64 | "Nothing is red" is one check | M | |

**Settled since** (owner, 2026-12-26, D-281):

- **New entries:** TD-22 is roadmap 6.69, TD-42 is 6.70, TD-66 is 6.71, TD-48 is 6.72
  (after the books' month of running both) and TD-51 is 1.28b (after the comics').
- **Kept on purpose:** `removeIssueFromRun` (TD-07) and `runs.spine` (TD-12).
- **From the architecture review** (D-282): TD-11 and TD-14 are roadmap 6.75, TD-10's
  ordering is 6.76, and the rest of TD-29 is 6.77.
- **Left to TASK-325:** `seriesByBook`, `seriesOfBooks` and one comment (TD-26).

**No card.** Real, but not worth a task of their own. Fix them when the file is open for
something else:

- **With a task that changes the same code:** TD-17 (after TASK-264 and 265), TD-47
  (after TASK-313), TD-53 (with TASK-320), TD-34 (with TASK-332), TD-33 (after
  6.71).
- **When a second reason comes up:** TD-10 (the part 6.76 leaves), TD-16, TD-52, TD-56, TD-57.
- **Small:** TD-09, TD-13, TD-23, TD-24, TD-25, TD-27, TD-28, TD-31, TD-35, TD-43,
  TD-44, TD-45, TD-54, TD-59, TD-65, TD-67, TD-68.
- **After a Release that includes the tasks they name:** TD-15, TD-18.
- **Two comments** (from TASK-361, 6.71, PR #641): `src/components/TopEmpty.tsx:3` and
  `src/components/PlanSheet.tsx:66` explain their shape by the copy-pass check that 6.71
  removed.

## Areas

| Area | Lines | Status | Commit checked |
|---|---|---|---|
| `src/db` | 17,779 | **done**, 2026-12-25 | `6225ef53cbf909573ceacd75d0933019b0552ec4` |
| `src/lib`, `src/proxy.ts` | about 8,200 | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |
| `src/app` | about 14,900 | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |
| `src/components` | about 27,100 | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |
| `etl` | about 20,100, tests included | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |
| `scripts` | about 7,100 | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |
| `test` | about 109,700 | **done**, 2026-12-25 | `4841daaecfd574bdf102107fb62198cea910123f` |

**Not here:** bugs (`docs/review/code-audit.md`), and structural changes such as
splitting `writes.ts` or `queries.ts`, which are for the architecture review.
Dropping `user_id` is roadmap 6.18.

## How to read an entry

- Every `path:line` is a line at the commit in the table. PR #569 merged after
  it and moved lines in `queries.ts` and `writes.ts`, so search by function name.
- **Effort:** S is under an hour, M is a sitting.
- **Risk** is the chance that the cleanup breaks something. **Benefit** is what
  later work gains from it.
- **Overlap** lists open tasks that name the same *file* (status not Done, on
  2026-12-25). It doesn't mean they change the same function, unless it says so.
  The one open PR then, #557 (task 0.20b), changes nothing in `src/db`.
- One reader read each area. Its findings were then checked against the code and
  their callers. What was not checked is said in the entry.

IDs are permanent. Each area's own table is in rank order, best benefit for the effort
first; *What to do, in order* ranks across them. The batches under `src/db` came first
and are kept because roadmap 6.48 to 6.50 cite them.

## `src/db`: ranking

| ID | Finding | Effort | Risk | Benefit | Batch |
|---|---|---|---|---|---|
| TD-01 | The "latest read" join is pasted 8 times | S | low | high | A |
| TD-02 | A book's word count is written out beside its own helper | S | low | medium-high | A |
| TD-03 | `moveToTop` is used only by tests | S | low | medium | B |
| TD-04 | `sameBooks` and `removedBooks` are one query written twice | S | low | medium | C |
| TD-05 | "A book left at this level" is written twice, and the copies must agree | S | low | medium | C |
| TD-06 | "Formats you own" is written out beside its own helper | S | low | medium | A |
| TD-07 | `addIssueToRun` and `removeIssueFromRun` are used only by tests | S | low-medium | medium | B |
| TD-08 | `saveBookStatusIn` takes plan rows out in three near-equal blocks | S | low-medium | medium | C |
| TD-09 | The TMDB batch loop is copied between providers and seasons | S | low-medium | medium | F |
| TD-10 | Title shelves repeat the book shelves' code | M | medium | medium-high | D |
| TD-11 | The database's integer limit is checked in 23 places | M | low | medium | E |
| TD-12 | Queries return six fields that nothing reads | S | low | low-medium | B |
| TD-13 | The "real calendar day" check has two extra copies | S | low | low-medium | E |
| TD-14 | The "find a free id" loop exists 5 times | S | low | low-medium | D |
| TD-15 | Undo code still accepts tokens from before shipped features | M | low-medium | medium | G |
| TD-16 | The add undos each check "is this new book still bare" their own way | M | medium | medium | H |
| TD-17 | `syncCalibre` does four jobs in one 240-line function | M | medium | medium | I |
| TD-18 | `restoreToPlan` takes seven positional arguments | S | low | low | G |
| TD-19 | 15 values are exported but used only in their own file | S | low | low | B |

## `src/db`: batches

Each batch could be one task. This is the suggested order.

| Batch | Findings | Main files | Size | Before starting |
|---|---|---|---|---|
| A. Query fragments | TD-01, TD-02, TD-06 | `queries.ts` | S | nothing |
| B. Unused code | TD-03, TD-07, TD-12, TD-19 | `writes.ts`, `queries.ts`, tests | M | the owner answers question 1 |
| C. One rule, one place, in book writes | TD-04, TD-05, TD-08 | `writes.ts` | S | nothing |
| D. Shelves and ids | TD-10, TD-14 | `title-shelf-writes.ts`, `writes.ts` | M | nothing |
| E. Shared input checks | TD-11, TD-13 | 23 files in `src/` | M | the `src/lib` and `src/app` sessions, which may add to it |
| F. TMDB batches | TD-09 | `watch-providers.ts`, `watch-seasons.ts` | S | nothing |
| G. Old undo tokens | TD-15, TD-18 | `writes.ts`, four routes | M | a Release that includes every task named in those comments |
| H. Add undos | TD-16 | `writes.ts` | M | nothing; do it on its own |
| I. The Calibre sync | TD-17 | `calibre-sync.ts` | M | TASK-264 and TASK-265, which change the same functions |

A, C and F are the safest to start with. A and B both change `queries.ts`, and B,
C, D, G and H all change `writes.ts`, so do those one after another.

## `src/db`: findings

### TD-01: The "latest read" join is pasted 8 times
- **Where:** `src/db/queries.ts:725`, `:959`, `:1006`, `:1062`, `:1371`, `:1650`,
  `:1748`, `:1793`
- **What:** the same `LEFT JOIN LATERAL` picks a Read book's latest read. Five
  copies select the start and the finish, three only the start. The rest is the
  same. Changing which read counts as the latest means eight edits.
- **Fix:** one fragment function beside `bookWords()` that always selects all four
  columns.
- **Files:** `src/db/queries.ts`. No new behaviour, so the existing query tests
  cover it; which test reaches which copy was not traced.
- **Overlap:** TASK-234, 244, 263, 265, 310, 312, 316, 320, 321 and 322 name
  `queries.ts`.
- Effort S, risk low, benefit high. Batch A.

### TD-02: A book's word count is written out beside its own helper
- **Where:** the helper is `bookWords()`, `src/db/queries.ts:3496`. Copies at
  `:2513`, `:2615`, `:2862`, `:2926`. The matching "is it an estimate" test has no
  helper: `:2617`, `:2864`, `:3632`, `:4092`.
- **What:** the rule (your count, else pages times words per page from 50 pages up,
  D-94 and D-115) can change in one place and not in the others. The estimate tests already
  differ: `:4092` always answers true or false, the other three can answer NULL.
- **Fix:** call `bookWords()` in the four queries and add `wordsEstimated()` beside
  it. Check what reads the NULL before making it false.
- **Files:** `src/db/queries.ts`, and the tests for parked books, Now and the
  planner. `etl/views.sql:608`, `:651`, `:1168` and `:1378` were reported to hold
  the same rule; the `etl` session checks them.
- **Overlap:** as TD-01.
- Effort S, risk low, benefit medium-high. Batch A.

### TD-03: `moveToTop` is used only by tests
- **Where:** `src/db/writes.ts:2062`
- **What:** no caller in `src/` or `scripts/`. The app moves to the top with
  `moveInQuarter(…, 1)`, and the archived TASK-017 says `moveToTop` "stays unused
  by the app". Eleven calls in seven test files use it, so those tests prove a path
  that you never take.
- **Fix:** delete it and call `moveInQuarter(…, 1)` in the tests. The return value
  differs (a boolean against a position or null). D-69 lists it among the plan
  helpers, so add a note to that row.
- **Files:** `src/db/writes.ts`, `docs/review/decisions.md`,
  `test/on-deck-next.test.ts`, `test/on-deck-rank.test.ts`,
  `test/plan-added-at.test.ts`, `test/plan-period.test.ts`, `test/plan-rail.test.ts`,
  `test/plan-reread.test.ts`, `test/reread-on-deck.test.ts`
- **Overlap:** TASK-265, 267, 273, 310, 312, 316, 320 and 325 name `writes.ts`.
- Effort S, risk low, benefit medium. Batch B.

### TD-04: `sameBooks` and `removedBooks` are one query written twice
- **Where:** `src/db/writes.ts:3676-3691`, `:3700-3715`
- **What:** both match a title and an author to a book, and differ only in the
  condition: a live book, or one that *Remove* took off *Coming out*. The comment
  on the second says it compares "as `sameBooks` compares them", and nothing but the
  comment holds them together (D-61). Each also builds its own text array, as
  `writes.ts:2032`, `writes.ts:4836` and `title-shelf-writes.ts:108` do.
- **Fix:** one private function that takes the extra condition, and one
  `textArray()` helper for the five arrays.
- **Files:** `src/db/writes.ts`, `src/db/title-shelf-writes.ts`,
  `test/add-book.test.ts`
- **Overlap:** as TD-03 for `writes.ts`; none for the other.
- Effort S, risk low, benefit medium. Batch C.

### TD-05: "A book left at this level" is written twice, and the copies must agree
- **Where:** `src/db/writes.ts:5611-5617` (`followFinish`), `:5653-5659`
  (`deckNext`)
- **What:** the join and the conditions are the same. `deckNext` runs first and, in
  its own comment, "judges what `followFinish` will leave", so changing one alone
  places the wrong book or none.
- **Fix:** one shared condition for both. Keep the two lists of levels: they differ
  on purpose.
- **Files:** `src/db/writes.ts`, `test/follow-next.test.ts`,
  `test/on-deck-next.test.ts`
- **Overlap:** as TD-03. PR #569, merged after the commit checked, changed
  `deckNext`: read it again first.
- Effort S, risk low, benefit medium. Batch C.

### TD-06: "Formats you own" is written out beside its own helper
- **Where:** `src/db/queries.ts:1317`, `:2311`. The helper `ownedAs()` is at `:3444`.
- **What:** two queries spell out the owned-copy test that `ownedAs()` already
  holds (D-132, D-249). `:701` builds the same list from a join that the query also
  filters on, so leave that one.
- **Fix:** an `ownedFormats()` fragment built on `ownedAs()`.
- **Files:** `src/db/queries.ts`, `test/book-detail-query.test.ts`, the search tests
- **Overlap:** as TD-01. TASK-321 and TASK-322 are about copies you want, so they
  may add a third.
- Effort S, risk low, benefit medium. Batch A.

### TD-07: `addIssueToRun` and `removeIssueFromRun` are used only by tests
- **Where:** `src/db/writes.ts:1542`, `:1525`
- **What:** the app adds issues through `insertIssuesIntoRun` (`:1641`), which locks
  the run. `addIssueToRun` is an older second way in without that lock, as TASK-005
  noted. The two have four and three calls, all in `test/soft-delete.test.ts` and
  `test/placement-progress.test.ts`. No open task or roadmap item names either.
- **Fix:** delete `addIssueToRun`. `test/bulk-insert.test.ts:189` already proves that
  a removed issue comes back with its read mark through the real path (S-07); check
  the other cases before deleting theirs. `removeIssueFromRun` waits for question 1.
- **Files:** `src/db/writes.ts`, the two tests above
- **Overlap:** as TD-03.
- Effort S, risk low to medium (these tests hold R3-06 and S-07), benefit medium.
  Batch B.

### TD-08: `saveBookStatusIn` takes plan rows out in three near-equal blocks
- **Where:** `src/db/writes.ts:455`, `:467`, `:480`
- **What:** parking a book, finishing it and leaving Read each take its plan rows out
  and keep them for the undo. The function has a complexity of 80, and a reader has
  to work out that only one of the three can run.
- **Fix:** one helper that takes which rows to remove, chosen once. Keep the order of
  the locks.
- **Files:** `src/db/writes.ts`. 14 test files name `saveBookStatus`.
- **Overlap:** TASK-264 names this function. Otherwise as TD-03.
- Effort S, risk low to medium, benefit medium. Batch C.

### TD-09: The TMDB batch loop is copied between providers and seasons
- **Where:** `src/db/watch-providers.ts:80-113` (`refreshProviders`),
  `src/db/watch-seasons.ts:102-139` (`checkSeasons`)
- **What:** both ask in tens, stop at the first 429, save each answer on its own and
  return the rest as `remaining`. They have already drifted: only the providers sort
  the failures into the order asked.
- **Fix:** one helper that runs the batches and takes the "it answered" step as an
  argument.
- **Files:** both modules, a small new one, and their tests (not listed here)
- **Overlap:** none.
- Effort S, risk low to medium (the rate-limit path), benefit medium. Batch F.

### TD-10: Title shelves repeat the book shelves' code
- **Where:** `src/db/title-shelf-writes.ts` (348 lines),
  `src/db/writes.ts:4741-5000`
- **What:** the lock, the name check, the new shelf and the description work on the
  same `shelves` table and differ only in `kind`. Moving, taking off, notes and
  their undos follow the same steps on two join tables. No difference in the shared
  rules was found, but a fix to one kind of shelf can miss the other.
- **Fix:** give the `shelves` helpers a `kind`, and move the pure ordering code into
  one tested function. Keep the two join tables (data model 2.5e), and don't build a
  layer that takes the table as an argument.
- **Files:** both modules, `test/title-shelves.test.ts`, `test/shelves.test.ts`
- **Overlap:** none for title shelves; `writes.ts` as TD-03. TASK-267 plans artist
  lists, which could become a third copy, so do this first if you can.
- Effort M, risk medium (locks and undo, with a suite on each side), benefit
  medium-high. Batch D.
- **Done in part:** roadmap 6.76 (TASK-363). Moving an item is `moveTo` in `src/lib/order.ts`,
  which both shelves and a quarter's order use. The rest is still open.

### TD-11: The database's integer limit is checked in 23 places
- **Where:** in `src/db`: `writes.ts:123` and `:1251`, `franchise-writes.ts:370`,
  `music-writes.ts:549`, `watch-writes.ts:366`. Another 13 in 12 routes under
  `src/app/api`, and 5 in `src/lib`: `book-items.ts:12`, `hardcover.ts:171`,
  `inbox.ts:25`, `musicbrainz.ts:90`, `tmdb.ts:73`.
- **What:** each module writes out 2,147,483,647 and usually its own "is this a valid
  id" test, under names such as `isId`, `isRowId`, `isSerial` and `whole`. Forgetting
  the limit turns a bad request into a server error.
- **Fix:** one constant and one check in `src/lib`. Leave the longer `is…Change`
  checks: each belongs to its own undo.
- **Files:** the 21 files that hold them; find them with
  `git grep -nE '2_?147_?483_?647' src`
- **Overlap:** the music tasks (TASK-233, 234, 235, 267, 268, 273 and 274) name
  `music-writes.ts`; `writes.ts` as TD-03. The routes were not checked.
- Effort M (many files, small edits), risk low, benefit medium. Batch E.

### TD-12: Queries return six fields that nothing reads
- **Where and who still names them:**

| Field | Where | Named outside `src/db` by |
|---|---|---|
| `spine` on a run | `queries.ts:45`, `:69`, `:102`, `:180`, `:214`, `:253` | nothing found |
| `next_notes` | `queries.ts:212`, `:217`, `:240`, `:256` | `test/resume-pointer.test.ts:62` |
| `last_read_on` on a started series | `queries.ts:2578`, `:2590` | `test/started-series.test.ts:194-195`, a fixture |
| `lastOn` on a progress row | `queries.ts:4626`, `:5018` | `test/progress-page.test.ts:511`, two fixtures |
| `tmdb_id` on a person's page | `watch-queries.ts:824`, `:836` | nothing found |
| `newIssues` in an insert's answer | `writes.ts:1611`, `:1747` | `test/bulk-insert.test.ts`, fixtures |

- **Fix:** drop them from the types and the selects. The sorts still use the dates in
  SQL. Tests that use a field as proof should check the order, or the table, instead.
  The `runs.spine` column itself is question 2.
- **Files:** `src/db/queries.ts`, `src/db/watch-queries.ts`, `src/db/writes.ts`, the
  tests above
- **Overlap:** as TD-01 and TD-03; TASK-240 names `watch-queries.ts`.
- Effort S, risk low, benefit low to medium. Batch B.

### TD-13: The "real calendar day" check has two extra copies
- **Where:** `src/db/queries.ts:2123` (`isDate`), `src/app/api/follows/route.ts:88`
  (`isDay`). The shared one is `isDay` in `src/lib/finish-date.ts:28`.
- **What:** the same check, except that only the shared one refuses the year 0000,
  which Postgres doesn't have.
- **Fix:** import the shared one. Leave `isCalendarDate` in `calibre-sync.ts`: it also
  accepts a year alone.
- **Files:** the two files above and their tests
- **Overlap:** as TD-01 for `queries.ts`.
- Effort S, risk low, benefit low to medium. Batch E.

### TD-14: The "find a free id" loop exists 5 times
- **Where:** `src/db/franchise-writes.ts:124`, `src/db/title-shelf-writes.ts:56`,
  `src/db/watch-view-writes.ts:87`, `src/db/writes.ts:1691` and `:4764`
- **Fix:** a pure `freeId(base, used)` in `src/lib/issue-slug.ts`, beside `slug`. Each
  caller keeps its own query for the ids in use.
- **Files:** the four modules, `src/lib/issue-slug.ts`, one unit test
- **Overlap:** as TD-03 for `writes.ts`; none for the others.
- Effort S, risk low, benefit low to medium. Batch D.

### TD-15: Undo code still accepts tokens from before shipped features
- **Where:** 15 comments in `src/db/writes.ts` (`:74` to `:3203`), such as "missing
  from a change sent before 5.14", with defaults in `undoBookStatus` (`:552`). The
  matching optional checks are in `src/app/api/books/owned/route.ts:125`,
  `src/app/api/plan/route.ts:167` and `:176`,
  `src/app/api/progress/book/route.ts:154-213` and
  `src/app/api/progress/book/read/route.ts:208`.
- **What:** these let a page that was open during a deploy undo with the older shape.
  Undo tokens are never put in browser storage, so once a Release holds a feature and
  the old page is gone, the reason is gone too.
- **Fix:** make the fields required and drop the defaults and the comments. **Keep**
  `addedAt`, which is also missing for rows that never had one; `decked`, which the
  Calibre sync's writes leave out; and `queries.ts:2477` and `calibre-sync.ts:144`,
  which describe stored rows.
- **Files:** `src/db/writes.ts`, the four routes, and any test that sends an old
  token (not counted)
- **Overlap:** as TD-03. The last successful Release was `06fededb`, 2026-12-22;
  whether it holds every task named was not checked.
- Effort M, risk low to medium, benefit medium. Batch G.

### TD-16: The add undos each check "is this new book still bare" their own way
- **Where:** `src/db/writes.ts:4316` (`undoInside`, the check near `:4417`), `:4481`
  (`undoRelease`, near `:4512`), `:4644` (`undoCopies`)
- **What:** undoing an add removes the book only if nothing has been added to it
  since. Each undo lists the tables to look at for itself: the first checks status,
  shelves, plan and copies; the second shelves, plan, reads and copies. A new table
  that points at books has to be added to each by hand.
- **Fix:** one `gainedSince()` that lists the tables and takes the exceptions, and one
  soft delete. `undoInside` (complexity 71) then splits into check the token, check
  the rows, write.
- **Files:** `src/db/writes.ts`, `test/add-book.test.ts` and the other add tests.
  Which test reaches each branch was not traced, and `undoCopies` was read only in
  part.
- **Overlap:** as TD-03.
- Effort M, risk medium (a wrong "still bare" removes a book you added to), benefit
  medium. Batch H.

### TD-17: `syncCalibre` does four jobs in one 240-line function
- **Where:** `src/db/calibre-sync.ts:499`; the transaction inside it starts at `:528`,
  with a complexity of 118
- **What:** it asks Hardcover, creates books, updates the matched ones and works out
  what differs, all sharing one set of variables. A new synced field means editing the
  middle of the update loop.
- **Fix:** move the first three steps, which comments already mark, into functions.
  Keep the order of the locks in the outer one.
- **Files:** `src/db/calibre-sync.ts`, `test/calibre-sync.test.ts`
- **Overlap:** TASK-264 names `syncCalibre` and `takeReads`, and TASK-265 names the
  file. Do it after both.
- Effort M, risk medium, benefit medium. Batch I.

### TD-18: `restoreToPlan` takes seven positional arguments
- **Where:** `src/db/writes.ts:2100`; called at `:673`, `:2262`, `:5790`
- **What:** two of the three calls unpack the same plan row field by field, with the
  transaction in the middle.
- **Fix:** take the plan row itself. Do it with TD-15, which changes the same fields.
- **Files:** `src/db/writes.ts`
- **Overlap:** as TD-03.
- Effort S, risk low, benefit low. Batch G.

### TD-19: 15 values are exported but used only in their own file
- **Where:** `calibre-sync.ts:79`, `:84`; `franchise-writes.ts:385`;
  `queries.ts:2559`; `watch-queries.ts:30`, `:45`, `:615`, `:744`;
  `watch-writes.ts:19`, `:21`, `:23`; `writes.ts:32`, `:2100`, `:3099`, `:5552`
- **Fix:** drop `export`. Exported types and the music modules are left out: the types
  name what exported functions return, and open music tasks may import the rest.
- **Files:** the six modules above
- **Overlap:** as TD-01 and TD-03; TASK-264 and 265 name `calibre-sync.ts`, TASK-240
  names `watch-queries.ts`.
- Effort S, risk low, benefit low. Batch B.

## Questions for the owner

1. **TD-07:** will a screen ever remove one issue from a run? If so,
   `removeIssueFromRun` stays for it. If not, it goes, and the tests mark the row
   removed themselves. **Answered: possibly, so it stays** (owner, 2026-12-26).
2. **TD-12:** is the `spine` mark on a run still wanted? The extract loads it from the
   sheet, and nothing in `src/` or `etl/views.sql` reads it. Dropping the column is a
   schema change. **Answered: still wanted** (owner, 2026-12-26).
3. **Edition progress and external lists** (`edition_progress`, `external_lists`) are
   loaded and exported, but no reader was found in `src/`. Roadmap 5.10 covers
   editions. Are external lists still planned? **Answered: not now, but keep them** (owner,
   2026-12-26).
4. **TD-22:** should a million words read `1M` everywhere but the Settings card? (Proposed: yes.) **Answered: yes** (owner, 2026-12-26; 6.69).
5. **TD-36:** `docs/04-design.md` says the old colour names stay and no class is removed.
   Nothing uses them any more. May they go? **Answered: yes** (owner, 2026-12-25).
6. **TD-42:** when an undo is refused, should the message say why, for example *Something
   has changed since*? (Proposed: yes. The reason is already sent, then dropped.) **Answered:
   yes** (owner, 2026-12-26; 6.70).
7. **TD-48:** do you still want to be able to rebuild the development database from the
   workbooks? (Proposed: no. `npm run db:refresh` copies production instead, and the
   weekly Calibre sync stays.) If not, should the code go now or after the month of
   running both? (Proposed: after the month.) **Answered: not for books; for comics until
   their cutover** (owner, 2026-12-26; 6.72 and 1.28b).
8. **TD-66:** may the test that pins the copy pass's finished wording to its files go? It
   turns red whenever such a message moves. (Proposed: yes. The rules it came from stay
   checked.) **Answered: yes** (owner, 2026-12-26; 6.71).

## `src/db`: looked at and left out

- **No suppressions.** There is no `eslint-disable`, `@ts-…` or `any` cast in
  `src/db`.
- **No dead tables.** `runTracks`, `issueCredits`, `eventRuns`, `externalLists` and
  `editionProgress` are unused as TypeScript names, but the loaders and the export use
  the tables by name.
- **`progressRows`** (345 lines) is one commented SQL statement, and `progress-page`
  tests cover it.
- **`parseSyncPayload` and `undoBookStatus`** score high for complexity but read as
  flat lists of checks. `undoBookStatus` gets shorter with TD-15.
- **Checks that a row is unchanged before an undo** each compare different fields. A
  shared helper would hide that.

- **A new book's stored estimate has no 50-page floor** (`writes.ts:4047`), unlike
  `bookWords()`. That is D-115: a stored estimate is trusted whatever the page count.

**One possible bug, for the code audit.** It was not analysed, and `code-audit.md`
doesn't mention it: `isId` in `src/db/calibre-sync.ts:176` has no upper limit, so an
id that is too large would reach Postgres.

**Not read in full:** `writeDestination`, `undoCopies`, `planRun`, `shiftPlan`,
`parsePlanMove`, the end of `takeReads`, and, beyond searches, `backfill.ts`,
`carry.ts`, `franchise-queries.ts`, `music-catalog.ts`, `music-writes.ts`,
`watch-catalog.ts` and `watch-view-writes.ts`. Comments that say "until 4.1" or
"until 5.16" are fine: both are still open.

## `src/lib`: ranking

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-20 | The four outside clients repeat the same plumbing, and Spotify will be a fifth | M | low-medium | medium |
| TD-21 | The quarter rule is written out about 23 times, with two different year ranges | M | low | medium |
| TD-22 | Three formatters print the same word count differently | S | low | medium |
| TD-23 | Month names are listed six times, and the Eastern-day formatter is built twice | S | low | low-medium |
| TD-24 | "1 book, 2 books" and "A, B and C" have no shared helper | M | low | low-medium |
| TD-25 | Two rules are kept in step only by a comment | S | low | low-medium |
| TD-26 | Five exports do nothing for the app, and six comments describe shipped work as still to come | S | low | low |
| TD-27 | The Sort choices are built three times, and `?x=` is unwrapped seven times | M | low | low |
| TD-28 | The cookie code is copied three times, and the session cookie's name is written twice | S | low | low |

## `src/lib`: findings

### TD-20: The four outside clients repeat the same plumbing, and Spotify will be a fifth
- **Where:** `src/lib/metron.ts`, `hardcover.ts`, `tmdb.ts`, `musicbrainz.ts`. Each
  has its own `Retry-After` reading, 10-second timeout and failure handling; three
  have their own cache helpers and 7-day freshness. `failureStatus` is the same in
  `tmdb.ts:57` and `musicbrainz.ts:64`. Eight routes under `api/music` and
  `api/watch` repeat the lines that turn a failure into an answer.
- **What:** no harmful difference today, but a fix to a timeout or a rate limit has to
  be made four times. The default waits (60, 60, 10 and 1 seconds) differ on purpose.
- **Fix:** one server-side module for the parsing, the failure type and its answer, and
  the cache helpers. Each client keeps its own pacing.
- **Overlap:** TASK-245, 274 and 277 add Spotify, so do this first. TASK-245 also
  names `tmdb.ts` and `musicbrainz.ts`, TASK-268 `musicbrainz.ts`, TASK-325
  `hardcover.ts`.

### TD-21: The quarter rule is written out about 23 times, with two different year ranges
- **Where:** eight routes under `api/plan` and `queries.ts:3372` accept the years 1900
  to 2999. `plan/planned:41`, `plan/rebalance:200` and `:211`, `plan/route:31`,
  `queries.ts:3829`, `:3968`, `:4045` and `:4150`, `book-add.ts:137` and `:139` and
  four others accept any four digits. "Which quarter is this day in" is
  `quarterOf()` in `plan-open.ts:44`, and is worked out again in seven places. The
  `isEnd` check is the same in three routes and nearly so in a fourth.
- **What:** one plan route refuses a period that another accepts. The comment at
  `queries.ts:3371` says why the narrow range is right: the database has no year 0.
- **Fix:** one small module for what a quarter is, the one a day is in, and the ones
  before and after. Leave the database's own checks: changing them is a schema change.
- **Overlap:** TASK-234 and 263 (`inbox.ts`), TASK-325 (`book-add.ts`).

### TD-22: Three formatters print the same word count differently
- **Where:** `kWords` (`plan-rail.ts:10`), `formatWords` (`settings.ts:145`), `wordsK`
  (`format.ts:134`), another `kWords` in `src/app/books/status/page.tsx:46`, and three
  written inline.
- **What:** you can see it: a million words is `1M` on the plan rail, `1.0M` in the plan
  picker and `1000k` in a list.
- **Fix:** one formatter in `format.ts`. The mockup draws `3.0M` on the Settings card,
  so that stays as an option. The rest is question 4.
- **Overlap:** none by file name.

### TD-23: Month names are listed six times, and the Eastern-day formatter is built twice
- **Where:** `format.ts:46`, `plan-open.ts:20`, `plan-rail.ts:312`, `progress.ts:107`,
  `issue-search.ts:151`, `src/app/books/top/page.tsx:11`; the day formatter at
  `finish-date.ts:37` and `format.ts:83`.
- **What:** the copies agree today. One neighbour doesn't:
  `src/components/TitleStatus.tsx:193` uses the British format, which prints a
  watched day as `2 Sept 2026` where the rest of the app prints `Sep`.
- **Fix:** export the list and the formatters that exist, and import them.
- **Overlap:** TASK-234 and 263 (`inbox.ts`), TASK-244 (`progress.ts`).

### TD-24: "1 book, 2 books" and "A, B and C" have no shared helper
- **Where:** a local `plural` in five `src/lib` files and four components, the same
  `books(n)` in five or more components, about 85 written inline, and about ten
  copies of the list with "and".
- **What:** they differ on large numbers: some print `1200`, some `1,200`, and 22 calls
  follow the machine's own language setting.
- **Fix:** `plural()` and `listWords()` in `format.ts`. Convert the named helpers; change
  the inline ones only when their file is open anyway.
- **Overlap:** TASK-234 (`parked.ts`); the components were not checked one by one.

### TD-25: Two rules are kept in step only by a comment
- **Where:** a shelf's stored name: `shelfLabel` (`book-add.ts:43`) and `shelfName`
  (`writes.ts:4749`). What a finish follows for you: `AUTO` (`follow-offer.ts:13`) and
  `AUTO_KINDS` (`writes.ts`).
- **What:** either can change alone and no test fails. The second decides what gets
  followed.
- **Fix:** keep each once in `src/lib` and import it from `writes.ts`. In the same card,
  give `nameKey` (`issue-search.ts:110`) and its Python twin (`enrich_comics.py:173`) a
  shared fixture, as slugs have.
- **Overlap:** TASK-325 (`book-add.ts`); `writes.ts` as TD-03.

### TD-26: Five exports do nothing for the app, and six comments describe shipped work as still to come
- **Where:** `THRESHOLD` (`book-review.ts:83`) is never read; the real limit is a 0.4 in
  `queries.ts`. `reverseName` (`library-sort.ts:57`), `seriesByBook` and `seriesOfBooks`
  (`hardcover.ts:369`, `:604`) are used only by tests. `periodName` (`plan-rail.ts:308`)
  is `quarterName` under a second name, and `PlanSheet.tsx:78` has a different one.
  The comments: `settings.ts:20`, `plan-open.ts:13`, `inbox.ts:129`, `format.ts:220`,
  `list-sort.ts:6`, `hardcover.ts:18`.
- **Fix:** delete the exports and correct the comments. The series tests should call
  what the backfill calls.
- **Overlap:** TASK-325 (`hardcover.ts`), TASK-234 and 263 (`inbox.ts`).

### TD-27: The Sort choices are built three times, and `?x=` is unwrapped seven times
- **Where:** `library-sort.ts:156` and `:244`, `list-sort.ts:97`; the first value of a
  query parameter in `collection.ts`, `library-sort.ts`, `list-sort.ts`, `progress.ts`,
  `status-tabs.ts` (twice) and `watch-filters.ts`.
- **Fix:** one builder and one `first()`. `A–Z` and `A to Z` differ on purpose.
- **Overlap:** TASK-243 (`status-tabs.ts`), TASK-244 (`progress.ts`).

### TD-28: The cookie code is copied three times, and the session cookie's name is written twice
- **Where:** `covers.ts`, `last-medium.ts` and `look-back.ts` each read and write their
  own. `src/proxy.ts:8` has `"rt_session"` where `auth.ts:14` holds the name.
- **What:** changing the name in one place alone would lock you out. Tests would catch it.
- **Fix:** one read and one write helper, and the name in a module the proxy can import.
- **Overlap:** TASK-231 (`last-medium.ts`, `proxy.ts`), TASK-268 and 269 (`proxy.ts`).

## `src/lib`: more on earlier findings

- **TD-11 (integer limit):** `noteId` in `inbox.ts:44` is already the right check under a
  note's name, and other routes borrow it. Give it a neutral name and its own module.
- **TD-13 (calendar days):** `isDay` in `finish-date.ts` is safe to import anywhere.
- **TD-14 (free ids):** `issue-slug.ts` is the right home. Leave `bookId` there alone: it
  matches the extract's rule, and a shared fixture holds them together.

**Left out:** no suppressions, and the two unsafe casts in `query-log.ts` are needed.
The complex functions are flat lists of checks. 54 values are exported but used only in
their own file; that is harmless.

## `src/app`: ranking

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-29 | Every route writes its own "bad request" and body reader | M | low | high |
| TD-30 | The planning routes repeat the same checks | M | low-medium | medium-high |
| TD-31 | The answers to a failed book add are written three times | S | low | medium |
| TD-32 | Five pages run their main query twice | S | low | medium |
| TD-33 | The "Couldn't load, Try again" screen is written in 27 files | S | low | medium |
| TD-34 | A film poster's address is put together by hand in 11 places | S | low | medium |
| TD-35 | The longest allowed book id is 300 in some places and 200 in others | S | low | low-medium |
| TD-36 | The stylesheet keeps classes and colour names that nothing uses | S | low | low-medium |

## `src/app`: findings

### TD-29: Every route writes its own "bad request" and body reader
- **Where:** 38 of the 66 files under `src/app/api` define their own `bad()`. Eight have
  the same `body()`. *Something has changed since* is typed 13 times.
- **What:** the copies have drifted. Seven progress routes (`progress/book`, its `note`,
  `position`, `rank` and `read`, `progress/issue`, `progress/range`) read the body
  unguarded in 16 places, so a body that isn't JSON is a server error.
- **Fix:** `readBody`, `bad`, `notFound` and `conflict` in one module. **Roadmap 6.16**
  (open) asks for exactly that answer from every route, so do both in one task.
- **Overlap:** TASK-316 (`plan/close`). TASK-235, 247, 268, 269, 274 and 276 add music
  routes, so do this first.

### TD-30: The planning routes repeat the same checks
- **Where:** nine routes under `src/app/api/plan`: the closed-quarter check and its
  answer, `isEnd` in four, `isIds` in two, "a year or a quarter" in three.
- **What:** a change to a rule needs several edits. This is TD-21 seen from the routes.
- **Fix:** put the checks beside `src/lib/plan-open.ts`. Do it with TD-21.
  `plan/planned` answers 400 where the others answer 409; a test says so, so leave it.
- **Overlap:** TASK-316 (`plan/close`).

### TD-31: The answers to a failed book add are written three times
- **Where:** `api/books/route.ts:77-95`, `api/books/bulk/route.ts:75-92` and `:123-139`.
  *You already have a shelf called…* is also in three shelf routes, two of which leave
  out the `reason` that the others send.
- **Fix:** one function for the three, taking only the wording that differs on purpose.
- **Overlap:** none.
- **The screens too** (from PR #741, TASK-372): an add into a quarter that isn't open yet
  is refused with `reason: "closed"` and words that say when it opens. A single add and a
  paste say a book or shelf no longer exists, and a Parked book's *Plan…* says the book is
  no longer in your library. The routes are right; the three screens drop the words.
  A fourth (from PR #745, TASK-373): from a planning sheet left open, an Unlisted or Parked
  book put into such a quarter says *That book has already been moved.*

### TD-32: Five pages run their main query twice
- **Where:** the full pages of a book, an issue, a title, a season and a person:
  `generateMetadata` runs the whole query for the title, then the page runs it again.
- **What:** every direct visit to one of these pages does the work twice. The time was
  not measured. Sheets don't do it.
- **Fix:** wrap each loader in React's `cache()`, as `src/components/nav/InboxCount.tsx:6`
  does, and add the pages to `test/query-budget.test.ts`.
- **Overlap:** none by name.

### TD-33: The "Couldn't load, Try again" screen is written in 27 files
- **Where:** every `error.tsx` under `src/app`. Three CSS classes do the same job:
  `.plan-error`, `.detail-error` and `.cerror`.
- **Fix:** one component for the message and the button. Next.js needs each file, so
  each keeps its heading and wrapper.
- **Overlap:** TASK-231 and 311 add one each, so do this first. At least ten test files
  mention these screens.

### TD-34: A film poster's address is put together by hand in 11 places
- **Where:** four watch and parked pages and seven components, each with its own size.
  `WatchNow`, `WatchUpNext`, `WatchPaused` and `WatchStatusPanel` take an `imageBase`
  that the app always sets to the same constant.
- **Fix:** `posterUrl(path, size)`, and drop that prop. `WatchSearch` stays: its address
  comes from TMDB.
- **Overlap:** TASK-234 (`parked/page.tsx`); TASK-332 reworks the watch skeletons.

### TD-35: The longest allowed book id is 300 in some places and 200 in others
- **Where:** `MAX_ID` (`book-add.ts:15`) is 300. A 200 is written by hand in nine routes
  and three times in `writes.ts`.
- **What:** the app makes ids of about 120 characters at most, so nothing fails today.
- **Fix:** one check for a text id, kept with TD-29's helpers.
- **Overlap:** TASK-316; `writes.ts` as TD-03.

### TD-36: The stylesheet keeps classes and colour names that nothing uses
- **Where:** in `globals.css`, `.prov`, `.row.dim`, `.bdg.dg`, `.tag .sq`, `.pacecard`,
  `.capnum`, `.capbar` and `.leg`; and the names `--paper`, `--paper-sunk`, `--mark`,
  `--held` and `--step`, kept for "the first three routes", which no longer read them.
- **What:** a check in `test/e2e/covers.spec.ts:263` looks for `.tag .sq`, so it can
  never fail.
- **Fix:** remove them, with the lines in `docs/04-design.md` and `.claude/rules/ui.md`
  that keep them (question 5, answered yes). Other unused-looking classes belong to open
  telescope and dashboard entries (2.4, 2.5b, 2.6, 2.12): leave those.
- **Overlap:** TASK-263, 309, 311, 322, 330, 331 and 332 name `globals.css`.

## `src/app`: more on earlier findings

- **TD-10 (shelves):** the two `[id]/route.ts` files repeat each other in the same way.
  Share their checks in the same card.
- **TD-20 (outside clients):** the failure answer is confirmed in eight routes.
- **TD-13 (calendar days):** the copy in `follows/route.ts` is the only one in the routes.

**Clean:** every route but `health` and `login` checks the sign-in. No route is without a
caller, apart from five for music, whose screens are coming. Pages and their sheets
share one component and one query.

**Left out:** about 30 CSS rules have the same body under different names. Joining them
could change which rule wins, for little gain. The `loading.tsx` files are TASK-330 to
332's.

**Two possible bugs, not run:** four comics pages may answer a server error to a badly
encoded address such as `%E0`; and `/books/list?q=a&q=b` passes a list where the query
expects one value.

**Not read in full:** eight pages, and about 35 routes seen only through searches.

## `src/components`: ranking

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-37 | The search countdown is written four times | M | low-medium | high |
| TD-38 | One route is called by up to six separate functions, and about 100 requests are written by hand | M | low | medium-high |
| TD-39 | The add's undo is written out twice beside `undoAdd` | S | low | medium |
| TD-40 | The parked rows and the *Mark watched* button repeat their code | S | low | medium |
| TD-41 | The two rebalance sheets repeat their list and their write | S | low | medium |
| TD-42 | The reason an undo failed is worked out, then thrown away | S | low | medium |
| TD-43 | `useRedate` has an option nobody uses, and its intended user has its own copy | S | low | low-medium |
| TD-44 | Two menus hold the same keyboard code | S | low | low-medium |
| TD-45 | *New shelf* and *New franchise* are the same form | S | low | low |
| TD-46 | One skeleton and seven props do nothing | S | low | low |
| TD-47 | `PlanBody` is about 610 lines with 25 states | L | medium | medium |

## `src/components`: findings

### TD-37: The search countdown is written four times
- **Where:** `BookSearch.tsx:114-175`, `IssueSearch.tsx:46-102`,
  `WatchSearch.tsx:60-125`, and more briefly `WholeList.tsx:107-122`
- **What:** each counts down an outside service's wait and then searches once more:
  about 45 lines a copy. Three fall back to 60 seconds when no wait is given, and
  `WatchSearch` doesn't.
- **Fix:** move the wait and the one retry into `useSearch` (`src/lib/use-search.ts`),
  which already has an option made for them.
- **Overlap:** TASK-231 and 275 build music search on this pattern and would add a
  fifth copy, so do this first. TASK-313 names `BookSearch`, TASK-332 `WatchSearch`.

### TD-38: One route is called by up to six separate functions, and about 100 requests are written by hand
- **Where:** `/api/plan` from `PlanPicker`, `PlaceThem`, `RailDrag`, `PlanSheet`,
  `OnDeckRow` and `PlanQuarter`; `/api/settings` from four files; the watch status,
  shelf, title, rank and quarter-close routes from two or three each. About 100 write
  requests in 50 files build their own headers, body and error check.
- **What:** no copy forgets to check the answer. But the picker says why a move was
  refused, and *Plan* on an *On deck* row says only that it couldn't.
- **Fix:** make `franchiseWrite` (`src/lib/franchise-client.ts:14`) a general
  `sendJson`, and on it write one `movePlan`, one `saveSettings` and one `addTitle`.
  Convert the rest when their file is open anyway, not in a sweep.
- **Overlap:** TASK-313 (`PlanSheet`), TASK-311 (`PlanPicker`), TASK-231 and 275
  (`WatchSearch`).
- **Since** (from PR #745, TASK-373): every JSON write in the browser goes through `send`
  (roadmap 6.78), and a plan move through one function (6.58). What is left is one shared
  `/api/settings` save (`LookBack`, `PlanSheet`, `ParkedReviewSetting`, `useSettingsSave`)
  and the watch, shelf, rank and quarter-close routes called from two or three places.

### TD-39: The add's undo is written out twice beside `undoAdd`
- **Where:** `PlanSheet.tsx:1183-1199`, `BookShelves.tsx:17-35`; the shared one is in
  `src/lib/book-add.ts:82`
- **What:** `undoAdd` has since learned to send four more things (a new shelf, a wanted
  copy you got, dates, restored books). The two copies send none of them. Nothing fails
  today, because neither screen makes those adds.
- **Fix:** call `undoAdd` in both.
- **Overlap:** TASK-313 (`PlanSheet`).
- **Done:** roadmap 6.58 (TASK-347). Both call `undoAdd` (checked in PR #745, TASK-373).

### TD-40: The parked rows and the *Mark watched* button repeat their code
- **Where:** `ParkedRow.tsx:63-74` and `ParkedTitleRow.tsx:42-53`, the same but for the
  name shown; `WatchNow.tsx:93-110` and `WatchMarkButton.tsx:15-29`, word for word.
- **Fix:** a small `useParkedRow`, and a `className` on `WatchMarkButton`.
- **Overlap:** TASK-234 adds a third parked row, so do this first.

### TD-41: The two rebalance sheets repeat their list and their write
- **Where:** `RebalanceSheet.tsx:176-198` and `:337-359`, `:126-154` and `:278-310`
- **What:** about 60 lines twice. The quarter's sheet uses the shared refusal wording;
  the year's works it out by hand.
- **Fix:** one list component and one write function in the same file.
- **Overlap:** none.

### TD-42: The reason an undo failed is worked out, then thrown away
- **Where:** `Undo.tsx:229-234` drops the error and says *Couldn't undo X*. Seven places
  build a reason for it, and the routes send one 13 times.
- **Fix:** show the reason as the message's second line (question 6), or remove the
  seven.
- **Overlap:** none.

### TD-43: `useRedate` has an option nobody uses, and its intended user has its own copy
- **Where:** `AllReads.tsx:24-60` (`silent`), `BookStatus.tsx:490-512`
- **Fix:** drop `silent`, and share the bare request from a small file. `AllReads` is
  loaded only when needed, so don't import it into `BookStatus`.
- **Overlap:** TASK-321 (`BookStatus`).

### TD-44: Two menus hold the same keyboard code
- **Where:** `Menu.tsx:22-60`, `nav/MediumMenu.tsx:19-56`
- **Fix:** one `useMenu` hook, so an accessibility fix is made once. `ChipMenu` differs
  for a reason.
- **Overlap:** none.

### TD-45: *New shelf* and *New franchise* are the same form
- **Where:** `NewShelf.tsx:54-150`, `NewFranchise.tsx:21-107`
- **Fix:** one form that takes its words and what it creates.
- **Overlap:** none.

### TD-46: One skeleton and seven props do nothing
- **Where:** `SeasonRowsSkeleton` (`Skeleton.tsx:153`) is drawn only by two tests. No
  caller sets `now` on `CalibreSyncLine`, `className` on `RebalanceButton`, `rows` on
  `ListSkeleton` and `RunSkeleton`, or `secondary` on `Waiting`. Every caller sets the
  same `label` on `PersonField` and `className` on `SheetHeading`.
- **Fix:** remove them. Leave the skeletons to TASK-330 to 332.
- **Overlap:** TASK-242, 330, 331 and 332 (`Skeleton`).

### TD-47: `PlanBody` is about 610 lines with 25 states
- **Where:** `PlanSheet.tsx:459-1067`, the most complex function in the app
- **What:** one answer resets eight states, and three separate counters drop late
  answers, so changing one part means reading all of it.
- **Fix:** a hook each for suggestions, placements and focus, as `useQuarterDraft`
  already does. Worth it only if the plan sheet will change again. Eight test files and
  an e2e spec cover it.
- **Overlap:** TASK-313: do that first.

## `src/components`: more on earlier findings

- **TD-24 (plurals):** the same `books()` helper is in six components: `FinishSeries`,
  `LookBack`, `PasteBooks`, `PlanDraft`, `PlanQuarterRows` and `RebalanceSheet`.
- **TD-22 (word counts):** `PlanPicker.tsx:46` and `RebalanceSheet.tsx:15` hold one more
  copy each.
- **TD-34 (posters):** confirmed that `imageBase` is always the same constant.

**Clean:** seven lint suppressions, five with their reason beside them. No unsafe casts,
and no outdated React patterns worth changing. `BookStatus` and `AddBooks` are long but
already split into named functions.

**One possible bug, not run:** `OwnedToggles.tsx:81` doesn't ignore a second press while
the first is on its way, so two quick presses could be saved in the wrong order.

**A refused status button shows nothing** (from PR #741, TASK-372; seen in a test):
`BookStatus` draws the route's reason for a 400 only under an open date control, so a
button's refusal, such as parking a book that has changed since the page was read, leaves
the screen as it was with no line.

**Not read in full:** the drawing halves of the largest files, most of `nav/`,
`ReorderList`, `CollectionList`, `FranchiseTree`, `WatchPosition`, `WatchViewSheets`,
`BlockPopover`, `ReviewTable` and `telescope/layout.ts`.

## `etl`: ranking

Most of the debt here is code whose job is finished, so the fix is to delete it, not to
tidy it.

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-49 | The bash loaders' live guard is weaker than the PowerShell one | S | low | high |
| TD-48 | The books load has done its job, and about 3,100 lines still serve only it | L | medium | high |
| TD-50 | `volumes.py` would overwrite the approved volume map by default | S | low | medium |
| TD-51 | Nothing on the roadmap removes the comics load after its cutover | S to record, M to do | low | medium |
| TD-52 | A book's word count is written out four times in the views | M | medium | medium |
| TD-53 | The reread count is pasted into three progress views | S-M | low-medium | low-medium |
| TD-54 | Two small leftovers | S | low | low |

## `etl`: findings

### TD-48: The books load has done its job, and about 3,100 lines still serve only it
- **Where:** `extract_books` and what only it uses in `etl/extract.py` (about 1,380 of
  2,684 lines); about 455 of 803 lines of `etl/calibre.py`; all of
  `etl/enrich_books.py` but `load_env`; `load` and `rebuild`, each in PowerShell and
  bash (505 lines); and the npm scripts `extract`, `enrich:books`, `calibre`, `seed`
  and `rebuild` with their bash twins.
- **What:** the books moved to the app with roadmap 1.26, and these loaders now refuse
  to run on production. All they can still do is rebuild development from a frozen
  `Books.xlsx`. They still cost work: 5.43 added a Hardcover series step to them, and
  4.2b and 4.7 ask for the matching rule to change in Python as well as TypeScript.
  `docs/COMMANDS.md` still says to run the chain after changing Calibre.
- **What must stay:** `etl/calibre_sync.py`, which imports `load_env` from
  `enrich_books` and five names from `calibre`, which in turn need a few small helpers
  from `extract`.
- **Fix, in two PRs:** first move those helpers to a small module, so the weekly sync
  stops importing `extract` (and pandas with it). Then delete the rest, its tests and
  its docs. Development becomes `db:refresh`, then `load:comics`. Needs question 7.
- **Also touched:** `.claude/kit.json` and `.claude/settings.json` name these commands.
- **Overlap:** the owner adds series by hand from `etl/data/wishlist_review.csv` (D-296),
  so keep that file until they say they are done. TASK-265 changes the sync.

### TD-49: The bash loaders' live guard is weaker than the PowerShell one
- **Where:** `etl/load.sh:18`, `etl/rebuild.sh:31`, `etl/load-comics.sh:31`
- **What:** the PowerShell scripts refuse unless the live flag is empty, `false`, `0` or
  `no`, since the audit's SCR-3. The bash ones refuse only on `true`, `1` or `yes`, so
  `on` or a typo like `ture` lets them carry on and replace live data.
- **Evidence:** read, not run. `test/load-scripts.test.ts:362-366` tries these values
  on the three PowerShell scripts only.
- **Fix:** turn the bash test round to match, and add those scripts to that test. If
  TD-48 goes first, only `load-comics.sh` is left to fix.
- **Overlap:** none.

### TD-50: `volumes.py` would overwrite the approved volume map by default
- **Where:** `etl/volumes.py:92` and `:145-154`
- **What:** its header says it edits nothing, but run without `--out` it replaces
  `etl/data/volume_map.csv`, dropping your approvals and the three columns that limit a
  rule to one run. Git would still have the old file. No npm script, test or command
  doc runs it.
- **Fix:** delete it, with its line in `README.md` and the mentions in `extract.py`.
- **Overlap:** none.

### TD-51: Nothing on the roadmap removes the comics load after its cutover
- **Where:** the comics half of `etl/extract.py`, `load-comics` in both shells,
  `enrich_comics.py`, `check_sidecars.py`, `fandom_titles.py`,
  `check_role_outliers.py`, their tests and data files: about 3,900 lines before tests.
- **What:** roadmap 1.28 switches the comics over and says nothing about this code.
- **Fix:** add a roadmap entry after 1.28. It must first settle 4.1 and 4.3, which
  still plan work in `enrich_comics.py`: keep the Metron part, or move it to TypeScript.
- **Overlap:** none yet.

### TD-52: A book's word count is written out four times in the views
- **Where:** `etl/views.sql:642`, `:689`, `:1229`, `:1439`. TD-02 has the same rule in
  `src/db/queries.ts`.
- **What:** each copy holds the 50-page minimum and the 275 words a page. They agree
  today, held together by comments.
- **Fix:** one view giving each book's words and where they came from, read by all four
  and by TD-02's queries. Do the two together, and compare the plan sheet's query plan
  before and after.
- **Overlap:** TASK-320 changes the same file. TASK-238, 267 and 273 also name it.

### TD-53: The reread count is pasted into three progress views
- **Where:** `series_progress`, `universe_progress` and `subseries_progress`
  (`etl/views.sql:916`, `:960`, `:989`)
- **What:** the same ten or so lines in each, so a rule change needs three edits.
- **Fix:** one small view or SQL function that all three read.
- **Overlap:** TASK-320 changes how a reread ends: do this with it or straight after.

### TD-54: Two small leftovers
- **Where:** `number()` (`etl/calibre_sync.py:123`) does what `as_float`
  (`etl/extract.py:1707`) does; `PAGES_COLUMNS` (`etl/fandom_titles.py:188`) is read
  only by its test.
- **Fix:** the first with TD-48, the second with TD-51.
- **Overlap:** TASK-265 (`calibre_sync.py`).

**Left alone on purpose:** three HTTP clients, four CSV writers and the repeated blocks
in the loaders. TD-48 and TD-51 delete nearly all of them, so merging them first would be
wasted work. The same goes for the matching rules kept in both Python and TypeScript.

**Clean:** every comics data file has a reader. The views nothing in the app reads yet
are kept for open roadmap entries or for the browser tests.

**One possible bug, not run:** `normalize_date` (`etl/extract.py:131`) accepts days that
don't exist, such as 31 February. The data check uses the same function, so neither would
report one, and the database would refuse the row at load.

**Not read in full:** the bodies of the longest functions (`extract_books`,
`extract_comics`, both `run`s), about 60% of `views.sql`, and most of the Python and SQL
tests.

## `scripts`: ranking

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-55 | Release and backup messages still say to rebuild production | S | low | medium |
| TD-56 | GitHub and Neon requests are written per script, and the copies differ | M | medium | medium |
| TD-57 | The browser suite's plan is worked out in three places | M | medium | medium |
| TD-58 | The timing script has its own reader for env files | S | low | low-medium |
| TD-59 | `sql.mjs live` doesn't mean the live database | S | low in two steps | low-medium |
| TD-60 | Node's types are for version 25, and the project runs 22 | S | low | low-medium |
| TD-61 | `check-tokens.mjs` checks some things twice | S | low | low |
| TD-62 | Small leftovers | S | low | low |

## `scripts`: findings

### TD-55: Release and backup messages still say to rebuild production
- **Where:** `scripts/lib/release.mjs:184-191` and `:277-284`, with comments of the same
  age at `:169-173`, in `.github/workflows/release.yml:10` and
  `.github/workflows/backup.yml:154` and `:166`, and `docs/START-HERE.md:1397`
- **What:** when the database and the app disagree, these say to run the production
  rebuild "before cutover". The books cutover is done and that command now refuses, so
  the advice arrives when something is already wrong and can't be followed.
- **Fix:** say to run Release. Keep the refusal for a missing live flag, but have it say
  the repo variable is missing or wrong. `test/release.test.ts:352` and `:471` hold the
  old words.
- **Overlap:** none. Fits with TD-48.

### TD-56: GitHub and Neon requests are written per script, and the copies differ
- **Where:** GitHub in `scripts/release.mjs:31`, `preview-link.mjs:20`,
  `perf/report.mjs:33` and `neon-preview-cleanup.mjs:69`; Neon in `release.mjs:103`,
  `db-refresh.mjs:35` and `neon-preview-cleanup.mjs:33-51`
- **What:** when Neon says a branch is busy, two scripts wait and try again, and Release
  stops. Release also counts only `finished` as done, where the shared check
  (`scripts/lib/db-refresh.mjs:56`) accepts `skipped` too.
- **Not checked:** Neon's own documentation, or whether Release can meet a busy branch.
- **Fix:** one small module for each service, with the retry and the shared check. It
  must import no packages: two of these scripts run without `npm ci`.
- **Risk:** a Release dry run skips the snapshot step, so only a real migration tries it.
- **Overlap:** none.

### TD-57: The browser suite's plan is worked out in three places
- **Where:** `playwright.config.ts:18-36`, `balance` in `scripts/e2e-shards.mjs`,
  `check` in `scripts/e2e-budget.mjs`
- **What:** each reads the spec files, areas and recorded times, then makes the same
  calls. If one changes alone, the budget prices a plan CI didn't run. The walk over
  Playwright's report is also written twice (`scripts/e2e-shards.mjs:38-50`,
  `scripts/lib/e2e-budget.mjs:32-49`), and both must build the same keys.
- **Fix:** one function for the plan and one for the walk, in `scripts/lib/`.
- **Overlap:** none.

### TD-58: The timing script has its own reader for env files
- **Where:** `scripts/perf/server-timing.mjs:31-42`
- **What:** Node has `parseEnv`, which `scripts/lib/worktree-slot.mjs` already uses. The
  hand-written one keeps a comment after a value, so `LEDGER_LIVE=true # note` isn't
  recognised as live. A file named `.env.live` is still refused by its name.
- **Fix:** use Node's, and add that case to `test/server-timing.test.ts`.
- **Overlap:** none.

### TD-59: `sql.mjs live` doesn't mean the live database
- **Where:** `scripts/sql.mjs:9-16`
- **What:** `live` means whatever `DATABASE_URL` names. Of its five callers only Release
  reaches production; `npm run db:views` reports `live` after writing to development.
- **Fix:** rename the word, and go on accepting `live` until production serves a build
  that knows the new one: Release runs the script of the commit it is releasing.
- **Overlap:** none.

### TD-60: Node's types are for version 25, and the project runs 22
- **Where:** `package.json:66`, `.nvmrc`
- **What:** the typecheck accepts Node functions that don't exist where the app runs. No
  decision or Dependabot rule covers it.
- **Fix:** pin `@types/node` to 22, with a Dependabot `ignore` for later majors.
- **Overlap:** none.

### TD-61: `check-tokens.mjs` checks some things twice
- **Where:** `scripts/check-tokens.mjs`: five colour pairs are in both `PAIRS` (`:162`)
  and `FILLS` (`:287`), the glass colour is worked out twice, and `themeTokens` is
  written out by hand three times above its definition.
- **Fix:** merge them, with TD-36, which removes names this script lists.
- **Overlap:** none.

### TD-62: Small leftovers
- `ranEveryProject` (`scripts/lib/ci-scope.mjs:54`) is used only by its test.
- The comment at `scripts/lib/e2e.mjs:102` says watch has no specs yet. It has.
- `scripts/worktree-slot.mjs:21` reads the worktree list by hand beside
  `parseWorktrees`, and `branch-drift.mjs` and `prune-merged.mjs` each have the same
  small wrappers.
- The six widths in `scripts/lib/e2e.mjs:39` must match `.claude/kit.json`, and no unit
  test compares them.
- **Overlap:** TASK-231 and 330 (`ci-scope.mjs`).

## `scripts`: more on earlier findings

- **TD-28 (session cookie name):** `scripts/perf` holds the name in three files, and
  `report.mjs:221` cuts it off by its length. A rename must change all of them.
- **TD-49 (live flag):** `scripts/lib/db-refresh.mjs:20` has the bash rule, and
  `server-timing.mjs:49` accepts only `true`. Both have a second guard, so they matter
  less than the loaders.

**Clean:** no script is without a caller, and every script that connects to the test
database goes through the shared guard. No version workaround was found whose reason has
clearly gone; two (in `check-migrations.mjs` and `clean:dev`) need a run to settle.

**Not read in full:** most of `scripts/perf/lib/perf.mjs`, `claude-review.mjs`,
`calibre-sync-schedule.ps1`, and parts of `css-rules.mjs` and `routes.mjs`.

## `test`: ranking

| ID | Finding | Effort | Risk | Benefit |
|---|---|---|---|---|
| TD-63 | Three test files wait a fixed time for a real database write | S-M | low | high |
| TD-66 | The copy-pass test pins finished wording to 79 source files | S | low | high, before TD-33, 40, 41 and 45 |
| TD-64 | The "nothing is red" check has many versions, and most look at less | S-M | low-medium | medium |
| TD-67 | Component tests repeat the same mount and unmount about 40 times | S | low | medium |
| TD-65 | The browser specs' database wrapper is pasted into 61 files | S | low | low-medium |
| TD-68 | A few checks prove nothing, or break for the wrong reason | S | low | low-medium |

## `test`: findings

### TD-63: Three test files wait a fixed time for a real database write
- **Where:** `test/spine-marks.test.tsx:80`, `test/reorder-moves.test.tsx:66`,
  `test/add-issues-run.test.tsx:78`: 19 tests
- **What:** each sends a real request to the test database, sleeps for 100 to 500 ms and
  then checks. `watch-taps` did the same and failed at random in CI until #572.
- **Evidence:** read, not reproduced.
- **Fix:** move #572's "wait until no request is out" into a shared helper and use it in
  all four. `spine-marks:109` also counts requests, so settle first, then count.
- **Overlap:** none.

### TD-64: The "nothing is red" check has many versions, and most look at less
- **Where:** seven specs check nine colour properties (`books-dashboard`,
  `dashboard-covers`, `parked-review`, `started-series`, `watch-dashboard`,
  `watch-detail`, `watch-list`), `quarter-pace` checks six, and about 20 others only
  the text, the background and the top border.
- **What:** the short ones would miss a red side border, outline or icon.
- **Fix:** move the general one (`watch-dashboard.spec.ts:98`) to
  `test/e2e/helpers.ts` and use it in the eight. Convert the short ones when their file
  is open: the wider check may find red that is allowed.
- **Overlap:** TASK-234 (`parked-review.spec.ts`).

### TD-65: The browser specs' database wrapper is pasted into 61 files
- **Where:** `withSql` in 38 specs and `db` in 23, eight lines each and the same.
- **Fix:** export one from `test/db.ts`, and use it in new specs. Changing all 61 makes
  CI run every area once, for tidiness only.
- **Overlap:** many tasks add specs; none names the wrapper.

### TD-66: The copy-pass test pins finished wording to 79 source files
- **Where:** `test/copy-pass.test.ts:145-172`
- **What:** for 129 changes made by roadmap 6.27, the new words must still be in the
  exact file that held them then. Moving a message into a shared component turns the
  test red, and the way out is to edit an old record. It covers 16 of TD-33's 27 files.
  Each new mockup screen also needs a line in that record.
- **Fix:** remove that check and the one that lists screens. Keep the check on the rules
  in `docs/04-design.md` § 11. Needs question 8, because it retires part of a check that
  was accepted.
- **Overlap:** none.
- **Done:** roadmap 6.71 (TASK-361). Both checks are gone, and a new screen needs no line in
  the record.

### TD-67: Component tests repeat the same mount and unmount about 40 times
- **Where:** 46 test files make their own root; 14 fake `matchMedia`, and 13 write out
  how to type into a field. `plan-draft-screen` and `surprise-me` share about 30 lines.
- **Fix:** a small `test/mount.tsx`, for new tests. Don't convert the old ones. Keep
  database code out of it: tests are now sorted into groups by whether their own text
  names the test database.
- **Overlap:** the music screens (TASK-231 onward) gain most.

### TD-68: A few checks prove nothing, or break for the wrong reason
- `test/add-book.test.ts:563` searches all of `src/` for one deleted message.
- `test/hardcover-backfill.test.ts:551` checks four files, itself included, for words.
- `test/paste-books.test.tsx:619` and `:645` count exactly 7 and 20 pieces of a mockup,
  so any new frame breaks them.
- **Fix:** remove the first two, and look for "at least one" in the third.
- **Overlap:** none.

## `test`: more on earlier findings

- **TD-48 (books load):** removing it also changes `plan-suggestions`,
  `release-source-migration`, `year-rank-migration`, `books-load`,
  `rebuild-extract-args`, `load-scripts` and `owner-checklist`.
- **TD-33 (error screens):** ten tests look for its class names. Keeping `.plan-error`
  breaks the fewest.

**Clean:** nothing skipped without a reason, no unused fixture, and no snapshot files.
Nearly all the browser suite's fixed waits are there to show that nothing happens.

**Not read in full:** most of the 340 or so files. About 60 were opened, the rest only
searched.

## Running the tools again

- jscpd skips large files unless given `--max-lines 20000 --max-size 5mb`.
- knip reports every `.d.mts` file as unused, which is wrong. It found no unused
  dependency, and eslint no suppression that has lost its reason.
