# Screen audit

Every built screen against `design/mockups.html`, the feel pass and the UX floor
(`docs/04-design.md` § 10), at 360, 390, 768 and 1280px, light and dark. Which document
wins follows `CLAUDE.md` § *Which document wins*. Nothing is fixed here.

**Commit audited:** `266c378db305f250e0bea662a33c78db5a74f76b` (2026-12-26).

One area a session. Findings keep their IDs; an area audited later at a newer commit says so
in the table. PRs #632 and #635, called open under areas 1 and 2, have since merged.

| Area | Screens | Status | Commit |
|---|---|---|---|
| 1. Comics | dashboard, run list, run detail, Add issues, issue, status | **done in part**, 2026-12-26 (see *Not checked*) | `266c378d` |
| 2. Books, daily use | dashboard, status, Library, Plan, book detail | **done in part**, 2026-12-26 (see *Not checked* there) | `266c378d` |
| 3. Books, the catalog | series, universes, authors, shelves, started, top, collection, coming out, add | **done in part**, 2026-12-26 (see *Not checked* there) | `315a4223` |
| 4. Watch | dashboard, list, status, title and season sheets, franchises, shelves, people, add | **done in part**, 2026-12-26 (see *Not checked* there) | `e32040d3` |
| 5. Shared | Inbox, Parked, Progress, Settings, Calibre, sign-in, the navigation | **done in part**, 2026-12-26 (see *Not checked* there) | `3893465f` |

No area is left. What comes next is the five *Not checked* lists, and turning the batches below into tasks.

**Kinds.** *Bug*: broken, or fails the UX floor. *Drift*: works, but differs from the design
that wins. *Judgment call*: the documents are silent or disagree, or the difference may be meant.

## Batches

Each could become one task.

| Batch | Findings | What changes | Size (a guess) |
|---|---|---|---|
| A. Error and not-found pages | SA-01, SA-02 | Every route has both, in the app's own style | M |
| B. Small comics fixes | SA-03 to SA-08, SA-10 | Seven small faults, mostly one line of CSS or copy each | S |
| C. Button names match their text | SA-09, SA-59 | Visible words are in the accessible name, and a test holds it. SA-59 only if the owner agrees | S |
| D. Stop a comics run | SA-12 | A way to stop a run, and *Stopped* on *Done*. Needs a roadmap entry first | M or more |
| E. Books controls that mislead | SA-13, SA-14, SA-16 | *Move* that can't move, the wrong menu beside a book, room in quarters that are over | S |
| F. Small books fixes | SA-15, SA-17 to SA-19, SA-21 to SA-23 | Mostly one line of CSS or copy each | S |
| G. Books status rows | SA-20, SA-24 | One look for *Up next* rows, and room for the title on *In flight* | S |
| H. Navigation and sheets | SA-25, SA-27, SA-52 | The navigation shows where you are, and a loading sheet holds the keyboard. All reach past one area | S |
| I. Room for titles on a phone | SA-26, SA-36 | *Top books* and *Coming out* rows give the title the width. Goes well with G | S |
| J. Small catalog fixes | SA-28, SA-30 to SA-32, SA-34 | One line of CSS or copy each, and a shelf's books open | S |
| K. Page titles | SA-29 | Every page names itself in the browser tab, and a test holds it | S |
| L. One total for a series | SA-33 | *Started* uses the series page's total. Changes `etl/views.sql` | S |
| M. Small Watch fixes | SA-38, SA-39, SA-42, SA-46 | One line of CSS or copy each. SA-42 is the same fault as SA-06 in B | S |
| N. Focus clear of the bars | SA-40, SA-55 | A focused control is never behind the top or bottom bar, on any screen | S |
| O. Watch rows and record | SA-44, SA-45 | The date goes under the title, and a sheet says its status once. Goes well with G and I | S |
| P. Watch decisions | SA-37, SA-41, SA-43 | Only what the owner decides. SA-41 reaches comics and books, SA-43 books | S each |
| Q. Small Calibre page fixes | SA-47 to SA-49 | Copy, and saying when a list is cut. Do it after or with TASK-263 and TASK-265, which change the same page | S |
| R. Small shared fixes | SA-50, SA-51, SA-54, SA-57 | Mostly one line each. SA-54 reaches every list with a *Sort* or filter menu | S |
| S. Tablet layouts | SA-53 | Settings in two columns and a back link on Calibre, as drawn | S |
| T. Inbox decisions | SA-56, SA-58 | Only what the owner decides | S each |

**Decided by the owner, 2026-12-26:** SA-10 says *Start*; SA-11 stays as it is for now; SA-12, comics
get a *Stopped* group; SA-20, both kinds of row look the same; SA-23, *Place them* shrinks to match; SA-24,
as Claude suggested, the word count moves under the title on a phone. Area 3, each as Claude suggested: SA-33,
the series page's total everywhere; SA-34, a shelf's books open; SA-35 stays as it is; SA-36, the date moves
under the title on a phone.

A, C, H, K, N, P and R reach past one area. Every area has now been looked at, so they can be sized. B, F, G, H, I, J, M to P, R,
S and TASK-330 can all touch `src/app/globals.css`, in different rules.

**Waiting for the owner:** SA-37, SA-41 and SA-43 from Watch; SA-56, SA-58 and SA-59 from Shared. Each has a suggestion.

## 1. Comics

### All comics screens

**SA-01 · Bug · A wrong address shows Next's built-in 404.** `/comics/nope` and
`/comics/<run>/issue/nope` show *404 | This page could not be found.* on plain white, not the
app's page colour. There is no link back and no `<main>` landmark (axe `landmark-one-main`,
`region`). Only the navigation around it is the app's. Seen at all four widths, light and dark.
The app has no `not-found.tsx`, so any other unknown address should do the same.
- Expected: `docs/04-design.md` § 10 (the states look the same everywhere: a `--raise` panel
  with one primary action).
