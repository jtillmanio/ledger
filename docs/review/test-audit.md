# Test audit: tests that still pass when the code is broken

Question for each test: if the code it covers broke, would it still pass?
Method: make one deliberate break in the source, run the named tests, restore.

## Where the audit stands

Every test file is ticked (338 lines, 0 open). 134 findings: P1 35, P2 83, P3 16.

A tick does not mean a file was proven sound:

- About 220 files were only searched: no break was run against them, and many were not read.
- Python and SQL tests (`etl/`) could not be broken: the script runs vitest and Playwright only.
- Browser specs were mostly sampled. Breaks against them are slow and few were run after the first pass.
- The "important behaviour with no test" pass was not done.
- A finding still means the named test files passed; other files were checked only where the finding says so.

## Closing a finding

- The exact edit behind each finding is in `docs/review/test-audit-breaks.md`, by ID.
- All 35 P1s, and the 22 P2s that share their test files, are roadmap 6.63 to 6.68 (TASK-353 to TASK-358).
- The other P2s are fixed by whichever change next touches their code (`CLAUDE.md` § Workflow). P3s are optional.
- **Open** means the entry has no `- Fixed:` line. A fix adds one: `- Fixed: PR #n, <test file> "<test name>"`. The totals above count every finding, fixed or not.
- **Task 6.79 split `src/db/writes.ts`**, so an entry that names it keeps its old path and line. The code of the open ones is now here:
  - `src/db/plan-quarter-writes.ts`: E2-planned-no-figures, U3-carry-order, U3-rest-order-move
  - `src/db/follow-writes.ts`: U3-deck-deleted, U3-deck-sub-order
  - `src/db/comics-writes.ts`: U4-queue-restore-again, U4-queue-lock
  - `src/db/book-read-writes.ts`: U8-rank-deleted, P23-redate-undo-start
  - `src/db/book-status-writes.ts`: P9-pos-undo-status
  - `src/db/book-name-writes.ts`: P9-name-undo-changed, P9-name-undo-taken
  - `src/db/book-shelf-writes.ts`: P24-shelf-desc-undo
- **Task 6.80 split `src/db/queries.ts`** the same way:
  - `src/db/plan-queries.ts`: U3-carried-start, U3-close-deleted, U3-close-order, U3-genres-order, U3-rest-order-get
  - `src/db/book-status-queries.ts`: U3-days-guessed-finish, U3-done-deleted, U3-inflight-deleted
  - `src/db/book-add-queries.ts`: U4-catalog-year, U4-search-removed
  - `src/db/query-parts.ts`: U2-draft-deleted
  - `src/db/plan-recipe-queries.ts`: U2-draft-new-genre-year
  - `src/db/plan-pick-queries.ts`: U2-genre-order
  - `src/db/shared-queries.ts`: U3-parked-title
  - `src/db/grouping-queries.ts`: E2-universe-started-follow-only
  - `src/db/comics-queries.ts`: P30-issue-this-run

## What was checked

