# Screen audit

Every built screen against `design/mockups.html`, the feel pass and the UX floor
(`docs/04-design.md` § 10), at 360, 390, 768 and 1280px, light and dark. Which document
wins follows `CLAUDE.md` § *Which document wins*. Nothing is fixed here.

**Commit audited:** `266c378db305f250e0bea662a33c78db5a74f76b` (2026-12-26).

One area a session. Findings keep their IDs; an area audited later at a newer commit says so
in the table.

| Area | Screens | Status | Commit |
|---|---|---|---|
| 1. Comics | dashboard, run list, run detail, Add issues, issue, status | **done in part**, 2026-12-26 (see *Not checked*) | `266c378d` |
| 2. Books, daily use | dashboard, status, Library, Plan, book detail | **done in part**, 2026-12-26 (see *Not checked* there) | `266c378d` |
| 3. Books, the catalog | series, universes, authors, shelves, started, top, collection, coming out, add | **next** | |
| 4. Watch | dashboard, list, status, title and season sheets, franchises, shelves, people, add | to do | |
| 5. Shared | Inbox, Parked, Progress, Settings, Calibre, sign-in, the navigation | to do | |

**Kinds.** *Bug*: broken, or fails the UX floor. *Drift*: works, but differs from the design
that wins. *Judgment call*: the documents are silent or disagree, or the difference may be meant.

## Batches

Each could become one task.

| Batch | Findings | What changes | Size (a guess) |
|---|---|---|---|
| A. Error and not-found pages | SA-01, SA-02 | Every route has both, in the app's own style | M |
| B. Small comics fixes | SA-03 to SA-08, SA-10 | Seven small faults, mostly one line of CSS or copy each | S |
| C. Button names match their text | SA-09 | Visible words are in the accessible name, and a test holds it | S |
| D. Stop a comics run | SA-12 | A way to stop a run, and *Stopped* on *Done*. Needs a roadmap entry first | M or more |
| E. Books controls that mislead | SA-13, SA-14, SA-16 | *Move* that can't move, the wrong menu beside a book, room in quarters that are over | S |
| F. Small books fixes | SA-15, SA-17 to SA-19, SA-21 to SA-23 | Mostly one line of CSS or copy each | S |
| G. Books status rows | SA-20, SA-24 | One look for *Up next* rows, and room for the title on *In flight* | S |

**Decided by the owner, 2026-12-26:** SA-10 says *Start*; SA-11 stays as it is for now; SA-12, comics
get a *Stopped* group; SA-20, both kinds of row look the same; SA-23, *Place them* shrinks to match; SA-24,
as Claude suggested, the word count moves under the title on a phone.

A reaches past comics, so finish areas 3 to 5 before sizing it. B, F, G and TASK-330 can all touch
`src/app/globals.css`, in different rules.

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