- Files: `src/app/not-found.tsx` (new).
- Open work on these files: none.

**SA-02 · Bug · Five comics screens have no error page of their own.** The dashboard, run list,
run detail, Add issues and status have no `error.tsx` at any level above them, and the app has no
root one. If the database fails to answer, Next's built-in error screen should show instead of
*Couldn't load …* with a retry. Books, its Add, Library and Status, and Inbox and Settings have the
same gap; the issue page and all of Watch don't. Found by reading the code: the failure itself was not
triggered.
- Expected: § 10, *it has its empty, loading and error states drawn*.
- Files: `error.tsx` (new) under `src/app/comics/`, `src/app/books/`, `src/app/inbox/` and
  `src/app/settings/`, or one at `src/app/`.
- Open work on these files: none.

### Dashboard (`/comics`)

The Now hero, telescope, *Since Tuesday*, *2026 so far* and the layout itself are roadmap 2.4, 2.5
and 2.5b, so they are not listed here.

**SA-03 · Bug · "1 runs unlocked and waiting".** The count line doesn't handle one. Seen at 390 and
1280px.
- Files: `src/app/comics/(dash)/page.tsx` (line 65).
- Open work on these files: none. TASK-330 changes the `loading.tsx` beside it. Roadmap 2.4 (no task
  yet) replaces the layout, and may remove the line.

**SA-04 · Bug · Links too short to tap reliably.** *All runs* is 17px tall on the dashboard and on
every run, and the *Up next* heading link is 15px. All four widths.
- Expected: § 10, *nothing interactive is under 24px*.
- Files: `src/app/comics/(dash)/page.tsx`, `src/app/comics/[runId]/page.tsx`,
  `src/components/QueueShelf.tsx`, `src/app/globals.css` (`.head-link`).
- Open work on these files: TASK-330 (Ready) may change `src/app/globals.css`.

### Run list (`/comics/runs`)

Grouping, sorting and saved views are roadmap 2.9.

**SA-05 · Drift · The empty list offers nothing to do.** A filter with no match says *No runs match
that filter.* and stops.
- Expected: § 14, *Everywhere*: an empty state offers one primary action, never a bare line. Here
  that could be *Show all runs*.
- Files: `src/app/comics/runs/page.tsx`.
- Open work on these files: none. Roadmap 2.9 (no task yet) rebuilds this screen.

