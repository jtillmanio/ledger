# Copy pass: plainer words on every built screen

Roadmap 6.27 (F-44), part 1 of 3 (TASK-164). Owner intake, 2026-11-24: *less fluffy, more direct*.

Every string below started as a proposal. A section whose table is followed by
an *Applied:* line had the new text put in the app and the design files; the
rest are unchanged. Mark each row in
its **Mark** cell: *keep* (leave it as it is), *take* (use the proposal), or
*edit:* followed by your own text. TASK-165 applied the marks on the books
screens and TASK-166 on comics and the shared screens, and TASK-166 moved the
rules into `docs/04-design.md` § 11. Interface (11.10 Voice), where new
screens read them. Every row is now applied.

**This is a finished record** (roadmap 6.71, D-281). A message may move or change
after it, and a new screen needs no line here: only the rules still bind, and
`test/copy-pass.test.ts` checks that § 11 keeps them.

The proposals were reworded on 2026-11-30 after your first read, toward the
voice of a standard application: professional, direct, neither casual nor
fluffy (rule 6). The owner then marked every row *take* (2026-11-30, PR #370).
That includes row 21, whose old text is also in `design/STYLE_GUIDE.md`, so the
owner's *take* is the permission to change that protected file there.

**Base:** every `file:line` below is as of commit `583039d`
(`test/copy-pass.test.ts` checks each one against that commit). A `…` stands for a
value the code fills in: a title, a count, a year.

## Rules

1. **State the result**, not how Ledger produces it. "The search carries over as the title." → "Your search is used as the title."
2. **Cut asides and filler** that add nothing to the fact. "Nothing's on the go, and that's fine." → "No books in progress."
3. **State a failure and stop**, with no *Nothing was written* or *Nothing changed* after it. "Couldn't add it. Nothing was written." → "Couldn't add it."
4. **Use common terms**, not internal ones such as *staged*, *cached*, *capacity* or *label grammar*. "Nothing staged yet. Search, then tap … on the issues you want." → "No issues selected. Search, then tap … on the issues you want."
5. **Keep the data model's terms** as they are: Someday, On deck, Unlisted, Parked, Reading, Tracking and *stretch year*. "Someday leaves the plan. The book stays on your to-read list." → "Someday removes it from the plan but keeps it on your to-read list."
6. **Write like a standard application**, neutral and direct, with no casual phrasing and no colon or semicolon joining two thoughts. "Metron is busy. Search again when you're ready." → "Metron is busy. Try again later."

## How the tables read

One table per built screen, by its `design/mockups-index.md` id. **Where** names every place the
string lives: the app's `file:line`, and the design files' lines where they
draw the same words (TASK-165 and TASK-166 change both): `design/mockups.html`,
and the feel pass (`design/Ledger Feel Review.dc.html`, `design/LedgerDesktop.dc.html`,
`design/STYLE_GUIDE.md`), which beats the mockup on the copy it draws (D-40). A
`design/STYLE_GUIDE.md` line means the string is approved feel-pass copy, and that
file is protected: changing it there needs your permission. The strings the
screens show from `src/lib/` (review lines, the Calibre log's headings, toasts)
were reviewed with the rest, and a row sits under the screen that shows it; the
API's messages for a malformed request (`src/app/api/`, `src/lib/`) were not
proposed. **Specs** names the tests whose text holds the string, or its
first sentence, so they are the ones to check when it changes (a shared first
sentence can name a test of another string). A row counts once even
when its string sits in several files. Under each table, *Reviewed* counts the
strings found in that screen's files (including one-word labels and the API's
messages for a malformed request, which no one reads on a screen); those
without a row are already plain.

## `home` — Comics dashboard

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 1 | Every hard and soft prerequisite for these is finished. Ordered by your tier, shortest first. | `src/app/comics/(dash)/page.tsx:123` | All prerequisites for these are read. Sorted by tier, then length. | — | take |
| 2 | Nothing is fully unlocked. Finish a run in progress, or open the hard-prereqs-only list. | `src/app/comics/(dash)/page.tsx:132` | No runs are ready. Finish a run in progress, or view runs with only soft prerequisites left. | — | take |

*Reviewed:* 42 strings in 4 files; 2 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `runs` — Run list

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 129 | … of … shown | `src/app/comics/runs/page.tsx:25` | Showing … of …. | `list-totals.test.tsx` | take |

*Reviewed:* 12 strings in 1 file; none to change. Row 129 came after (owner, 2026-12-16, from the Owner checklist): the run list takes row 51's *Showing … of ….* while a filter narrows it, and *… shown* with none, as the Library does. Not row 51's *Search or filter to narrow the list.*: the run list has no search, and its denominator is the whole list, not a capped page.

*Applied:* `fix/comics-runs-count-line` (2026-12-16).

## `spine` — Run detail

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 3 | Including everything reachable through the prerequisite chain, not just direct links. | `src/app/comics/[runId]/page.tsx:56` | Includes indirect prerequisites. | — | take |
| 4 | Couldn't copy. The browser didn't allow it. | `src/components/IssueRow.tsx:258` | Couldn't copy to the clipboard. | — | take |

*Reviewed:* 76 strings in 5 files; 2 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `range` — Range marking

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 5 | They count as read and stay out of pace. | `src/components/RangeSheet.tsx:126` | These count as read but not toward your pace. | — | take |

*Reviewed:* 33 strings in 2 files; 1 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `addsearch` — Add issues: search

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 6 | Metron isn't set up here, so only your catalog was searched. Nothing was added. | `src/components/IssueSearch.tsx:128` | Metron isn't set up. Only your catalog was searched. | `issue-search.test.tsx` | take |
| 7 | Metron did not answer. Nothing was added. | `src/components/IssueSearch.tsx:129`<br>`design/mockups.html:8093` | Metron didn't respond. | `issue-search.test.tsx` | take |
| 8 | Metron is busy. Search again when you're ready. | `src/components/IssueSearch.tsx:145` | Metron is busy. Try again later. | — | take |
| 9 | Your catalog first, then Metron. Searches as you type. | `src/components/IssueSearch.tsx:166`<br>`design/mockups.html:2116` | Searches your catalog, then Metron. | `e2e/issue-search.spec.ts`<br>`issue-search.test.tsx` | take |
| 10 | Not what you meant? … The query carries over. | `src/components/IssueSearch.tsx:187` | Not what you meant? … Your search is kept. | — | take |
| 11 | Nothing staged yet. Search, then tap … on the issues you want. | `src/components/AddIssues.tsx:281` | No issues selected. Search, then tap … on the issues you want. | — | take |
| 12 | Staged | `src/components/AddIssues.tsx:278`<br>`design/mockups.html:2203`<br>`design/mockups.html:2233` | Selected | — | take |
| 13 | Couldn't add them. Nothing was written; your lines are still here. | `src/components/AddIssues.tsx:219` | Couldn't add them. Your lines are still here. | `paste-books.test.tsx` | take |
| 14 | That Metron result is no longer cached. Search again. | `src/app/api/runs/[runId]/issues/route.ts:82` | That Metron result has expired. Search again. | — | take |
| 15 | Another add got there first. Nothing was written; try again. | `src/app/api/runs/[runId]/issues/route.ts:97` | Another change was saved first. Try again. | — | take |
| 16 | not in the label grammar | `src/components/IssueSearch.tsx:216` | not a recognized label | `issue-search.test.tsx` | take |

*Reviewed:* 95 strings in 7 files; 11 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `bulk` — Add issues: type it

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 17 | Nothing to review yet. Type or paste labels, one per line: | `src/components/AddIssues.tsx:284` | Type or paste issues, one per line: | `paste-books.test.tsx` | take |
| 18 | Not in the label grammar, but in your catalog. | `src/lib/bulk-review.ts:152` | Not a recognized label, but found in your catalog. | — | take |
| 19 | Not in the label grammar. Keep it as typed, or drop it. | `src/lib/bulk-review.ts:152` | Not a recognized label. Keep it as typed or remove it. | — | take |
| 20 | Another label already has the id … would get, so it would be saved with -2. Two comics can't share a label's id (D-15): rename one. | `src/lib/bulk-review.ts:304` | Another label already uses this ID, so this one would be saved with -2. Rename one of them. | — | take |

*Reviewed:* 67 strings in 3 files; 4 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `bdash` — Books dashboard

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 21 | Nothing's on the go, and that's fine. | `src/components/BetweenBooks.tsx:86`<br>`design/mockups.html:2560`<br>`design/mockups.html:2645`<br>`design/mockups.html:2685`<br>`design/mockups.html:2760`<br>`design/mockups.html:2876`<br>`design/Ledger Feel Review.dc.html:143`<br>`design/Ledger Feel Review.dc.html:449`<br>`design/Ledger Feel Review.dc.html:864`<br>`design/LedgerDesktop.dc.html:185`<br>`design/LedgerDesktop.dc.html:379`<br>`design/STYLE_GUIDE.md:747` | No books in progress. | `e2e/books-dashboard.spec.ts` | edit: *(cut the line)* |
| 22 | Nothing on the go right now. | `src/app/books/page.tsx:84`<br>`design/mockups.html:2556`<br>`design/mockups.html:2641`<br>`design/mockups.html:2682`<br>`design/mockups.html:2756`<br>`design/mockups.html:2871`<br>`design/Ledger Feel Review.dc.html:776`<br>`design/LedgerDesktop.dc.html:371` | No books in progress. | `e2e/books-dashboard.spec.ts` | take |
| 23 | Nothing on deck. A book with no year yet waits here. | `src/app/books/page.tsx:115` | Nothing on deck. Books without a planned year appear here. | — | take |
| 24 | about … at your set pace | `src/components/BooksNow.tsx:52`<br>`design/mockups.html:2523`<br>`design/mockups.html:2609`<br>`design/mockups.html:2724`<br>`design/mockups.html:2825`<br>`design/mockups.html:2915` | about … at your pace | `e2e/books-dashboard.spec.ts` | take |
| 25 | Couldn't plan …. Nothing changed. | `src/components/OnDeckRow.tsx:50` | Couldn't plan …. | — | take |

*Reviewed:* 103 strings in 10 files; 5 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `status` — Status

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 26 | The plan starts empty; nothing is added for you. | `src/app/books/status/page.tsx:145`<br>`design/mockups.html:8033` | Only books you add to the plan appear here. | `e2e/status.spec.ts` | take |
| 27 | Couldn't finish …. Nothing changed. | `src/components/FinishBook.tsx:68`<br>`src/components/ThumbBar.tsx:116` | Couldn't finish …. | `e2e/status.spec.ts`<br>`thumb-bar.test.tsx` | take |
| 28 | Couldn't start …. Nothing changed. | `src/components/ThumbBar.tsx:116` | Couldn't start …. | — | take |

*Reviewed:* 82 strings in 6 files; 3 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `plan` — Plan by quarter

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 29 | … is over by … with them counted, so placing them does not make them fit; it makes the overage visible. | `src/app/books/plan/page.tsx:94` | … is over by … including these. Placing them won't change that. | — | take |
| 30 | … is still over by … — placing them made the overage visible, not smaller. | `src/components/PlaceThem.tsx:295`<br>`design/mockups.html:3411` | … is still over by …. | `e2e/place-them.spec.ts` | take |
| 31 | Couldn't place it. Nothing was written. | `src/components/PlaceThem.tsx:170`<br>`src/components/PlaceThem.tsx:188` | Couldn't place it. | — | take |
| 32 | Couldn’t place it. Nothing was written. | `src/components/PlanSheet.tsx:234` | Couldn’t place it. | — | take |
| 33 | That book has moved since. Nothing was written. | `src/components/PlanSheet.tsx:220` | That book has already been moved. | — | take |
| 34 | Grouped by why. Put a book in the year, or straight into a quarter. | `src/components/PlanSheet.tsx:273`<br>`design/mockups.html:3433` | Grouped by reason. Add a book to the year or to a specific quarter. | `e2e/plan-sheet.spec.ts` | take |
| 35 | Grouped by why. Each one is a tap; the sheet stays open. | `src/components/PlanSheet.tsx:273`<br>`design/mockups.html:3421`<br>`design/mockups.html:3492` | Grouped by reason. Tap each book to add it. | `e2e/plan-sheet.spec.ts` | take |
| 36 | Couldn’t search your books. Nothing was changed. | `src/components/PlanSheet.tsx:295` | Couldn’t search your books. | — | take |
| 37 | Couldn’t load the suggestions. Nothing was changed. | `src/components/PlanSheet.tsx:316` | Couldn’t load the suggestions. | `e2e/plan-sheet.spec.ts` | take |
| 38 | A decision, not a mistake. | `src/components/PlanSheet.tsx:528`<br>`design/mockups.html:3424` | *(cut the line)* | `e2e/plan-sheet.spec.ts` | take |
| 39 | … as a whole still has room, so there is no year to accept. | `src/components/PlanSheet.tsx:533` | … still has room. No action is needed. | `e2e/plan-sheet.spec.ts` | take |
| 40 | Suggest opens the planning sheet at the quarter with the most room. | `src/components/PlanQuarterRows.tsx:119`<br>`design/mockups.html:3312`<br>`design/mockups.html:3373`<br>`design/mockups.html:3484` | Suggest finds books for the quarter with the most room. | `plan-page.test.tsx` | take |
| 41 | … accepted as a stretch year on …. It stays at … of …, and the flag returns only if the plan grows past …. | `src/components/YearDecision.tsx:64` | … accepted as a stretch year on …. It will be flagged again only if the plan grows past …. | — | take |
| 42 | Something changed since that move. Nothing was undone. | `src/app/api/plan/route.ts:68` | Couldn't undo. Something has changed since. | — | take |

*Reviewed:* 150 strings in 9 files; 14 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `moveplan` — Move / add to a quarter

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 43 | Someday leaves the plan. The book stays on your to-read list. | `src/components/PlanPicker.tsx:191` | Someday removes it from the plan but keeps it on your to-read list. | — | take |
| 44 | That book isn't where it was. Nothing was written. Close this and try again. | `src/components/PlanPicker.tsx:270` | That book has moved. Close this and try again. | — | take |
| 45 | Couldn't move it. Nothing was written. | `src/components/PlanPicker.tsx:270`<br>`src/components/PlanPicker.tsx:286`<br>`src/components/RailDrag.tsx:13` | Couldn't move it. | `e2e/plan-rail-drag.spec.ts` | take |
| 46 | Couldn't work out that total. You can still go on. | `src/components/PlanPicker.tsx:170` | Couldn't calculate the total. You can still continue. | — | take |

*Reviewed:* 53 strings in 2 files; 4 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `blist` — Library

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 47 | Saved as 1 July …, approximate: it counts toward …, never as a real day. | `src/components/FinishDate.tsx:160`<br>`design/mockups.html:3753`<br>`design/mockups.html:3870` | Saved as 1 July …, approximate. It counts toward …. | `reading-log.test.tsx` | take |
| 48 | Saved as 1 July …, approximate: a guess, never a real day, so no days taken. | `src/components/FinishDate.tsx:162` | Saved as 1 July …, approximate. Days taken won't be calculated. | — | take |
| 49 | Couldn't save …. Nothing changed. | `src/components/OwnedToggles.tsx:81`<br>`src/components/BookShelves.tsx:107` | Couldn't save …. | `undo.test.tsx` | take |
| 50 | Couldn't queue …. Nothing changed. | `src/lib/listen-queue.ts:50` | Couldn't queue …. | — | take |
| 51 | … of … shown — search or filter to narrow | `src/app/books/list/page.tsx:66` | Showing … of …. Search or filter to narrow the list. | — | take |

*Reviewed:* 269 strings in 20 files; 5 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `follow` — Follow…

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 52 | Couldn't save …. Nothing changed. | `src/components/FollowOptions.tsx:53` | Couldn't save …. | `undo.test.tsx` | take |

*Reviewed:* 18 strings in 3 files; 1 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `finishoffer` — The finish offer

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 53 | Couldn't save …. Nothing changed. | `src/components/FollowOffer.tsx:108`<br>`src/components/ToastOffer.tsx:66` | Couldn't save …. | `undo.test.tsx` | take |

*Reviewed:* 24 strings in 4 files; 1 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `add` — Add books

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 54 | Saved as you type it. A word count is kept as stated; pages alone are estimated. Backfill fills in the rest later and never overwrites you. | `src/components/ByHand.tsx:125` | Saved as entered. Empty fields are filled in later without overwriting your entries. | — | take |
| 55 | Hardcover isn't set up here, so only your library was searched. Nothing was added. | `src/components/BookSearch.tsx:146` | Hardcover isn't set up. Only your library was searched. | `add-book-sheet.test.tsx` | take |
| 56 | The search did not answer. Nothing was added. | `src/components/BookSearch.tsx:155` | The search failed. Try again. | — | take |
| 57 | Hardcover did not answer. Nothing was added. | `src/components/BookSearch.tsx:155` | Hardcover didn't respond. | `add-book-sheet.test.tsx` | take |
| 58 | Hardcover is busy. Search again when you're ready. | `src/components/BookSearch.tsx:169` | Hardcover is busy. Try again later. | `add-book-sheet.test.tsx`<br>`e2e/book-search.spec.ts` | take |
| 59 | Matched against your library first, then Hardcover. Searches as you type. | `src/components/BookSearch.tsx:256`<br>`design/mockups.html:4397`<br>`design/mockups.html:4447` | Searches your library, then Hardcover. | `add-book-sheet.test.tsx`<br>`e2e/book-search.spec.ts` | take |
| 60 | The search carries over as the title. | `src/components/BookSearch.tsx:287` | Your search is used as the title. | — | take |
| 61 | Matched against your library first. You confirm anything ambiguous. | `src/components/PasteBooks.tsx:213`<br>`design/mockups.html:4424`<br>`design/mockups.html:4475`<br>`design/mockups.html:4490` | Matched against your library. You'll be asked to confirm unclear matches. | `paste-books.test.tsx` | take |
| 62 | A book you picked, or the shelf, is gone. Nothing was written; check your lines again. | `src/components/PasteBooks.tsx:182` | A selected book or shelf no longer exists. Review your list and try again. | — | take |
| 63 | Couldn't add them. Nothing was written; your lines are still here. | `src/components/PasteBooks.tsx:183` | Couldn't add them. Your lines are still here. | `paste-books.test.tsx` | take |
| 64 | Nothing to review yet. Paste a list, one book per line: Title - Author, or paste two columns (title, author). | `src/components/PasteBooks.tsx:227` | Paste one book per line as Title - Author, or paste two columns (title, author). | `paste-books.test.tsx` | take |
| 65 | That book or shelf is gone. Nothing was written; search again. | `src/components/AddBooks.tsx:280` | That book or shelf no longer exists. Search again. | — | take |
| 66 | Couldn't add it. Nothing was written. | `src/components/AddBooks.tsx:295`<br>`src/components/AddBooks.tsx:326` | Couldn't add it. | — | take |
| 67 | Couldn't make …. Nothing was written. | `src/components/NewShelf.tsx:66` | Couldn't make …. | — | take |
| 68 | That book is gone from your library. Nothing was written; search again. | `src/app/api/books/route.ts:72` | That book is no longer in your library. Search again. | — | take |
| 69 | That shelf is gone. Nothing was written. | `src/app/api/books/route.ts:73`<br>`src/app/api/books/bulk/route.ts:71` | That shelf no longer exists. | — | take |
| 70 | A book a line was pointed at is gone from your library. Nothing was written; check again. | `src/app/api/books/bulk/route.ts:69` | A matched book is no longer in your library. Review your list and try again. | — | take |
| 71 | Something changed since that add. Nothing was undone. | `src/app/api/books/route.ts:102` | Couldn't undo. Something has changed since. | `add-book.test.ts` | take |

*Reviewed:* 203 strings in 15 files; 18 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `shelves` — Shelves

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 72 | Search your library or Hardcover, paste a list, or type a book in by hand. It lands at the end of the shelf. | `src/app/books/shelves/[id]/page.tsx:67`<br>`design/mockups.html:4690` | New books are added to the end of the shelf. | — | take |
| 73 | A shelf is any set of books you track as a unit, in the order you choose: a reading order across series, a theme, something you invent. | `src/components/ShelfList.tsx:8`<br>`design/mockups.html:4632`<br>`design/mockups.html:4682`<br>`design/mockups.html:4755` | A shelf is a set of books in an order you choose, such as a reading order across series or a theme. | — | take |
| 74 | Something changed on that shelf since. Nothing was undone. | `src/app/api/shelves/[id]/route.ts:57` | Couldn't undo. The shelf has changed since. | — | take |
| 75 | That shelf has a book, a description or a follow now. Nothing was undone. | `src/app/api/shelves/[id]/route.ts:76` | Couldn't undo. The shelf now has a book, description or follow. | — | take |

*Reviewed:* 43 strings in 6 files; 4 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `series` — Series

No strings to change.

*Reviewed:* 37 strings in 5 files; none to change.

## `universes` — Universes

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 76 | A universe comes from a book's superseries in Calibre (#superseries). They show here after a Calibre sync. | `src/components/UniversesList.tsx:83`<br>`design/mockups.html:5216` | Universes come from the #superseries field in Calibre and appear after a sync. | — | take |

*Reviewed:* 20 strings in 2 files; 1 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `progress` — Progress

No strings to change.

*Reviewed:* 38 strings in 4 files; none to change.

## `author` — Author and universe pages

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 77 | A book joins … when its superseries in Calibre names it, at the next sync. | `src/components/GroupingBooks.tsx:166`<br>`design/mockups.html:5507` | Books appear here after the next sync once their #superseries in Calibre is set to …. | — | take |

*Reviewed:* 22 strings in 3 files; 1 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `thisorthat` — This or that: the finish's toast with Rank it in 2026 first, above Now reading and +N · Follow…

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 78 | Couldn't load …'s ranking. Nothing changed. | `src/components/RankSorter.tsx:103` | Couldn't load …'s ranking. | — | take |

*Reviewed:* 21 strings in 2 files; 1 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `top` — Top books

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 79 | Nothing finished yet. Each book you mark Read lands here, in the year you finished it, to rank. | `src/app/books/top/page.tsx:53` | No finished books yet. Books you mark Read appear here by year for ranking. | `e2e/status.spec.ts` | take |
| 80 | A read with no finish date has no year to rank in. Give it a date from its status in the Library and it joins that year. | `src/app/books/top/page.tsx:80` | These books have no finish date. Add one in the Library to rank them in that year. | — | take |

*Reviewed:* 48 strings in 3 files; 2 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `releases` — Coming out

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 81 | Books you want when they come out wait here, then move to your list when you have them. | `src/app/books/releases/page.tsx:45`<br>`design/mockups.html:5675` | Books that aren't out yet appear here. Tap Got it when you have one to move it to your list. | — | take |
| 82 | Couldn't save that. Nothing changed. | `src/components/GotIt.tsx:65` | Couldn't save that. | `e2e/calibre-page.spec.ts` | take |
| 83 | That book isn't on Coming out any more. Nothing changed. | `src/app/api/releases/route.ts:24` | That book isn't on Coming out any more. | — | take |
| 84 | That book is back already. Nothing changed. | `src/app/api/releases/route.ts:32` | That book is back already. | — | take |
| 85 | That book is on your list now. Nothing changed. | `src/app/api/releases/route.ts:38` | That book is on your list now. | — | take |

*Reviewed:* 27 strings in 3 files; 5 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `parked` — The parked review

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 86 | A book you park waits here, off your list and out of the plan, until you decide what to do with it. | `src/app/parked/page.tsx:41`<br>`design/mockups.html:5774` | Parked books stay here, off your list and out of the plan, until you decide what to do with them. | — | take |
| 87 | Couldn't save that. Nothing changed. | `src/components/ParkedRow.tsx:89` | Couldn't save that. | `e2e/calibre-page.spec.ts` | take |
| 88 | Couldn't plan it. Nothing was written. | `src/components/ParkedRow.tsx:27` | Couldn't plan it. | — | take |
| 89 | That book is gone from your library. Nothing was written. | `src/components/ParkedRow.tsx:155` | That book is no longer in your library. | — | take |
| 90 | Couldn't record the review. Nothing changed. | `src/components/ParkedDone.tsx:49` | Couldn't record the review. | — | take |

*Reviewed:* 38 strings in 4 files; 5 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `started` — Series you've started

No strings to change. Built after the copy pass (task 5.37, TASK-218, D-218): its copy is the mockup's, written to these rules.

## `capture` — Quick capture

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 91 | Nothing waiting. A run someone mentioned, a book a video name-dropped: jot it above and sort it out later. | `src/app/inbox/page.tsx:39` | Your inbox is empty. Note a run or book above to review later. | `inbox.test.tsx` | take |
| 92 | Resolving a comics note opens Add issues. A books note opens Add books, pre-filled with the text as a search. | `src/app/inbox/page.tsx:87` | Resolving a comics note opens Add issues. Resolving a books note opens Add books with the note as the search. | — | take |

*Reviewed:* 43 strings in 4 files; 2 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `bookdetail` — Book detail

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 93 | Finishing it logs a dated entry here. Rereads append rather than overwrite. | `src/components/BookDetail.tsx:229`<br>`design/mockups.html:6803`<br>`design/mockups.html:6907` | Each completed read is listed here. | — | take |
| 94 | Tap a shelf to put the book on it or take it off. Each one saves at once, with an Undo. | `src/components/BookShelves.tsx:128`<br>`design/mockups.html:6925` | Tap a shelf to add or remove this book. Changes save immediately and can be undone. | — | take |

*Reviewed:* 68 strings in 5 files; 2 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `settings` — Settings

No strings to change.

*Reviewed:* 60 strings in 11 files; none to change.

## `calibre` — Settings → Calibre

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 95 | Merge or keep separate; the next sync carries out the answer, and you can change it until then. | `src/app/settings/calibre/page.tsx:95`<br>`design/mockups.html:7283`<br>`design/mockups.html:7347` | Choose Merge or Keep separate. The next sync applies your choice, and you can change it until then. | — | take |
| 96 | A second Calibre book for one Ledger book is mended in Calibre: remove or retitle the copy. | `src/app/settings/calibre/page.tsx:97` | Two Calibre books match one Ledger book. Remove or rename the duplicate in Calibre. | — | take |
| 97 | A near spelling waited for a merge or separate decision. | `src/app/settings/calibre/page.tsx:98` | A similar spelling was awaiting Merge or Keep separate. | — | take |
| 98 | Skipped columns (missing, or held until the books cutover) | `src/lib/calibre-log.ts:51`<br>`design/mockups.html:7286`<br>`design/mockups.html:7350` | Skipped columns (missing, or held until books move to Ledger) | — | take |

*Reviewed:* 57 strings in 4 files; 4 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `telescope` — Telescope

No strings to change. The telescope draws counts and labels from the data (`src/components/telescope/`), none of them prose.

## `queue` — Comics Up next

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 99 | The queue is yours; nothing is added for you. | `src/app/comics/status/page.tsx:83`<br>`design/mockups.html:8028` | Only runs you add to the queue appear here. | — | take |
| 100 | Nothing is added for you. | `src/app/comics/status/page.tsx:94`<br>`design/mockups.html:7745` | *(cut the line)* | — | take |

*Reviewed:* 21 strings in 4 files; 2 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `issuedetail` — Issue detail

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 101 | Each run keeps its own mark. There is no mark all. | `src/components/IssueRecord.tsx:91`<br>`design/mockups.html:7819`<br>`design/mockups.html:7835` | Each run keeps its own mark. | `issue-detail.test.tsx` | take |

*Reviewed:* 34 strings in 5 files; 1 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `krakoa` — Run detail

No strings to change. The run detail at scale draws the same strings as `spine` (its copy menu is `src/components/IssueRow.tsx`), so its rows are there.

## `batch` — Batch sheet

No strings to change.

*Reviewed:* 50 strings in 2 files; none to change.

## `dashextras` — Dashboard extras

No strings to change. Only the inbox chip is built (*N in inbox*), and it has nothing to change; *Tonight*, *Since* and the timer chip are not built.

## `states` — Offline, loading, empty, metadata pending, all read here, covers in a row

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 102 | Couldn't load this book. Nothing was changed. | `src/app/@modal/(.)book/[id]/error.tsx:11`<br>`src/app/book/[id]/error.tsx:9` | Couldn't load this book. | `book-detail.test.tsx` | take |
| 103 | Couldn't load this issue. Nothing was changed. | `src/app/@modal/(.)comics/[runId]/issue/[issueId]/error.tsx:11`<br>`src/app/comics/[runId]/issue/[issueId]/error.tsx:9` | Couldn't load this issue. | `issue-detail.test.tsx` | take |
| 104 | Couldn't load this author. Nothing was changed. | `src/app/books/authors/[id]/error.tsx:18` | Couldn't load this author. | — | take |
| 105 | Couldn't load the plan. Nothing was changed. | `src/app/books/plan/error.tsx:12` | Couldn't load the plan. | `e2e/plan-rail.spec.ts` | take |
| 106 | Couldn't load your series. Nothing was changed. | `src/app/books/series/error.tsx:13` | Couldn't load your series. | `e2e/series.spec.ts`<br>`series-list.test.tsx` | take |
| 107 | Couldn't load this series. Nothing was changed. | `src/app/books/series/[id]/error.tsx:18` | Couldn't load this series. | `e2e/series.spec.ts`<br>`series-books.test.tsx` | take |
| 108 | Couldn't load your shelves. Nothing was changed. | `src/app/books/shelves/error.tsx:13` | Couldn't load your shelves. | `e2e/book-detail.spec.ts`<br>`shelves-page.test.tsx` | take |
| 109 | Couldn't load this shelf. Nothing was changed. | `src/app/books/shelves/[id]/error.tsx:18` | Couldn't load this shelf. | `shelves-page.test.tsx` | take |
| 110 | Couldn't load your universes. Nothing was changed. | `src/app/books/universes/error.tsx:13` | Couldn't load your universes. | `e2e/universes.spec.ts`<br>`universes-list.test.tsx` | take |
| 111 | Couldn't load this universe. Nothing was changed. | `src/app/books/universes/[id]/error.tsx:18` | Couldn't load this universe. | — | take |
| 112 | Couldn't load what you've parked. Nothing was changed. | `src/app/parked/error.tsx:12` | Couldn't load what you've parked. | `e2e/parked-review.spec.ts` | take |
| 113 | Couldn't load your progress. Nothing was changed. | `src/app/progress/error.tsx:12` | Couldn't load your progress. | `e2e/progress.spec.ts` | take |
| 114 | Couldn't load what's coming out. Nothing on your list was changed. | `src/app/books/releases/error.tsx:12` | Couldn't load what's coming out. | — | take |
| 115 | Couldn't load your top books. No rank was changed. | `src/app/books/top/error.tsx:12` | Couldn't load your top books. | — | take |

*Reviewed:* 72 strings in 25 files; 14 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## `apistates` — Live-API states

No strings to change. The live-API lines (searching, busy, no answer) are the add screens' own: their rows are under `addsearch` and `add`.

## `rebalance` — Rebalance sheet and the settled stretch year, on Plan

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 116 | Nothing past a quarter’s rule is still to read: a started book stays where it is. | `src/components/RebalanceSheet.tsx:113` | All books over the quarter's limit are already started. Started books aren't moved. | — | take |
| 117 | Nothing moves. The amber clears, and stays cleared until the plan grows past …. | `src/components/RebalanceSheet.tsx:169`<br>`design/mockups.html:8127`<br>`design/mockups.html:8160` | Nothing moves. The flag clears until the plan grows past …. | `e2e/rebalance.spec.ts` | take |
| 118 | … fits its capacity: there is nothing to rebalance. | `src/components/RebalanceSheet.tsx:99` | … fits. Nothing needs rebalancing. | — | take |
| 119 | … fits its capacity now: there is nothing to accept. | `src/components/RebalanceSheet.tsx:28` | … fits now. No action is needed. | — | take |
| 120 | … fits its capacity: there is nothing to accept | `src/app/api/plan/rebalance/route.ts:42` | … fits. No action is needed | — | take |
| 121 | Couldn't accept it. Nothing was saved. | `src/components/RebalanceSheet.tsx:28`<br>`src/components/RebalanceSheet.tsx:30` | Couldn't accept it. | — | take |
| 122 | Couldn't undo it. Nothing changed. | `src/components/RebalanceSheet.tsx:40`<br>`src/components/RebalanceSheet.tsx:42` | Couldn't undo it. | — | take |
| 123 | Couldn't do that. Nothing was changed. | `src/components/RebalanceSheet.tsx:127`<br>`src/components/RebalanceSheet.tsx:143` | Couldn't do that. | — | take |
| 124 | Something changed since then. Nothing was undone. | `src/app/api/plan/rebalance/route.ts:70` | Couldn't undo. Something has changed since. | — | take |

*Reviewed:* 47 strings in 2 files; 9 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `planmonth` — Plan rail

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 125 | over capacity | `src/components/RailLegend.tsx:18`<br>`design/mockups.html:3662` | over the limit | `e2e/plan-picker.spec.ts`<br>`e2e/plan-sheet.spec.ts`<br>`e2e/rebalance.spec.ts`<br>`e2e/skeletons.spec.ts`<br>`plan-acceptance.test.ts`<br>`plan-rail.test.ts` | take |
| 126 | merged under 24px, or folded past the top | `src/components/RailLegend.tsx:19` | combined when small, or folded past the top | — | take |

*Reviewed:* 56 strings in 5 files; 2 with a proposal.

*Applied:* TASK-165 (2026-11-30).

## `watchlistpage` — Watch list and saved views

No strings to change.

Drawn and built after the pass (task 8.3, TASK-190): the saved views' strings were written to the rules above (`src/components/WatchViews.tsx`, `src/components/WatchViewSheets.tsx`, `src/app/watch/list/page.tsx`, `src/components/TitleRow.tsx`). A failure states itself and stops (*Couldn't add Frozen to Nolan.*), and the toasts state the result (*Added Frozen to Nolan*, *Deleted Nolan* · *no title changed*). The list's own rows and filters (TASK-187, TASK-188) are `watchlist`'s, below, not reviewed by the pass.

