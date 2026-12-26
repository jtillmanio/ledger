# Code audit, 2026-12-24

**Audited commit: `2ab0216f6a94966bcf0b562d7371e8add090feb6`** (`main`, 2026-12-24).
Every `path:line` below is a line at that commit.

**Scope.** All of `src/`, `scripts/` and `etl/views.sql`: 532 files. One reader
per area read its files; a second agent, which had not seen the code before,
then tried to disprove each finding, by running it against the test database
where it could. The loaders in `etl/` were read only where a script calls them.

**Result.** 52 confirmed findings: 2 high, 16 medium, 34 low, none critical. One
more is a question for the owner (DBQ-6). 2 were refuted, 1 was already tracked.

**Two security findings were held back** (API-1, API-2) while the repo, which is
public, was ahead of the live app. Release put their fix (PR #565) live on
2026-12-25, so they are written out below.

## How to read an entry

- **How sure.** *Reproduced*: a throwaway test failed for the stated reason.
  *Read*: traced in the code, not run.
- **Overlap.** Open tasks and open branches that change the same files, as of
  `58314901`. The only open PR then, #557 (task 0.20b), changes no file named
  here. PRs #552 to #556 and #558 merged after the audited commit; where one
  matters, the entry says so.
- `src/db/writes.ts` and `src/db/queries.ts` are named by many open tasks. Only
  the ones near the same functions are listed.

Severity: **high** is wrong data stored or lost on a plausible path, or a
security hole that needs little; **medium** is a wrong result or a failed action
on a plausible path that can be put right; **low** is a rare edge or a small
visible error.

## Batches

Each batch could be one task. Fix them in this order.

| Batch | Findings | Files in common | Size | Needs the owner first |
|---|---|---|---|---|
| A. Security, and API-3 | API-1, API-2, API-3 | `settings/calibre/page.tsx`, three Watch pages, `proxy.ts` | S | no |
| B. Read dates that are lost or changed | BKU-2, BKU-3, SHR-2, COM-2 | `BookStatus.tsx`, `FinishDate.tsx`, `IssueRow.tsx` | M | COM-2's slow re-tap |
| C. Calibre sync and pasted lists | BKD-1, BKD-3, BKD-4 | `calibre-sync.ts`, `book-parse.ts` | S | no |
| D. Watch marks and franchises | API-4, WAT-1, WAT-3, WAT-4, WAT-5 | `watch-writes.ts`, `TitleStatus.tsx`, `FranchiseTree.tsx` | M | no |
| E. The spine and the run page | COM-1, COM-3, COM-8, COM-9 | `IssueRow.tsx`, `queries.ts` | S | no |
| F. Reordering | COM-10 | `ReorderList.tsx` | S | no |
| G. Screens that stick or go stale | SHR-1, SHR-4, SHR-6, SHR-7, SHR-8, BKU-4, BKU-5, BKU-6, COM-6 | separate components | M | no |
| H. Search and counts | DBQ-2, DBQ-3, DBQ-4, DBQ-5, COM-11 | `queries.ts` | S | no |
| I. Loaders and CI scope | SCR-2, SCR-3, SCR-5, SCR-6, SCR-7 | `etl/*.ps1`, `scripts/` | S | no |
| J. Music, before its screens | MUS-1, MUS-2, MUS-3 | `music-writes.ts`, `musicbrainz.ts` | S | MUS-3: one live request |
| K. Rereads and the plan | DBW-1, VIEW-2 | `writes.ts`, `queries.ts`, `views.sql` | M | yes: undated reads |
| L. Books not out yet | DBQ-1, DBQ-6 | `writes.ts`, `queries.ts` | S | yes |
| M. Seasons not out yet | VIEW-1 | `views.sql`, `watch-seasons.ts`, perhaps the schema | M | yes: a new column |
| N. Smaller choices | DBW-2, DBW-3, COM-4, COM-5, SHR-3 | separate | S each | yes |

BKD-2 needs no batch: PR #556 fixed it.

**PR #565 fixes batches A to J, apart from MUS-3**, and the double tap in COM-2.
Its entries below are left as they were found. The owner then settled the rest
(D-280): PR #569 fixes batches K and L, MUS-3, COM-2's later re-tick,
DBW-3 (roadmap 5.68), COM-4 and COM-5. VIEW-1 is roadmap 8.13 and SHR-3 is 6.47.
DBW-2 stays as it is.

## High

### API-1: `/settings/calibre` never checked the session, so any made-up cookie opened it
- **Where:** `src/app/settings/calibre/page.tsx:147-153` (no check);
  `src/proxy.ts:8-9` (asks only that a cookie is there), `:36-43` (skips a
  request with a prefetch header)
- **Fails:** the proxy leaves checking the cookie to each page, and this one
  didn't. A request with `Cookie: rt_session=x`, or with a prefetch header and no
  cookie, got the sync runs, the titles, authors, statuses and read dates in the
  last 10 reports, the waiting decisions and every book not in Calibre. Books
  only, and nothing could be written: the page's routes answer 401.
- **How exposed:** the docs say every deployment also sits behind Vercel
  Authentication (START-HERE 10e), which would have stopped an outsider first.
  The live setting was not checked.
- **Fix:** `await requireUserId()` first, and a test that opens every page with
  an invalid cookie. Of the 46 pages, this was the only one that showed data.
- **Files:** that page, `test/session-gate.test.ts`
- Reproduced by calling the page, not against a deployment. Fixed in PR #565.
  Batch A.

### BKU-2: On *Listen next*, a Read book says it has no finish date, and *Save* there erases the real one
- **Where:** `src/components/ListenNext.tsx:55-56`, `src/db/queries.ts:970-984`
- **Fails:** queue a Read book to listen to again. Its row says *Finished no
  date*, because the query never returns the dates. Tap the badge, *Read*,
  *Save*: the stored finish and the book's year rank are cleared. Undo restores
  both, for 8 seconds; after that nothing in the app holds the date. By the sync
  rules, the next sync then clears Calibre's date too (not run).
- **Fix:** return the latest read's start and finish from the query and pass them
  to the control, as the *Done* tab does. BKU-3's fix also stops the loss.
- **Files:** `src/db/queries.ts`, `src/components/ListenNext.tsx`,
  `src/components/PlanQuarter.tsx`
- **Overlap:** none near these lines.
- Reproduced. Batch B.

## Medium

### API-4: *Mark watched* pressed again, or retried after a lost answer, logs a rewatch that never happened
- **Where:** `src/db/watch-writes.ts:214-224`, `src/lib/watch-mark.ts:39-43`,
  `src/components/WatchMarkButton.tsx:19-29`, `src/components/WatchNow.tsx:100-110`,
  `src/components/WatchWrite.tsx` (its *Retry*)
- **Fails:** the write commits, the answer is lost, the toast says it didn't save
  and *Retry* posts again; or a second tap lands before the page refreshes. A
  second `watch_events` row is stored, shown as *Rewatch* and counted in the
  year. Nothing in the app removes it once the toast has gone.
- **Fix:** *Watched again* sends an explicit flag. Without it, `watched` on
  something already watched writes nothing.
- **Files:** `src/db/watch-writes.ts`, `src/app/api/watch/status/route.ts`,
  `src/components/TitleStatus.tsx`, `src/components/SeasonStatus.tsx`,
  `test/watch-status.test.ts`
- **Overlap:** roadmap 8.4b names `TitleStatus.tsx`; no open task.
- Reproduced. Batch D.

### BKD-1: A first read from Calibre dated before the start the Ledger holds stops the whole sync, every run
- **Where:** `src/db/calibre-sync.ts:872-881`; thrown at `src/db/writes.ts:407-408`.
  The re-date path at `calibre-sync.ts:913-919` handles the same refusal.
- **Fails:** a book was unread at an earlier sync, you started it in the app, and
  Calibre then marks it read on an earlier day (or an earlier year alone). The
  sync answers 500, saves nothing for any book, and doesn't name the one at
  fault. It repeats until a date is changed by hand. Only while
  `CALIBRE_SYNC_READS` is on.
- **Fix:** catch `StartAfterFinish`, note the book in the run's log and leave it.
  The write-back must then skip that book's read, or it sends the Ledger's "not
  read" over Calibre's.
- **Files:** `src/db/calibre-sync.ts`, `test/calibre-sync.test.ts`
- **Overlap:** TASK-264 (4.9) sends more books down this path, so fix this first.
  TASK-265 (4.10) changes the same file.
- Reproduced. Batch C.

### BKU-3: Saving *Read* on a Read book turns an untouched approximate finish into an exact one
- **Where:** `src/components/BookStatus.tsx:358-368`, `:437-442`,
  `src/components/FinishDate.tsx:33-52`
- **Fails:** a book finished `~Mar 2022` (Calibre's month-only dates load that
  way). Press *Read*, set only *Started*, *Save*: the finish becomes exactly 1
  March 2022 and a made-up *days taken* appears. After the Undo's 8 seconds the
  control has no way to say approximate again.
- **Fix:** send the finish only when it was changed, as the start already is, and
  close when neither was.
- **Files:** `src/components/BookStatus.tsx`, `src/components/AllReads.tsx`,
  `test/reading-log.test.tsx`
- **Overlap:** TASK-321 names `BookStatus.tsx`. PR #556 changed the file, not
  these lines.
- Reproduced. Batch B.

### COM-1: *Mark everything through here* above the first unread issue marks that issue read
- **Where:** `src/components/IssueRow.tsx:182-185`, `:175`; reached from `:396`
  and `:210`
- **Fails:** with #1 to #5 read, choosing it on #3 offers #3 through #6 and marks
  #6. TASK-002's rule is that the range ends at the row you pressed.
- **Fix:** offer nothing when the row is above the first unread one.
- **Files:** `src/components/IssueRow.tsx`, `test/range-sheet.test.tsx`
- **Overlap:** roadmap 3.1 and 6.34 name the file; no open task.
- Reproduced. Batch E.

### COM-2: Tapping a read issue's tick twice replaces its read date with today
- **Where:** `src/components/IssueRow.tsx:152-171`, `:357-365`,
  `src/components/Undo.tsx:193-199`
- **Fails:** a double tap on an issue read 2 March 2025 unticks and re-ticks it.
  It is now read today, and Undo leaves it unread. An accidental tap put right a
  moment later does the same.
- **Fix:** ignore a tap while that row's write is out; that covers the double
  tap. Whether a later re-tick should bring the old date back is the owner's
  call.
- **Files:** `src/components/IssueRow.tsx`, `test/spine-toggle.test.tsx`
- **Overlap:** as COM-1.
- Reproduced. Batch B.

### COM-3: After ticking issues on a run page, browser Back shows the comics screens as they were
- **Where:** `src/components/IssueRow.tsx:163-167`, `:225-231`, `:233-251`
- **Fails:** open a run from `/comics`, tick issues, press Back. The dashboard
  still shows the old position until a reload.
- **Fix:** refresh the router after a saved spine write.
  `test/spine-toggle.test.tsx` expects no refresh on an ordinary tick, so one
  refresh on leaving the run page keeps ticks cheap.
- **Files:** `src/components/IssueRow.tsx`, `test/spine-toggle.test.tsx`, an e2e
  spec
- **Overlap:** as COM-1.
- The missing refresh is reproduced. That Back reuses the old page is read from
  Next's source and was seen in a browser on another screen (TASK-153). Batch E.

### COM-10: A second reorder made before the first has refreshed is stored in the wrong place
- **Where:** `src/components/ReorderList.tsx:210-243`
- **Fails:** queue A B C D; move D up, then C up, quickly. The screen shows A B C
  D and the database holds A B D C. In the comics queue, book quarters, On deck
  and *Listen next*, the second move's Undo can also land in the wrong place.
- **Fix:** after a move, give the rows the ordinals of the places they now hold.
  Fix it in the shared component: comics *Up next*, book quarters and On deck,
  *Listen next*, Top books, book shelves and title shelves all use it.
- **Files:** `src/components/ReorderList.tsx`
- **Overlap:** TASK-237, TASK-269 and TASK-276 will reuse the component; roadmap
  6.34 names it.
- Reproduced. Also reported as BKU-1. Batch F.

### DBQ-1: Finishing a series book puts the next one On deck even when it isn't out
- **Where:** `src/db/writes.ts:5643` (`deckNext`), `:5668`, `:5695`; read by
  `src/db/queries.ts:1830`
- **Fails:** book 3 is on *Coming out*, dated ahead or undated. Finishing book 2
  makes book 3 *To read* at the end of On deck, so it leaves *Coming out* and its
  date is no longer checked. After the toast, nothing in the app puts it back.
- **Fix:** place nothing when the next book's release is ahead or undated.
- **Files:** `src/db/writes.ts`, `test/on-deck-next.test.ts`
- **Overlap:** none near this function.
- **Owner question:** D-218 says a next book with no status is placed; D-185 and
  D-270 (3) point the other way. See *Questions*.
- Reproduced. Batch L.

### DBQ-2: Add books lists books you own as new from Hardcover when more than 20 of yours match
- **Where:** `src/db/queries.ts:2227-2228`,
  `src/app/api/books/search/route.ts:91-95`
- **Fails:** search an author you have 30 books by. Hardcover's results are
  checked only against the 20 rows shown, so an owned, Read book appears under
  *From Hardcover* as new. Adding it stores no duplicate.
- **Fix:** put rows matched by Hardcover id, or by title and author, ahead of the
  word matches before the cut at 20.
- **Files:** `src/db/queries.ts`, a route test
- **Overlap:** none.
- Reproduced. Batch H.

### DBW-1: Reading a book again in the next quarter takes away its finished plan row
- **Where:** `src/db/writes.ts:2623`, `:2645`, `src/db/queries.ts:2427`;
  triggered by `src/db/carry.ts:12`
- **Fails:** plan and finish a book in 2026-Q4, then press *Read again* in
  January. The next render treats the Q4 row as unfinished and moves it to
  2027-Q1, or deletes it when a reread is already planned there. Q4 loses the
  book and its words, and the next render undoes the Undo. The read log is
  untouched.
- **Fix:** leave a row alone once its read is finished; fix with VIEW-2, using one
  shared condition.
- **Files:** `src/db/writes.ts`, `src/db/queries.ts`, `etl/views.sql`,
  `test/quarter-close.test.ts`
- **Overlap:** TASK-316 (5.35b) and TASK-317 (5.45b) change the same queries and
  views.
- **Owner question:** which quarter a read with no date, or only a year, belongs
  to.
- Reproduced. Batch K.

### SCR-2: Running a loader directly with the live env file leaves that PowerShell window on production
- **Where:** `etl/load-comics.ps1:38-45`, `etl/load.ps1:24-31`,
  `etl/rebuild.ps1:49-55`
- **Fails:** the script sets the file's variables for the whole window and never
  restores them, even when its guard refuses. A later `npm run dev`, `db:views`,
  `db:push` or `db:migrate` there uses the live database, because a variable
  already set beats `.env`. The npm forms are not affected.
- **Fix:** restore the previous values in a `finally`, and give the npm form in
  the script's example.
- **Files:** the three scripts, `test/load-scripts.test.ts`
- **Overlap:** none.
- The mechanism is reproduced with made-up values. Batch I.

### SHR-1: With two books in hand, *✓ finished* does nothing for the second after you finish the first
- **Where:** `src/components/ThumbBar.tsx:106-127`, `:243`
- **Fails:** the button is reused for the next book with its "busy" flag still
  set. Taps send nothing and say nothing until a reload.
- **Fix:** `key={config.book.id}` on `FinishVerb`.
- **Files:** `src/components/ThumbBar.tsx`, `test/thumb-bar.test.tsx`
- **Overlap:** TASK-241 (music dashboard) names the file.
- Reproduced. Batch G.

### SHR-2: A date typed with a two-digit year is saved as the year 26
- **Where:** `src/components/FinishDate.tsx:55-59`, `:139`,
  `src/lib/finish-date.ts:28-32`, `:71-74`
- **Fails:** typing `031126` gives 0026-03-11, which the browser accepts. It is
  stored; the badge reads *read Mar 26*, Top books gains a year 26 and the read
  is missing from *2026 so far*. A stored start date blocks it, so the books at
  risk are those with none.
- **Fix:** refuse a day before 1900 in the control and in `resolveDay`. Not in
  `isDay`, which undo uses on dates already stored.
- **Files:** `src/components/FinishDate.tsx`, `src/lib/finish-date.ts`
- **Overlap:** roadmap 6.24b names `FinishDate.tsx`; TASK-265 mentions the lib.
- Reproduced. Batch B.

### SHR-7: A shelf note or description still being typed is lost when you go Back
- **Where:** `src/components/InlineText.tsx:103-111`, `:122`
- **Fails:** tapping elsewhere or on a link saves what you typed. Browser Back
  saves nothing and says nothing.
- **Fix:** when the field goes away while open, save the text if it changed.
- **Files:** `src/components/InlineText.tsx`
- **Overlap:** roadmap 3.1 may extend the component.
- Reproduced in Chromium with the real component. Batch G.

### VIEW-1: A season listed before it airs counts as out
- **Where:** `etl/views.sql:1782`, `src/db/watch-seasons.ts:90-92`,
  `src/lib/watch-seasons.ts:66`, `src/lib/tmdb.ts:155`
- **Fails:** a caught-up show gets a season with no air date, or one ahead. It
  goes back to *Watching*, the toast says the season "is out", and the row offers
  *Mark S3 watched*, which stores a watch that never happened. When the season
  does air, nothing is said.
- **Not proven:** that TMDB lists seasons before they air. It is likely; one
  answer for a renewed show settles it.
- **Fix:** leaving out seasons with no date or a later year covers part of it.
  Covering all of it needs a stored air date, a new column.
- **Files:** `etl/views.sql`, `src/db/watch-seasons.ts`; with a column,
  `src/db/schema.ts`, a migration, `src/lib/tmdb.ts`, `src/db/watch-catalog.ts`
- **Overlap:** none.
- Reproduced with made-up seasons. Also reported as WAT-2. Batch M.

### WAT-4: A film or season marked watched on a page left open past midnight gets the day the page was opened
- **Where:** `src/components/TitleStatus.tsx:69`, `:75`, `:178`
- **Fails:** open the list on 23 December, mark a film on the 26th: it is stored
  as watched on the 23rd. The app can't correct the date afterwards.
- **Fix:** hold no day until the field is edited, and send none, so the server
  uses today.
- **Files:** `src/components/TitleStatus.tsx`
- **Overlap:** roadmap 8.4b (re-date a watch) names the file.
- Reproduced. Batch D.

## Low

### API-2: Three Watch pages looked a name up before checking the session
- **Where:** `generateMetadata` in `src/app/watch/title/[id]/page.tsx:12-16`,
  `src/app/watch/person/[id]/page.tsx:22-26` and
  `src/app/watch/title/[id]/season/[n]/page.tsx:13-22`
- **Fails:** with a made-up cookie the body went to sign-in, but the page's
  `<title>` still named the film, show or person. The ids are TMDB's, so anyone
  could test what is in the library. Exposed as API-1 was.
- **Fix:** `await requireUserId()` first in each, as the book page does, and
  `generateMetadata` in API-1's test.
- **Files:** those three, `test/session-gate.test.ts`
- The lookup and the name were reproduced; that the name reaches the response was
  read in Next's source. Fixed in PR #565. Batch A.

### API-3: A write sent after the session cookie has gone is redirected to sign-in, and some screens say it saved
- **Where:** `src/proxy.ts:20-23`; `src/components/ParkedReviewSetting.tsx:8-11`,
  `src/components/CalibreDecide.tsx:30-35`, `src/components/RebalanceSheet.tsx:27-66`
- **Fails:** the cookie goes while a page is open. The write follows the redirect,
  the sign-in page answers 200, and the control reads that as saved.
- **Fix:** answer 401 to `/api/` requests that aren't GET or HEAD.
  `test/health.test.ts:69-72` pins today's redirect and changes with it.
- **Files:** `src/proxy.ts`, `test/health.test.ts`
- **Overlap:** roadmap 6.46 names `src/proxy.ts`.
- The redirect is reproduced; the final 200 is read. Batch A.

### BKD-2: Slow Hardcover answers could run the backfill or the sync past Vercel's 300 seconds
- **Where:** `src/db/backfill.ts:176-194`, `src/db/calibre-sync.ts:507-524`
- **Fixed by PR #556**, merged after the audited commit (by reading). Nothing to
  do.

### BKD-3: *Paste a list* takes the list number as the title when a tab follows it
- **Where:** `src/lib/book-parse.ts:44`, `:74-78`
- **Fails:** `1.<TAB>Dune - Frank Herbert` becomes a book titled `1.`, not
  flagged. The review table shows it before anything is written.
- **Fix:** strip a leading marker followed by any whitespace before looking for
  the tab.
- **Files:** `src/lib/book-parse.ts`, `test/book-parse.test.ts`
- **Overlap:** none. Reproduced. Batch C.

### BKD-4: *Paste a list* drops every line after the 500th without saying so
- **Where:** `src/lib/book-parse.ts:98-106`, `src/components/PasteBooks.tsx`
- **Fails:** paste 620 lines: 500 are added, the sheet closes, and nothing
  mentions the other 120.
- **Fix:** say how many lines weren't read.
- **Files:** `src/lib/book-parse.ts`, `src/components/PasteBooks.tsx`
- **Overlap:** none. Reproduced. Batch C.

### BKU-4: After you finish the dashboard's book, a second one started the same day is drawn as already Read
- **Where:** `src/components/BooksNow.tsx:131`, `src/components/BookStatus.tsx:233-239`
- **Fails:** both books share a status, a start date and the *listened* flag. The
  second shows the first one's finish until a reload.
- **Fix:** `key={book.id}` on `BookStatus`.
- **Files:** `src/components/BooksNow.tsx`
- **Overlap:** roadmap 3.5c names the file. Reproduced. Batch G.

### BKU-5: Undoing *Place them* after the sheet closes leaves the book shown as placed
- **Where:** `src/components/PlaceThem.tsx:122-128`, `:182-188`
- **Fix:** refresh after the undo, and take the placement off the sheet's count.
- **Files:** `src/components/PlaceThem.tsx`
- **Overlap:** none. Reproduced. Batch G.

### BKU-6: On the *Want* tab, *Got it* and *Remove* move focus to the first row
- **Where:** `src/components/CollectionList.tsx:124-130`, `:140-144`
- **Fails:** act on row 15 of 20 and focus goes to row 1, not row 16, because the
  row is hidden before the next one is looked up.
- **Fix:** find the next control first.
- **Files:** `src/components/CollectionList.tsx`, `test/collection-page.test.tsx`
- **Overlap:** TASK-321 names the file. Reproduced. Batch G.

### COM-4: Two less usual ways of typing an annual add a second copy of a comic you have
- **Where:** `src/lib/bulk-parse.ts:131-147`
- **Fails:** the catalog has `Thor Annual (1966) #13`; typing `Thor #Annual 13` or
  `Thor (1966) Annual #13` adds another issue. The review shows the label first.
- **Fix:** offer the known annual as a choice. **Owner question:** it refines
  D-55.
- **Files:** `src/lib/bulk-parse.ts`, `src/lib/bulk-review.ts`,
  `src/components/ReviewTable.tsx`
- **Overlap:** none. Reproduced. Batch N.

### COM-5: A Metron search reads only the first page, so a very broad title can say nothing was found
- **Where:** `src/lib/metron.ts:44-53`, `:114-137`, `src/lib/issue-search.ts:113-124`,
  `src/components/IssueSearch.tsx:151-152`
- **Fails:** when over 100 issues match a title and number, the right one can be
  on page 2. Adding the year gets round it. How often it happens isn't known.
- **Fix:** say the answer was cut and suggest the year, or read the next page at
  the cost of Metron's rate limit.
- **Files:** `src/lib/metron.ts`, `src/app/api/metron/search/route.ts`,
  `src/components/IssueSearch.tsx`
- **Overlap:** roadmap 4.1 names `metron.ts`. Reproduced with a made-up answer.
  Batch N.

### COM-6: Add issues keeps saying "already in this run" after an Undo or a change of run
- **Where:** `src/components/AddIssues.tsx`, `src/components/IssueSearch.tsx`
- **Fails:** undo an insert, or switch run: the result keeps the old note and
  offers no *Add*.
- **Fix:** work the note out from the run's current placements.
- **Files:** those two, `test/issue-search.test.tsx`
- **Overlap:** none. Reproduced. Batch G.

### COM-8: The issue sheet can say "issue 7 of 4"
- **Where:** `src/db/queries.ts:549`, `src/components/IssueRecord.tsx:74`, `:82`
- **Fails:** it prints the stored sequence, which has gaps after an undone insert.
- **Fix:** count the run's live placements up to this one.
- **Files:** `src/db/queries.ts`, `test/issue-detail-query.test.ts`
- **Overlap:** roadmap 3.6b does the same for the spine row only. Reproduced.
  Batch E.

### COM-9: Changing the date of a finished run's issue leaves the run's dates as they were
- **Where:** `src/components/IssueRow.tsx:234-251`, `:280`, `:295`
- **Fix:** refresh after a saved re-date and its undo.
- **Files:** `src/components/IssueRow.tsx`
- **Overlap:** as COM-1. Reproduced. Batch E.

### COM-11: Searching for a title that ends in a number finds nothing
- **Where:** `src/lib/issue-search.ts:23`, `:28-35`,
  `src/app/api/metron/search/route.ts`
- **Fails:** `marvel 1602` is read as issue 1602 of *Marvel*.
- **Fix:** with no `#`, also match a series you have whose name is the whole text.
- **Files:** those two, `test/issue-search.test.tsx`
- **Overlap:** none. Reproduced. Batch H.

### DBQ-3: Two comics lines compare counts as text
- **Where:** `src/app/comics/[runId]/page.tsx:29`,
  `src/app/comics/runs/page.tsx:74`; uncast at `src/db/queries.ts:68`, `:73`,
  `:412-413`
- **Fails:** the cover-date note is missing when 9 of 10 issues are dated, and a
  run with one blocker says "1 required runs".
- **Fix:** cast the counts to `::int`.
- **Files:** `src/db/queries.ts`
- **Overlap:** none near these lines. Reproduced. Also reported as COM-7. Batch H.

### DBQ-4: The Library's search treats `%`, `_` and `\` as wildcards
- **Where:** `src/db/queries.ts:758-762`
- **Fails:** `_` matches every book, and `100%` also finds *1000 Years*.
- **Fix:** pass the text through `likeText`, as the plan sheet's search does.
- **Files:** `src/db/queries.ts`, `test/library-search.test.ts`
- **Overlap:** none near these lines. Reproduced. Batch H.

### DBQ-5: Filtering Runs by a track hides each run's other tracks
- **Where:** `src/db/queries.ts:86`
- **Fix:** filter with `EXISTS`, not on the join the names come from.
- **Files:** `src/db/queries.ts`
- **Overlap:** none near this line. Reproduced. Batch H.

### DBW-2: Two authors whose names have no A–Z letter or digit are stored as one
- **Where:** `src/db/writes.ts:3386`, `src/lib/issue-slug.ts:15`
- **Fails:** both get the id `unknown`, so the second author's book is filed under
  the first, and adding it again makes a second copy.
- **Known:** TASK-289 left it untracked as rare. It is here as a reminder.
- **Fix:** match such an author by exact name, else take a free id.
- **Files:** `src/db/writes.ts`
- **Overlap:** none near this function. Reproduced. Batch N.

### DBW-3: *Even out the quarters* late in the year uses quarters already over
- **Where:** `src/db/writes.ts:2827`, `src/lib/plan-rail.ts:352`,
  `src/app/api/plan/rebalance/route.ts`
- **Fails:** in Q4 it moves finished books out of the quarter they were read in
  and puts unread ones into Q2 and Q3. The sheet shows the new totals first, and
  Undo works.
- **Owner question:** the code does what D-148 (5) says, but nothing shows this
  case was considered.
- **Files:** those three, `test/plan-acceptance.test.ts`
- **Overlap:** TASK-317. TASK-315 (merged as PR #558) dealt with quarters not open
  yet, not ones already over.
- Reproduced at the audited commit; check it again after #558. Batch N.

### MUS-1: An album whose id is cut at 120 characters on a hyphen is refused everywhere
- **Where:** `src/db/music-writes.ts:202-203`, `src/lib/issue-slug.ts:22-23`
- **Fails:** the album can't be opened, marked or hidden, and the follow that
  added it can't be undone. No screen uses these routes yet.
- **Fix:** let the check accept every id the catalog can write.
- **Files:** `src/db/music-writes.ts`
- **Overlap:** TASK-233, 234, 235, 267, 268, 273 and 274 name the file. TASK-231
  is the first screen to need it. Reproduced. Batch J.

### MUS-2: The automatic edition pick can choose a release with no tracks
- **Where:** `src/lib/musicbrainz.ts:163-175`, `:327-333`
- **Fails:** the album's tracks never load, though a complete release was in the
  list. Whether MusicBrainz returns such a release isn't proven.
- **Fix:** pass over releases with no tracks when any has some.
- **Files:** `src/lib/musicbrainz.ts`
- **Overlap:** TASK-245, 268 and 273 name the file; TASK-233 is the first screen
  to need it. Reproduced on made-up answers. Batch J.

### MUS-3: Following an artist lists bootleg-only and promo-only releases
- **Where:** `src/lib/musicbrainz.ts:295`
- **Fails:** mostly with *Live* on, bootleg concerts land in *To listen*.
- **Fix:** add `release-group-status=website-default`. MusicBrainz's docs describe
  it but don't state the default, so check one live answer first. Do it before
  TASK-231: a later follow won't remove rows already written.
- **Files:** `src/lib/musicbrainz.ts` and its tests
- **Overlap:** as MUS-2. Batch J.

### SCR-3: A comment on the live flag's line gets past the PowerShell loaders' guard
- **Where:** `etl/load.ps1:26-28`, `:46`, `etl/rebuild.ps1:52-53`, `:70`,
  `etl/load-comics.ps1:40-42`, `:55`
- **Fails:** `LEDGER_LIVE=true  # note` isn't read as `true`, so the load goes
  ahead. The bash versions refuse.
- **Fix:** refuse unless the flag is empty, `false`, `0` or `no`.
- **Files:** the three scripts, `test/load-scripts.test.ts`
- **Overlap:** none. Reproduced with made-up values. Batch I.

### SCR-5: `load.sh` says "loaded." when the views failed
- **Where:** `etl/load.sh:102-103`
- **Fix:** add `-v ON_ERROR_STOP=1`, as the PowerShell version has.
- **Files:** `etl/load.sh`, `test/load-scripts.test.ts`
- **Overlap:** none. Read, with psql's manual. Batch I.

### SCR-6: `rebuild.ps1 -Seed <dir>` extracts into `seed/` but loads `<dir>`
- **Where:** `etl/rebuild.ps1:98`, `:103`
- **Fails:** old data is loaded and then checked against itself. Development only.
- **Fix:** pass `--out $Seed` to the extract.
- **Files:** `etl/rebuild.ps1`, `test/rebuild-extract-args.test.ts`
- **Overlap:** none. Read. Batch I.

### SCR-7: Moving an app file into `docs/` makes the change look docs-only
- **Where:** `scripts/ci-scope.mjs:47`, `:61`, `scripts/lib/release.mjs:88`,
  `scripts/release.mjs:71`, `scripts/verify-docs.mjs:25`
- **Fails:** git's rename detection lists only the new path, so CI's browser suite,
  the Vercel build and Release's list can all skip a real change.
- **Fix:** add `--no-renames`.
- **Files:** those four, `test/ci-scope.test.ts`, `test/release.test.ts`
- **Overlap:** roadmap 0.16 names `ci-scope.mjs`. Reproduced. Batch I.

### SHR-3: On a short, narrow desktop window the Books rail cuts off Settings
- **Where:** `src/app/globals.css:395-399`, `:459`
- **Fails:** at 1024 to 1279px wide, Settings is gone below about 673px tall,
  Progress below 617 and Inbox below 575, and the rail doesn't scroll.
- **Fix:** a layout choice: scrolling clips the rail's tooltips and menus, and
  tighter spacing changes the drawn design.
- **Files:** `src/app/globals.css`, `test/e2e/shell.spec.ts`
- **Overlap:** TASK-309, 311, 318 and 322 name `globals.css`. Measured in
  Chromium. Batch N.

### SHR-4: Three settings show their old value when you come Back to Settings
- **Where:** `src/components/ShowCovers.tsx:18-24`, `src/components/StartOn.tsx:23-27`,
  `src/components/ParkedReviewSetting.tsx:25`, `:34-53`
- **Fix:** refresh the router after a save, as the reading pace does.
- **Files:** those three
- **Overlap:** TASK-231 names `StartOn.tsx`. Partly reproduced; the reuse of the
  page is read. Batch G.

### SHR-6: Pressing Back while a detail sheet is closing goes back two screens
- **Where:** `src/components/RouteSheet.tsx:231-243`
- **Fails:** in the 200 ms or so of the closing animation, your Back and the
  sheet's own both run.
- **Fix:** cancel the sheet's Back when a `popstate` arrives or the sheet goes
  away.
- **Files:** `src/components/RouteSheet.tsx`
- **Overlap:** roadmap 2.6 and 3.5c name the file. Reproduced in Chromium with a
  stand-in router. Batch G.

### SHR-8: The Inbox calls last night's note "today"
- **Where:** `src/lib/inbox.ts:63-68`
- **Fails:** it counts 24-hour spans, not Eastern days. A note from 9 pm reads
  "today" the next morning.
- **Fix:** count Eastern days, as `syncLine` in `src/lib/calibre-log.ts` does.
- **Files:** `src/lib/inbox.ts`
- **Overlap:** TASK-231, 234, 263, 274 and 275 mention the Inbox. Reproduced.
  Batch G.

### VIEW-2: While you reread a book, its finished plan row counts as unread
- **Where:** `etl/views.sql:604`, `:615-618`, `:658-660`
- **Fails:** starting a planned reread took a year's room from 1,156,875 words to
  856,875 with nothing added. An unplanned reread isn't counted in the quarter you
  are in. Only the figures are wrong; nothing stored changes.
- **Fix:** with DBW-1. Fixing DBW-1 alone leaves more rows for this to misread.
- **Files:** `etl/views.sql`, `test/capacity.test.ts`, `test/plan-reread.test.ts`
- **Overlap:** TASK-317 and TASK-320 change `etl/views.sql`. Reproduced. Batch K.

### WAT-1: In a franchise with a removed title, a move can say "Moved" and change nothing you see
- **Where:** `src/components/FranchiseTree.tsx:88-89`, `:105`, `:116-120`, `:131`
- **Fails:** the hidden title still holds a place, so a row can move past it only.
  The first and last rows are judged wrongly, and *Place it* can miss the end.
- **Fix:** work from the rows as drawn, and send the stored place of the row above
  or below. The write needs no change.
- **Files:** `src/components/FranchiseTree.tsx`
- **Overlap:** none. Reproduced. Batch D.

### WAT-3: *Part of…* keeps showing a parent that wasn't saved, or that Undo took back
- **Where:** `src/components/FranchiseEdit.tsx:62`, `:65-67`, `:86-93`
- **Fix:** put the previous parent back when the save fails and after an undo.
- **Files:** `src/components/FranchiseEdit.tsx`
- **Overlap:** none. Reproduced. Batch D.

### WAT-5: *Stopped* says "Dropped after S2" for a show watched to season 3 with one skipped
- **Where:** `src/components/WatchStatusPanel.tsx:190-191`,
  `src/db/watch-queries.ts:1080`
- **Fix:** print the highest watched season, not how many were watched.
- **Files:** those two, `test/watch-status-tabs.test.ts`
- **Overlap:** roadmap 8.12 will redraw this line; TASK-240 and 8.11 name
  `watch-queries.ts`. Reproduced. Batch D.

## Noticed later, 2026-12-26

Seven faults seen while the tech debt review's cards were built. Each was **read**
in the code at `f7cd833f`; none was reproduced, and no second reader tried to
disprove them. All are low. Two batches: O is the app, P the scripts.

| ID | Batch | Where | What goes wrong | Fix |
|---|---|---|---|---|
| LATE-1 | O | `src/db/calibre-sync.ts:177` | The sync's check of a Calibre id has no upper limit. One over 2,147,483,647 would fail in the database as a 500, where the other routes answer 400. Calibre's own ids are nowhere near it. | The limit the other routes have |
| LATE-2 | O | `src/app/comics/[runId]/page.tsx:14`, `add/page.tsx:27`, `issue/[issueId]/page.tsx:17`, and that issue's sheet under `@modal` | An address with a broken escape, such as `/comics/%E0`, throws. The books and watch pages catch it and say not found. | The same `try` |
| LATE-3 | O | `src/app/books/list/page.tsx:34`, `listBooks` in `src/db/queries.ts` | `/books/list?q=a&q=b` gives a list where text is expected, and `trim` throws. Only a hand-edited address does this. | Take the first value |
| LATE-4 | O | `src/components/OwnedToggles.tsx:81` | Nothing stops a second press of *Paper* or *Audiobook* before the first is answered. The two writes can arrive in either order, so the book could be left with the opposite of what the button shows until the page refreshes. | Send one at a time |
| LATE-5 | P | `etl/extract.py:131` | `normalize_date` accepts 31 February, which the database then refuses, so the comics load would stop on a mistyped date without naming the row. | Check it is a real day |
| LATE-6 | P | `scripts/release.mjs:103` | When Neon answers that a branch is busy (423), Release stops. `db-refresh` and the preview cleanup wait and try again. Nothing is harmed; Release is run again. | The same retry |
| LATE-7 | P | `etl/load.ps1:33`, `rebuild.ps1:59`, `load-comics.ps1:47` | The PowerShell loaders skip a line that starts with `export`, which the bash ones and Node read. With `export LEDGER_LIVE=true` in the env file, their guard would not see the flag. The runbook's line has no `export`. | Accept `export`, as the bash guard does |

## Questions for the owner

1. **DBQ-1 and DBQ-6: should a book be offered, or placed, as next before it is
   out?** DBQ-6: *Or keep going* on the books dashboard
   (`src/db/queries.ts:3212`, `etl/views.sql:1066`) can offer a followed series'
   next book, with *Start*, when its release is years away. D-198 and D-260 allow
   it; D-270 (3) points the other way. The same answer settles both, and whether a
   book on *Coming out* that is already out should be placed.
2. **DBW-1 and VIEW-2:** when a finished read has no date, or only a year, does
   its plan row stay in the quarter it was planned for?
3. **DBW-3:** should *Even out* leave finished books and past quarters alone?
4. **VIEW-1:** is a stored air date for seasons worth a new column?
5. **COM-2:** should ticking an issue again bring back the date it had?
6. **COM-4:** should the review offer the annual you already have?

## Looked at and left out

- **SCR-1, refuted:** a migration numbered after a released one but dated before it
  would be skipped. `check:migrations` already fails in every case this repo has
  had. Checking the order as well would be a few lines.
- **SCR-4, refuted:** the test database guard compares names, so it misses one
  database reached by two host names. That takes two mistakes at once, and only
  the development database would be at risk.
- **SHR-5, already tracked as 6.33:** Esc in *All reads* closes the book sheet.
  6.33 names the two date pickers; the *which copy* control has the same bug.
- Two Calibre cases that can't be reached in practice today: an undone read coming
  back after a failed write to Calibre, and the backfill's limit of 5,000 ISBNs
  (the library has about 4,150).

## What this audit didn't do

- Nothing ran against a deployed site, the development database or production.
  COM-3, SHR-4 and SHR-6 would gain most from a check in the running app.
- No request was sent to TMDB, Metron, Hardcover or MusicBrainz, so claims about
  what those services return are marked as unproven.
- `.d.mts` files (types only) were skipped.
