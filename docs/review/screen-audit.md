# Screen audit

Every built screen against `design/mockups.html`, the feel pass and the UX floor
(`docs/04-design.md` § 10), at 360, 390, 768 and 1280px, light and dark. Which document
wins follows `CLAUDE.md` § *Which document wins*. Nothing is fixed here.

**Commit audited:** `266c378db305f250e0bea662a33c78db5a74f76b` (2026-12-26). Areas 1 and 2 were finished off at
`49f3256528c87f48f3783b6147339c243933295f` (2026-12-26), area 3 at
`80a93779f35f18ef24e468468aefd4d6862afaca` (2026-12-27), area 4 at
`8762faa1fe30473fdd435795ab92ba4bf9f38b65` (2026-12-27), and area 5 at
`53c585525374a5b6d358cd190c0abc275f3a62d7` (2026-12-27). Saving in areas 1 to 3 was checked last, at
`e32c0a88c3f8daea53caf95035ca4dcc08a5c5b7` (2026-12-27).

One area a session. Findings keep their IDs; an area audited later at a newer commit says so
in the table. PRs #632 and #635, called open under areas 1 and 2, have since merged.

| Area | Screens | Status | Commit |
|---|---|---|---|
| 1. Comics | dashboard, run list, run detail, Add issues, issue, status | **done**, three passes, 2026-12-26 and 2026-12-27 | `266c378d`, `49f32565`, `e32c0a88` |
| 2. Books, daily use | dashboard, status, Library, Plan, book detail | **done**, three passes, 2026-12-26 and 2026-12-27 | `266c378d`, `49f32565`, `e32c0a88` |
| 3. Books, the catalog | series, universes, authors, shelves, started, top, collection, coming out, add | **done**, three passes, 2026-12-26 and 2026-12-27 | `315a4223`, `80a93779`, `e32c0a88` |
| 4. Watch | dashboard, list, status, title and season sheets, franchises, shelves, people, add | **done**, two passes, 2026-12-26 and 2026-12-27, the second on made-up titles only | `e32040d3`, `8762faa1` |
| 5. Shared | Inbox, Parked, Progress, Settings, Calibre, sign-in, the navigation | **done**, two passes, 2026-12-26 and 2026-12-27 | `3893465f`, `53c58552` |

**The audit is finished.** Every batch below is now a roadmap entry with its task files
(2026-12-28), all `Draft` until the owner sets them `Ready`.

Saving works in areas 1 to 3. Every save tried was still right after a reload, every *Undo* put back what was there, and a save that failed
wrote nothing and worked when pressed again. The faults are around the saves: adding again after an *Undo* (SA-102 to SA-104), the
keyboard's place (SA-84, SA-93), and what happens with no connection or no database (SA-96, SA-92, SA-02).

Each area's *Not checked* list says what is left and why: no data, a choice, not reached, or it needs you. None of it holds up
the batches. Saves were tried at 390 and 1280px; the earlier passes looked at the layout at 360 and 768px.

**Kinds.** *Bug*: broken, or fails the UX floor. *Drift*: works, but differs from the design
that wins. *Judgment call*: the documents are silent or disagree, or the difference may be meant.

## Batches

Each became one roadmap entry and one or more task files, in the table's order; the last column says which. Each
finding was read again in the code on `main` at `ef0dad9f` first, and all of them still happen.

**Last batch turned into tasks:** AC (6.111). **Next:** none, every batch is done.

| Batch | Findings | What changes | Size (a guess) | Task |
|---|---|---|---|---|
| A. Error and not-found pages | SA-01, SA-02, SA-92 | Every route has both, in the app's own style, and *Try again* works. SA-92 is one word in each of 27 files and could go first. Pressed on comics and books too: it never works | M | 6.84 → TASK-389, TASK-390 |
| B. Small comics fixes | SA-03 to SA-08, SA-10, SA-61 to SA-64 | Eleven small faults, mostly one line of CSS or copy each | S | 6.85 → TASK-391, TASK-392 |
| C. Button names match their text | SA-09, SA-59 | Visible words are in the accessible name, a setting's number included, and a test holds it | S | 6.86 → TASK-393 |
| D. Stop a comics run | SA-12 | A way to stop a run, and *Stopped* on *Done*. Needs a roadmap entry first | M or more | 5.69 → TASK-394, TASK-395 |
| E. Books controls that mislead | SA-13, SA-14, SA-16 | *Move* that can't move, the wrong menu beside a book, room in quarters that are over | S | 6.87 → TASK-396 |
| F. Small books fixes | SA-15, SA-17 to SA-19, SA-21 to SA-23, SA-67, SA-68, SA-70, SA-71, SA-106, SA-107 | Mostly one line of CSS or copy each | S | 6.88 → TASK-397, TASK-398 |
| G. Books status rows | SA-20, SA-24, SA-65 | One look for *Up next* rows, no title cut, and room for it on *In flight* | S | 6.89 → TASK-399 |
| H. Navigation and sheets | SA-25, SA-27, SA-52 | The navigation shows where you are, and a loading sheet holds the keyboard. All reach past one area | S | 6.90 → TASK-400 |
| I. Room for titles on a phone | SA-26, SA-36, SA-60, SA-66, SA-80, SA-94 | *Top books*, *Coming out*, a shelf (books and Watch), Library, comics' *Ready, not queued* rows and an Inbox note give the title the width. Goes well with G | S | 6.91 → TASK-401 |
| J. Small catalog fixes | SA-30 to SA-32, SA-34, SA-75, SA-77 to SA-79, SA-81 | Mostly one line of CSS or copy each, and a shelf's books open | S | 6.92 → TASK-402 |
| K. Page titles | SA-29 | Every page names itself in the browser tab, and a test holds it | S | 6.93 → TASK-403, TASK-404 |
| L. One total for a series | SA-33 | *Started* uses the series page's total. Changes `etl/views.sql` | S | 6.94 → TASK-405 |
| M. Small Watch fixes | SA-37 to SA-39, SA-42, SA-46, SA-85, SA-87 to SA-89, SA-91 | Mostly one line of CSS or copy each. SA-42 is the same fault as SA-06 in B | S | 6.95 → TASK-406, TASK-407 |
| N. Focus clear of the bars | SA-40, SA-55 | A focused control is never behind the top or bottom bar, on any screen | S | 6.96 → TASK-408 |
| O. Watch rows and record | SA-44, SA-45, SA-86 | The date and the button leave the title its width, and a sheet says its status once. Goes well with G and I | S | 6.97 → TASK-409 |
| P. Outlines that show | SA-41, SA-43 | Secondary buttons and the status badge get the outline other controls have. SA-41 reaches comics and books, SA-43 books | S | 6.98 → TASK-410 |
| Q. Small Calibre page fixes | SA-47 to SA-49, SA-100 | Copy, and saying when a list is cut. Do it after or with TASK-263 and TASK-265, which change the same page | S | 6.99 → TASK-411 |
| R. Small shared fixes | SA-50, SA-51, SA-54, SA-57, SA-98, SA-99 | Mostly one line each. SA-54 reaches every list with a *Sort* or filter menu, and the icon rail's medium menu | S | 6.100 → TASK-412 |
| S. Tablet layouts | SA-53 | Settings in two columns and a back link on Calibre, as drawn | S | 6.101 → TASK-413 |
| T. Inbox number and note | SA-56, SA-58 | The navigation counts what the page counts, once its cost is checked, and the note names Watch | S | 6.102 → TASK-414 |
| U. Wrong publication years | SA-69 | The 11 wrong years corrected, a strange one reported on import, and BC printed | S | 6.103 → TASK-415 |
| V. Failed saves in the catalog | SA-28, SA-72, SA-76 | What a failed save says and shows. Do it after or with TASK-372, which changes the same calls | S | 6.104 → TASK-416 |
| W. *Coming out* says where a book is | SA-73, SA-74 | The sheet gives the release date in place of *Someday*, and Add says where a book is in place of a button that does nothing | S | 6.105 → TASK-417 |
| X. Focus after a save | SA-83, SA-84, SA-93 | A button that goes away hands the keyboard's place on, on every medium, and a test holds it. Comics and books have about ten such buttons. Do it after or with TASK-370 to TASK-372, which change some of the same files | M | 6.106 → TASK-418, TASK-419, TASK-420 |
| Y. Sheets that fail to load | SA-96 | A sheet that can't load says so where it was pressed, and works again once you're online. Reaches 14 files in comics, books and the navigation, and three on Watch. With A, the first to do | M | 6.107 → TASK-421, TASK-422 |
| Z. The right loading screen | SA-97 | Opening a page fresh shows its own grey blocks, not the dashboard's. Moves files only; before or with TASK-330 to TASK-332 | S | 6.108 → TASK-423 |
| AA. A series says one thing | SA-101 | The series page names the next book Progress does, and Progress says when it counts main books only. Goes well with L | S | 6.109 → TASK-424 |
| AB. Let a note go | SA-95 | A way to remove a jotted note. Needs a roadmap entry first | S | 6.110 → TASK-425 |
| AC. Adding and undoing | SA-102 to SA-105 | After an *Undo*, adding again works as it did the first time, and a searched issue doesn't ask about typing. Do it after or with TASK-371, TASK-372 and TASK-379, which change the same files | S or M | 6.111 → TASK-426, TASK-427 |