- Commit: most jobs ran on `0856870f`. The first 25, from the interrupted session, ran on `2ab0216f` (before #552, #553 and #554).
- `main` has moved since (to `997182fd` at the time of writing, including fixes from the code audit, #565 and #569), so line numbers and some findings may be out of date.
- 117 jobs: 111 still passed, 6 were caught. 107 findings below (P1 31, P2 68, P3 8).
- Dropped: `U8-search-unmount` (a user would notice nothing) and the `-else` follow-up runs, noted on their parent finding.

## Limits

- A finding means **the named test files** passed with the break. Unless it says otherwise, no other file or the full suite was run, so another test may still catch it. Check that before fixing.
- Evidence is each job's recorded reason and break. The test lines were not all re-read in the final pass.
- Severity is a judgement: P1 data lost, history written wrong or a guard open; P2 wrong numbers, order or a dead control; P3 cosmetic or minor. P1 assumes nothing else catches it.
- The areas E1, E4, U1, U5 and U7 had no jobs in the first pass. Their files are on the second checklist below.
- The "important behaviour with no test" pass was not done.

## P1 (31)

### E2-park-writes-dnf

- Files: `test/e2e/quarter-close.spec.ts`; break at `src/db/writes.ts:2700`
- Evidence: quarter-close:203 presses Park but reads the database only after its Undo. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Read book_status after Park, before pressing Undo, and expect parked.
- Fixed: PR #655, test/quarter-close.test.ts "Park writes parked and removes the plan row, and the status route's undo of its change puts both back" (the test already caught it)

### E2-start-drops-plan

- Files: `test/e2e/start-reading.spec.ts`; break at `src/db/writes.ts:453`
- Evidence: start-reading:176 only compares the two books' plan rows, so both gone passes. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Assert both plan rows still exist with their values, not only that they match.
- Fixed: PR #655, test/reading-again.test.ts "starting a planned reread changes no figure: a read in Q1, and one to read in Q3" (the test already caught it)

### E3-second-tap

- Files: `test/e2e/watch-list.spec.ts`, `test/e2e/watch-detail.spec.ts`; break at `src/components/TitleStatus.tsx:134, src/components/SeasonStatus.tsx:53`
- Evidence: untested for seasons: a second tap on a pressed Watched must log no second watch (the film's guard is tested). With the break: 4 passed, 0 failed (baseline 4 passed). A second run of other likely files also passed.
- Fix: Tap a pressed Watched on a season and title and count watch events.
- Fixed: PR #655, test/e2e/watch-list.spec.ts "Watched on S2 from the list writes it on the day picked without a reload, the row's progress moves on, and the toast's Undo puts both back; S1's pressed Watched sends nothing (AC-3)" and test/e2e/watch-detail.spec.ts "marking the season watched appends one watch_events row and the show's sheet moves on; a pressed Watched sends nothing, again logs a rewatch (TASK-192, AC-4)"

### E3-shelf-row-edits

- Files: `test/e2e/title-shelves.spec.ts`; break at `src/components/ShelfTitles.tsx:37, src/components/ShelfTitles.tsx:43`
- Evidence: untested: Remove from shelf and the note edit on a title shelf's page. With the break: 5 passed, 0 failed (baseline 5 passed).
- Fix: Drive Remove from shelf and the note edit, then read the database.
- Fixed: PR #655, test/e2e/title-shelves.spec.ts "a note edited in place is saved on its title, and Remove from shelf takes that title alone off"

### E3-title-controls

- Files: `test/e2e/watch-list.spec.ts`, `test/e2e/watch-detail.spec.ts`; break at `src/components/TitleStatus.tsx:161, src/components/TitleStatus.tsx:175, src/components/WatchWrite.tsx:57`
- Evidence: untested: Dropped on a show, a title's own rating, and the toast when a write fails. With the break: 4 passed, 0 failed (baseline 4 passed).
- Fix: Drive Dropped, the title rating and a failed write; read the database and toast.
- Fixed: PR #655, test/e2e/watch-list.spec.ts "a show's Dropped and its own rating are saved, a second press takes Dropped back, and a write that fails says so with Retry"

### E3-watched-day

- Files: `test/e2e/watch-list.spec.ts`, `test/e2e/watch-detail.spec.ts`; break at `src/components/TitleStatus.tsx:75`
- Evidence: untested: the Watched on day picked in the list or sheet control must be the day logged. With the break: 4 passed, 0 failed (baseline 4 passed). A second run of other likely files also passed.
- Fix: Pick a past day and assert that date on the watch event.
- Fixed: PR #655, test/e2e/watch-list.spec.ts "Watched on S2 from the list writes it on the day picked without a reload, the row's progress moves on, and the toast's Undo puts both back; S1's pressed Watched sends nothing (AC-3)"

### U2-overage-move-year

- Files: `test/plan-acceptance.test.ts`; break at `src/db/writes.ts:2764`
- Evidence: plan-acceptance's overage move has an overage in one year only. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Seed overages in two years, move one, assert the other is untouched.
- Fixed: PR #658, test/plan-acceptance.test.ts "moving one year's overage leaves another year's where it is"

### U2-undo-accept-year

- Files: `test/plan-acceptance.test.ts`; break at `src/db/writes.ts:2505`
- Evidence: plan-acceptance:126 has one accepted year only. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Accept two years, undo one, assert the other survives.
- Fixed: PR #658, test/plan-acceptance.test.ts "undoing one year's acceptance leaves another year's as it was"

### U2-undo-many-dnf

- Files: `test/plan-place-many.test.ts`; break at `src/db/writes.ts:2384`
- Evidence: plan-place-many tests a book read since, never one given up. With the break: 20 passed, 0 failed (baseline 20 passed).
- Fix: Mark a placed book DNF before Undo and assert it stays.
- Fixed: PR #658, test/plan-place-many.test.ts "a To read book was given up"

### U2-undo-many-notes

- Files: `test/plan-place-many.test.ts`; break at `src/db/writes.ts:2397`
- Evidence: plan-place-many:211 tests a rating given since, never a note. With the break: 20 passed, 0 failed (baseline 20 passed).
- Fix: Add a note before Undo and assert it survives.
- Fixed: PR #658, test/plan-place-many.test.ts "the book with no status has a note"

### U3-started-undo-follow

- Files: `test/started-series.test.ts`; break at `src/db/writes.ts:5900`
- Evidence: undo over a follow changed since. With the break: 19 passed, 0 failed (baseline 19 passed).
- Fix: Change the follow before Undo and assert Undo refuses.
- Fixed: PR #658, test/started-series.test.ts "an On deck Undo refuses once the series' follow has been set %s, and writes nothing"

### U4-mark-dead-issue

- Files: `test/placement-progress.test.ts`; break at `src/app/api/progress/issue/route.ts:55`
- Evidence: a placement of a deleted issue can be marked. With the break: 16 passed, 0 failed (baseline 16 passed).
- Fix: Mark a placement of a soft-deleted issue and expect refusal.
- Fixed: PR #649, test/placement-progress.test.ts "will not mark a placement whose %s is removed, and writes nothing"

### U4-mark-dead-run

- Files: `test/placement-progress.test.ts`; break at `src/app/api/progress/issue/route.ts:56`
- Evidence: a placement of a deleted run can be marked. With the break: 16 passed, 0 failed (baseline 16 passed).
- Fix: Mark a placement of a soft-deleted run and expect refusal.
- Fixed: PR #649, test/placement-progress.test.ts "will not mark a placement whose %s is removed, and writes nothing"

### U4-range-401

- Files: `test/range-marking.test.ts`; break at `src/app/api/progress/range/route.ts:23`
- Evidence: the range mark answers without a session. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Post without a session and expect 401 and no rows. Check what src/proxy.ts already covers.
- Fixed: PR #649, test/range-marking.test.ts "answers 401 without a valid session, and writes nothing"

### U4-rule-scoped

- Files: `test/bulk-insert.test.ts`; break at `src/db/writes.ts:1590`
- Evidence: a run-scoped rule stops Always use writing. With the break: 30 passed, 0 failed (baseline 30 passed).
- Fix: Save Always use with a run-scoped rule present; assert that rule is unchanged.
- Fixed: PR #649, test/bulk-insert.test.ts "a rule for one run doesn't stand in for the any-run rule: that is written, the run's own unchanged"

### U4-sheet-dates

- Files: `test/range-sheet.test.tsx`, `test/batch-sheet.test.tsx`; break at `src/components/RangeSheet.tsx:74, src/components/RangeSheet.tsx:74`
- Evidence: the range sheet sends no date and no span. With the break: 32 passed, 0 failed (baseline 32 passed).
- Fix: Assert the request body carries date, and from and to.
- Fixed: PR #649, test/range-sheet.test.tsx "Pick a date sends the day picked" and "Spread over a range sends the day started and the day finished, each as itself"

### U4-sheet-spread-from

- Files: `test/range-sheet.test.tsx`, `test/batch-sheet.test.tsx`; break at `src/components/RangeSheet.tsx:75`
- Evidence: a spread is sent with the finish day as its start. With the break: 32 passed, 0 failed (baseline 32 passed).
- Fix: Use different from and to and assert both.
- Fixed: PR #649, test/range-sheet.test.tsx "Spread over a range sends the day started and the day finished, each as itself"

### U4-spread-middle

- Files: `test/range-marking.test.ts`; break at `src/db/writes.ts:1472`
- Evidence: every placement but the last is dated the start day. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Assert every date across three or more placements.
- Fixed: PR #649, test/range-marking.test.ts "spreads four placements evenly: every date between the two, not only the ends"

### U4-spread-one

- Files: `test/range-marking.test.ts`; break at `src/db/writes.ts:1471`
- Evidence: a one-placement spread gets the start day, not the finish day. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Spread one placement with from before to; expect to.
- Fixed: PR #649, test/range-marking.test.ts "spreads one placement onto the day it was finished, not the day it was started"

### U4-spread-order

- Files: `test/range-marking.test.ts`; break at `src/db/writes.ts:1461`
- Evidence: spread follows placement id, not reading order. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Placements whose sequence opposes their ids; assert dates.
- Fixed: PR #649, test/range-marking.test.ts "spreads in reading order when the placements' ids run the other way"

### U6-cs-author-change

- Files: `test/calibre-sync.test.ts`; break at `src/db/calibre-sync.ts:650`
- Evidence: D-87: Calibre's changed author replaces the Ledger's on a matched book. With the break: 73 passed, 0 failed (baseline 73 passed).
- Fix: Change the Calibre author on a matched book and assert it.
- Fixed: PR #628, test/own-title.test.ts "a book whose name you never typed follows Calibre as now"

### U6-cs-latestreadid

- Files: `test/calibre-sync.test.ts`; break at `src/db/calibre-sync.ts:960`
- Evidence: title says re-dates the latest read; the fixture book has one read, so picking the oldest finish/newest row can't be told apart. With the break: 73 passed, 0 failed (baseline 73 passed).
- Fix: Two reads; assert only the latest is re-dated.
- Fixed: PR #628, test/calibre-sync.test.ts "of two reads, Calibre's date re-dates the latest finish, not the row logged last"

### U6-cs-month-precision

- Files: `test/calibre-sync.test.ts`; break at `src/db/calibre-sync.ts:493`
- Evidence: a Calibre month-and-year finish on a created book must stay approximate. With the break: 73 passed, 0 failed (baseline 73 passed).
- Fix: Month-only finish on a created book; expect approximate.
- Fixed: PR #628, test/calibre-sync.test.ts "a new book's read with a day Calibre calls approximate, a month and year, stays approximate"

### U8-follow-undo-rating

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:186`
- Evidence: a follow undo deletes rows rated or noted since. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Rate and note an album, undo the follow, assert the rows stay.
- Fixed: PR #645, test/music-add.test.ts "the undo refuses, keeping every row, once an album it wrote has %s, though it is still to listen"

### U8-follow-undo-state

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:181`
- Evidence: a follow undo ignores that the follow itself changed since. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Change the follow before Undo; assert Undo refuses.
- Fixed: PR #645, test/music-add.test.ts "the undo refuses, changing nothing, once the follow itself has changed"

### U8-hide-mixed

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:268`
- Evidence: hiding a mix overwrites a listened album. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Hide a mix containing a listened album; assert it is unchanged.
- Fixed: PR #645, test/music-add.test.ts "one listened album among several refuses them all, changing none"

### U8-listen-today-utc

- Files: `test/music-status.test.ts`; break at `src/db/music-writes.ts:480`
- Evidence: a listen left undated uses the UTC day, not Eastern; the test expects today() with no evening clock. With the break: 43 passed, 0 failed (baseline 43 passed).
- Fix: Pass a fixed now in the Eastern evening and assert that date.
- Fixed: PR #645, test/music-status.test.ts "today is the Eastern day in the evening, when UTC is already on the next"

### U8-music-401

- Files: `test/music-status.test.ts`, `test/music-add.test.ts`; break at `src/app/api/music/status/route.ts:29`
- Evidence: the status route writes for a signed-out request. With the break: 67 passed, 0 failed (baseline 67 passed).
- Fix: Post without a session and expect 401 and no write. Check what src/proxy.ts already covers.
- Fixed: PR #645, test/music-status.test.ts "answers 401 for a write, a track's mark or an undo with no valid session, changing nothing"

### U8-reopen-link

- Files: `test/inbox.test.ts`, `test/music-add.test.ts`, `test/watch-add.test.ts`; break at `src/db/writes.ts:1862`
- Evidence: an undo reopens a note something else resolved. With the break: 83 passed, 0 failed (baseline 83 passed).
- Fix: Resolve a note elsewhere, then undo; expect it to stay resolved.
- Fixed: PR #645, test/inbox.test.ts "undoing the add leaves alone a note something else has resolved since"

### U8-resolve-twice

- Files: `test/inbox.test.ts`; break at `src/db/writes.ts:1849`
- Evidence: a note already resolved is resolved again and relinked. With the break: 34 passed, 0 failed (baseline 34 passed).
- Fix: Resolve twice and assert the first link survives.
- Fixed: PR #645, test/books-picked.test.ts "a note resolved already is left as it was, the answer names none, and Undo leaves it resolved (AC-4)" (the test already caught it)

### U8-undo-hide-some

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:291`
- Evidence: undoing a hide after some of the albums moved on. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Move one album on, then undo; expect refusal.
- Fixed: PR #645, test/music-add.test.ts "the undo of several refuses, changing none, once one of them has moved on"

## P2 (68)

### E2-even-all-q1

- Files: `test/e2e/rebalance.spec.ts`; break at `src/lib/plan-rail.ts:355`
- Evidence: rebalance:215 computes its expected Even out figures with evenQuarters itself. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Assert literal Even out figures, not ones computed with evenQuarters.

### E2-plan-page-figures

- Files: `test/e2e/plan-rail.spec.ts`; break at `src/app/books/plan/page.tsx:106, src/lib/plan-rail.ts:199`
- Evidence: plan-rail:641 and :658 match any figure. With the break: 2 passed, 0 failed (baseline 2 passed).
- Fix: Assert the seeded planned and capacity figures, not any number.

### E2-planned-no-figures

- Files: `test/e2e/plan-reminder.spec.ts`; break at `src/db/writes.ts:2541`
- Evidence: plan-reminder reads only quarter_planned.period after Done planning. With the break: 2 passed, 0 failed (baseline 2 passed).
- Fix: Assert books and words in quarter_planned, not only period.

### E2-started-deck-front

- Files: `test/e2e/started-series.spec.ts`; break at `src/db/writes.ts:5709`
- Evidence: started-series:198 says the end of On deck, but On deck is empty when it runs. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Seed a book already On deck so "end of On deck" differs from the front.
- Fixed: PR #658, test/started-series.test.ts "On deck on A puts book 2 at the end of On deck, sets A reading and takes A off the list; its Undo puts back all three" (the test already caught it)

### E2-suggest-least-room

- Files: `test/e2e/plan-sheet.spec.ts`; break at `src/app/books/plan/page.tsx:79`
- Evidence: plan-sheet:338 Suggest the roomiest has one candidate quarter in Q4. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Give Suggest two candidate quarters with different room.

### E2-universe-started-follow-only

- Files: `test/e2e/universes.spec.ts`; break at `src/db/queries.ts:1523, src/db/queries.ts:1534`
- Evidence: universes:126 says Started lists the read ones, but every started universe in the fixture is followed. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Add a started universe that is not followed.

### E3-add-retry-noop

- Files: `test/e2e/watch-add.spec.ts`; break at `src/components/WatchSearch.tsx:181`
- Evidence: title says with Retry; the button is seen, never pressed. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Press Retry and assert the title is added.
- Fixed: PR #645, test/e2e/watch-add.spec.ts "a failed add says so with Retry and leaves the row as it was; Retry adds it (AC-3)"

### E3-franchise-verbs

- Files: `test/e2e/franchise.spec.ts`; break at `src/components/FranchiseEdit.tsx:82, src/components/FranchiseTree.tsx:126, src/components/FranchiseTree.tsx:137, src/components/AddToFranchise.tsx:32`
- Evidence: untested: rename, Unplace, Remove and the add's Undo from the screen. With the break: 3 passed, 0 failed (baseline 3 passed).
- Fix: Drive rename, Unplace, Remove and add-Undo, and read the database.
- Fixed: PR #738, test/watch-taps.test.tsx "Unplace takes the title out of the story order, and Undo puts it back", "Remove takes the title out of the franchise, and Undo puts it back where it was", "adds the title, and Undo takes it out again" and "a new name is saved, and Undo puts the old one back"

### E3-issue-fail-rollback

- Files: `test/e2e/issue-detail.spec.ts`; break at `src/components/IssueRecord.tsx:58`
- Evidence: untested: a mark from the issue sheet that fails goes back to unread. With the break: 2 passed, 0 failed (baseline 2 passed).
- Fix: Fail the write and assert the mark returns to unread.
- Fixed: PR #758, test/failure-lines.test.tsx "a mark from the issue sheet: %s"

### E3-nest-undo

- Files: `test/e2e/franchise.spec.ts`; break at `src/components/FranchiseEdit.tsx:62`
- Evidence: title says nest the franchise, and Undo each; no test undoes a nest. With the break: 3 passed, 0 failed (baseline 3 passed).
- Fix: Press Undo after nesting and read the database.
- Fixed: PR #738, test/watch-taps.test.tsx "goes back with the toast's Undo" (it was there before; the break fails it)

### E3-queue-add-undo

- Files: `test/e2e/queue.spec.ts`; break at `src/components/QueueButton.tsx:48`
- Evidence: untested: Undo after + Up next takes the run off again. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Press Undo after + Up next and assert the queue row is gone.
- Fixed: PR #739, test/reorder-moves.test.tsx "the Undo after + Up next takes the run off again"

### E3-year-counts

- Files: `test/e2e/watch-dashboard.spec.ts`; break at `src/app/watch/page.tsx:109`
- Evidence: comment says three counts, this year's; only the dt labels are read, never the numbers. With the break: 1 passed, 0 failed (baseline 1 passed). A second run of other likely files also passed.
- Fix: Assert the three numbers against seeded watches.
- Fixed: PR #655, test/e2e/watch-dashboard.spec.ts "a show mid-way is in Now once and not in Up next; a show with every season watched is in neither (AC-1)"

### U2-accept-again-total

- Files: `test/plan-acceptance.test.ts`; break at `src/db/writes.ts:2497`
- Evidence: plan-acceptance:106 accepts twice with the same total. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Change the plan between two accepts and expect the new total.
- Fixed: PR #658, test/plan-acceptance.test.ts "accepting again after the plan has grown stores the year's new total, and the year reads settled"

### U2-accept-fits

- Files: `test/plan-acceptance.test.ts`; break at `src/db/writes.ts:2494`
- Evidence: plan-acceptance:140 uses an empty year, so the fits check itself may be untested. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Accept an over-capacity quarter and expect the refusal.
- Fixed: PR #658, test/plan-acceptance.test.ts "has nothing to accept though one of its quarters is over-full: 409, and no row"

### U2-added-eastern

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1596, etl/views.sql:1597`
- Evidence: plan-suggestions:369 says the 90 days are Eastern but every stamp is midday UTC. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Stamp a book near midnight Eastern at the 90-day edge.

### U2-deck-rank

- Files: `test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts`; break at `etl/views.sql:1560`
- Evidence: plan-suggestions has one On deck book; plan-recommended's ids sort like the ordinals. With the break: 75 passed, 0 failed (baseline 75 passed).
- Fix: Two On deck books whose id order opposes their ordinal.

### U2-draft-deleted

- Files: `test/plan-draft.test.ts`; break at `src/db/queries.ts:3462`
- Evidence: the draft's library fixture has no removed book. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Add a soft-deleted book to the draft fixture and expect it absent.

### U2-draft-new-genre-year

- Files: `test/plan-draft.test.ts`; break at `src/db/queries.ts:4000`
- Evidence: plan-draft:736 has no read in the genre from an earlier year. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Add a read in the genre from an earlier year.

### U2-draft-route-drop

- Files: `test/plan-draft.test.ts`; break at `src/app/api/plan/draft/route.ts:61`
- Evidence: no route test sends drop=. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Call the draft route with drop= and assert the book is excluded.
- Fixed: PR #720, test/plan-draft.test.ts "a dropped book is left out of the draft, and of a Swap"

### U2-genre-order

- Files: `test/plan-filters.test.ts`; break at `src/db/queries.ts:3709`
- Evidence: the genre counts' busiest-first order is alphabetical in the fixture too. With the break: 46 passed, 0 failed (baseline 46 passed).
- Fix: Make the busiest genre sort last by name.

### U2-overage-read-year

- Files: `test/plan-acceptance.test.ts`; break at `src/db/queries.ts:2750`
- Evidence: the rebalance sheet's read has an overage in one year only. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Seed overages in two years and assert only one is read.
- Fixed: PR #658, test/capacity.test.ts "plan_overage_on rules the quarter you're in at its days left: 300k fits a whole quarter, not December's 31 days" (the test already caught it) and test/plan-acceptance.test.ts "moving one year's overage leaves another year's where it is"

### U2-page-suggest-past

- Files: `test/plan-page.test.tsx`; break at `src/app/books/plan/page.tsx:77`
- Evidence: plan-page:429 says Suggest skips a past quarter, but the past quarter holds 350k and never has the most room. With the break: 41 passed, 0 failed (baseline 41 passed).
- Fix: Give the past quarter the most room.

### U2-rail-own-capacity

- Files: `test/plan-rail.test.ts`, `test/plan-page.test.tsx`; break at `src/components/PlanRail.tsx:171`
- Evidence: the rail's quarters all have near-equal capacity, so a column laid against Q1's would pass. With the break: 119 passed, 0 failed (baseline 119 passed).
- Fix: Use quarters with clearly different capacities.
- Fixed: PR #753, test/plan-rail.test.ts "hatches a later quarter's book past that quarter's rule, and none a smaller Q1 would have hatched"

### U2-sheet-deleted

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1383`
- Evidence: plan-suggestions:492 may never see a removed book the sheet would otherwise suggest. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Make the removed book one the sheet would otherwise suggest, and assert its absence.

### U2-togo-parked

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1463`
- Evidence: the comment says parked counts; no parked book in the fixtures. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Add a parked book and include it in the expected to-go count.

### U3-carried-start

- Files: `test/quarter-close.test.ts`, `test/quarter-close-screens.test.ts`; break at `src/db/queries.ts:2413`
- Evidence: title: in hand the new quarter BEGAN with; no fixture book started inside the new quarter. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Add a book started inside the new quarter.

### U3-carry-order

- Files: `test/quarter-close.test.ts`, `test/quarter-close-screens.test.ts`, `test/quarter-look-back.test.ts`; break at `src/db/writes.ts:2629`
- Evidence: carry keeps their old order; ids sort the same as ordinals. With the break: 54 passed, 0 failed (baseline 54 passed).
- Fix: Make plan ordinals oppose book ids.

### U3-close-deleted

- Files: `test/quarter-close.test.ts`, `test/quarter-close-screens.test.ts`; break at `src/db/queries.ts:2407`
- Evidence: a removed book in the review (hard rule 4). With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Add a soft-deleted planned book and expect it absent.

### U3-close-order

- Files: `test/quarter-close.test.ts`, `test/quarter-close-screens.test.ts`; break at `src/db/queries.ts:2415`
- Evidence: review lists in plan order; ids sort the same as ordinals. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Make plan ordinals oppose book ids.

### U3-days-guessed-finish

- Files: `test/start-dates.test.ts`, `test/status.test.ts`; break at `src/db/queries.ts:1019`
- Evidence: days taken only between two exact days; only a guessed START is tried. With the break: 85 passed, 0 failed (baseline 85 passed).
- Fix: Add an exact start with a guessed finish; expect no days taken.

### U3-deck-deleted

- Files: `test/on-deck-next.test.ts`; break at `src/db/writes.ts:5648`
- Evidence: a removed next book: no fixture. With the break: 38 passed, 0 failed (baseline 38 passed).
- Fix: Soft-delete the next book and expect the one after.

### U3-deck-sub-order

- Files: `test/on-deck-next.test.ts`; break at `src/db/writes.ts:5626`
- Evidence: subseries next book by its own position; one unread subseries book in the fixture. With the break: 38 passed, 0 failed (baseline 38 passed).
- Fix: Two unread subseries books whose titles oppose their positions.

### U3-done-deleted

- Files: `test/status.test.ts`, `test/start-dates.test.ts`, `test/unlisted.test.ts`; break at `src/db/queries.ts:1023`
- Evidence: a removed read book on Done (hard rule 4). With the break: 106 passed, 0 failed (baseline 106 passed).
- Fix: Add a soft-deleted read book and expect it off Done.

### U3-genres-order

- Files: `test/quarter-look-back.test.ts`; break at `src/db/queries.ts:2502`
- Evidence: title: most read first; the most read is also first by name. With the break: 29 passed, 0 failed (baseline 29 passed).
- Fix: Make the most-read genre sort last by name.

### U3-inflight-deleted

- Files: `test/status.test.ts`, `test/unlisted.test.ts`; break at `src/db/queries.ts:891`
- Evidence: a removed book being read (hard rule 4). With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Add a soft-deleted book being read and expect it absent.

### U3-pace-in-hand

- Files: `test/quarter-pace.test.ts`; break at `etl/views.sql:802`
- Evidence: left to read should count a book in hand. With the break: 12 passed, 0 failed (baseline 12 passed).
- Fix: Add a book in hand to the left-to-read figure.

### U3-parked-title

- Files: `test/parked-review.test.ts`; break at `src/db/queries.ts:2591`
- Evidence: oldest first, then by title: id order equals title order. With the break: 18 passed, 0 failed (baseline 18 passed).
- Fix: Same parked day, titles opposing ids.

### U3-plan-page-carry

- Files: `test/quarter-close-screens.test.ts`, `test/quarter-close.test.ts`; break at `src/app/books/plan/page.tsx:50`
- Evidence: the plan page's render carries: header claims it, only the Inbox and dashboard are rendered. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Render the plan page after a quarter ends and assert the carry.

### U3-rest-order-get

- Files: `test/quarter-pace.test.ts`; break at `src/db/queries.ts:2791`
- Evidence: quarter overage list in the quarter's order; ids sort the same. With the break: 12 passed, 0 failed (baseline 12 passed).
- Fix: Make quarter ordinals oppose book ids.

### U3-rest-order-move

- Files: `test/quarter-pace.test.ts`, `test/reread-on-deck.test.ts`; break at `src/db/writes.ts:2732`
- Evidence: Move the rest keeps their order; ids sort the same. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Make quarter ordinals oppose book ids.

### U3-started-words

- Files: `test/started-series.test.ts`, `test/started-series-screens.test.tsx`; break at `etl/views.sql:1168`
- Evidence: words of the next book. With the break: 26 passed, 0 failed (baseline 26 passed).
- Fix: Assert the next book's words for a counted and a page-only book.
- Fixed: PR #658, test/started-series.test.ts "are its own count when it has one, worked out from its pages when it has only those, and unknown under 50 pages"

### U4-catalog-year

- Files: `test/metron-search.test.ts`; break at `src/db/queries.ts:2064`
- Evidence: the typed volume year does not narrow the catalog. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Two volumes of one series; search with a year and expect one.

### U4-get-order

- Files: `test/bulk-insert.test.ts`; break at `src/db/queries.ts:2012`
- Evidence: GET placements in id order. With the break: 30 passed, 0 failed (baseline 30 passed).
- Fix: Placements whose sequence opposes their ids.
- Fixed: PR #649, test/bulk-insert.test.ts "answers GET in reading order when the placements' ids run the other way"

### U4-match-removed

- Files: `test/bulk-insert.test.ts`; break at `src/db/queries.ts:2027`
- Evidence: the review counts runs the issue was removed from. With the break: 30 passed, 0 failed (baseline 30 passed).
- Fix: Remove a placement, review again, expect that run absent.
- Fixed: PR #649, test/bulk-insert.test.ts "doesn't count a run the issue was removed from among those it's already in"

### U4-max-suggestions

- Files: `test/bulk-parse.test.ts`; break at `src/lib/bulk-parse.ts:21`
- Evidence: no cap on suggested titles. With the break: 37 passed, 0 failed (baseline 37 passed).
- Fix: Offer more than five matches and expect five.

### U4-metron-401

- Files: `test/metron-search.test.ts`; break at `src/app/api/metron/search/route.ts:40`
- Evidence: the search route answers without a session. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Call without a session and expect 401. Check what src/proxy.ts already covers.
- Fixed: PR #665, `test/metron-search.test.ts` "answers 401 and asks Metron nothing when nobody is signed in"

### U4-metron-404

- Files: `test/metron-search.test.ts`; break at `src/lib/metron.ts:131`
- Evidence: a Metron 404 is a failure. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Stub a 404 and assert the result.

### U4-metron-auth

- Files: `test/metron-search.test.ts`; break at `src/lib/metron.ts:58`
- Evidence: wrong Authorization scheme. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Assert the Authorization header on the stubbed call.

### U4-metron-rank

- Files: `test/metron-search.test.ts`; break at `src/lib/issue-search.ts:131`
- Evidence: Metron results not in the asked number order. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Return results out of number order and assert the order.

### U4-metron-year

- Files: `test/metron-search.test.ts`; break at `src/lib/metron.ts:49`
- Evidence: the volume year is not sent to Metron. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Assert series_year_began on the stubbed request.

### U4-onend-fail

- Files: `test/undo.test.tsx`; break at `src/components/Undo.tsx:211`
- Evidence: a failure drops an entry without its onEnd. With the break: 61 passed, 0 failed (baseline 61 passed).
- Fix: Assert the replaced entry's onEnd runs when a failure replaces it.

### U4-onend-notify

- Files: `test/undo.test.tsx`; break at `src/components/Undo.tsx:204`
- Evidence: a notice drops an entry without its onEnd. With the break: 61 passed, 0 failed (baseline 61 passed).
- Fix: Assert the replaced entry's onEnd runs when a notice replaces it.

### U4-queue-restore-again

- Files: `test/run-queue.test.ts`; break at `src/db/writes.ts:2998`
- Evidence: undoing a Remove after re-queuing leaves the run where it is. With the break: 16 passed, 0 failed (baseline 16 passed).
- Fix: Remove, re-queue, Undo; assert the original position.

### U4-rule-order

- Files: `test/bulk-parse.test.ts`; break at `src/lib/bulk-parse.ts:183`
- Evidence: a ranged any-run rule beats the run's own. With the break: 37 passed, 0 failed (baseline 37 passed).
- Fix: A ranged any-run rule against a run's own rule; assert which wins.

### U4-scroll-press

- Files: `test/range-sheet.test.tsx`; break at `src/components/IssueRow.tsx:222, src/components/IssueRow.tsx:348`
- Evidence: a scroll starting on a row opens the range sheet. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Move the pointer or cancel it, advance time, expect no sheet.
- Fixed: PR #649, test/range-sheet.test.tsx "a press that %s opens no sheet"

### U4-search-removed

- Files: `test/metron-search.test.ts`; break at `src/db/queries.ts:2077`
- Evidence: a removed placement still says already in this run. With the break: 22 passed, 0 failed (baseline 22 passed).
- Fix: Search for a removed placement and expect it not flagged.

### U4-soft-ready

- Files: `test/run-readiness.test.ts`; break at `etl/views.sql:144`
- Evidence: an unread soft prerequisite no longer shows. With the break: 4 passed, 0 failed (baseline 4 passed).
- Fix: Fixture with an unread soft prerequisite; assert the readiness value.

### U6-cs-owned-wanted

- Files: `test/calibre-sync.test.ts`; break at `src/db/calibre-sync.ts:986`
- Evidence: a wanted copy must not go out as owned. With the break: 73 passed, 0 failed (baseline 73 passed).
- Fix: A wanted-only copy; expect it not sent as owned.
- Fixed: PR #628, test/book-copies.test.ts "neither a paste's review nor the sync's #owned counts it"

### U6-cs-start-after

- Files: `test/calibre-sync.test.ts`; break at `src/db/calibre-sync.ts:915`
- Evidence: a Calibre date before the read's start is noted, not a failed sync; no test has a started read. With the break: 73 passed, 0 failed (baseline 73 passed).
- Fix: Started read with an earlier Calibre finish; expect a note, not a failure.
- Fixed: PR #628, test/calibre-sync.test.ts "a Calibre date before the read's start is noted, and the sync still runs"

### U8-artist-update

- Files: `test/musicbrainz.test.ts`, `test/music-add.test.ts`; break at `src/db/music-catalog.ts:59`
- Evidence: adding an artist again does not refresh their facts. With the break: 52 passed, 0 failed (baseline 52 passed).
- Fix: Re-add an artist with changed facts and assert the update.
- Fixed: PR #645, test/musicbrainz.test.ts "adding an artist again updates every fact MusicBrainz has changed, on the same row"

### U8-follow-list-order

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:155`
- Evidence: the trim list is not in release order. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Albums whose release order opposes their ids.
- Fixed: PR #645, test/music-add.test.ts "answers the albums in release order, not their ids' order"

### U8-followed-deleted

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:232`
- Evidence: a removed artist still reads as followed in the search. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Soft-delete the artist and expect not followed.
- Fixed: PR #645, test/music-add.test.ts "a followed artist since removed answers as not followed"

### U8-last-run-order

- Files: `test/inbox.test.ts`; break at `src/db/queries.ts:2158`
- Evidence: the run a comics note resolves to is the oldest dated read, not the latest. With the break: 34 passed, 0 failed (baseline 34 passed).
- Fix: Two dated reads in different runs; expect the latest.
- Fixed: PR #645, test/inbox.test.ts "of two runs with a dated read, a comics note goes to the later read's, whichever was marked first"

### U8-lucene

- Files: `test/musicbrainz.test.ts`, `test/music-add.test.ts`; break at `src/lib/musicbrainz.ts:279`
- Evidence: search text is sent unescaped, so AC/DC or a ? breaks the query. With the break: 52 passed, 0 failed (baseline 52 passed).
- Fix: Search AC/DC and assert the escaped query.
- Fixed: PR #645, test/musicbrainz.test.ts "a name with Lucene's special characters is asked for as text"

### U8-note-too-long

- Files: `test/inbox.test.ts`, `test/inbox.test.tsx`; break at `src/lib/inbox.ts:34`
- Evidence: a note over the limit is not refused. With the break: 34 passed, 0 failed (baseline 34 passed).
- Fix: Send MAX_NOTE + 1 characters and expect refusal.
- Fixed: PR #645, test/inbox.test.ts "refuses a note one character too long, writing nothing, and takes one at the limit"

### U8-rank-deleted

- Files: `test/year-rank.test.ts`, `test/top-books.test.tsx`; break at `src/db/writes.ts:1086`
- Evidence: a removed book still holds a place when a year is renumbered. With the break: 59 passed, 0 failed (baseline 59 passed).
- Fix: Renumber a year containing a soft-deleted book.

### U8-tracks-removed-album

- Files: `test/music-add.test.ts`; break at `src/db/music-writes.ts:341`
- Evidence: a removed album still loads and writes tracks. With the break: 24 passed, 0 failed (baseline 24 passed).
- Fix: Load tracks for a soft-deleted album; expect none written.
- Fixed: PR #645, test/music-add.test.ts "404s a removed album, asking MusicBrainz nothing and writing no track"

### U8-tracks-update

- Files: `test/musicbrainz.test.ts`, `test/music-add.test.ts`; break at `src/db/music-catalog.ts:109`
- Evidence: a re-read of an album does not update its stored tracks. With the break: 52 passed, 0 failed (baseline 52 passed).
- Fix: Re-read an album with a changed title; assert the stored row.
- Fixed: PR #645, test/musicbrainz.test.ts "a re-read writes what MusicBrainz has changed about a track onto its row"

## P3 (8)

### E2-pace-text

- Files: `test/e2e/quarter-pace.spec.ts`; break at `src/lib/plan-rail.ts:270`
- Evidence: quarter-pace:105 builds its expected text with paceText itself. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Assert a literal pace sentence, not one built with paceText.

### E2-universe-page-nav

- Files: `test/e2e/universes.spec.ts`; break at `src/components/nav/items.ts:70`
- Evidence: universes:194 title says a universe's own page is not the list; the body never opens one. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Open a universe page and assert the list is not marked current.

### E3-pager-touch

- Files: `test/e2e/queue.spec.ts`; break at `src/components/useShelfPager.ts:23`
- Evidence: title: with touch the pager never renders however many are queued; the project is 390px wide, where the 1024px test hides it anyway. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Run a touch project at 1024px or wider and expect no pager.

### E3-rate-retry-once

- Files: `test/e2e/watch-add.spec.ts`; break at `src/components/WatchSearch.tsx:120`
- Evidence: title says retries once; the second answer succeeds, so an endless retry isn't seen. With the break: 1 passed, 0 failed (baseline 1 passed).
- Fix: Fail both rating calls and count the requests.

### E3-seasons-fail-writes

- Files: `test/e2e/check-new-seasons.spec.ts`; break at `src/db/watch-seasons.ts:131`
- Evidence: title says a failed check writes nothing; the route is answered by the test, so the database check can't fail. With the break: 1 passed, 0 failed (baseline 1 passed). A second run of other likely files also failed, so something else catches it.
- Fix: Fail the check behind the real route (stub TMDB, not the route) before reading the database.

### U4-next-ms

- Files: `test/mark-button.test.tsx`; break at `src/components/MarkButton.tsx:7`
- Evidence: the next label arrives at 5s. With the break: 9 passed, 0 failed (baseline 9 passed).
- Fix: Advance fake timers 1300ms and expect the next label.

### U4-queue-lock

- Files: `test/run-queue.test.ts`; break at `src/db/writes.ts:2898`
- Evidence: queue writes take no lock. With the break: 16 passed, 0 failed (baseline 16 passed).
- Fix: Run two queue writes concurrently and assert the order stays consistent.

### U8-emeter-colour

- Files: `test/progress-rows.test.tsx`, `test/progress-page.test.ts`, `test/check-tokens.test.ts`, `test/control-states.test.ts`; break at `src/app/globals.css:2994`
- Evidence: the progress meter is not --ready. With the break: 150 passed, 0 failed (baseline 150 passed).
- Fix: Assert the meter rule uses --ready.

## Second pass: files from the checklist

Run on `e441d8a3`. Each file was searched for weak tests and only those were read, so a tick means "searched and sampled", not "every test read". The same limits apply as above.

### N1-add-undo-notes (P1)

- Files: `test/add-book.test.ts`; break at `src/db/writes.ts:4383`
- Evidence: add undo is tried with a rating given since, never a note. With the break: 92 passed, 0 failed (baseline 92 passed).
- Fix: Add a note to the added book's status, undo, expect 409 and the note kept.
- Fixed: PR #629, test/year-rank.test.ts "a noted book keeps its row through Add to Someday's undo, which deletes a bare to_read row" (the test already caught it)

### N1-add-undo-shelved (P1)

- Files: `test/add-book.test.ts`; break at `src/db/writes.ts:4445`
- Evidence: no add-undo test puts the created book on a shelf since. With the break: 92 passed, 0 failed (baseline 92 passed).
- Fix: Add a book to Someday, put it on a shelf, undo, expect 409 and the book kept.
- Fixed: PR #629, test/add-book.test.ts "refuses, keeping the book, once a Someday add's book is on a shelf"

### N1-add-undo-planned (P2)

- Files: `test/add-book.test.ts`; break at `src/db/writes.ts:4445`
- Evidence: no add-undo test plans the created book since. With the break: 92 passed, 0 failed (baseline 92 passed).
- Fix: Add a book to a shelf, plan it, undo, expect 409. (For a Someday add an earlier plan check already refuses.)
- Fixed: PR #629, test/add-book.test.ts "refuses, changing nothing, once a shelf add's book is in the plan"

### P3-draft-over-empty (P3)

- Files: `test/plan-draft.test.ts`; break at `src/lib/plan-draft.ts:250`
- Evidence: over is null with nothing picked. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Draft with a negative room and nothing kept; expect over to be null.

### P4-sugg-release-today (P2)

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1532`
- Evidence: a book out today is not coming out; no fixture releases today. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: A release dated today; expect it not under Coming out.

### P4-sugg-fav-deleted (P2)

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1549`
- Evidence: a removed favourite still recommends (soft delete). With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Soft-delete a ranked favourite and expect no Like suggestion from it.

### P4-sugg-togo-deleted (P2)

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1524`
- Evidence: a removed earlier book counts towards to-go. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: Soft-delete an earlier unread book and assert the to-go count.

### P4-sugg-ondeck-status (P2)

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1626`
- Evidence: an On deck book you are reading or parked is not suggested. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: An On deck book now being read or parked; expect it absent.

### P4-sugg-page-floor (P3)

- Files: `test/plan-suggestions.test.ts`; break at `etl/views.sql:1440`
- Evidence: a page count under 50 is no word estimate. With the break: 62 passed, 0 failed (baseline 62 passed).
- Fix: A book with 10 pages and no word count; expect no estimate.

### P5-settings-401 (P2)

- Files: `test/settings.test.tsx`; break at `src/app/api/settings/route.ts:25`
- Evidence: the settings tests always mock a signed-in user; the write route's guard is not tried. With the break: 30 passed, 0 failed (baseline 30 passed).
- Fix: Mock a signed-out request and expect 401 and no row. src/proxy.ts also gates the route.
- Fixed: PR #665, `test/settings.test.tsx` "answers 401 and writes no row when nobody is signed in"

### P6-unlisted-genres (P2)

- Files: `test/unlisted.test.ts`; break at `src/db/queries.ts:1407`
- Evidence: genre chips do not count Unlisted or Parked books. With the break: 21 passed, 0 failed (baseline 21 passed).
- Fix: Give an Unlisted book a genre of its own and assert the genre chips do not list or count it.
- Fixed: PR #735, test/queries.test.ts "draws a chip for each top-level genre of the listed books, most books first, Unlisted books making none (AC-2)" and test/parked.test.ts "listBooks({ status: 'parked' }) returns exactly the parked books; Everything and the genre chips none" (the tests already caught it)

### P7-copy-undo-notes (P1)

- Files: `test/book-copies.test.ts`; break at `src/db/writes.ts:5432`
- Evidence: Undo of Got it must leave an Unlisted status you have since rated or dated; with the rating, finish date and start date guards dropped, every test passes. With the break: 47 passed, 0 failed (baseline 47 passed).
- Fix: Rate and date the Unlisted status after Got it, undo, expect 409 and the status kept.
- Fixed: PR #629, test/collection.test.ts "its Undo refuses, changing nothing, once it has a finish date" (the note, rating and start-date guards were already caught by its "once you wrote a note on it", "once you rated it" and "once it has a start")

### P7-shelf-undo-followed (P2)

- Files: `test/title-shelves.test.ts`; break at `src/db/title-shelf-writes.ts:190`
- Evidence: Undo of an add that made a shelf must keep the shelf once you have followed it. With the break: 47 passed, 0 failed (baseline 47 passed).
- Fix: Follow the new shelf, undo the add, expect refusal.

### P8-add-undo-film-event (P1)

- Files: `test/watch-status.test.ts`, `test/watch-add.test.ts`; break at `src/db/watch-writes.ts:533`
- Evidence: undo of an added film refuses once it was watched again. With the break: 44 passed, 0 failed (baseline 44 passed).
- Fix: Add a watched film, log a rewatch that leaves the row unchanged, undo the add, expect 409.
- Fixed: PR #645, test/watch-add.test.ts "a film's undo refuses once a rewatch is logged on it, though the row is unchanged"

### P8-watch-future (P2)

- Files: `test/watch-status.test.ts`, `test/watch-add.test.ts`; break at `src/db/watch-writes.ts:198`
- Evidence: a watch day can't be after today. With the break: 44 passed, 0 failed (baseline 44 passed).
- Fix: Send tomorrow as watchedOn and expect 400 with nothing written.
- Fixed: PR #645, test/watch-status.test.ts "the write itself refuses tomorrow as a watch day, by the Eastern calendar, and writes nothing"

### P9-pos-undo-status (P3)

- Files: `test/book-position.test.ts`; break at `src/db/writes.ts:1379`
- Evidence: undo of a position refuses once the book is no longer in progress. With the break: 19 passed, 0 failed (baseline 19 passed).
- Fix: Set a position, mark the book DNF, undo the position, expect 409.

### P9-name-undo-changed (P2)

- Files: `test/book-name.test.ts`; break at `src/db/writes.ts:4248`
- Evidence: undo of a rename refuses once only a by-hand flag or the author changed since. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Change only the author after a rename, undo, expect refusal.

### P9-name-undo-taken (P2)

- Files: `test/book-name.test.ts`; break at `src/db/writes.ts:4253`
- Evidence: undo of a rename refuses when another book has taken the old name. With the break: 15 passed, 0 failed (baseline 15 passed).
- Fix: Give another book the old name, undo the rename, expect refusal.

### P13-seasons-gone (P3)

- Files: `test/watch-refresh.test.ts`; break at `src/db/watch-seasons.ts:85`
- Evidence: a show removed during the check is not written. With the break: 19 passed, 0 failed (baseline 19 passed).
- Fix: Remove the show while the TMDB read is pending and assert nothing is written.

### P15-login-next (P2)

- Files: `test/calibre-sync-command.test.ts`, `test/login-delay.test.ts`; break at `src/app/api/login/route.ts:34`
- Evidence: No test says where sign-in may send you through next. With the break: 19 passed, 0 failed (baseline 19 passed).
- Fix: Assert where each kind of next value lands after a correct passcode.
- Fixed: PR #624, `test/login-redirect.test.ts` "goes home instead of …"

### P15-login-httponly (P2)

- Files: `test/calibre-sync-command.test.ts`, `test/login-delay.test.ts`; break at `src/app/api/login/route.ts:36`
- Evidence: No test checks the session cookie flags (HttpOnly, Secure). With the break: 19 passed, 0 failed (baseline 19 passed).
- Fix: Assert the cookie is HttpOnly, Secure and SameSite=Lax.
- Fixed: PR #624, `test/login-redirect.test.ts` "sets the session cookie HttpOnly, Secure and SameSite=Lax"

### P17-parse-long (P3)

- Files: `test/book-parse.test.ts`; break at `src/lib/book-parse.ts:63`
- Evidence: an over-long author or series is flagged, not only a title. With the break: 25 passed, 0 failed (baseline 25 passed).
- Fix: Paste a line with a 301-character author and another with a long series; expect too_long.

### P18-mig-new-nodown (P3)

- Files: `test/migrations-check.test.ts`; break at `scripts/lib/migrations.mjs:106`
- Evidence: a new destructive migration without a down file is labelled so. With the break: 12 passed, 0 failed (baseline 12 passed).
- Fix: Describe a destructive migration with no down tag and expect the NO down file label.

### P23-redate-undo-start (P2)

- Files: `test/reading-log.test.ts`; break at `src/db/writes.ts:828`
- Evidence: Undo of a start re-date on a book in progress must refuse once the start has changed again. With the break: 121 passed, 0 failed (baseline 121 passed).
- Fix: Re-date a start twice, undo the first, expect 409.

### P24-shelf-desc-undo (P2)

- Files: `test/shelves.test.ts`; break at `src/db/writes.ts:5015`
- Evidence: Undo of a shelf description must refuse once it has been changed again. With the break: 86 passed, 0 failed (baseline 86 passed).
- Fix: Change the description twice, undo the first, expect 409.

### P25-finish-order (P3)

- Files: `test/finish-series.test.ts`; break at `src/lib/finish-series.ts:140`
- Evidence: A split that sends the same book twice must be refused. With the break: 51 passed, 0 failed (baseline 51 passed).
- Fix: Send a split with a repeated id and expect refusal.

### P30-issue-this-run (P3)

- Files: `test/issue-detail-query.test.ts`; break at `src/db/queries.ts:564`
- Evidence: An issue opened from a run lists that run first. With the break: 6 passed, 0 failed (baseline 6 passed).
- Fix: Give an issue two placements whose titles sort against the order, and assert the current run is first.

## Files to review next: weak patterns

A text scan of `test/` for weak assertions (`toBeDefined`, truthy checks, `toHaveCount(0)`, `not.toContain`, `expect` inside `if` or loops, swallowed errors). Files touching database writes, undo, plan or Calibre come first. These are **leads, not findings**: many loops and absence checks are correct.

- [x] `test/e2e/plan-sheet.spec.ts` (db-write, undo, plan): expect-in-if/loop ×87 (L257, L270, L360); count0 ×60 (L262, L268, L270); not.toContain ×3 (L394, L1462, L1554); truthy ×1 (L585)
  - Sampled the stretch-year, Not now and Unlisted tests: they check the database or the screen properly. No new finding (see E2-suggest-least-room).
- [x] `test/e2e/book-detail.spec.ts` (db-write, undo, plan, calibre): expect-in-if/loop ×66 (L190, L191, L192); count0 ×25 (L200, L201, L219); not.toContain ×4 (L582, L701, L830)
  - Sampled the note, copy and shelf tests: each reads the stored rows after Undo. No finding.
- [x] `test/add-book.test.ts` (db-write, undo, plan, calibre): count0 ×2 (L170, L861); expect-in-if/loop ×70 (L307, L498, L499); not.toContain ×12 (L434, L447, L470)
  - Three add-undo guards untested: N1-add-undo-notes, -shelved, -planned. The read-since guard is caught.
- [x] `test/nav-items.test.tsx` (plan): expect-in-if/loop ×103 (L66, L68, L87); not.toContain ×31 (L68, L287, L299); count0 ×7 (L88, L269, L291); toBeDefined ×1 (L722)
  - Sampled the current-item, disabled-item and unbuilt-screen tests: exact lists and counts, with positive checks beside the absence checks. No finding.
- [x] `test/e2e/books-dashboard.spec.ts` (db-write, undo, plan): not.toContain ×1 (L290); expect-in-if/loop ×68 (L296, L308, L313); count0 ×32 (L341, L385, L401); truthy ×2 (L1399, L1498)
  - Sampled the Now, Plan and Start tests. No finding. Minor, unproven: the Listening Undo test does not re-check started_on.
- [x] `test/e2e/mockup-tablet.spec.ts` (plan, calibre): expect-in-if/loop ×70 (L73, L74, L75); not.toContain ×16 (L173, L174, L205); toBeDefined ×4 (L198, L214, L560); swallowed ×6 (L275, L276, L277)
  - Checks the design mockup, not app source, so there is no user-facing break to try. No finding.
- [x] `test/e2e/quarter-close.spec.ts` (db-write, undo, plan): expect-in-if/loop ×67 (L141, L142, L143); not.toContain ×4 (L146, L147, L157); count0 ×8 (L179, L231, L232)
  - Sampled the verbs, Undo, Inbox and plan-due tests: they read plan rows and status after each step. No new finding (see E2-park-writes-dnf).
- [x] `test/e2e/shell.spec.ts` (db-write): expect-in-if/loop ×92 (L48, L57, L61); not.toContain ×1 (L120); count0 ×16 (L392, L464, L465); truthy ×1 (L647)
  - Searched: layout, navigation and accessibility checks with no data writes. No finding.
- [x] `test/e2e/started-series.spec.ts` (db-write, undo, plan): expect-in-if/loop ×59 (L172, L173, L174); count0 ×10 (L192, L193, L209)
  - Sampled the flagged error-state test; it checks the alert and retry button. No finding.
- [x] `test/e2e/status.spec.ts` (db-write, undo, plan, calibre): count0 ×22 (L104, L252, L350); expect-in-if/loop ×39 (L164, L175, L176); not.toContain ×3 (L358, L532, L587)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/e2e/parked-review.spec.ts` (db-write, undo, plan): count0 ×19 (L183, L188, L209); expect-in-if/loop ×46 (L305, L308, L311)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/plan-draft.test.ts` (db-write, undo, plan): expect-in-if/loop ×47 (L104, L128, L129); truthy ×1 (L128); not.toContain ×3 (L131, L520, L521)
  - Six breaks in the draft logic: five caught, one not (P3-draft-over-empty). Strong.
- [x] `test/e2e/settings.spec.ts` (db-write, undo, plan): expect-in-if/loop ×40 (L76, L78, L79); count0 ×6 (L80, L94, L499); truthy ×1 (L532); not.toContain ×5 (L989, L1006, L1118)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/e2e/thumb-bar.spec.ts` (db-write, undo, plan): expect-in-if/loop ×44 (L70, L71, L74); count0 ×5 (L105, L112, L214)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/e2e/plan-reminder.spec.ts` (db-write, undo, plan): expect-in-if/loop ×42 (L157, L159, L160); toBeDefined ×1 (L188); not.toContain ×2 (L224, L284); count0 ×5 (L225, L262, L268)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/mockup-copies.test.ts` (undo, plan): expect-in-if/loop ×43 (L65, L68, L69); toBeDefined ×6 (L95, L119, L146); not.toContain ×13 (L127, L129, L148)
  - Checks the design mockup, not app source, so there is no user-facing break to try. No finding.
- [x] `test/e2e/watch-detail.spec.ts` (db-write): expect-in-if/loop ×55 (L196, L197, L198); count0 ×9 (L197, L198, L259); truthy ×1 (L309); toBeDefined ×1 (L403)
  - Searched: the flagged tests are not-found, floor and motion checks. No finding.
- [x] `test/plan-suggestions.test.ts` (db-write, plan, calibre): not.toContain ×37 (L141, L152, L153); expect-in-if/loop ×23 (L153, L210, L211); toBeDefined ×1 (L361); truthy ×1 (L896)
  - Seven breaks in the suggestion function: two caught, five not.
- [x] `test/mockup-plan-sheet.test.ts` (db-write, undo, plan): expect-in-if/loop ×35 (L62, L82, L83); not.toContain ×13 (L84, L143, L171); toBeDefined ×2 (L231, L276)
  - Checks the design mockup, not app source, so there is no user-facing break to try. No finding.
- [x] `test/e2e/top-books.spec.ts` (db-write, undo, plan): expect-in-if/loop ×33 (L152, L231, L270); count0 ×15 (L176, L337, L353); truthy ×1 (L651)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/e2e/calibre-page.spec.ts` (db-write, undo, calibre): count0 ×9 (L186, L187, L329); expect-in-if/loop ×33 (L203, L204, L238); not.toContain ×3 (L259, L324, L559)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/mockup-album-shaping.test.ts` (undo): toBeDefined ×3 (L45, L184, L227); expect-in-if/loop ×46 (L92, L93, L100); not.toContain ×13 (L121, L141, L142)
  - Checks the design mockup, not app source, so there is no user-facing break to try. No finding.
- [x] `test/mockup-artist-lists.test.ts` (db-write, undo): expect-in-if/loop ×38 (L119, L126, L127); not.toContain ×10 (L158, L164, L165); toBeDefined ×3 (L262, L284, L309)
  - Checks the design mockup, not app source, so there is no user-facing break to try. No finding.
- [x] `test/e2e/progress.spec.ts` (db-write, undo, plan): count0 ×26 (L239, L240, L241); expect-in-if/loop ×20 (L282, L366, L407); not.toContain ×1 (L302)
  - Sampled: it checks stored values as well as the screen. No finding.
- [x] `test/add-book-sheet.test.tsx` (db-write, undo, plan, calibre): truthy ×5 (L169, L547, L548); not.toContain ×5 (L181, L775, L798); count0 ×6 (L403, L406, L411); expect-in-if/loop ×12 (L494, L510, L855); toBeDefined ×10 (L609, L1010, L1022)
  - Searched only: tests assert the exact requests sent and the screen. No break run.
- [x] `test/settings.test.tsx` (db-write, undo, plan): count0 ×9 (L71, L87, L135); expect-in-if/loop ×22 (L117, L132, L133); not.toContain ×7 (L304, L305, L306); toBeDefined ×2 (L398, L400)
  - Bounds and bad input are well tested. The sign-in guard is not (P5-settings-401).
- [x] `test/e2e/follows.spec.ts` (db-write, undo, plan): expect-in-if/loop ×22 (L169, L170, L180); count0 ×12 (L247, L252, L258); not.toContain ×3 (L296, L358, L484); truthy ×1 (L460)
  - Searched only: the flagged titles are error-state, layout or accessibility checks, and no test was read in full.
- [x] `test/perf.test.ts` (db-write, plan, calibre): not.toContain ×18 (L93, L141, L144); toBeDefined ×5 (L357, L358, L512); expect-in-if/loop ×19 (L664, L665, L666)
  - Two breaks in the gate logic, both caught. Strong.
- [x] `test/e2e/plan-rail.spec.ts` (db-write, plan, calibre): count0 ×15 (L115, L194, L229); expect-in-if/loop ×22 (L213, L253, L254); not.toContain ×1 (L356)
  - Searched only: the flagged titles are error-state, layout or accessibility checks, and no test was read in full. See E2-plan-page-figures.
- [x] `test/e2e/watch-dashboard.spec.ts` (db-write, undo): count0 ×10 (L131, L134, L136); not.toContain ×3 (L137, L175, L356); expect-in-if/loop ×27 (L182, L320, L326)
  - Searched only: the flagged titles are error-state, layout or accessibility checks, and no test was read in full. See E3-year-counts.
- [x] `test/e2e/watch-list.spec.ts` (db-write, undo): count0 ×4 (L129, L329, L400); expect-in-if/loop ×30 (L137, L208, L209); truthy ×1 (L480)
  - Searched only: the flagged titles are error-state, layout or accessibility checks, and no test was read in full. See E3-second-tap.
- [x] `test/e2e/plan-picker.spec.ts` (db-write, undo, plan): swallowed ×1 (L182); count0 ×17 (L197, L258, L308); expect-in-if/loop ×17 (L200, L211, L293); not.toContain ×2 (L321, L426)
  - Searched only: the flagged titles are error-state, layout or accessibility checks, and no test was read in full.
- [x] `test/e2e/plan-quarters.spec.ts` (db-write, plan): count0 ×7 (L61, L85, L133); expect-in-if/loop ×27 (L79, L80, L85); not.toContain ×1 (L165)
  - Searched only: nothing flagged, no test read. No break run.
- [x] `test/unlisted.test.ts` (db-write, undo, plan): expect-in-if/loop ×26 (L161, L164, L165)
  - Three breaks: the library list is caught, a re-plan is caught by plan-period.test.ts, the genre counts are not (P6-unlisted-genres).
- [x] `test/e2e/series.spec.ts` (db-write, undo, plan): count0 ×20 (L204, L229, L309); not.toContain ×2 (L343, L344); expect-in-if/loop ×14 (L423, L427, L649)
  - Searched only: the flagged titles are layout, floor or screen checks, and no test was read in full.
- [x] `test/e2e/book-list-search.spec.ts` (db-write, plan): expect-in-if/loop ×25 (L190, L191, L194); count0 ×6 (L191, L197, L209)
  - Searched only: the flagged titles are layout, floor or screen checks, and no test was read in full.
- [x] `test/e2e/library-genres.spec.ts` (db-write, calibre): expect-in-if/loop ×24 (L93, L96, L97); truthy ×1 (L144); count0 ×6 (L220, L246, L286)
  - Searched only: the flagged titles are layout, floor or screen checks, and no test was read in full.
- [x] `test/e2e/library-owned.spec.ts` (db-write, undo, calibre): count0 ×4 (L88, L195, L269); expect-in-if/loop ×22 (L227, L228, L229)
  - Searched only: the flagged titles are layout, floor or screen checks, and no test was read in full.
- [x] `test/mockup-music.test.ts` (db-write, undo): expect-in-if/loop ×24 (L91, L97, L98); not.toContain ×6 (L124, L125, L127); toBeDefined ×2 (L179, L196)
  - Checks the design mockup, not app source. No finding.
- [x] `test/plan-page.test.tsx` (db-write, undo, plan, calibre): expect-in-if/loop ×13 (L117, L127, L219); toBeDefined ×5 (L145, L192, L306); not.toContain ×3 (L211, L485, L624); count0 ×8 (L305, L442, L443)
  - Searched only. See U2-page-suggest-past and U3-plan-page-carry.

### Areas with no jobs in the first pass

Added after the first 40: every file of E1, E4, U1, U5 and U7, database writes first.

- [x] `test/books-dashboard.test.ts`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/paste-books.test.tsx`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/books-bulk.test.ts`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/book-detail.test.tsx`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/book-copies.test.ts`
  - Four breaks in the copy undos: three caught, one not (P7-copy-undo-notes).
- [x] `test/library-page.test.tsx`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/title-shelves.test.ts`
  - Three breaks in the shelf undos: two caught, one not (P7-shelf-undo-followed).
- [x] `test/books-picked.test.ts`
  - Searched only: tests flagged here assert the response or the screen, and no break was run.
- [x] `test/watch-add.test.ts`
  - Add undo: season and count guards are caught, the film re-watch guard is not (P8-add-undo-film-event).
- [x] `test/book-copies-ui.test.tsx`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/franchises.test.ts`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/load-scripts.test.ts`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/watch-detail.test.tsx`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/watch-views.test.ts`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/watch-status.test.ts`
  - The newest-watch undo guard is caught. A future watch day is not refused by any test (P8-watch-future).
- [x] `test/schema-additions.test.ts`
  - Searched only: flagged tests assert the response or stored rows, and no break was run.
- [x] `test/person.test.ts`
  - Searched only: flagged tests assert stored rows or the response, and no break was run.
- [x] `test/queries.test.ts`
  - Searched only: nothing flagged.
- [x] `test/query-budget.test.ts`
  - Searched only: nothing flagged.
- [x] `test/watch-parked.test.ts`
  - Searched only: flagged tests assert stored rows or the response, and no break was run.
- [x] `test/book-position.test.ts`
  - The position undo does not test a book that left progress (P9-pos-undo-status).
- [x] `test/book-name.test.ts`
  - Four breaks: the spelling and Keep mine guards are caught, two undo guards are not.
- [x] `test/library-sort.test.ts`
  - Searched only: flagged tests assert stored rows or the response, and no break was run.
- [x] `test/genre-drop-migration.test.ts`
  - Searched only: nothing flagged.
- [x] `test/book-detail-query.test.ts`
  - Searched only: no break run.
- [x] `test/watch-list.test.ts`
  - The removed-title filter is caught. No finding.
- [x] `test/last-run.test.ts`
  - Searched only: no break run.
- [x] `test/export-tables.test.ts`
  - Searched only: no break run.
- [x] `test/book-copies-migration.test.ts`
  - Searched only: no break run.
- [x] `test/books-load.test.ts`
  - Searched only: no break run.
- [x] `test/health.test.ts`
  - Widening the passcode gate is caught. No finding.
- [x] `test/release-source-migration.test.ts`
  - Searched only: no break run.
- [x] `test/e2e/releases.spec.ts`
  - Sampled: it checks the stored rows as well as the screen. No finding.
- [x] `test/e2e/book-search.spec.ts`
  - Searched only: the flagged tests are floor, motion or gesture checks. No break run.
- [x] `test/e2e/shelves.spec.ts`
  - Sampled: it checks the stored rows as well as the screen. No finding.
- [x] `test/e2e/dashboard-covers.spec.ts`
  - Searched only: nothing flagged.
- [x] `test/e2e/reorder-drag.spec.ts`
  - Searched only: the flagged tests are floor, motion or gesture checks. No break run.
- [x] `test/e2e/start-dates.spec.ts`
  - Sampled: it checks the stored rows as well as the screen. No finding.
- [x] `test/e2e/author-universe.spec.ts`
  - Searched only: the flagged tests are floor, motion or gesture checks. No break run.
- [x] `test/e2e/listen-queue.spec.ts`
  - Sampled: it checks the stored rows as well as the screen. No finding.
- [x] `test/e2e/new-shelf.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/add-books-owned.spec.ts`
  - Sampled: it checks stored rows or the exact screen after Undo. No finding.
- [x] `test/e2e/parked.spec.ts`
  - Sampled: it checks stored rows or the exact screen after Undo. No finding.
- [x] `test/e2e/audiobooks.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/paste-books.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/past-read.spec.ts`
  - Sampled: it checks stored rows or the exact screen after Undo. No finding.
- [x] `test/e2e/dnf-reason.spec.ts`
  - Sampled: it checks stored rows or the exact screen after Undo. No finding.
- [x] `test/e2e/book-position.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/collection.spec.ts`
  - Searched only: no break run.
- [x] `test/ci-scope.test.ts`
  - Searched only: no break run.
- [x] `test/watch-dashboard.test.ts`
  - Searched only: no break run.
- [x] `test/tmdb.test.ts`
  - Searched only: no break run.
- [x] `test/watch-filters.test.ts`
  - Searched only: no break run.
- [x] `test/where-to-watch.test.ts`
  - Three breaks in the provider refresh, all caught. Strong.
- [x] `test/watch-refresh.test.ts`
  - Three breaks in the season check: two caught, one not (P13-seasons-gone).
- [x] `test/watch-schema.test.ts`
  - Searched only: no break run.
- [x] `test/e2e-shards.test.ts`
  - Searched only: no break run.
- [x] `test/dates-eastern.test.ts`
  - Searched only: no break run.
- [x] `test/open-library-drop-migration.test.ts`
  - Searched only: no break run.
- [x] `test/redirect.test.ts`
  - Searched only: no break run.
- [x] `test/soft-delete.test.ts`
  - Searched only: no break run.
- [x] `test/library-search.test.ts`
  - Searched only: no break run.
- [x] `test/franchise-page.test.ts`
  - Searched only: no break run.
- [x] `test/preview.test.ts`
  - Five breaks in the preview-database and branch-sweep guards: all caught. Strong.
- [x] `test/check-tokens.test.ts`
  - Searched only: no break run.
- [x] `test/worktree-slot.test.ts`
  - Searched only: no break run.
- [x] `test/login-delay.test.ts`
  - The wrong-passcode delay is caught. The cookie flags and the after-sign-in destination are untested.
- [x] `test/dates-eastern-migration.test.ts`
  - Searched only: no break run.
- [x] `test/wishlist-drop-migration.test.ts`
  - Searched only: no break run.
- [x] `test/view-plans.test.ts`
  - Searched only: no break run.
- [x] `test/tsc-brief.test.ts`
  - Searched only: no break run.
- [x] `test/e2e/covers.spec.ts`
  - Searched only: no break run.
- [x] `test/e2e/library-sort.spec.ts`
  - Searched only: no break run.
- [x] `test/e2e/skeletons.spec.ts`
  - Searched only: no break run.
- [x] `test/e2e/stepper-surface.spec.ts`
  - Searched only: no break run.
- [x] `test/e2e-guard.test.ts`
  - Searched only. The test-database guard was deliberately not broken: a broken guard could point tests at a real database.
- [x] `test/watch-status-tabs.test.ts`
  - Searched only: no break run.
- [x] `test/test-files.test.ts`
  - Searched only: no break run.
- [x] `test/check-new-seasons.test.tsx`
  - Searched only: no break run.
- [x] `test/add-books-loading.test.tsx`
  - Searched only: no break run.
- [x] `test/add-to-title-shelf.test.tsx`
  - Searched only: no break run.
- [x] `test/release.test.ts`
  - Searched only: no break run.
- [x] `test/e2e-budget.test.ts`
  - Searched only: no break run.
- [x] `test/book-review.test.ts`
  - Searched only: no break run.
- [x] `test/copy-pass.test.ts`
  - Searched only: no break run.
- [x] `test/branch-drift.test.ts`
  - Searched only: no break run.
- [x] `test/owner-checklist.test.ts`
  - Searched only: no break run.
- [x] `test/book-parse.test.ts`
  - Five breaks in the parser: four caught, one not (P17-parse-long).
- [x] `test/control-states.test.ts`
  - Searched only: no break run.
- [x] `test/server-timing.test.ts`
  - Searched only: no break run.
- [x] `test/book-choice.test.ts`
  - Searched only: no break run.
- [x] `test/task-script.test.ts`
  - Searched only: no break run.
- [x] `test/loading-states.test.tsx`
  - Searched only: no break run.
- [x] `test/where-to-watch-screen.test.tsx`
  - Searched only: no break run.
- [x] `test/migrations-check.test.ts`
  - Five breaks in the migration checker: four caught, one not (P18-mig-new-nodown).
- [x] `test/db-refresh.test.ts`
  - Searched only: no break run.
- [x] `test/lazy-imports.test.ts`
  - Searched only: no break run.
- [x] `test/book-place.test.tsx`
  - Searched only: no break run.
- [x] `test/book-list-sort.test.ts`
  - Searched only: no break run.
- [x] `test/start-postgres.test.ts`
  - Searched only: no break run.
- [x] `test/telescope-layout.test.ts`
  - Searched only: no break run.
- [x] `test/prune-merged.test.ts`
  - Three breaks in the branch-pruning guards: all caught. Strong.
- [x] `test/book-add-hand.test.ts`
  - Searched only: no break run.
- [x] `test/self-hosted-fonts.test.ts`
  - Searched only: no break run.
- [x] `test/books-also-reading.test.tsx`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/screen-script.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/verify-docs.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/mockups-index.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/no-prefetched-filters.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/testdb-guard.test.ts`
  - Searched only. The guard was deliberately not broken: a broken guard could point tests at a real database.
- [x] `test/rebuild-extract-args.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/env-files.test.ts`
  - Searched only: a small tooling or component test, no break run.
- [x] `test/test-db-jit.test.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/no-prefetched-handlers.test.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/eslint-ignores.test.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/e2e/tab-row.spec.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/e2e/routes.spec.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/e2e/harness.spec.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/e2e/markup.spec.ts`
  - Searched only: a tooling, layout or harness check, no break run.
- [x] `test/e2e/add-books-loading.spec.ts`
  - Searched only: a tooling, layout or harness check, no break run.

### The other areas

These belonged to areas whose first-pass auditors wrote break jobs but no report, so which files they read is not recorded.

59 files already had at least one break run against them:

- [x] `test/batch-sheet.test.tsx`
  - First pass: named in 2 jobs.
- [x] `test/bulk-insert.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/bulk-parse.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/calibre-sync-command.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/calibre-sync.test.ts`
  - First pass: named in 7 jobs.
- [x] `test/capacity.test.ts`
  - First pass: named in 1 job.
- [x] `test/collection.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/e2e/check-new-seasons.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/franchise.spec.ts`
  - First pass: named in 2 jobs.
- [x] `test/e2e/issue-detail.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/quarter-pace.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/queue.spec.ts`
  - First pass: named in 2 jobs.
- [x] `test/e2e/rebalance.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/start-reading.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/title-shelves.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/universes.spec.ts`
  - First pass: named in 3 jobs.
- [x] `test/e2e/unlisted.spec.ts`
  - First pass: named in 1 job.
- [x] `test/e2e/watch-add.spec.ts`
  - First pass: named in 2 jobs.
- [x] `test/genre-row.test.tsx`
  - First pass: named in 1 job.
- [x] `test/hardcover-backfill.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/inbox.test.ts`
  - First pass: named in 5 jobs.
- [x] `test/inbox.test.tsx`
  - First pass: named in 1 job.
- [x] `test/mark-button.test.tsx`
  - First pass: named in 1 job.
- [x] `test/metron-search.test.ts`
  - First pass: named in 7 jobs.
- [x] `test/music-add.test.ts`
  - First pass: named in 12 jobs.
- [x] `test/music-status.test.ts`
  - First pass: named in 4 jobs.
- [x] `test/musicbrainz.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/on-deck-next.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/parked-review.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/placement-progress.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/plan-acceptance.test.ts`
  - First pass: named in 5 jobs.
- [x] `test/plan-added-at.test.ts`
  - First pass: named in 1 job.
- [x] `test/plan-closed-writes.test.ts`
  - First pass: named in 1 job.
- [x] `test/plan-filters.test.ts`
  - First pass: named in 1 job.
- [x] `test/plan-period.test.ts`
  - First pass: named in 1 job.
- [x] `test/plan-place-many.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/plan-rail.test.ts`
  - First pass: named in 1 job.
- [x] `test/plan-recommended.test.ts`
  - First pass: named in 1 job.
- [x] `test/progress-page.test.ts`
  - First pass: named in 1 job.
- [x] `test/progress-rows.test.tsx`
  - First pass: named in 1 job.
- [x] `test/quarter-close-screens.test.ts`
  - First pass: named in 5 jobs.
- [x] `test/quarter-close.test.ts`
  - First pass: named in 5 jobs.
- [x] `test/quarter-look-back.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/quarter-pace.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/range-marking.test.ts`
  - First pass: named in 4 jobs.
- [x] `test/range-sheet.test.tsx`
  - First pass: named in 3 jobs.
- [x] `test/rank-insert.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/reread-on-deck.test.ts`
  - First pass: named in 1 job.
- [x] `test/run-queue.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/run-readiness.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/start-dates.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/started-series-screens.test.tsx`
  - First pass: named in 1 job.
- [x] `test/started-series.test.ts`
  - First pass: named in 2 jobs.
- [x] `test/status.test.ts`
  - First pass: named in 3 jobs.
- [x] `test/thumb-bar.test.tsx`
  - First pass: named in 2 jobs.
- [x] `test/top-books.test.tsx`
  - First pass: named in 1 job.
- [x] `test/undo.test.tsx`
  - First pass: named in 2 jobs.
- [x] `test/use-search.test.ts`
  - First pass: named in 1 job.
- [x] `test/year-rank.test.ts`
  - First pass: named in 1 job.

119 had none:

- [x] `test/calibre-page.test.tsx`
  - Searched only: no break run.
- [x] `test/comics-load.test.ts`
  - Searched only: no break run.
- [x] `test/follow-started-migration.test.ts`
  - Searched only: no break run.
- [x] `test/calibre-decide.test.tsx`
  - Four breaks in the decision write: three caught. The fourth changes nothing, since the route already clears the book id. No finding.
- [x] `test/plan-opens-payload.test.ts`
  - Searched only: no break run.
- [x] `test/year-rank-migration.test.ts`
  - Searched only: no break run.
- [x] `test/on-deck-rank-migration.test.ts`
  - Searched only: no break run.
- [x] `test/placement-progress-migration.test.ts`
  - Searched only: no break run.
- [x] `test/plan-period-migration.test.ts`
  - Searched only: no break run.
- [x] `test/reading-log-migration.test.ts`
  - Searched only: no break run.
- [x] `test/audiobooks-migration.test.ts`
  - Searched only: no break run.
- [x] `test/calibre-sync-schedule.test.ts`
  - Searched only: no break run.
- [x] `test/calibre-match.test.ts`
  - Searched only: no break run.
- [x] `test/sync-pill.test.tsx`
  - Searched only: no break run.
- [x] `test/reading-log.test.tsx`
  - Searched only: no break run.
- [x] `test/reading-log.test.ts`
  - Eight breaks in the past-read and re-date undos: one real gap (P23-redate-undo-start). Two survivors are redundant guards and two are caught in other files.
- [x] `test/shelves.test.ts`
  - Five breaks in the shelf undos: four caught, one not (P24-shelf-desc-undo).
- [x] `test/parked.test.ts`
  - Searched only: no break run.
- [x] `test/plan-draft-screen.test.tsx`
  - Searched only: no break run.
- [x] `test/follows.test.ts`
  - Searched only: no break run.
- [x] `test/plan-filter-controls.test.tsx`
  - Searched only: no break run.
- [x] `test/releases.test.ts`
  - Searched only: no break run.
- [x] `test/hardcover-search.test.ts`
  - Searched only: no break run.
- [x] `test/plan-reread.test.ts`
  - Searched only: no break run.
- [x] `test/surprise-me.test.tsx`
  - Searched only: no break run.
- [x] `test/hardcover-series.test.ts`
  - Searched only: no break run.
- [x] `test/review-table.test.tsx`
  - Searched only: no break run.
- [x] `test/plan-recipe-screen.test.tsx`
  - Searched only: no break run.
- [x] `test/finish-series.test.ts`
  - Six breaks in the split rules: five caught, one not (P25-finish-order). Strong.
- [x] `test/issue-search.test.tsx`
  - Searched only: no break run.
- [x] `test/stepper.test.tsx`
  - Searched only: no break run.
- [x] `test/series-page.test.ts`
  - Searched only: no break run.
- [x] `test/own-title.test.ts`
  - Searched only: no break run.
- [x] `test/collection-page.test.tsx`
  - Searched only: no break run.
- [x] `test/release-check.test.ts`
  - Both release-date swap guards are caught. Strong.
- [x] `test/covers.test.tsx`
  - Searched only: no break run.
- [x] `test/plan-recipe.test.ts`
  - Three breaks in the recipe checks: all caught. Strong.
- [x] `test/look-back-card.test.tsx`
  - Searched only: no break run.
- [x] `test/universes-list.test.tsx`
  - Searched only: no break run.
- [x] `test/plan-view.test.tsx`
  - Searched only: no break run.
- [x] `test/finish-series-screen.test.tsx`
  - Searched only: no break run.
- [x] `test/music-schema.test.ts`
  - Searched only: no break run.
- [x] `test/listen-queue.test.ts`
  - Three breaks: two caught here, the third by parked.test.ts. No finding.
- [x] `test/plan-reminder.test.ts`
  - Two breaks: one caught here, the other by quarter-look-back.test.ts. No finding.
- [x] `test/audiobooks.test.ts`
  - Searched only: no break run.
- [x] `test/author-universe-pages.test.ts`
  - Searched only: no break run.
- [x] `test/plan-search.test.ts`
  - Searched only: no break run.
- [x] `test/list-sort.test.ts`
  - Searched only: no break run.
- [x] `test/owned-copies.test.ts`
  - Three breaks in the owned toggle: all caught, by book-copies.test.ts and collection.test.ts. No finding.
- [x] `test/on-deck-rank.test.ts`
  - Searched only: no break run.
- [x] `test/watch-taps.test.tsx`
  - Searched only: no break run.
- [x] `test/resume-strip.test.tsx`
  - Searched only: no break run.
- [x] `test/follow-next.test.ts`
  - Searched only: no break run.
- [x] `test/series-list.test.tsx`
  - Searched only: no break run.
- [x] `test/settings-leave.test.tsx`
  - Searched only: no break run.
- [x] `test/spine.test.tsx`
  - Searched only: no break run.
- [x] `test/rebalance-closed.test.tsx`
  - Searched only: no break run.
- [x] `test/book-status-dates.test.tsx`
  - Searched only: no break run.
- [x] `test/series-by-name.test.ts`
  - Searched only: no break run.
- [x] `test/db-reset.test.ts`
  - Searched only: no break run.
- [x] `test/spine-marks.test.tsx`
  - Searched only: no break run.
- [x] `test/place-links.test.tsx`
  - Searched only: no break run.
- [x] `test/reading-again.test.ts`
  - Searched only: no break run.
- [x] `test/claude-review.test.ts`
  - Searched only: no break run.
- [x] `test/add-issues-run.test.tsx`
  - Searched only: no break run.
- [x] `test/views-real-data.test.ts`
  - Searched only: no break run.
- [x] `test/close-rows.test.tsx`
  - Searched only: no break run.
- [x] `test/suggest-author-years-setting.test.tsx`
  - Searched only: no break run.
- [x] `test/reorder-moves.test.tsx`
  - Searched only: no break run.
- [x] `test/issue-detail-query.test.ts`
  - Three breaks: one caught, one redundant guard, one gap (P30-issue-this-run).
- [x] `test/resume-pointer.test.ts`
  - Searched only: no break run.
- [x] `test/audited-queries.test.tsx`
  - Searched only: no break run.
- [x] `test/dnf-reason.test.ts`
  - Both reason-undo guards are caught. Strong.
- [x] `test/not-out-yet.test.ts`
  - Searched only: no break run.
- [x] `test/plan-opens-setting.test.tsx`
  - Searched only: no break run.
- [x] `test/pace-settings.test.tsx`
  - Searched only: no break run.
- [x] `test/even-out-over.test.ts`
  - Searched only: no break run.
- [x] `test/place-them-quarters.test.tsx`
  - Searched only: no break run.
- [x] `test/even-out-unplanned.test.tsx`
  - Searched only: no break run.
- [x] `test/session-gate.test.ts`
  - The 401 for an unsigned write is caught. No finding.
- [x] `test/e2e/plan-reread.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/watch-views.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/place-them.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/plan-rail-drag.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/person.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/watch-status.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/where-to-watch.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/on-deck-next.spec.ts`
  - Searched only: no test read in full, no break run.
- [x] `test/e2e/status-covers.spec.ts`
  - Searched only: a screen test, no break run.
- [x] `test/e2e/issue-search.spec.ts`
  - Searched only: a screen test, no break run.
- [x] `test/e2e/covers-reduced-data.spec.ts`
  - Searched only: a screen test, no break run.
- [x] `test/issue-detail.test.tsx`
  - Searched only: a screen test, no break run.
- [x] `test/series-books.test.tsx`
  - Searched only: a screen test, no break run.
- [x] `test/spine-toggle.test.tsx`
  - Searched only: a screen test, no break run.
- [x] `test/leaving-and-coming-back.test.tsx`
  - Searched only: a screen test, no break run.
- [x] `test/plan-picker-closed.test.tsx`
  - Searched only: a screen test, no break run.
- [x] `test/progress-lib.test.ts`
  - Searched only: no break run.
- [x] `test/test-projects.test.ts`
  - Searched only: no break run.
- [x] `test/format.test.ts`
  - Searched only: no break run.
- [x] `test/plan-open.test.ts`
  - Two breaks in the date rules: both caught. Strong.
- [x] `test/named-differently.test.tsx`
  - Searched only: no break run.
- [x] `test/shelves-page.test.tsx`
  - Searched only: no break run.
- [x] `test/year-chips.test.tsx`
  - Searched only: no break run.
- [x] `test/release-date.test.ts`
  - Three breaks: two caught here, the third by release-check.test.ts. No finding.
- [x] `test/list-totals.test.tsx`
  - Searched only: no break run.
- [x] `test/quarter-close-ui.test.ts`
  - Searched only: no break run.
- [x] `test/kit-guards.test.ts`
  - Searched only: no break run.
- [x] `test/e2e/watch-credit.spec.ts`
  - Searched only: no break run.
- [x] `test/e2e/spine.spec.ts`
  - Searched only: no break run.
- [x] `etl/test_calibre.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_calibre_sync.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_check_role_outliers.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_check_sidecars.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_cutover_parity.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_enrich_books.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_enrich_comics.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_extract.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_fandom_titles.py`
  - Scanned for weak patterns only. The script runs vitest and Playwright, not Python, so no break was run.
- [x] `etl/test_views.sql`
  - Not read for this pass. No break run against it.