**SA-06 · Bug · "In Up next ·#2" has lost a space.** It should read *In Up next · #2*. The link is
`inline-flex`, which drops the space before the number. Seen at 390 and 1280px, on the run list and the
run page.
- Files: `src/components/QueueButton.tsx`, `src/app/globals.css` (`.queued`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Run detail (`/comics/[runId]`)

Eras, the ordinal gutter, *Hide read* and run completion are roadmap 3.6, 3.6b, 3.6c and 2.12.

**SA-07 · Bug · *Resume* sits high in its button.** Its text is near the top of a 44px button, while
*Add issues* beside it is centred. Seen at 390 and 1280px, light and dark. A rule written for the status
screen (`.btn.resume{display:block}`) also reaches the run page's button.
- Files: `src/app/globals.css` (`.btn.resume`, `.runhero .resume`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-10 · Judgment call, decided: change it to *Start* · A run you haven't started says *Resume #1*.** It says so on a blocked run
too. The style guide (§ 9) draws only *Resume #141*, on a run part-read. The dashboard and queue say
*Start* for the same step.
- Files: `src/components/IssueRow.tsx` (line 340).
- Open work on these files: none.

### Status (`/comics/status`)

**SA-08 · Drift · The soft-prerequisite badge breaks over two lines.** *○ ready · 1 soft unread* wraps
inside its badge at 390px in *Your queue*, and at 1280px under a cover on the dashboard's shelf. The
mockup (`queue`) draws it on one line.
- Files: `src/components/QueueBadge.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-11 · Judgment call, decided: leave it for now · A long title is squeezed on *In flight*.** At 390px the *Read …* button takes
almost half the row, so a 52-character title ran to five lines. That title was made up for this check;
look at your longest real ones before deciding.
- Files: `src/app/comics/status/page.tsx`, `src/app/globals.css` (`.btn.resume`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-12 · Judgment call, decided: comics get one · *Done* has no *Stopped* group for comics.** The mockup (`queue`, third frame)
draws three runs *dropped at issue 9 of 28*. The screen lists only finished runs, and a search of the
roadmap, decisions and data model found nothing about dropping a run. The owner wants the group, so comics
need a way to stop a run. That is new work, and where a stopped run is stored is a schema question to
settle in its roadmap entry.
- Files: `docs/05-roadmap.md` (a new entry) first; then `src/app/comics/status/page.tsx`, `src/db/`.
- Open work on these files: `design/mockups.html` is changed by TASK-309 (Ready), on other screens.

### Buttons on several comics screens

**SA-09 · Bug · Some buttons are named differently from what they show.** Someone using voice control
says the words on the button, and these don't answer to them (axe `label-content-name-mismatch`, all
four widths, both themes):
- *Read next* on a run is named *Read (title) next*.
- The read button on an issue shows *✓ read · Dec 2026* and is named *Mark read in (run), issue 5 of 60*.
  That fixed name goes with its pressed state, so it may be meant.
- axe also flags the next-issue strip, but only for saying *1 of 8* where it shows *1 / 8*: leave it.
- Files: `src/components/QueueButton.tsx`, `src/components/IssueRecord.tsx`.
- Open work on these files: none. Roadmap § *Later* L-12 records the same fault on one books button and
  asks whether to add the rule to the browser tests; settle both together.

### What held

At all four widths, light and dark, on the 11 screens and states loaded (the two 404 pages aside):
no sideways scrolling, no text or control contrast failure, no control without a name, no
bare `disabled`, one `<h1>` each, and no console errors. A failed mark is put back and offers *Retry*.
A failed search is a neutral line with *Try again* and *Type it instead*. The issue sheet takes focus on
its heading, keeps Tab inside, closes on Esc and returns focus to the row.

### How it was checked

- **ui-verifier did not run.** The deny rule on `.env` refused its sign-in from the worktree. Since
  settled: it will read a separate file, `.ui-passcode` (PR #635).
- Instead, following `.claude/project/implement-task.md`, a throwaway browser spec (not committed) loaded
  each screen on the worktree's **test** database, with six small made-up runs. It measured every width
  and theme. The same session looked at the pictures at 390 and 1280px and read the code, so the check
  was not independent.
- The development database was not written to.

### Not checked

Finish these when sign-in is settled, or add them to a later session:
- your real data: the 641-issue run, real covers, real title lengths, long lists;
- the range, batch and *Change date* sheets, and the `⋯` menus;
- *Type it* with real lines, and picking a year for an ambiguous one;
- the dashboard and status tabs when empty, and the dashboard when all caught up;
- offline marks, hover and shift-click with a mouse, and motion;
- loading skeletons: roadmap 6.39 (TASK-330) already compares them with their screens;
- the pictures at 360 and 768px were measured but not looked at.

## 2. Books, daily use

SA-01 (the plain 404) and SA-02 (no error page) reach here too: `/book/<wrong id>` shows the 404, and the
dashboard, Status and Library have no `error.tsx`. Plan and the book page have one.

### Book detail (`/book/[id]`)

**SA-14 · Bug · A book opened directly shows another medium's menu.** On a direct load at 1280px the
sidebar opened *Comics*, with its Dashboard, Runs and Add, beside a book. The navigation works out the
medium from the address, and `/book/…` isn't `/books/…`, so it falls back to the medium used last, or to
Comics. The phone's bar uses the same rule. It showed *Books* here only because books had been used last.
- Files: `src/lib/last-medium.ts` (`mediumOf`), `src/components/nav/items.ts`.
- Open work on these files: TASK-362 (Ready) changes `items.ts`, in another function.

**SA-22 · Drift · *Status* says the same thing twice.** In *Your record* a small *reading* badge sits on a
line of its own above the buttons, where *Reading* is already pressed. Seen in the sheet and on the full
page. The mockup (`bookdetail`) draws only the buttons.
- Files: `src/components/BookStatus.tsx` (`expanded`), or `src/app/globals.css` (`.detail-status`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Plan (`/books/plan`)

**SA-13 · Bug · *Move* on a book you're reading leads nowhere.** A planned book that is in hand has
**Move** in its quarter. Pressing it opens a sheet that says *Only a book on your to-read list, or one
you've read, can be planned* and offers only *Close*. Either the button goes for a book in hand, or the
move is allowed.
- Files: `src/components/PlanQuarterRows.tsx` (line 169), `src/components/PlanPicker.tsx` (line 283).
- Open work on these files: PR #632 (TASK-359, open) changes `PlanPicker.tsx`.

**SA-16 · Bug · Quarters that are over still show room.** On 26 December, at 1280px, Q1, Q2 and Q3 2026 each
say *0k / 760k* and *760k room*, while the line above gives the whole year 50k. The phone and 768px hide the
badge.
- Files: `src/components/PlanRail.tsx` (line 205).
- Open work on these files: none.

**SA-18 · Bug · One book is called "them".** With one book in the year and no quarter: *1 book sits in 2026
with no quarter … including these. Placing them won't change that*, and the button says *Place them*. Status
has the same button beside *1 unplaced*. The same kind of slip as SA-03.
- Files: `src/app/books/plan/page.tsx`, `src/components/PlaceThem.tsx`.
- Open work on these files: none.

**SA-23 · Judgment call, decided: match the others · *Place them* is stretched.** At 1280px it is about 700px wide, while the buttons on
the cards above and below it are about 255px. All three are primary-coloured.
- Files: `src/app/globals.css` (`.plan-place .btnrow`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Dashboard (`/books`)

**SA-17 · Drift · *This quarter* is cramped on a small phone.** At 360px, over capacity, *508k planned*,
*458k over* and *50k this quarter* each break over two lines. At 360 and 390px the last block's label pokes
out past the end of the strip.
- Files: `src/components/QuarterStrip.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Library (`/books/list`)

**SA-15 · Bug · A stray dot before the word count.** A book with no read or plan year shows *· ~80k*. It should
show *~80k*, as the mockup (`blist`) does. All widths.
- Files: `src/app/books/list/page.tsx` (the `row-meta` span).
- Open work on these files: PR #632 (TASK-359, open) changes this file. TASK-321 (Ready) changes the row's menu.

**SA-19 · Drift · The empty list offers nothing to do.** *Nothing matches. Try a broader filter.* and no
button, for a search and for an empty *Parked* filter. The same as SA-05 on the run list.
- Expected: § 14 of `docs/04-design.md`, *Everywhere*: one primary action, never a bare line.
- Files: `src/app/books/list/page.tsx`.
- Open work on these files: as SA-15.

### Status (`/books/status`)

**SA-21 · Drift · *Stopped* doesn't look like it opens.** It is a closed group you tap to open, but it has no
arrow, so it reads as a heading with nothing under it. *Earlier this year* on Plan has one.
- Files: `src/app/globals.css` (`.stopped summary`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-20 · Judgment call, decided: one look · Two kinds of row on *Up next*.** A quarter's rows have a bigger cover with no
initials when there is no picture, the author in the counting font, the word count run on after the series
(*#3 92k*), and a title cut to one line on a phone. *On deck*'s rows, just below, have initials, the
ordinary font, the count at the right and a title that wraps.
- Which look: the owner didn't say. Claude suggests *On deck*'s, because it never cuts a title. Confirm it at
  the task's plan gate.
- Files: `src/components/PlanQuarter.tsx`, `src/app/globals.css` (`.qrow`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-24 · Judgment call, decided: give the title room · *In flight* squeezes short titles too.** At 390px the word count and *Finished* leave
so little room that *Quiet Harbour* drops its headphones to a second line, and a 58-character title runs
to five. SA-11 is the same squeeze on comics, which the owner is leaving for now.
- The change: below 768px the word count goes on its own line under the author, and *Finished* stays where
  it is.
- Files: `src/components/StatusBookRow.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Already tracked, so not listed

- *Log progress* is greyed until sessions exist (roadmap 2.1b).
- *Finished it* isn't in its button's accessible name (roadmap § *Later* L-12).
- An estimated word count has its *~* in the Library and on Plan, but not on Status or the dashboard's
  shelf. TASK-359 (PR #632) is about word counts; check there that it covers both.

### What held

On the 17 screens and states loaded, the 404 aside: no sideways scrolling, nothing tappable under 24px, no
bare `disabled`, one `<h1>` each, no console errors. The 12 filled screens also had no text or control
contrast failure, in light or dark. The empty dashboard, status tabs and Plan each offer something to do. A
failed *Start reading* says so in its row, and a failed *Finished* offers *Retry*. The book sheet takes focus
on its heading, keeps Tab inside, closes on Esc and returns focus to the title.

### How it was checked

As comics was: a throwaway browser spec (not committed) on the worktree's **test** database, with 17 made-up
books, at the four widths. ui-verifier did not run, because `.ui-passcode` didn't exist yet, so the check
was not independent. Pictures were looked at for 12 screens and all five empty states at 390px, six at
1280px, three at 768px and two at 360px; dark was looked at for three, at 390px. The rest was measured only.
The development database was not written to.

### Not checked

- your real data: covers, long lists, a full shelf, genres and their filter row, shelves, summaries, copies;
- the *Parked* filter with a book in it, *Listen next*, and the *On deck* genre groups;
- saving anything: only failed saves were tried;
- the plan sheet past its first view, *Rebalance*, *Place them*, a successful *Move*, and dragging;
- the finish offer, *This or that*, *Follow…*, dates and past reads;
- offline, hover, motion, and the error pages (read in the code, not triggered);
- loading skeletons: roadmap 6.39 (TASK-331) compares them with their screens.

## 3. Books, the catalog

Audited at `315a42234d41929a06cf9f3d093c7305dbe31923`. SA-01 (the plain 404) and SA-02 (no error page) reach
here too: a wrong series, universe, author or shelf address shows the 404, and `/books/add` has no
`error.tsx`. Every other route here has one.

### Every books screen

**SA-25 · Bug · The tablet rail hides *Collection* and *Add*.** At 768 × 1024, an ordinary upright tablet, the
rail's list of books screens ends at *Coming out*. The last two are scrolled out of sight, with no scrollbar
or other hint that there is more. On those two pages nothing in the rail is marked, because the rail never
scrolls to the current item, as the phone's tab row does. Books has ten items; at 768 × 1400 they all fit.
Seen on the development data and in CI's own picture of *Collection*.
- Files: `src/app/globals.css` (`.rail-mid`), `src/components/nav/NavRail.tsx`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-27 · Bug · The keyboard leaves *Finish this series* while it loads.** Tab moves focus out of the sheet to
the page behind, and Esc then does nothing. Once the books load, both work. The sheet only holds Tab when it
has a control to move to, and only hears Esc while focus is inside it. The loading view has no control. Any
other sheet that loads without one would do the same; the rest were not tried.
- Files: `src/components/Sheet.tsx` (line 85), `src/components/FinishSeries.tsx` (line 107).
- Open work on these files: TASK-373 (Ready) changes `FinishSeries.tsx`.

**SA-29 · Bug · Many pages have no name in the browser tab.** *Top books*, *Coming out* and *Collection* say only
*Ledger*, so tabs, history and a screen reader's page announcement can't tell them apart. The books dashboard,
Library, Status and Plan, and the comics dashboard, run list, run and status pages are the same. Series,
universe, author and shelf pages say *Series · Ledger* and so on, without the item's name; the book page has
it. Found by reading the code.
- Files: `page.tsx` under `src/app/books/top/`, `releases/`, `collection/`, `list/`, `status/` and `plan/`,
  `src/app/books/page.tsx`, and the comics pages named above.
- Open work on these files: TASK-321 (Ready) changes `src/app/books/list/page.tsx`.

### Top books (`/books/top`)

**SA-26 · Bug · Titles are cut too short to tell books apart on a phone.** At 390px a title in *Not ranked yet* gets
115px, so three rows in a row read *Harry Potter and…*. At 360px it gets 85px, and the line under it runs to
four. *Rank it*, the month and the ⋯ take the rest. Titles elsewhere wrap; these are held to one line.
- The change: let the title wrap, and below 768px put the month, or *Rank it*, under it.
- Files: `src/components/TopBooks.tsx` (lines 57 to 75), `src/app/globals.css` (`.qtitle`, `.toprank`).
- Open work on these files: TASK-237 and TASK-372 (Ready) change `TopBooks.tsx`; TASK-330 may change `src/app/globals.css`.

### Coming out (`/books/releases`)

**SA-36 · Judgment call, decided: move the date · The date squeezes the title on a phone.** At 360px a row with a full date leaves the title
about 65px: *E2E Book 2* takes two lines and *E2E Date Moved* three. Nothing is cut. The mockup (`releases`)
draws the date beside the title, but with short dates such as *9 Dec*.
- Decided: below 768px put the date under the title, as SA-24 does with the word count.
- Files: `src/app/books/releases/page.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Collection (`/books/collection`)

**SA-31 · Bug · Square corners on the *Want* card.** The heading's fill pokes out past the card's rounded top corners,
in light and dark. A card with a ⋯ menu in it stops clipping its contents so the menu can open. The comment
there says nothing is lost because rows have no fill, but this heading has one.
- Files: `src/app/globals.css` (`.group:has(.menu-wrap)`, `.ghead`).
- Open work on these files: TASK-330 may change `src/app/globals.css`; TASK-321 (Ready) changes
  `CollectionList.tsx`.

### Shelves (`/books/shelves`)

**SA-28 · Bug · A failed rename reads wrongly.** It says *Couldn't save. Rename shelf is as it was.* The message puts
the box's label where the shelf's name should be.
- Files: `src/components/ShelfBooks.tsx` (line 138), `src/components/InlineText.tsx` (line 100).
- Open work on these files: TASK-372 (Ready) changes `ShelfBooks.tsx`.

**SA-34 · Judgment call, decided: link the title · Books on a shelf's page don't open.** The title there is plain text, and so is the author.
On the series, author, universe, *Top books* and *Collection* pages the title is a link. The mockup (`shelves`)
shows no link either, and nothing found says why.
- Decided: link the title, as the other lists do.
- Files: `src/components/ShelfBooks.tsx` (line 97).
- Open work on these files: TASK-372 (Ready) changes `ShelfBooks.tsx`.

### Started series and series pages

**SA-30 · Bug · Very short books say *0k*.** A story under 500 words shows *0k* on *Started* and in *Finish this
series* (*Mike · 0k*, *Everything the Light Touches 0k*). It reads as empty, or as no count. The one
formatter rounds to the nearest thousand, so every screen that shows a word count can do it.
- The change: say *<1k* for a count between 1 and 499.
- Files: `src/lib/format.ts` (`formatWords`).
- Open work on these files: none.

**SA-33 · Judgment call, decided: the series page's total · One series, two totals.** *Started* says *read 16 of 31* where the series' own page and
*Finish this series* say *16 / 33*. *Started* counts the books you have; the others use the total recorded for
the series when there is one.
- Decided: use the series page's total everywhere.
- Files: `etl/views.sql` (`started_series()` and `series_progress`), `src/components/StartedSeries.tsx`.
- Open work on these files: TASK-312 and TASK-372 (Ready) change `StartedSeries.tsx`.

**SA-35 · Judgment call, decided: leave it · Some failed saves offer *Retry* and some don't.** *Skip* and *On deck* on *Started*, and
*Got it* on *Coming out*, say *Couldn't save that.* in the row with no *Retry*. Following, renaming and *Collection*
say so in a message with *Retry*. In every case the old value is back and the button can be pressed again.
- Decided: leave it. The button is still there to press.
- Files: `src/components/StartedSeries.tsx` (line 24), `src/components/GotIt.tsx` (line 55).
- Open work on these files: TASK-312 and TASK-372 (Ready) change `StartedSeries.tsx`.

### Author pages

**SA-32 · Bug · A very short title is a small target.** *It* is a link 12px wide and 24px high, at every width. The
floor is 24px both ways.
- Expected: `docs/04-design.md` § 10.
- Files: `src/app/globals.css` (`.book-link`, line 797).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Already tracked, so not listed

- *Collection*'s empty *Want* tab doesn't mention choosing it from a book's ⋯ yet (roadmap 5.54b).
- Loading skeletons (roadmap 6.39, TASK-331).

### What held

On the screens that loaded, at all four widths, light and dark, the 404s aside: no sideways scrolling, no
contrast failure, no control without a name, no bare `disabled`, and one `<h1>` each. *By hand* with nothing
filled in says *Title is required* and *Author is required* and puts focus on the title. A failed search offers
*Try again* and *Add it by hand*. Gap rows, row menus and Sort work. The book sheet takes focus, closes on Esc and
returns it. A failed *Skip* or *On deck* keeps its row, and a failed follow or rename puts the old value back.
*Coming out*, its empty state and *Collection* match the mockup in CI's pictures, SA-31 and SA-36 aside.

No tab is marked on universe, author and *Started* pages on a phone. The mockup says so for *Started*, and a
comment in `items.ts` says so for universes, so it is taken as meant.

### How it was checked

- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It stopped every save before
  it left the browser, so it saw failed saves only and changed nothing.
- **The development database is behind the code.** *Coming out* and *Collection* fail there, and so does opening a book,
  because the newest tables and columns are missing. It was left alone: bringing it up to date is the owner's call.
- Those screens were looked at in CI's pictures from the `main` run for the audited commit instead (made-up
  books): *Coming out* and *Collection* at 360, 768 and 1280px, and dark at 1280px.
- A throwaway browser spec was not possible: every test database was taken by another worktree.
- Each finding was then confirmed in the code.

### Not checked

- *Coming out*, *Collection* and the book sheet's contents with your real data, and both screens at 390px;
- the *Add a book* sheet over *Coming out*, *Got it* and *Check dates* in use;
- a real Hardcover search: its results, and finding nothing;
- *Started*, Series, *Top books*, a universe and a shelf when empty (CI has pictures; they were not looked at);
- saving anything: only failed saves were tried;
- error pages other than those the old database caused;
- offline, hover, motion and dragging to reorder;
- the full list of 758 series, beyond measuring it;
- 768px and dark were mostly measured, not looked at;
- one hydration warning, seen once on two pages and not again.

## 4. Watch

Audited at `e32040d3f8f631f0a4087b69a36630a85f98dbd1`. SA-01 (the plain 404) reaches here too: a wrong title,
season, franchise, shelf or person address shows it. So does part of SA-29 (page titles), from the code: a
franchise's page is only *Franchise · Watch · Ledger* and a shelf's *Shelf · Watch · Ledger*, without the name.
The other Watch pages name themselves. SA-02 doesn't apply: Watch has its own error page.

### Every watch screen

**SA-40 · Bug · Keyboard focus can sit behind the bottom bar.** At 390px on `/watch`, tabbing to *Start S2* leaves
the button at 788 to 832px down the screen, under the bar that starts at 775px. The same happened to a status
badge on `/watch/list`. The page never tells the browser to keep clear of the bar when it scrolls to a focused
control. The bar is shared, so other screens with it probably do the same; they were not tried.
- The change: `scroll-padding-bottom` the height of the bar, wherever the bar shows.
- Files: `src/app/globals.css` (`.actionbar.thumb`, `--actionbar-h`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-41 · Judgment call · Faint outlines on secondary buttons.** The outline of *+ Add*, in the bottom bar and in the
desktop header, measures about 1.46:1 against its background in light and 1.73:1 in dark. *Start S1* on the
*Up next* posters is the same. D-71 says every control's outline, `.btn.sec` included, is `--faint-deco`, which
reaches 3:1. These rules use `--rule-2`, and `design/STYLE_GUIDE.md` and the roadmap draw the bar that way. The
rules are shared, so this reaches every dashboard.
- Suggestion: follow D-71 and use `--faint-deco` in all three places.
- Files: `src/app/globals.css` (lines 570, 571, 620, 622 and 2528).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Dashboard (`/watch`)

**SA-37 · Judgment call · The dashboard says nothing is under way when eight shows are.** On the development data `/watch`
reads *Nothing under way*, while `/watch/status` reads *In flight 8* and *Watching 8*. The same eight shows are in
the dashboard's *Up next*. The rule is deliberate (D-179, D-216): *Now* holds a season marked *watching*, and
these shows are between seasons. Status counts a show as in flight once some of its seasons are watched. The
words are what mislead.
- Suggestion: keep the rule and change the words, for example *No season under way*, with a link to the shows in
  flight when there are any.
- Files: `src/app/watch/page.tsx` (line 27), `src/components/WatchNow.tsx` (line 45).
- Open work on these files: none.

**SA-38 · Bug · *Up next* captions lose the year.** The line under a poster is 112px wide and held to one line. *S5 ·
Netflix · 2016* needs 125px and *S1 · Paramount Network · 2018* needs 191px, so the end is cut. All four widths,
light and dark. The design (frame B1) draws the year, but only with short names such as *ABC*.
- The change: let the line wrap, as the author line on a book's card does.
- Files: `src/app/globals.css` (`.watch-shelf .card-meta`, line 3485), `src/components/WatchUpNext.tsx` (line 93).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-39 · Bug · *Show all* is a small target.** Filter *Up next* to films with none waiting and the way back is a link
49px wide and 17px tall, at the end of a bare line. The same state on Status is a panel with a button.
- Expected: `docs/04-design.md` § 10, *nothing interactive is under 24px*, and its empty state.
- Files: `src/components/WatchUpNext.tsx` (lines 77 to 80).
- Open work on these files: none.

### List (`/watch/list`)

**SA-42 · Bug · *+New view* and *+Save view* have lost their space.** The design has *+ New view*. The chip is a flex
box, which drops the space after the plus. The same fault as SA-06. Seen at 360, 390 and 1280px.
- Files: `src/components/WatchViews.tsx` (line 167), `src/app/globals.css` (`.view-chips .chip`, line 3364).
- Open work on these files: TASK-371 mentions `WatchViews.tsx`; TASK-330 may change `src/app/globals.css`.

**SA-43 · Judgment call · The status badge doesn't look like a button.** Tapping *to watch* or *watching* on a row opens
the status control, but nothing shows that. The badge has no outline, and its fill is 1.02 to 1.21:1 against the
page, so in dark it looks like plain text. The words themselves are easy to read. The rule is shared with books.
- Suggestion: give it the outline other controls have (`--faint-deco`), in books and Watch together.
- Files: `src/app/globals.css` (`.status-toggle`, line 1010).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Status (`/watch/status`)

**SA-44 · Drift · *added Dec 2026* squeezes the title on *Up next*.** At 360px the title gets 76px, and *Yellowstone*
breaks inside the word. Frame B9 draws the date on its own line under the grey one; the app puts it to the right
of the title.
- The change: move the date under the grey line, as drawn. The same kind of fix as SA-24 and SA-36.
- Files: `src/components/WatchStatusPanel.tsx` (lines 39 to 60, and 172).
- Open work on these files: none.

### Film, show and season sheets

**SA-45 · Drift · *Your record* says the status twice.** A lone *watched* or *watching* badge floats at the right, above
buttons where the same status is already pressed. A film's frame (B20) has only the buttons, and a show's (B21,
B24) add a count, *1 / 2 seasons*, not the status again. On a show at 390px the *Status* label also takes a
column of its own and sits halfway down the seasons beside it. SA-22 is the same repeat on a book.
- Files: `src/components/TitleDetail.tsx` (lines 183 to 189), `src/components/TitleStatus.tsx`,
  `src/app/globals.css` (`.detail-status`, line 848).
- Open work on these files: TASK-355 mentions `TitleStatus.tsx`; TASK-330 and TASK-332 may change
  `src/app/globals.css`.

**SA-46 · Drift · One failed save, two wordings.** The season sheet says *Breaking Bad S3: watched didn't save*. The
Status row says *Breaking Bad S3 watched didn't save*.
- The change: use the wording with the colon in both.
- Files: `src/components/SeasonStatus.tsx` (line 86), `src/lib/watch-mark.ts` (lines 23 and 43).
- Open work on these files: TASK-355 mentions `SeasonStatus.tsx`; TASK-371 mentions `watch-mark.ts`.

### Already tracked, so not listed

- Changing a date already recorded (roadmap 8.4b), and counts in the shelf picker (8.6b).
- A film's start date, and the day and reason for a drop (8.12); a season that hasn't aired (8.13); and 8.11.
- Loading skeletons (roadmap 6.39, TASK-332).

### What held

On the development data, at all four widths, light and dark, the 404s aside: no sideways scrolling, no text
contrast failure, no control without a name, no bare `disabled`, one `<h1>` each, and no console errors. The show
and season sheets take focus, hold Tab, close on Esc and Back, and return focus to the row. The *Save view*, *New
view*, *Add to shelf* and *Add to franchise* sheets do too. A failed mark puts the old value back and offers
*Retry*. A failed *Check for new seasons* or *Where to watch* says so and can be tried again. Add shows its
loading, error, empty and rate-limited states. A filter with no matches offers *Clear filters*. The tabs, rail and
sidebar mark a current screen on every page.

Two things looked wrong and are as drawn: *returning* twice on a show that is waiting (frame B7), and the
franchise page naming its colour (*Hue --t4*, frame B29).

### How it was checked

- **ui-verifier ran and signed in**, from the worktree, on the **development** data: 25 addresses, measured at the
  four widths in light and dark. It stopped every save before it left the browser, so nothing was changed.
- **Development has only shows**: 29, with no films, franchises, shelves, saved views or finished shows. Those
  screens were looked at in CI's pictures instead (made-up titles), all light, from the run for `316dc4a5`. The
  app's code is the same there as at the audited commit.
- Each finding was then confirmed in the code.

### Not checked

- films, franchises, shelves and saved views of your own;
- saving anything: only failed saves were tried;
- a real TMDB search, and *Find their other work*: the search answers were made up in the browser;
- loading skeletons, and Tab and Esc on a sheet that is still loading (SA-27): none appeared when tried;
- editing a franchise, a row's ⋯ in a saved view, and reordering a shelf;
- layout and copy frame by frame: frames B1 to B31 were opened only where a finding needed one;
- offline, hover, motion, and the error page (read in the code, not triggered);
- 768px and dark were mostly measured, not looked at.

## 5. Shared

Audited at `3893465fc4e419b67253d03e927ce9b5c420051f`. SA-01 (the plain 404) reaches here too: `/settings/nope` shows it.
So does SA-02, as it says: Inbox and Settings have no `error.tsx`. Parked, Progress and Calibre have one.

### Every screen

**SA-55 · Bug · Going backwards, keyboard focus hides under the top bar.** At 390px, Shift+Tab up a long page puts the focused
control behind the phone's header, which is 108px tall. On `/progress` seven links landed there, and *Cosmere* was
hidden completely. *Monthly*, *Quarterly* and *Never* on `/settings` were partly covered. Tabbing forwards was fine. This is
SA-40 at the other end of the screen.
- The change: `scroll-padding-top` the height of the header, together with SA-40.
- Files: `src/app/globals.css` (`.bar`, line 279, and `--bar-h`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-54 · Bug · Choosing a sort loses the keyboard's place.** Open *Sort* on `/progress`, choose with Enter, and focus goes to
the top of the document instead of back to the *Sort* button. Esc does return it. The menu puts focus back when a choice
is a button, but not when it is a link. From the code, any list whose sort or filter choices are links does the same;
only Progress was tried.
- Expected: `docs/04-design.md` § 10, *Focus returns where it came from*. It is written for sheets; a menu needs it as much.
- Files: `src/components/ChipMenu.tsx` (the `Link` choice).
- Open work on these files: none.

**SA-52 · Drift · Nothing in the navigation is marked on the Calibre page.** *Settings* stops being the current item once you
open Calibre from it: the phone's gear, the tablet rail and the sidebar compare the whole address. The mockup
(`calibre`) marks *Settings*. Any later page under `/settings` would do the same.
- Files: `src/components/nav/MediaBar.tsx`, `NavRail.tsx` and `Sidebar.tsx` (where the `foot` items are drawn).
- Open work on these files: none.

**SA-53 · Drift · Two tablet layouts were drawn and not built.** At 768px Settings is one long column, where its 834px frame puts
*Reading pace* and *Appearance* side by side. Calibre has *Settings · every sync run, newest first* under the title,
where its frame has *‹ Settings* above it. TASK-146 drew both frames; nothing found says the app should wait.
- Files: `src/app/settings/page.tsx`, `src/app/settings/calibre/page.tsx`, `src/app/globals.css` (`.settings-2up`, line 2288).
- Open work on these files: TASK-263 and TASK-265 (Ready) change the Calibre page, TASK-270 (Ready) Settings; TASK-330 may
  change `src/app/globals.css` and Settings' skeleton.

### Inbox (`/inbox`)

**SA-56 · Judgment call · The navigation says *Inbox 0* while three things wait there.** On the development data the page is headed
*Unresolved 3*: the plan for Q1, the parked review and the started series. The number in the navigation counts only
notes you jotted, so it reads as nothing to do. The roadmap says the *dashboards'* chip counts notes only; nothing found
says so for the navigation.
- Suggestion: count what the page's heading counts. It is read on every page, so its cost needs a look first. If that is too
  much, show no number at 0.
- Files: `src/components/nav/InboxCount.tsx`, `src/db/queries.ts` (`inboxCount`).
- Open work on these files: TASK-385 (Ready) deletes `queries.ts` once its code has moved. Roadmap 6.43 (no task yet) is
  about the same number arriving late.

**SA-57 · Drift · One *Review* button is shorter than its neighbours.** On a phone *Plan* and the started series' *Review* are 44px tall,
and the parked review's *Review* between them is 34px. The rule that makes them 44px names four rows and leaves this
one out.
- Files: `src/app/globals.css` (line 2266).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-58 · Judgment call · The note about resolving leaves out Watch.** The line under the list explains comics and books notes, but a note can
also be for Watch. The mockup (`capture`) leaves it out too.
- Suggestion: add *Resolving a watch note opens Add*, in the same words as books.
- Files: `src/app/inbox/page.tsx` (line 156).
- Open work on these files: TASK-231 and TASK-263 (Ready). Roadmap 3.2 changes the comics half of the line.

### Calibre (`/settings/calibre`)

**SA-47 · Bug · Two colons in a row.** A waiting book whose title is another author's reads *The same title as one by
another author:: (title)*. The words end in a colon and the page adds one. Found by reading the code.
- Files: `src/lib/calibre-log.ts` (line 45), `src/app/settings/calibre/page.tsx` (*Waiting*).
- Open work on these files: TASK-263 and TASK-265 (Ready) change both.

**SA-48 · Bug · A book with no buttons is told to press them.** When one waiting book is a near spelling and another is a
second Calibre book for the same Ledger book, the only advice is *Choose Merge or Keep separate*. The second book has
neither button, and what to do about it (*Remove or rename the duplicate in Calibre*) is left out. Seen in CI's
pictures at 360 and 1280px.
- The change: show each line of advice when a book of its kind is waiting.
- Files: `src/app/settings/calibre/page.tsx` (*Waiting*).
- Open work on these files: TASK-263 and TASK-265 (Ready) change it.

**SA-49 · Bug · Long lists stop at 50 without saying so.** *Waiting*, *Gone from Calibre* and *Skipped* show the first 50
books under a heading with the full count, and nothing says the rest are missing. *Came in* and *Went out* do say, but
one left over reads *and 1 more books*. Found by reading the code.
- Files: `src/app/settings/calibre/page.tsx`.
- Open work on these files: TASK-263 and TASK-265 (Ready) change it.

### Settings (`/settings`)

**SA-50 · Drift · *Download* floats beside its label.** Every other control on the page is at the right edge, and the
mockup (`settings`) draws this one there too. Seen in CI's pictures at 768 and 1280px.
- Files: `src/app/globals.css` (`.settings .frow .btn`, line 2295).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-51 · Bug · A label runs into its stepper on a phone.** At 360px *Suggest authors read in the past* ends right against
the stepper. The box around the stepper can shrink, so the stepper spills over the gap.
- Files: `src/app/globals.css` (`.stepper-wrap`, line 2308).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-59 · Judgment call · A setting's number is a button named without its number.** *45* is named *Edit minutes a day*. Someone using voice
control can't say what they see, and a screen reader landing on the button doesn't hear the value; it is read out
separately, just after. All five numbers are the same (axe `label-content-name-mismatch`). A comment in the code
says the name is meant.
- Suggestion: put the value in the name, *45, edit minutes a day*. Same fault as SA-09.
- Files: `src/components/Stepper.tsx` (the `val` button). *Fill the plan* uses it too.
- Open work on these files: none found. Roadmap 6.24b changes how the stepper looks when held.

### Already tracked, so not listed

- Settings' missing rows: *Measured from sessions* (roadmap 2.1b), *Edit* on the volume map (3.9), *Theme* and *Density*
  (6.11) and *Last backup* (6.20). *Estimate missing counts* was left out by the owner at TASK-045's plan.
- The sign-in page, which roadmap 6.13 replaces. Its title sits tight against the box.
- Search, drawn but not built (6.1), and the pill's other states (offline queue, 6.4).
- *Inbox*'s number shifting *Progress* as it arrives (6.43), and loading skeletons (6.39, TASK-330).

### What held

On the development data, at all four widths, light and dark, the 404 aside: no sideways scrolling, no text or outline
contrast failure, no clipped text, one `<h1>` and one `<main>` each, and no console errors. The *Switch medium* and *Plan…*
sheets take focus, hold Tab, close on Esc and Back, and return focus. The phone's tab row brings *Inbox* and *Progress*
into view after any medium. A failed save of a setting puts the old value back and offers *Retry*, and a number out of
range is brought back into it. A failed capture keeps your note. An empty one says so and returns to the box.
Progress's tabs, *On hold* and Calibre's runs open and close by keyboard. Parked matches the mockup.

Four things looked wrong and are taken as meant:
- the rail and sidebar show comics when *Inbox*, *Progress* or *Settings* is opened fresh (owner, roadmap 6.30);
- nothing is marked on Parked (the mockup says it has no place in the navigation);
- Calibre runs older than the newest ten keep only their counts (a comment in the code);
- a failed *Unlisted* on Parked says *Couldn't save that.* with no *Retry*, which is SA-35, left as it is.

### How it was checked

- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It stopped every save before it left
  the browser, so it saw failed saves only. Opening Inbox or the books dashboard can move books left over from a past quarter;
  no such notice appeared.
- States with no data there were looked at in CI's pictures (made-up items) from the run for `fa3f0dd2`. The app's code
  differs from the audited commit in one file, `RouteSheet.tsx`, which none of these screens draw.
- Each finding was then confirmed in the code.

### Not checked

- jotted notes with your data: *Resolve*, picking a kind, and the *Close Q4* row and its sheet (CI's pictures were looked at);
- *Merge*, *Keep separate*, *Keep mine* and *Use Calibre's* in use: nothing is waiting on development;
- saving anything, and every *Undo*;
- error pages and loading skeletons on real data, and an empty Progress;
- the icon rail between 1024 and 1279px, the tablet rail with real offline, and hover;
- 768px and dark were mostly measured, not looked at.