**Decided by the owner, 2026-12-26:** SA-10 says *Start*; SA-11 stays as it is for now; SA-12, comics
get a *Stopped* group; SA-20, both kinds of row look the same; SA-23, *Place them* shrinks to match; SA-24,
as Claude suggested, the word count moves under the title on a phone. Area 3, each as Claude suggested: SA-33,
the series page's total everywhere; SA-34, a shelf's books open; SA-35 stays as it is; SA-36, the date moves
under the title on a phone. From the second pass over comics and books, each as Claude suggested: SA-62, a cut *Mark*
label keeps the issue number; SA-63, a finished run has no *Mark through…*; SA-66, the year and word count move under
the title on a phone; SA-71, the button says *Move*. Areas 4 and 5, each as Claude suggested: SA-37, the words change
and link to the shows; SA-41 and SA-43, the outline is `--faint-deco`; SA-56, the navigation counts what the Inbox page
counts, if its cost allows; SA-58, the note names Watch; SA-59, the number is in the button's name.

**Decided by the owner, 2026-12-27**, from the second passes over the books catalog and Watch: SA-73, either way was fine,
so as Claude suggested, the sheet says *Coming out* and the date; SA-74, as suggested, Add says where the book is in place
of the button; SA-82 stays as it is for now, being rare; SA-90, as suggested, stays as it is for now; SA-91, as suggested,
the *Hue* line goes. From the second pass over the Shared screens, both as suggested: SA-95, a note gets *Remove*, with Undo; SA-101, the
series page follows Progress for the next book, and Progress says *main books* where its count leaves novellas out.
From the pass over saving, each as Claude suggested: SA-103, *Undo* puts back what you typed if the box is still empty; SA-105, the question
stays but says *Add as a new series*; SA-107, the message and the sheet say *On hold* when the button does.

A, C, H, K, N, P, R, X, Y, Z and AC reach past one area. Every area has now been looked at, so they can be sized. B, F, G, H, I, J, M to P, R,
S, TASK-330 and TASK-331 can all touch `src/app/globals.css`, in different rules.

**Waiting for the owner:** nothing.

## 1. Comics