*Reviewed:* 41 strings in 4 files; none to change.

## `watchshelves` — Watch shelves

No strings to change.

Drawn and built after the pass (task 8.6, TASK-202): the strings were written to the rules above, and the screen's words are the book shelves' where it shares them (`src/app/watch/shelves/page.tsx`, `src/app/watch/shelves/[id]/page.tsx`, `src/components/ShelfTitles.tsx`, `src/components/AddToTitleShelf.tsx`, `src/components/TitleShelfSheet.tsx`, `src/lib/title-shelves.ts`). A failure states itself and stops (*Couldn't add to the shelf. Nothing changed.*), and the toast states the result (*Added 3 titles to Nolan* · *1 already on it*).

*Reviewed:* the strings in those 6 files, when written; none to change.

## `watchperson` — A person's page

No strings to change.

Drawn and built after the pass (task 8.10, TASK-206): the strings were written to the rules above, and the add's words are Search's where it shares them (`src/app/watch/person/[id]/page.tsx`, `src/app/watch/person/[id]/error.tsx`, `src/components/PersonOtherWork.tsx`, `src/lib/watch-person.ts`). A failure states itself and stops (*Couldn't reach TMDB. Nothing was looked up.*, *Couldn't load this person.*), and the toast states the result (*Enemy added*); *Add these to a shelf…* is `watchshelves`' picker.

*Reviewed:* the strings in those 4 files, when written; none to change.

## `shared` — Navigation, the undo toast and the other shared parts (no screen id)

| # | String | Where | Proposal | Specs | Mark |
|---|---|---|---|---|---|
| 127 | Couldn't undo …. Nothing changed. | `src/components/Undo.tsx:207` | Couldn't undo …. | `e2e/add-books-owned.spec.ts`<br>`undo.test.tsx` | take |
| 128 | Each medium opens on its dashboard. / opens the one you used last, unless Settings → Start on names one. | `src/components/nav/MediumSheet.tsx:77` | Opens the last medium you used, unless set in Settings → Start on. | `nav-items.test.tsx` | take |

The phone bar, tab row, rail and sidebar (`src/components/nav/`), the undo toast, reorder lists, sheets and the login page.

*Reviewed:* 168 strings in 28 files; 2 with a proposal.

*Applied:* TASK-166 (2026-12-04).

## Not built

These screens have no strings in the app yet, so nothing is proposed (task 6.27 is the built screens only). Watch's `/watch` placeholder is not a screen of its own: its two lines wait for task 8.7. The list is as the pass and the screens drawn up to roadmap 6.71 left it; later screens aren't added.

- `newrun` — New run
- `ai` — AI review
- `search` — Search
- `stats` — Stats
- `watchlist` — Watch dashboard
- `franchise` — Franchises
- `watchadd` — Search and add
- `titledetail` — Show detail
- `tracks` — Tracks
- `path` — Why blocked? and unlock preview
- `session` — Reading sessions
- `watchempty` — Watch
- `palette` — Ctrl K
- `collection` — Collection
- `musicdash` — Music dashboard
- `musicartist` — Artist page
- `musicalbum` — Album sheet
- `musicrank` — Song ranker
- `musicempty` — Music, first run
- `musicbacklog` — Artists · Lists
- `musiclist` — One genre list
- `musicsomeday` — Artists · Someday
- `musicaddsomeday` — Add from Someday
- `musicgenre` — The genre suggestion
- `musicgenremap` — Settings → Music genres
- `musicupnext` — Music dashboard, Up next from the lists
- `musicaddmissing` — Add, nothing on MusicBrainz
- `musicfromspotify` — From Spotify
- `musicbyhand` — An album by hand
- `musicorder` — Artist page, your order
- `musicalbumedit` — Album sheet, type, edition and Edit
