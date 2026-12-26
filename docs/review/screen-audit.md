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
| 2. Books, daily use | dashboard, status, Library, Plan, book detail | **next** | |
| 3. Books, the catalog | series, universes, authors, shelves, started, top, collection, coming out, add | to do | |
| 4. Watch | dashboard, list, status, title and season sheets, franchises, shelves, people, add | to do | |
| 5. Shared | Inbox, Parked, Progress, Settings, Calibre, sign-in, the navigation | to do | |

**Kinds.** *Bug*: broken, or fails the UX floor. *Drift*: works, but differs from the design
that wins. *Judgment call*: the documents are silent or disagree, or the difference may be meant.

## Batches

Each could become one task.

| Batch | Findings | What changes | Size (a guess) |
|---|---|---|---|
| A. Error and not-found pages | SA-01, SA-02 | Every route has both, in the app's own style | M |
| B. Small comics fixes | SA-03 to SA-08 | Six small faults, mostly one line of CSS or copy each | S |
| C. Button names match their text | SA-09 | Visible words are in the accessible name, and a test holds it | S |
| D. Owner decisions | SA-10 to SA-12 | Nothing until decided; each may then join B | — |

A reaches past comics, so finish areas 2 to 5 before sizing it. B and TASK-330 can both touch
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

**SA-10 · Judgment call · A run you haven't started says *Resume #1*.** It says so on a blocked run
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

**SA-11 · Judgment call · A long title is squeezed on *In flight*.** At 390px the *Read …* button takes
almost half the row, so a 52-character title ran to five lines. That title was made up for this check;
look at your longest real ones before deciding.
- Files: `src/app/comics/status/page.tsx`, `src/app/globals.css` (`.btn.resume`).
- Open work on these files: TASK-330 may change `src/app/globals.css`.

**SA-12 · Judgment call · *Done* has no *Stopped* group for comics.** The mockup (`queue`, third frame)
draws three runs *dropped at issue 9 of 28*. The screen lists only finished runs, and a search of the
roadmap, decisions and data model found nothing about dropping a run. Either comics get a way to stop a
run, which is new work, or the frame goes.
- Files: `design/mockups.html` if the frame goes; otherwise a roadmap entry first.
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

- **ui-verifier did not run.** The deny rule on `.env` refused its sign-in from the worktree. The open
  item in `docs/OWNER-CHECKLIST.md` § *Actions from follow-ups* is the decision about that.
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