SA-84 and SA-93 (the keyboard's place), SA-92 (*Try again*) and SA-96 (no connection) are written up under Watch and Shared, and reach
here too.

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
- Triggered since, on a production build with the tables taken away, at 390 and 1280px. All five comics screens, and books' dashboard,
  Library and Status, show Next's own black-and-white *This page couldn't load*. The whole app goes with it, navigation included. Its
  *Reload* does bring the page back once the database answers. `/books/add` still opened, as it reads nothing that was missing.
- The new pages should call `retry`, not `reset` (SA-92).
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

**SA-64 · Bug · *Mark through…* stops at 50 issues without saying so.** From the dashboard's *+ batch*, the list of issues to pick
from holds the next 50 unread and ends there. In a run with more left, the later ones look as if they don't exist. The run
page's own *Mark through…* lists them all. The same kind of slip as SA-49. Found by reading the code: neither run in progress
on the development data has 50 left.
- The change: say so under the list, with a link to the run.
- Files: `src/components/BatchSheet.tsx` (`Pick`), `src/db/queries.ts` (`nextUnread`, `limit = 50`).
- Open work on these files: none on `BatchSheet.tsx`.

### Run list (`/comics/runs`)

Grouping, sorting and saved views are roadmap 2.9.

**SA-05 · Drift · The empty list offers nothing to do.** A filter with no match says *No runs match
that filter.* and stops.
- Expected: § 14, *Everywhere*: an empty state offers one primary action, never a bare line. Here
  that could be *Show all runs*.
- With no runs at all it still says *No runs match that filter*, though none was chosen.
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

**SA-61 · Bug · *Resume* is cut short with room to spare.** At 1280px it reads *Resume Thor (1966) #3…*, with about 800px
empty beside it, so the issue number is lost. *Resume Thor: Ages of Thunder* is cut at all four widths. The button can't
grow past 176px, a limit written for the status screen's rows. It is the same stray rule as SA-07; fix both together.
- Files: `src/app/globals.css` (`.btn.resume`, line 3011).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-62 · Judgment call, decided: keep the number · On a phone the *Mark* button loses the issue number.** At 360 and 390px the run page's bar shows *Mark Thor
(1966) …* for *Mark Thor (1966) #354 read*, and *Mark FF (2011) #4 read* is cut too. *Mark through…* and *+* leave the
label 98px. On *In flight* at 360px, *Read Thor (1966) #354* loses its number the same way. The roadmap (1.8b, 1.9) allows
the cut and keeps the full name in a tooltip, but a phone has no tooltip. The style guide (§ 5.1) says of issue rows that
*the issue number is never lost*.
- Decided: cut the series and keep the number, *Mark Thor (19… #354 read*, as the style guide does for rows.
- Files: `src/components/MarkButton.tsx`, `src/components/ThumbBar.tsx`, `src/app/comics/status/page.tsx`,
  `src/app/globals.css` (`.mark-label`, `.btn.resume`).
- Open work on these files: TASK-241 (Ready) adds music's buttons to `ThumbBar.tsx`. TASK-330 may change `globals.css`.

**SA-63 · Judgment call, decided: hide it · A finished run still offers *Mark through…*.** On *Secret Warriors*, all read, it opens a sheet with nothing
to pick: *Nothing unread here.* and *Cancel*. The *Mark* button beside it is off and says *All read*. The same dead end as
SA-13. The mockups don't draw the bar on a finished run.
- Decided: leave *Mark through…* out when nothing is unread.
- Files: `src/components/ThumbBar.tsx`.
- Open work on these files: TASK-241 (Ready) changes it, in another part. Roadmap 2.12 (no task yet) adds the completion screen.

### Add issues (`/comics/[runId]/add`)

**SA-102 · Bug · A note put back by *Undo* stays in the Inbox when you add again.** Open a note's *Resolve*, add the issue, press *Undo*,
and add it again on the same page. The issue is added and the message no longer says *inbox note resolved*: the note is still in the
Inbox. *Undo* rightly reopens the note, but the page has already forgotten which note it came from. *Add a book* does the same. Seen at
390 and 1280px. Adding several books at once is written the same way.
- The change: *Undo* gives the note back to the page.
- Files: `src/components/AddIssues.tsx` (line 190), `src/components/AddBooks.tsx` (lines 348 and 474).
- Open work on these files: TASK-370 and TASK-371 (Ready) name `AddIssues.tsx`; TASK-372 (Ready) changes `AddBooks.tsx`.

**SA-103 · Judgment call, decided: put it back · *Undo* of an add doesn't bring back what you typed.** *Type it* is empty after *Undo*, and so are the issues chosen
from a search and a book's *By hand* fields. What was added is taken out again. To fix one wrong line in a long paste you paste it again.
- Decided: put the lines, the chosen issues or the fields back, if you haven't started on something new.
- Files: `src/components/AddIssues.tsx`, `src/components/AddBooks.tsx`.
- Open work on these files: as SA-102.

**SA-104 · Bug · An add you undid leaves a hole in the run's numbers.** Add an issue at the end of a 12-issue run and it is number 13.
Undo it and add again, even the same one, and it is number 14: there is no 13. An add at the end counts from the highest number in the
run, removed issues included. TASK-080 kept numbers as they are after a *removal*, on purpose. This is an add that was taken back.
- The change: count from the highest number still in the run. The step after it already moves removed rows out of the way.
- Files: `src/db/writes.ts` (line 1597).
- Open work on these files: PR #661 (open) and TASK-376 to TASK-380 (Ready) split this file; TASK-379 moves the adds.

**SA-105 · Judgment call, decided: say *Add as a new series* · A searched issue from a series you don't have asks *Keep as typed*.** Choose a result on *Search*: its row says
*✓ Added*, while the panel says *0 will be added* and the bar *Resolve 1 line to add*. The question is *No series called Thor in your
catalog*, with *Keep as typed* and *Drop*, though nothing was typed. A comment in the code says waiting for a choice is meant, so a series
is never made by accident.
- Decided: keep the question, say *Add as a new series*, and don't say *Added* on the row until it is.
- Files: `src/lib/bulk-review.ts` (line 214), `src/components/AddIssues.tsx`, `src/components/IssueSearch.tsx`.
- Open work on these files: TASK-370 and TASK-371 (Ready) name the last two; none on `bulk-review.ts`.

### Status (`/comics/status`)

**SA-60 · Bug · *Ready, not queued* crushes its titles on a phone.** At 360px *Doctor Strange & Doctor Doom: Triumph and Torment*
gets a column 61px wide and runs to eight lines, partly under its badge. Names under the titles break inside the word
(*Micheli / nie*), 23 times on the page. At 390px titles still reach four lines or more. The badge *○ ready · 2 soft unread* and
*+ Up next* sit beside the title and never shrink. This is what SA-08 and SA-11 couldn't show with made-up titles, and much worse.
- The change: below 768px put the badge under the title, as the mockup (`queue`) does in *Your queue*.
- Files: `src/app/comics/status/page.tsx` (the `row-verbs` of *Ready, not queued*), `src/app/globals.css` (`.row-verbs`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-08 · Drift · The soft-prerequisite badge breaks over two lines.** *○ ready · 1 soft unread* wraps
inside its badge at 390px in *Your queue*, and at 1280px under a cover on the dashboard's shelf. The
mockup (`queue`) draws it on one line.
- Files: `src/components/QueueBadge.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-11 · Judgment call, decided: leave it for now · A long title is squeezed on *In flight*.** At 390px the *Read …* button takes
almost half the row, so a 52-character title ran to five lines. That title was made up for this check;
look at your longest real ones before deciding.
Seen since on real data: the longest title in flight, *Hickman's Fantastic Four / FF*, takes three lines at 360px.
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

**First pass**, at `266c378d`: ui-verifier couldn't sign in, so a throwaway browser spec (not committed) loaded each screen on the
worktree's **test** database with six small made-up runs, at every width and theme. It found SA-01 to SA-12.

**Second pass**, at `49f32565`, for what the first left:
- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It found SA-60 to SA-63; SA-64 came from the code.
  Each was then confirmed in the code.
- Saves were stopped before they left the browser, with one exception: *Thor (1966) #355* was marked read and undone. After a
  reload the run page, dashboard and status read as before.
- One real Metron search was made. Its answer stays in the app's lookup cache on development; nothing else was written.
- The session looked at 11 pictures, at the four widths, three of them dark. The rest were looked at by ui-verifier or measured only.

**What held on real data:**
- The longest run, 615 issues, opens in about 1.4 seconds on the dev server. *Resume* lands on the right row, clear of the header.
- Covers load and keep their shape. No screen scrolls sideways, and there were no console errors.
- The range, batch and *Change date* sheets and the run and row `⋯` menus take focus, close on Esc and return it. They fit at 360px and say
  *1 issue* and *4 issues* rightly. After a failed save the old value is back, with *Retry* or the sheet still open.
- *Type it* handles an unknown series, a repeated line, a backwards range, a 400-line paste and picking one of five years.
- Offline, a mark says *That didn't save*, offers *Retry* and queues nothing. The offline queue is roadmap 6.4.
- A row's `⋯` shows on hover and on keyboard focus, and always on touch. Shift-click marks a range. Reduced motion stops all movement.

**Third pass**, at `e32c0a88`, on saving, at 390 and 1280px. It found SA-102 to SA-105.
- **ui-verifier signed in and saved for real** on the **development** data: ticks, ranges, batches and *Change date*, each undone. An
  export of everything was taken before the first save and after the last, and the two are identical.
- One save there was not undone in time: a test press meant to fail went through and dated *Thor (1966) #353*. It was set back to *No
  date*, and the export matched again. Nothing more was saved to comics there after that.
- **Everything else** ran in throwaway browser tests on the worktree's own **test** database and a production build: new issues, the
  queue, a search through to the run, empty screens, and error pages with the tables taken away and put back. They were not committed.
  Metron's answers were made up.
- Each finding was then confirmed in the code.

**What held when saving:**
- One tick and its undo, the run bar, the dashboard's mark, a range (today, a picked date, spread, no date), a batch, *Mark through…*,
  *Change date…*, typed issues, a new series placed in the middle of a run, a search through to the run, *+ Up next*, and the queue's `⋯`
  (*Move to top*, *up*, *down*, *Remove*). Each was right in a fresh tab, and *Undo* put back exactly what was there.
- A lost connection and a server error both wrote nothing, and *Retry*, or pressing again, then worked. Metron not answering, failing and
  being busy each say so, and *Try again* carries on.
- The keyboard's place is kept, apart from the buttons listed under SA-84 and SA-93.
- With nothing in the database every screen opens, fits and offers something to do, SA-05 aside.

**Taken as meant:** *Change date…* opens on today even for a read with no date (TASK-010).

**Already tracked, so not listed:** the dashboard says 40 runs are waiting in one place and 82 are ready in another, and a blocked run
says only a grey *blocked* (both roadmap 2.4); *Collected in* on an issue (5.6); the greyed *Search* (6.1).

### Not checked

- **No data:** the dashboard when all caught up. Roadmap 2.4 replaces its layout, so it wasn't made up either.
- **A choice:** Metron really failing or rate-limited. Its answers were made up in the browser, not forced from Metron.
- **A choice:** loading skeletons. Roadmap 6.39 (TASK-330) already compares them with their screens.
- **Needs you:** a real phone, and what a screen reader says.

## 2. Books, daily use

SA-01 (the plain 404) and SA-02 (no error page) reach here too: `/book/<wrong id>` shows the 404, and the dashboard, Status and Library
have no `error.tsx`. Plan and the book page have one. SA-84 and SA-93 (the keyboard's place), SA-92 (*Try again*) and SA-96 (no
connection) reach here from Watch and Shared.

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

**SA-69 · Bug · Some books were published in the year 4.** *Gate of the Feral Gods* says *Published 4*, and *#4 · 4* under its
title. The year came from Hardcover that way and nothing checks it. `etl/data/book_details.csv` has 11 like it, such as *Blue
Mars* 199 and *The Power of Habit* 24. *The Odyssey* is right but stored as *-700*, which is how the page would print it.
*Published* order in the Library puts all of these at one end.
- The change: correct the 11, have the import report a year that can't be right, and print *700 BC*. A few old years are real
  (*Le Morte d'Arthur*, 1485), so it can't simply drop them.
- Files: `etl/enrich_books.py`, `etl/data/book_details.csv`, `src/components/BookDetail.tsx`; `src/db/backfill.ts` takes the
  same field in the app.
- Open work on these files: TASK-322 and TASK-331 (Ready) change `BookDetail.tsx`.

**SA-70 · Bug · A refused date is told it was saved.** In *Add a past read*, a day in the future says *Saved as 1 May 2031* with *That
day hasn't happened yet* under it. A day before 1900, typed in full, says *Type the year in full, like 2024*. Nothing is sent
in either case.
- The change: leave out *Saved as* while there is a reason not to save, and say *Pick a day from 1900 on* for an early one.
- Files: `src/components/FinishDate.tsx` (lines 56 and 158).
- Open work on these files: none.

### Plan (`/books/plan`)

**SA-13 · Bug · *Move* on a book you're reading leads nowhere.** A planned book that is in hand has
**Move** in its quarter. Pressing it opens a sheet that says *Only a book on your to-read list, or one
you've read, can be planned* and offers only *Close*. Either the button goes for a book in hand, or the
move is allowed. Seen again on real data, 2026-12-27.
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

**SA-68 · Bug · What's left of the year is called "a year".** On 26 December the plan says *2026 is over by 130k: 180k planned against
50k a year*, and the Rebalance sheet says it again. 50k is what the last six days hold: since D-203 the year you're in counts only
the time left. A year at your pace is about 3M. It reads worse beside SA-16's *760k room* in quarters that are over.
- The change: for the year you're in, *against 50k left in 2026*. Later years keep *a year*.
- Files: `src/components/YearDecision.tsx` (line 68), `src/components/RebalanceSheet.tsx` (`RebalanceBody`).
- Open work on these files: TASK-373 (Ready) changes `RebalanceSheet.tsx`, in how it sends.

**SA-71 · Judgment call, decided: say *Move* · *Move it to On deck* has a button that says *Drop*.** In both Rebalance sheets the button reads *Drop 4 books*
(*Drop 0 books* when there are none to move). Nothing is dropped: the books go to On deck. *Drop* elsewhere means giving something
up. The mockup (`rebalance`) disagrees with itself, with *Drop 4 books* in some frames and *Move 4 books* in another.
- Decided: say *Move 4 books*.
- Files: `src/components/RebalanceSheet.tsx` (two places), `design/mockups.html`.
- Open work on these files: TASK-373 (Ready) changes `RebalanceSheet.tsx`; TASK-309 (Ready) changes the mockups, on other screens.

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
button, for a search and for an empty *Parked* filter. The same as SA-05 on the run list. With no books at all it says the same.
- Expected: § 14 of `docs/04-design.md`, *Everywhere*: one primary action, never a bare line.
- Files: `src/app/books/list/page.tsx`.
- Open work on these files: as SA-15.

**SA-106 · Bug · Planning a book for the first time says it was moved.** *Plan for…* on a book with no plan says *Moved to Q1 2027*, and
*Couldn't move it.* when it fails. Rereads have words of their own there (*Reread planned for Q1 2027*).
- The change: say *Planned for Q1 2027* and *Couldn't plan it.* when the book had no plan.
- Files: `src/components/PlanPicker.tsx` (lines 294 to 308).
- Open work on these files: TASK-311 (Ready) changes it.

**SA-67 · Bug · The genre you chose can be out of sight.** Open `/books/list?genre=Travel` at 1280px and no chip looks chosen. *Travel* is
the current one, 1,775px past the end of the row. The row starts at its left end on every load and never moves to the current chip,
as the phone's tab row does. Going back to a filtered list does the same.
- The change: scroll the row to the current chip on load, as `TabRow.tsx` does.
- Files: `src/components/GenreRow.tsx`.
- Open work on these files: none. Roadmap 6.28 (no task yet) adds *All genres* and counts to this row, and doesn't mention this.

**SA-66 · Judgment call, decided: move them · Long titles are squeezed in the Library on a phone.** At 360px *Bringing Down the House: The Inside Story of Six
M.I.T. Students Who Took Vegas for Millions* gets 123px and runs to seven lines, because *2021 · 79k* keeps the right side for
the whole height. About 22 of the first 500 titles run past three lines. Nothing is cut. The mockup (`blist`) draws the
year and count there, beside short titles.
- Decided: below 768px put them under the title, as already decided for SA-24 and SA-36.
- Files: `src/app/books/list/page.tsx`, `src/app/globals.css` (`.row-head`).
- Open work on these files: TASK-321 (Ready) changes the row's menu. TASK-330 may change `src/app/globals.css`.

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

**SA-65 · Bug · Three books on *Listen next* read the same.** On a phone all three say *Harry Potter and the…*: *Order of the Phoenix*,
*Half-Blood Prince* and *Deathly Hallows* are cut to one line. Titles in the lists around it wrap. SA-20 is the same cut on a
quarter's rows, and SA-26 on *Top books*.
- The change: let the title wrap. Do it with SA-20.
- Files: `src/components/ListenNext.tsx`, `src/app/globals.css` (`.qtitle`, which the comics queue uses too).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-24 · Judgment call, decided: give the title room · *In flight* squeezes short titles too.** At 390px the word count and *Finished* leave
so little room that *Quiet Harbour* drops its headphones to a second line, and a 58-character title runs
to five. SA-11 is the same squeeze on comics, which the owner is leaving for now.
- On real data at 360px: *Harry Potter and the Goblet of Fire* runs to five lines, beside *195,743 words*.
- The change: below 768px the word count goes on its own line under the author, and *Finished* stays where
  it is.
- Files: `src/components/StatusBookRow.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Following, from any books screen

**SA-107 · Judgment call, decided: use the button's word · You press *On hold* and the message says *Tracking*.** On a series you have part-read the middle button is *On
hold*, and the message after pressing it is *Tracking* and the series' name. The *Follow…* sheet explains the buttons with *Tracking keeps
it in view*, with no such button in sight. D-118 made *On hold* a label for the same state; the mockup (`follow`) still draws the sheet's
line.
- Decided: the message and the line use the word on the button.
- Files: `src/lib/follow-offer.ts` (`WORDS`, line 53), `src/components/FollowSheet.tsx` (line 81), `design/mockups.html`.
- Open work on these files: TASK-372 (Ready) names `follow-offer.ts`; TASK-309 (Ready) changes the mockups, on other screens.

### Already tracked, so not listed

- *Log progress* is greyed until sessions exist (roadmap 2.1b).
- *Finished it* isn't in its button's accessible name (roadmap § *Later* L-12).
- An estimated word count has its *~* in the Library and on Plan, but not on Status or the dashboard's
  shelf. TASK-359 (PR #632) is about word counts; check there that it covers both.
- The Library's `⋯` still offers *Queue to listen* on a book already queued (roadmap 3.5c, which names the book sheet).
- With no connection, a link to another page goes to the browser's own offline page (roadmap 6.4).

### What held

On the 17 screens and states loaded, the 404 aside: no sideways scrolling, nothing tappable under 24px, no
bare `disabled`, one `<h1>` each, no console errors. The 12 filled screens also had no text or control
contrast failure, in light or dark. The empty dashboard, status tabs and Plan each offer something to do. A
failed *Start reading* says so in its row, and a failed *Finished* offers *Retry*. The book sheet takes focus
on its heading, keeps Tab inside, closes on Esc and returns focus to the title.

### How it was checked

**First pass**, at `266c378d`: a throwaway browser spec (not committed) on the worktree's **test** database, with 17 made-up books, at
the four widths. It found SA-13 to SA-24. ui-verifier did not run then.

**Second pass**, at `49f32565`, for what the first left:
- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It found SA-65 to SA-71, and each was then confirmed in
  the code. Books open there again; they didn't when area 3 was audited.
- Every save was stopped before it left the browser, so nothing was changed. A real *Move* and its Undo were meant to be tried. No
  book fitted: of the two open quarters, one holds only a book in hand and the other is empty.
- The session looked at 11 pictures, at 360 and 1280px, four of them dark. The rest were looked at by ui-verifier or measured only.

**What held on real data:**
- Covers load, and books without one show initials. No screen scrolls sideways. There were no console errors.
- The *Parked* filter, genre groups on *On deck*, the owned filter, six orders, shelves, summaries and read counts all read rightly.
- The plan sheet's quarter and year forms, *By reason*, *Filter*, *Surprise me*, the recipe and *Draft my quarter* open and close.
  *Place them* skipped through 12 books and sent nothing. *Rebalance* explains each choice that is off.
- Dragging on the plan works with a mouse, and Enter on a block opens *Move* for the keyboard.
- *This or that*, *Follow…*, *Where are you?* and *Add a past read* open, and bad dates are refused.
- After a failed save the old value is back with a message. Offline says so and queues nothing.
- Hover reveals also show on keyboard focus, and always on touch. Reduced motion stops all movement. Sheets and menus return focus.

**Taken as meant:** the Library stops at 500 books and says so (TASK-047); titles on the plan's narrow blocks are cut (a comment in
`PlanRail.tsx`), and the list below has them in full.

**Third pass**, at `e32c0a88`, on saving, at 390 and 1280px. It found SA-106 and SA-107.
- **ui-verifier signed in and saved for real** on the **development** data, on seven books: finishing, starting, listening, parking,
  dates, a past read, a note, moving, planning and queueing to listen. Each was undone, and an export from before the first save and one
  after the last are identical.
- **Everything else** ran in throwaway browser tests on the worktree's own **test** database and a production build: the finish offer,
  stopping a book, naming a copy, the empty screens and the error pages. They were not committed.
- Each finding was then confirmed in the code.

**What held when saving:**
- *Reading*, *Listening*, *Park*, *To read*, a reread, *Read* with dates, listening on a named copy, changing *Started* and *Finished*, a
  past read, a note, and adding, renaming and removing a copy. Stopping a book with a reason is one *Undo* for both.
- *Finished* from the dashboard and *In flight*, *Move* to a quarter and to Someday, *Plan for…*, and *Plan* on *On deck*.
- The finish offer: *Rank it*, *Stop following* and *Follow…*, SA-76 aside.
- Each was right in a fresh tab and *Undo* was exact. A lost connection and a server error wrote nothing, and *Retry*, or pressing again,
  worked.
- With nothing in the database every screen opens, fits and offers something to do, SA-19 aside.

**Taken as meant:** *Plan* on an *On deck* row shows only on hover with a mouse, and on keyboard focus (FP-D15 in the style guide).

### Not checked

- **No data:** changing the order inside a quarter. No open quarter on development holds two books you can move.
- **A choice:** the book page, plan and status side by side with their mockups. This pass was about saving.
- **A choice:** loading skeletons. Roadmap 6.39 (TASK-331) compares them with their screens.
- **Needs you:** a real phone, and what a screen reader says.

## 3. Books, the catalog

Audited at `315a42234d41929a06cf9f3d093c7305dbe31923`, and its *Not checked* list at `80a93779f35f18ef24e468468aefd4d6862afaca`.
SA-01 (the plain 404) and SA-02 (no error page) reach
here too: a wrong series, universe, author or shelf address shows the 404, and `/books/add` has no
`error.tsx`. Every other route here has one. SA-102 and SA-103 (adding again after *Undo*), SA-84, SA-92, SA-93 and SA-96 reach here too.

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

**SA-76 · Bug · A ranking that didn't save leaves half a question.** In *Rank it*, after the last pick, the second book's card goes and a
lone *or* is left beside the first, over *That didn't save*, *Try again* and *Skip*. It looks the same for a moment while any ranking saves.
The finish message's *Rank it* opens the same sheet and does the same.
- Expected: both cards stay, or neither does.
- Files: `src/components/ThisOrThat.tsx` (lines 112 to 117: *or* is always drawn, the second card only while a pick is left).
- Open work on these files: TASK-236 (Ready) reuses this sheet for songs; TASK-372 (Ready) changes `RankSorter.tsx`, which sends the save.

**SA-77 · Drift · *Top books* with nothing read isn't the usual panel.** It is a bare line and a button on the page. The other empty books
screens looked at put them in a raised panel. Seen in CI's pictures at 1024 and 1280px.
- Expected: `docs/04-design.md` § 10, *an empty slate is a `--raise` panel*.
- Files: `src/components/TopEmpty.tsx`, `src/app/books/top/page.tsx`, `src/app/globals.css` (`.top-empty`).
- Open work on these files: TASK-330 and TASK-331 may change `src/app/globals.css`.

### Coming out (`/books/releases`)

**SA-36 · Judgment call, decided: move the date · The date squeezes the title on a phone.** At 360px a row with a full date leaves the title
about 65px: *E2E Book 2* takes two lines and *E2E Date Moved* three. Nothing is cut. The mockup (`releases`)
draws the date beside the title, but with short dates such as *9 Dec*.
- On real data titles break inside a word, at 360 and 390px: *Brotherho/od*, *Forgott/en*, *Ome/ga Cany/on* (`.rel-row .rb`).
- Decided: below 768px put the date under the title, as SA-24 does with the word count.
- Files: `src/app/books/releases/page.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-72 · Bug · A dropped connection shows the browser's own words.** *Use Hardcover's date* says *Not saved: Failed to fetch*, and
*Remove* in a row's ⋯ says *Not removed: Failed to fetch*. The words written for this, *couldn't reach the server*, can't appear: a
dropped connection is an error with a message of its own, and that message is shown. Seen again in the third pass, at 390 and 1280px.
- Expected: *Not saved: couldn't reach the server*, as the code means to say.
- Files: `src/components/HardcoverDate.tsx` (line 54), `src/components/GotIt.tsx` (line 79), `src/components/releasesCall.ts`.
- Open work on these files: TASK-372 (Ready) changes `releasesCall.ts` and may fix this; it doesn't name the other two.

**SA-73 · Judgment call, decided: say the release date · A book on *Coming out* says it is on Someday.** Open *A Court of Forgotten Melody* from the list: the sheet has a
*Someday* badge, *To read* is pressed, and the only date is *2027*. The list says *12 Jan 2027*. The mockup's notes for `releases` say a
book there has no status, *not even Someday*. The sheet reads no status as *to read*, and doesn't read the release date at all.
- Decided: say *Coming out · 12 Jan 2027* where the badge says *Someday*, with no status pressed.
- Files: `src/db/queries.ts` (`bookFacts`), `src/components/BookDetail.tsx` (`planWords`).
- Open work on these files: TASK-322 (Ready) changes both; TASK-321 (Ready) changes `queries.ts`.

**SA-74 · Judgment call, decided: say where the book is · *Add to Coming out* is offered for books it won't add.** With *Coming out* chosen, a book already in the Library
(*The Hobbit*, on Someday) still has *Add to Coming out* as its main button. Pressing it changes nothing, and a message then says why:
*Already in your library*. D-162 decided that such a book gets nothing and that the message says so; it doesn't settle the button.
- Decided: on a book with a status, say where it is (*On Someday*) in place of the button.
- Files: `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`.
- Open work on these files: TASK-372 (Ready) changes both.

**SA-75 · Drift · The empty panel touches the heading.** With nothing coming out, the panel sits 0 to 2px under *Coming out*, at every
width. Series leaves a gap. The panel on *Started* when all is caught up is tight under its line too. Seen in CI's pictures.
- Files: `src/app/books/releases/page.tsx`, `src/app/globals.css` (`.slate`).
- Open work on these files: TASK-330 and TASK-331 may change `src/app/globals.css`.

### Collection (`/books/collection`)

**SA-31 · Bug · Square corners on the *Want* card.** The heading's fill pokes out past the card's rounded top corners,
in light and dark. A card with a ⋯ menu in it stops clipping its contents so the menu can open. The comment
there says nothing is lost because rows have no fill, but this heading has one.
- Files: `src/app/globals.css` (`.group:has(.menu-wrap)`, `.ghead`).
- Open work on these files: TASK-330 may change `src/app/globals.css`; TASK-321 (Ready) changes
  `CollectionList.tsx`.

**SA-78 · Bug · Author links are too thin to tap.** Under *Not in a series*, *Andy Weir* is a link 59px wide and 17px high, at every
width. Rows on *Want* use the same link. The floor is 24px. Author links on the other lists meet it.
- Expected: `docs/04-design.md` § 10.
- Files: `src/app/globals.css` (`.cp .plink`, line 2600).
- Open work on these files: TASK-330 and TASK-331 may change `src/app/globals.css`.

**SA-79 · Bug · The empty audiobook list tells you how to add paper.** *Own* with *Audiobook* chosen says *No audiobooks yet*, then *Paste a
list into Physical copy, or choose I own it on paper*. Neither adds an audiobook. The title changes with the format; the text doesn't.
- Files: `src/components/Collection.tsx` (`EMPTY.own`).
- Open work on these files: TASK-321 (Ready) changes `Collection.tsx`, for the *Want* text.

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

**SA-80 · Bug · Titles on a shelf are cut on a phone.** On *The Dark Tower*, four are cut at 360px and two at 390px, among them
*Everything's Eventual: 14 Dark Tales* and *The Wind Through the Keyhole*. It is the same one-line rule as SA-26 and SA-65.
- The change: let the title wrap. Do it with SA-34, which makes it a link.
- Files: `src/components/ShelfBooks.tsx` (line 97), `src/app/globals.css` (`.qtitle`).
- Open work on these files: TASK-372 (Ready) changes `ShelfBooks.tsx`; TASK-330 and TASK-331 may change `src/app/globals.css`.

**SA-81 · Drift · A shelf's book with no cover is an empty box.** *The Green Mile* and *You Like It Darker* have a blank box, black in dark.
Library, *Collection* and *Coming out* rows show initials there, and the mockup (`shelves`) draws them (*DOT*, *TWL*).
- Files: `src/components/ShelfBooks.tsx` (line 95: `Cover`, where the other lists use `RowCover`).
- Open work on these files: TASK-372 (Ready) changes `ShelfBooks.tsx`.

**SA-82 · Judgment call, decided: leave it for now · Two buttons with one name.** The shelf *The Dark Tower* holds a book called *The Dark Tower*, so two ⋯ buttons are
both named *More for The Dark Tower*. One deletes the shelf; the other moves or removes the book. Only a screen reader or voice control
meets this, and only on a shelf named like one of its books.
- Decided: leave it for now; it is rare. If it is ever fixed, name the first *More for the shelf The Dark Tower*.
- Files: `src/components/ShelfBooks.tsx` (line 190).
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

**First pass**, at `315a4223`:
- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It stopped every save before
  it left the browser, so it saw failed saves only and changed nothing.
- **The development database was behind the code.** *Coming out* and *Collection* failed there, and so did opening a book,
  because the newest tables and columns were missing. It was left alone: bringing it up to date is the owner's call.
- Those screens were looked at in CI's pictures from the `main` run for the audited commit instead (made-up
  books): *Coming out* and *Collection* at 360, 768 and 1280px, and dark at 1280px.
- A throwaway browser spec was not possible: every test database was taken by another worktree.
- Each finding was then confirmed in the code.

**Second pass**, at `80a93779`, for what the first left:
- **ui-verifier ran and signed in**, from the worktree, on the **development** data. *Coming out*, *Collection* and the book sheet open there
  now. The new findings come from there, SA-75 and SA-77 aside, and each was then confirmed in the code.
- **Three things were saved for real and undone:** *Got it* on *Out of the Ashes*, *Skip* on *Red Rising Saga*, and moving *Carrie* on *The
  Dark Tower* shelf. Each screen was back as it was after a reload; the rows underneath were not compared. Two Hardcover searches also
  left their answers in the cache. Every other save was stopped before it left the browser.
- The session looked at about 25 of its pictures, and about 45 of CI's from the audited code (made-up books) for the empty and
  error states, where SA-75 and SA-77 were seen. The rest were looked at by ui-verifier or measured only.
- *All* series took 5 to 11 seconds on the development server. A production build with 758 made-up series on the **test** database opened
  it in 0.4 to 0.6 seconds, so it is not a finding. It wasn't timed on the deployed site.

**What held on real data:**
- At all four widths, light and dark, no screen scrolls sideways, and there were no console errors. The hydration warning didn't come back:
  17 pages were loaded twice.
- Every *Sort* on *Coming out* reorders the list. *Check dates*, with a made-up answer, says *No dates changed*.
- The book sheet, opened from four screens, takes focus, keeps Tab inside, closes on Esc and returns focus and the address.
- *Add a book* over *Coming out*: *By hand*, a missing date, *No date yet*, a failed add, and a button that says why it is off. A real
  Hardcover search works. Nothing found, an error and a busy Hardcover, all made up in the browser, read well.
- After a failed save the old value is back, SA-28, SA-72 and SA-76 aside. Offline says so on four screens and changes nothing.
- The ⋯ that show on hover also show on keyboard focus, and always on touch. Reduced motion stops all movement. A failed move, by mouse or
  keyboard, goes back and is announced.
- The empty and error states of Series, Universes, a shelf and the series, universe and author pages match the design in CI's pictures.

**Taken as meant:** *Coming out* takes a book that is already out and says *Out since 1990* (a comment in `release-date.ts`).

**Third pass**, at `e32c0a88`, on saving, at 390 and 1280px. It found nothing new of its own; SA-102 and SA-103 reach *Add a book*.
- **ui-verifier signed in and saved for real** on the **development** data: following an author, a universe and a series, and *Want it*,
  each undone.
- One save there was not undone in time: *Got it* on *Welcome to Roshar* saved and its *Undo* ran out. With the owner's yes it was put
  back by the same request *Undo* sends. An export taken after that is identical to the one from before the first save.
- **Everything else** ran in throwaway browser tests on the worktree's own **test** database and a production build. They were not committed.
  Hardcover's answers were made up.

**What held when saving:**
- Adding to a year, a quarter, a shelf and a new shelf, from a search and by hand.
- Following from an author, a universe and a series page.
- *Got it* and *Remove* on *Collection* and *Coming out*, the last book on each included, SA-93 aside.
- Each was right in a fresh tab and *Undo* was exact. A lost connection and a server error wrote nothing, and pressing again worked.
- With nothing in the database every screen opens, fits and offers something to do.

**Taken as meant:** *Undo* of an add removes the book or the issue from its run, but a new author or issue stays in the catalog, on no list;
and a book added again after *Undo* gets a new row with an ID of its own (`docs/schema-notes.md`).

### Not checked

- **A choice:** a real Hardcover search that finds nothing. A nonsense title still returned four books, and a made-up empty answer reads well.
- **No data:** a second page of *Collection*.
- **A choice:** loading skeletons. Roadmap 6.39 (TASK-331) compares them with their screens.
- **Needs you:** a real phone, and what a screen reader says.

## 4. Watch

Audited at `e32040d3f8f631f0a4087b69a36630a85f98dbd1`. SA-01 (the plain 404) reaches here too: a wrong title,
season, franchise, shelf or person address shows it. So does part of SA-29 (page titles), from the code: a
franchise's page is only *Franchise · Watch · Ledger* and a shelf's *Shelf · Watch · Ledger*, without the name.
The other Watch pages name themselves. SA-02 doesn't apply: Watch has its own error page.

Finished off at `8762faa1fe30473fdd435795ab92ba4bf9f38b65`, where the app's code is the same as at `80a93779`. That
pass found SA-83 to SA-91, on made-up titles and not on your own (*How it was checked* says why).

**Earlier findings that reach further here:**

- SA-21 (*Stopped* doesn't look like it opens): *Stopped* on Watch's *Done* uses the same rule. Frame B10 draws an arrow, and
  *Removed from this view* on the list already has one.
- SA-29 (page titles): a film's, season's and person's page doesn't say *Watch* (*Denis Villeneuve · Ledger*).
- SA-32 (the small *It* link): it is 12px wide and 24px tall on the list, Status and a shelf too.
- SA-38: when captions wrap, the buttons under the posters need lining up. Cards with a one-line title already have
  theirs higher than the next card's.
- SA-42: seen at 768px too.
- SA-80 (long titles cut on a shelf): a Watch shelf uses the same row (`src/components/ShelfTitles.tsx`). *The Lord of the Rings:
  The Fellowship of the Ring* needs 350px and gets 172px at 360px, 202px at 390px.
- SA-81 (a blank box when there is no cover): also a Watch shelf and a person's page
  (`src/app/watch/person/[id]/page.tsx`, line 80). Franchise, list and status rows show initials.

### Every watch screen

**SA-40 · Bug · Keyboard focus can sit behind the bottom bar.** At 390px on `/watch`, tabbing to *Start S2* leaves
the button at 788 to 832px down the screen, under the bar that starts at 775px. The same happened to a status
badge on `/watch/list`. The page never tells the browser to keep clear of the bar when it scrolls to a focused
control. The bar is shared, so other screens with it probably do the same; they were not tried.
- Seen since on a comics run page, at 768 and 1280px too: that page keeps its bottom bar at every width, and tabbing down the
  issues of *Simonson's Thor* hid some rows' controls completely.
- The change: `scroll-padding-bottom` the height of the bar, wherever the bar shows.
- Files: `src/app/globals.css` (`.actionbar.thumb`, `--actionbar-h`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-41 · Judgment call, decided: follow D-71 · Faint outlines on secondary buttons.** The outline of *+ Add*, in the bottom bar and in the
desktop header, measures about 1.46:1 against its background in light and 1.73:1 in dark. *Start S1* on the
*Up next* posters is the same. D-71 says every control's outline, `.btn.sec` included, is `--faint-deco`, which
reaches 3:1. These rules use `--rule-2`, and `design/STYLE_GUIDE.md` and the roadmap draw the bar that way. The
rules are shared, so this reaches every dashboard.
- Decided: follow D-71 and use `--faint-deco` in all three places.
- Files: `src/app/globals.css` (lines 570, 571, 620, 622 and 2528).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-84 · Bug · A button that goes away takes the keyboard's place with it.** After these, focus is on nothing and Tab starts
again from the top of the page: *Mark S2 watched* on a Status row and on an *Also* row of the dashboard; *Remove from this
view*, *Put back* and *Delete view* on the list; *Find their other work* once it finds something, and *+ Add* on one of
its results. Finishing a book hands focus to the next row, and removing a title from a shelf does too.
- Comics do it too, seen at 390 and 1280px: *+ Up next* and *Read next* on a run, and *Try again* on an issue search that failed.
- So do books: *Finished it* on the dashboard; *Plan* on *On deck*, and its *Undo*; *Move* on Plan, to a quarter or Someday, and its
  *Undo*; *Park* in the Library when the book leaves the filtered list; *Got it* on *Collection* when it fails, as the row goes and comes
  back; and the *Undo* of *Want it* there.
- Expected: the next row's control, or the heading or tab when there is none, as `src/components/FinishBook.tsx`
  (`moveFocus`) does. The UX floor's *Focus returns where it came from* is written for sheets; SA-54 applies it the
  same way.
- Files: `src/components/WatchMarkButton.tsx`, `src/components/WatchViews.tsx`, `src/components/PersonOtherWork.tsx`; for comics
  `QueueButton.tsx` and `IssueSearch.tsx`; for books `ThumbBar.tsx`, `OnDeckRow.tsx`, `PlanQuarterRows.tsx`, `PlanPicker.tsx`,
  `BookStatus.tsx` and `CollectionList.tsx`.
- Open work on these files: TASK-371 lists `WatchViews.tsx`, `PersonOtherWork.tsx`, `QueueButton.tsx` and `IssueSearch.tsx`; TASK-241
  changes `ThumbBar.tsx`, TASK-311 `PlanPicker.tsx`, and TASK-321 and TASK-372 `BookStatus.tsx` and `CollectionList.tsx` (all Ready).

**SA-88 · Drift · Two full stops after a name that ends in one.** *Couldn't change Agents of S.H.I.E.L.D.. Nothing changed.*
It needs a failed save and a name ending in a full stop, so it is rare.
- The change: leave out the second full stop, in one shared place.
- Files: `src/components/FranchiseTree.tsx` (lines 69 and 78), `src/components/AddToFranchise.tsx` (line 37). The same pattern
  is in `src/components/PersonOtherWork.tsx`, `src/components/WatchSearch.tsx` and `src/components/WatchViews.tsx`.
- Open work on these files: TASK-370 mentions the callers of `franchiseWrite` (the first two); TASK-371 lists the last three.

### Dashboard (`/watch`)

**SA-86 · Drift · An *Also* row squeezes the title on a phone.** The word *Also*, the poster and *Mark S2 watched* leave *The
Marvelous Mrs. Maisel* about 65px at 360px and 80px at 390px, so it takes three or four lines and the line under it
two or more. Nothing is cut. Frame B1 draws this row only with *Andor*.
- The change: on a phone, put the button under the title, or drop *Also*'s own column. The same kind of fix as SA-44.
- Files: `src/app/globals.css` (`.watch-also-row`, line 3472), `src/components/WatchNow.tsx` (`AlsoRow`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-37 · Judgment call, decided: change the words · The dashboard says nothing is under way when eight shows are.** On the development data `/watch`
reads *Nothing under way*, while `/watch/status` reads *In flight 8* and *Watching 8*. The same eight shows are in
the dashboard's *Up next*. The rule is deliberate (D-179, D-216): *Now* holds a season marked *watching*, and
these shows are between seasons. Status counts a show as in flight once some of its seasons are watched. The
words are what mislead.
- Decided: keep the rule and change the words, for example *No season under way*, with a link to the shows in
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

**SA-43 · Judgment call, decided: give it an outline · The status badge doesn't look like a button.** Tapping *to watch* or *watching* on a row opens
the status control, but nothing shows that. The badge has no outline, and its fill is 1.02 to 1.21:1 against the
page, so in dark it looks like plain text. The words themselves are easy to read. The rule is shared with books.
- Decided: give it the outline other controls have (`--faint-deco`), in books and Watch together.
- Files: `src/app/globals.css` (`.status-toggle`, line 1010).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Status (`/watch/status`)

**SA-44 · Drift · *added Dec 2026* squeezes the title on *Up next*.** At 360px the title gets 76px, and *Yellowstone*
breaks inside the word. Frame B9 draws the date on its own line under the grey one; the app puts it to the right
of the title.
- The change: move the date under the grey line, as drawn. The same kind of fix as SA-24 and SA-36.
- Files: `src/components/WatchStatusPanel.tsx` (lines 39 to 60, and 172).
- Open work on these files: none.

**SA-89 · Drift · *Checked 40 days ago · Check now* doesn't line up.** It sits 16px to the right of the rows above it, at every
width. Frame B15 draws it inside a card, where the 16px would be right; the app has no card there.
- The change: drop the side padding.
- Files: `src/app/globals.css` (`.flight-waiting .seasons-check`, line 3564).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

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

**SA-87 · Drift · Two date styles on one film sheet.** *Your record* says *Watched 18 Sept 2026* and *Watch history*, just below,
says *18 Sep*.
- The change: use the shared `dayWhen` (`src/lib/format.ts`) in both.
- Files: `src/components/TitleStatus.tsx` (line 109, and `dayWords`, line 196).
- Open work on these files: TASK-355 mentions `TitleStatus.tsx`.

**SA-90 · Judgment call, decided: leave it for now · A title's own page on a desktop is the phone's column, stretched.** At 1280px a show's page is one
column, and the next season's *Mark* button is far down it. Frame B24 draws two columns, with *Log a rewatch* and
*Mark S2 watched* in the header. TASK-191's approved plan chose "the book sheet's one layout", but nothing says B24's was
left out on purpose.
- Decided: leave it for now. You mostly reach a title as a sheet; the full page shows only from a link or a
  reload. If it ever gets the two columns, a book's page should probably get them too.
- Files: `src/components/TitleDetail.tsx`, `src/app/watch/title/[id]/page.tsx`, `src/app/globals.css`.
- Open work on these files: TASK-332 (skeletons); TASK-330 may change `src/app/globals.css`.

### Franchises (`/watch/franchises` and one franchise)

**SA-83 · Bug · Editing a franchise loses the keyboard's place on every press.** *Place it*, *↑ Up*, *↓ Down*, *Unplace*,
*Remove* and their Undo all leave focus on nothing, so moving a title up three places means tabbing back to it
each time. A failed save does the same, though nothing moved. Every press redraws all the rows from scratch, because the row is
defined inside the tree. A shelf's move keeps focus.
- The change: make `Row` a component of its own, and hand focus on when a row leaves its group.
- Files: `src/components/FranchiseTree.tsx` (`Row`, line 85).
- Open work on these files: TASK-370 mentions the callers of `franchiseWrite`.

**SA-85 · Bug · Undoing a rename leaves the new name in the field.** Rename *Marvel Cinematic Universe* to *The MCU* and
press Undo: the heading goes back, but *Name* still says *The MCU* and *Save name* is ready to save it again.
- The change: put the field back on Undo, as choosing a parent franchise already does.
- Files: `src/components/FranchiseEdit.tsx` (`rename`, line 75).
- Open work on these files: TASK-370 mentions the callers of `franchiseWrite`.

**SA-91 · Judgment call, decided: drop the line · A franchise's page prints a colour's code name.** It says *Hue --t4*. Frame B29 says *gold (--t4)*. The
first pass called this "as drawn", which was wrong: the colour's name is missing.
- Decided: drop the line. The swatch beside the heading already shows the colour, and the code means nothing to a
  reader.
- Files: `src/app/watch/franchise/[id]/page.tsx` (line 84).
- Open work on these files: none.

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

One thing looked wrong and is as drawn: *returning* twice on a show that is waiting (frame B7).

From the second pass, on made-up titles in the test database:

- **Layout:** no sideways scrolling at 27 addresses, at all four widths, light and dark.
- **Saves:** every save tried worked, and its Undo put the rows back exactly. Tried: marking from the dashboard and
  Status, a film's and a show's statuses, *Watched again*, a season, a note, every franchise edit, moving and removing on a
  shelf, and adding, renaming, saving and deleting a view.
- **Offline:** a failed mark, status, franchise change and shelf removal say so, offer *Retry* and change
  nothing. *Find their other work* says *Couldn't reach TMDB. Nothing was looked up.*
- **Errors:** with the titles out of reach, the ten kinds of page tried and the sheet each show a neutral line and
  *Try again*. Add still opens.
- **No TMDB key:** the sheet and a person's page say none is set, and Add offers *Save to inbox*.
- **Keyboard:** a sheet's status buttons and a shelf's handle keep focus. *Add to view* and renaming a view return it.
- **Empty** franchise, shelf and view: one primary action each. Nothing moves when reduced motion is on.

### How it was checked

- **ui-verifier ran and signed in**, from the worktree, on the **development** data: 25 addresses, measured at the
  four widths in light and dark. It stopped every save before it left the browser, so nothing was changed.
- **Development has only shows**: 29, with no films, franchises, shelves, saved views or finished shows. Those
  screens were looked at in CI's pictures instead (made-up titles), all light, from the run for `316dc4a5`. The
  app's code is the same there as at the audited commit.
- Each finding was then confirmed in the code.

The second pass, at `8762faa1`:

- **Your real data was not reached, and ui-verifier did not run.** It needs `.env` in the worktree, and copying that file
  was blocked by the rule against reading it. Without it the development server has no database. So nobody but
  the author checked these findings.
- **Instead**, the fallback in `.claude/project/implement-task.md`: CI's pictures (run 52066179952) and throwaway
  browser tests on the worktree's own test database, with 23 made-up titles, 5 franchises, 2 shelves and 3 views. The tests
  were not committed.
- Frames B1 to B31 were compared with the app's screens by eye.
- Each finding was then confirmed in the code.

### Not checked

- **No data:** films, franchises, shelves and saved views of your own: development has only shows;
- **A choice:** a real TMDB search, and real answers to *Find their other work*: TMDB wasn't called;
- **No data:** real posters and stills on the list, Status and shelf rows: the made-up titles had none;
- **Not reached:** how a loading skeleton looks, and Tab and Esc on a sheet that is still loading (SA-27): none appeared when tried
  (TASK-332 compares the skeletons);
- **A choice:** failed saves at 1280px, and hover, which was only looked at in pictures; and Watch's sheets with no connection (SA-96).

## 5. Shared

Audited at `3893465fc4e419b67253d03e927ce9b5c420051f`. SA-01 (the plain 404) reaches here too: `/settings/nope` shows it.
So does SA-02, as it says: Inbox and Settings have no `error.tsx`. Parked, Progress and Calibre have one.

Finished off at `53c585525374a5b6d358cd190c0abc275f3a62d7`. That pass found SA-92 to SA-101. SA-92, SA-96 and SA-97 reach
books, comics or Watch too.

**Earlier findings that reach further here:**

- SA-33 (one series, two totals): Progress is a third. A series you're waiting on counts its main books there, so *The
  Stormlight Archive* reads *5 / 10* on Progress and *7 / 8 read* on its own page. D-228 meant the first; see SA-101.
- SA-54 (choosing from a menu loses the keyboard's place): the icon rail's medium menu, 1024 to 1279px, does the same
  (`src/components/nav/MediumMenu.tsx`).

### Every screen

**SA-55 · Bug · Going backwards, keyboard focus hides under the top bar.** At 390px, Shift+Tab up a long page puts the focused
control behind the phone's header, which is 108px tall. On `/progress` seven links landed there, and *Cosmere* was
hidden completely. *Monthly*, *Quarterly* and *Never* on `/settings` were partly covered. Tabbing forwards was fine. This is
SA-40 at the other end of the screen.
- The change: `scroll-padding-top` the height of the header, together with SA-40.
- Files: `src/app/globals.css` (`.bar`, line 279, and `--bar-h`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-92 · Bug · *Try again* on an error page doesn't bring it back.** When a page can't read its data it shows a line and *Try again*. Once
the database was back, pressing it twice changed nothing on Parked, Progress, Calibre and Watch: no request was sent
and the same line stayed. Only reloading in the browser brought the page back. All 27 error pages
call `reset()`, which draws the failed answer again without asking for a new one. Next's own guide says to use `retry()`,
which asks again. The tests only check that the button is there.
- Pressed since on every comics and books page that has one, at 390 and 1280px, on a production build: the comics issue page, Plan,
  *Collection*, *Coming out*, *Started*, *Top books*, the book page, and the lists and pages of series, shelves, universes and authors. It
  never worked there either, and focus was left on nothing. It does bring a page back when the connection was the cause and not the
  database (SA-96).
- The change: `retry` in place of `reset` in every `error.tsx`, and in the ones SA-02 adds; and a test that presses the button.
- Files: every `error.tsx` under `src/app`, such as `src/app/parked/error.tsx` (line 14).
- Open work on these files: TASK-231 and TASK-311 (Ready) each add a new one, which should start with `retry`.

**SA-93 · Bug · Deciding the last thing loses the keyboard's place.** Decide the last book in *Close Q3* from the Inbox, close the sheet,
and focus is on nothing. The same happens when the last item leaves Parked, and when that is undone. Both mean to move to the page's
heading, but the headings of Inbox and Parked can't take focus. The dashboards', Plan's and *Series you've started*'s can. *Got it* and
*Remove* on the last book of *Coming out* and of *Collection* end the same way, and so do their *Undo*s; so does removing the last run
from *Your queue* on comics' Status. All tried since, at 390 and 1280px. Same kind of fault as SA-84.
- The change: `tabIndex={-1}` on those headings, and a test for the last one.
- Files: `src/app/inbox/page.tsx` (the `h1`), `src/app/parked/page.tsx`, `src/app/books/releases/page.tsx`,
  `src/components/Collection.tsx`, `src/app/comics/status/page.tsx`.
- Open work on these files: TASK-231 and TASK-263 (Ready) change `inbox/page.tsx`, TASK-234 (Ready) `parked/page.tsx`, TASK-321 (Ready)
  `Collection.tsx`.

**SA-96 · Bug · With no connection, opening a sheet takes the whole page away.** Open Parked, lose the connection, and press *Plan…*: the
list is replaced by *Couldn't load what you've parked*, though it had loaded, and focus is on nothing. The sheet's code is fetched when
you press, and nothing catches it failing. Being back online changes nothing by itself. *Try again* brings the list back, but pressing
*Plan…* again, online, takes the page away again: the failed fetch is remembered until you reload. Seen on a production build too.
- **It reaches comics and books too, and is worse there.** Tried since on a production build, at 390 and 1280px, each sheet opened for the
  first time with no connection.
  - **The whole app goes**, navigation included, and Next's *This page couldn't load* is shown, where the page has no error page of its
    own (SA-02): *Plan for…*, *Follow…* and *Add books* in the Library; *Year or quarter…*, *Whole series* and *Everything by* on *Add a
    book*; *Follow…* and *Rank it* in the finish message, whose *Undo* goes too; and *Switch medium* on a phone.
  - **The page is replaced** by its own *Couldn't load…*: *Move*, *+ Add books* and the rail's blocks on Plan; *Add a past read* on a
    book; and *Finish this series*.
  - Nothing comes back by itself. A sheet opened once while online opens fine afterwards. *Move in plan* and *All reads* on the book page
    do it right: they say they couldn't load, and the page stays.
- Watch's three (*Add to shelf*, *Add to franchise* and saved views) are written the same way and were not tried.
- The change: catch the failure where the sheet is opened, say so there with *Retry*, and fetch again on the next press.
- Files, all in `src/components/`: `ParkedRow.tsx` (line 14), `AddBooks.tsx`, `AddBooksButton.tsx`, `BookRowMenu.tsx`, `BookSearch.tsx`,
  `BookStatus.tsx`, `FinishSeriesButton.tsx`, `FollowOffer.tsx`, `PlanQuarterRows.tsx`, `PlanRail.tsx`, `PlanSheet.tsx`, `RankSorter.tsx`,
  `Undo.tsx` and `nav/MediaBar.tsx`; on Watch `AddToFranchise.tsx`, `AddToTitleShelf.tsx` and `WatchViews.tsx`. One shared helper would
  cover them.
- Open work on these files: TASK-234 (Ready) names `ParkedRow.tsx`; TASK-311, TASK-313, TASK-321, TASK-371, TASK-372 and TASK-373 (Ready)
  each change some of the others. Roadmap 6.4 (offline) covers queued saves, not this.

**SA-97 · Bug · Opening a page fresh shows another page's grey blocks.** Reload Calibre, or open it from a bookmark, and Settings'
steppers appear first. Every Books and Watch page tried does the same with its dashboard: Plan, Library, Series and Add
show the books dashboard's big cover first, and Watch's list and Status the Watch dashboard's. Going there from inside the app shows the right
ones. A `loading.tsx` also covers every page in the folders below it. Comics avoids it by keeping its dashboard in a
folder of its own, `comics/(dash)`, and a test holds that.
- The change: the same for `books`, `watch` and `settings`, and for the lists with pages under them (series, shelves,
  universes); and the test covers them all.
- Files: `src/app/books/loading.tsx`, `src/app/watch/loading.tsx`, `src/app/settings/loading.tsx` and their `page.tsx`;
  `test/loading-states.test.tsx`.
- Open work on these files: TASK-330, TASK-331 and TASK-332 (Ready) compare each skeleton with its own screen, so they wouldn't notice this.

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

**SA-56 · Judgment call, decided: count what the page counts · The navigation says *Inbox 0* while three things wait there.** On the development data the page is headed
*Unresolved 3*: the plan for Q1, the parked review and the started series. The number in the navigation counts only
notes you jotted, so it reads as nothing to do. The roadmap says the *dashboards'* chip counts notes only; nothing found
says so for the navigation.
- Decided: count what the page's heading counts. It is read on every page, so its cost needs a look first. If that is too
  much, show no number at 0.
- Files: `src/components/nav/InboxCount.tsx`, `src/db/queries.ts` (`inboxCount`).
- Open work on these files: TASK-385 (Ready) deletes `queries.ts` once its code has moved. Roadmap 6.43 (no task yet) is
  about the same number arriving late.

**SA-57 · Drift · One *Review* button is shorter than its neighbours.** On a phone *Plan* and the started series' *Review* are 44px tall,
and the parked review's *Review* between them is 34px. The rule that makes them 44px names four rows and leaves this
one out.
- Files: `src/app/globals.css` (line 2266).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-58 · Judgment call, decided: name Watch · The note about resolving leaves out Watch.** The line under the list explains comics and books notes, but a note can
also be for Watch. The mockup (`capture`) leaves it out too.
- Decided: add *Resolving a watch note opens Add*, in the same words as books.
- Files: `src/app/inbox/page.tsx` (line 156).
- Open work on these files: TASK-231 and TASK-263 (Ready). Roadmap 3.2 changes the comics half of the line.

**SA-94 · Bug · Choosing a kind squeezes a long note.** Press *Resolve* on an *unsure* note at 360px and *Books · Comics · Watch*
open beside it in one line, leaving the note about 85px. A 200-letter note ran to 27 lines, one or two words each. A
short note is fine.
- The change: put the three choices on a line of their own under the note on a phone.
- Files: `src/app/globals.css` (`.resolve`, line 2267), `src/components/Capture.tsx` (`ResolvePick`).
- Open work on these files: TASK-371 (Ready) lists `Capture.tsx`; TASK-330 may change `src/app/globals.css`.

**SA-95 · Judgment call, decided: add *Remove* · A note can only leave by adding something.** The one button on a note is *Resolve*, which opens an Add
screen, and the note goes when you add. A note you no longer want, a typo or one saved twice, stays for good and
keeps the count up. The mockup (`capture`) draws only *Resolve* too, and nothing found in the docs decides it.
- Decided: a grey *Remove* on the note, with Undo. It needs no new column: a note can already be marked
  resolved with nothing linked to it.
- Files: `src/app/inbox/page.tsx`, `src/components/Capture.tsx`, `src/app/api/inbox/route.ts`, `src/db/writes.ts`.
- Open work on these files: TASK-231 and TASK-263 (Ready) change `inbox/page.tsx`, TASK-371 (Ready) `Capture.tsx`.

**SA-99 · Bug · An old error stays beside a new one.** When a note fails to save, clear the box and press *Save*: the page says
*Write something first* and still says *Couldn't save it. Your note is still here.* over an empty box.
- The change: clear the failed line when the text changes, as the other line is.
- Files: `src/components/Capture.tsx` (`save`, and the field's `onChange`).
- Open work on these files: TASK-371 (Ready) lists it.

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

**SA-100 · Bug · *87 comic*.** Under *Skipped* a run says *87 comic*. The page prints the sync's own code after the number; the
other two, *removed in the Ledger* and *repeats a title and author*, happen to read well.
- The change: *87 comics*, and *1 comic*.
- Files: `src/app/settings/calibre/page.tsx` (line 114).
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

**SA-59 · Judgment call, decided: put the number in the name · A setting's number is a button named without its number.** *45* is named *Edit minutes a day*. Someone using voice
control can't say what they see, and a screen reader landing on the button doesn't hear the value; it is read out
separately, just after. All five numbers are the same (axe `label-content-name-mismatch`). A comment in the code
says the name is meant.
- Decided: put the value in the name, *45, edit minutes a day*. Same fault as SA-09.
- Files: `src/components/Stepper.tsx` (the `val` button). *Fill the plan* uses it too.
- Open work on these files: none found. Roadmap 6.24b changes how the stepper looks when held.

**SA-98 · Bug · The notice covers the button you just pressed.** On a phone, press *+* on *Suggest authors read in the past* where it
sits when the page opens: the *Undo* notice comes up on top of it for 8 seconds, so a second press does nothing until you scroll.
Seen at 360 and 390px. *Reading pace* shows no notice, so it isn't affected.
- The change: scroll the row clear of the notice, or leave room for it at the foot of this page.
- Files: `src/app/globals.css` (`.toast-region`, line 1125), `src/components/SuggestAuthorYearsSetting.tsx`.
- Open work on these files: TASK-330 may change `src/app/globals.css`.

### Progress (`/progress`)

**SA-101 · Judgment call, decided: follow Progress · Progress and the series page name different next books.** *The Dresden Files* says *Next: Brief Cases* on
Progress. The page it opens marks *Mike* (#9.3) *Next up*, and *Series you've started* says *Mike* too. D-228 decided the
first: once you're past a novella, the open main books come before it. It leaves the dashboard's *Or keep going* as it was, and
says nothing about the series page or *Started*. The counts differ by the same decision (SA-33, above).
- Decided: the series page follows Progress for the next book, and Progress says *main books* beside a count that leaves
  the novellas out. Whether *Started* follows too was not asked: its order is also the one a finish uses to pick the next
  book, so its task should ask.
- Files: `src/db/queries.ts` (`seriesPage`, `series_next` in `progressRows`), `etl/views.sql` (`started_series()`),
  `src/components/ProgressRows.tsx`.
- Open work on these files: TASK-385 (Ready) moves `queries.ts`'s code; TASK-387 and TASK-388 (Ready) change Progress's pieces.

### Already tracked, so not listed

- Settings' missing rows: *Measured from sessions* (roadmap 2.1b), *Edit* on the volume map (3.9), *Theme* and *Density*
  (6.11) and *Last backup* (6.20). *Estimate missing counts* was left out by the owner at TASK-045's plan.
- The sign-in page, which roadmap 6.13 replaces. Its title sits tight against the box.
- Search, drawn but not built (6.1), and the pill's other states (offline queue, 6.4).
- *Inbox*'s number shifting *Progress* as it arrives (6.43), and loading skeletons (6.39, TASK-330). One for TASK-330: at 360px
  Parked's skeleton is 20px wider than the screen, because its verbs' box adds a margin to a full width (`.sk-verbs`, line 2660).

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

From the second pass, on your real data unless it says *made-up*:

- **Settings:** all five numbers, *Review parked items*, *Show covers* and *Start on* save, survive a reload and go back. Every Undo works and gives
  focus back. Without a connection each says it's back to what it was, and *Retry* saves once you're online.
- **Parked:** *Keep parked*, *Unlisted*, *Plan…* and *Done reviewing* all save and undo exactly. A failed save keeps the row and says so.
- **Inbox:** the three rows open the right places. On made-up notes: saving, *Resolve* to books, comics and Watch with the note as the search, and
  deciding both books in *Close Q3*, whose sheet matches the mockup.
- **Calibre:** on made-up books, *Keep separate*, *Keep mine* and its Undo work, the count follows, and focus moves on.
- **Progress:** every sort is in order both ways, 14 rows agree with the pages they open (SA-101 aside), and an empty tab says so with
  one action.
- **Navigation:** the icon rail's names on hover and focus, its menu by keyboard, the sidebar, and the tablet rail in a short window.
  *offline* shows in the rail and the phone's strip.
- **Layout:** no sideways scrolling, no axe failure and no console error at the four widths, light and dark. 768px and dark were looked at this
  time.

Four more looked odd and are left out: *Reading pace* saves with no notice, where *Plan*'s two numbers have one (stepping back undoes
it); with nothing parked there is no *Done reviewing* (as drawn); an empty Parked's card touches the line above it (as drawn);
and the icon rail hides Settings in a window 420px tall, though it all fits at 500px.

### How it was checked

- **ui-verifier ran and signed in**, from the worktree, on the **development** data. It stopped every save before it left
  the browser, so it saw failed saves only. Opening Inbox or the books dashboard can move books left over from a past quarter;
  no such notice appeared.
- States with no data there were looked at in CI's pictures (made-up items) from the run for `fa3f0dd2`. The app's code
  differs from the audited commit in one file, `RouteSheet.tsx`, which none of these screens draw.
- Each finding was then confirmed in the code.

The second pass, at `53c58552`:

- **ui-verifier ran and signed in** on the **development** data, at 360, 390, 768, 1100 and 1280px. This time it saved for real: 13 changes to
  settings and one parked book, each put back. An export from before the parked changes and one from the end were
  identical; the settings were read back on screen.
- **Things with no data there** were tried in throwaway browser tests on the worktree's own test database, on a
  production build: notes, the *Close Q3* sheet, Calibre's decisions, the last parked item, and *Try again* after a table was taken away and put back. They were not committed.
- CI's pictures (run 52162112100, the same app code) were looked at for the empty, error and loading states, and the rails.
- SA-96 and SA-97 were tried again on a production build, since the development server loads code differently.
- Each finding was then confirmed in the code.

### Not checked

- **No data:** *Merge* and *Use Calibre's* pressed, and *Gone from Calibre*: nothing is waiting on your data, and the tests only drew the
  first two;
- **No data:** a parked film or show, and *Pick it back up*: neither is on your data;
- **No data:** *Waiting for the next one* as a group on Progress;
- **Not reached:** the numbers on a comics run's page against its Progress row. Nothing stands in the way of it;
- **A choice:** the sign-in page beyond its layout and its wrong-passcode message (roadmap 6.13 replaces it);
- **Needs you:** a real phone, and what a screen reader says.
