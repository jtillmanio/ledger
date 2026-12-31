---
id: TASK-309
title: 5.20 To read someday: the series and the books, on one list (1 of 3) — mockup frames
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
lane: books
merge: owner
plan_status: approved
planned_at_commit: 9cc44190
---

# TASK-309 — 5.20 To read someday: the series and the books, on one list (1 of 3) — mockup frames

## Goal

The list of series and books you mean to read someday is drawn before it is built, so its place and shape are settled first.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.20 (M17; owner intakes 2026-12-01 and 2026-12-04). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`): TASK-309 the frames, TASK-310 the storage and writes, TASK-311 the screen (its merge ticks 5.20). There was a fourth, TASK-312, to bring the old list in: the owner adds those series by hand instead (D-296).
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:*
  1. A page of its own, `/books/to-read`, from the books nav and the Library's *To read → Someday*.
  2. The list has an order of its own, set by hand, as the old tab's was.
- **What it lists:** Someday books of one series as one line under the series' name (*Bloodsworn Saga · 3 books*) that opens to them in series order; a single book on its own; a series with no book yet, reading *No books added yet*. A line's book can be planned (2.3's picker) or started (5.30).
- **Also drawn:** adding a series by name and author, and starting one. `/books/started` is the nearest page (`design/mockups.html` § `started`), and Plan's rows the nearest order by hand (§ `plan`).
- `design/mockups.html` is large: print one screen with `scripts/screen.ps1 <data-id>`. The figures in it are sample data (D-7).
- Decisions: D-210 (4), D-37, D-108, D-7. Rules: `.claude/rules/ui.md`. Hard rule 6: tokens only, nothing red.
- *From TASK-329 (6.40, PR #685):* the introduction of `design/mockups-index.md`, which this task edits anyway, is out of date: it says ~540KB for 40 screens (3 MB and 73 on 2026-12-29), and that the scripts look for `data-id="<id>"`. They print from the screen's own `<section class="screen…">` tag, which has to start its line.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of its clauses; it draws what TASK-310 and TASK-311 build):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding *First Law* by Joe Abercrombie
puts one entry on the list and no `books` row; starting it puts *The
Blade Itself* at Someday, removes the series' own entry, and lists the
book under *First Law*. A Someday book with no series is
listed on its own, two Someday books of one series are one line naming
the series, and a book planned for 2027-Q1 or On deck is not listed. In
the browser (0.11) at 390 and 1280px, the series line opens to its books
in series order, a book's *Plan…* opens 2.3's picker, and axe passes.
- [ ] AC-2: `design/mockups.html` holds the list at phone, 834px and desktop widths, with a closed series line, an open one, a single book and a series with no books yet.
- [ ] AC-3: It holds the empty list, the add-a-series form with its error, and the order by hand: a handle on each line and a way to move a line without dragging.
- [ ] AC-4: `design/mockups-index.md` lists the screen under a new `data-id`, and `scripts/screen.ps1 <data-id>` prints it whole.
- [ ] AC-5: Every colour in the new frames is a custom property from `src/app/globals.css`, and none is `--danger`.

## Out of scope

- Any app code.
- `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` (protected).

## Files likely touched

- `design/mockups.html`, `design/mockups-index.md`
- `test/mockup-to-read.test.ts` (new), as `test/mockup-copies.test.ts` does for its frames

## Verification

- Automated: `test/mockup-to-read.test.ts` (the frames, their states, the index row), `npm run test:tokens`.
- Manual: open `design/mockups.html` at the new screen → expected: the owner agrees the place, the shape and the wording.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Planned on 2026-12-31 against `main` at `9cc44190`. The owner approves it by merging the PR that adds it, before any code._

**What it draws:** one new screen, `data-id="toread"`, *To read someday* at `/books/to-read`. Every line, whether a series or a single book, is in one order set by hand.

- **A line:** Plan's grip, the cover, the name, and a `⋯` menu. A series reads *Bloodsworn Saga · 3 books* and is a button that opens its books below it in series order, saying open or closed. A single book has its place line. A series with none reads *No books added yet* with *Start*.
- **Order:** the grip drags and takes the arrow keys, as Plan's does; the menu has *Move to top*. Only lines move: books inside a series keep series order. A new line joins at the end.
- **The menu:** *Move to top*, then for a book *Plan…* and *Start*, or for a series with no book *Remove*, grey, with its Undo.
- **Add a series:** one button in the header opens a sheet with *Series* and *Author*. The error drawn is a repeat, under the field: *First Law by Joe Abercrombie is already on your list.*
- **Start** on a series with no book opens Add books with the series filled in.
- **Empty:** the feel pass's slate with one action, *Add a series*.

**Frames**

1. Phone: the list, with a closed series, a single book and a series with no books.
2. Phone: that series open, and one line's menu open.
3. Phone: the add sheet with its error.
4. Phone: Add books, opened by *Start*.
5. Phone: the empty list.
6. 834px: the list with one series open and one closed.
7. Desktop: the same, with *To read* current in the sidebar.
8. Desktop: the add dialog with its error.

**Steps**

1. Write `test/mockup-to-read.test.ts` first and see it fail.
2. `design/mockups.html`: a commented CSS block that adds only what no class gives (reuse `.row`, `.drag`, `.menubtn`, `.slate`, `.ghead`), the section after `started` with its opening tag at the start of a line, its button in the mockup's own menu if the neighbouring screens have one, and notes: the way in from the nav and from the Library, loading and error states, focus after a move or a removal, and what each toast says.
3. `design/mockups-index.md`: the row, naming this task, D-296 and TASK-310 and TASK-311; the corrected introduction; then `npm run mockups:index`.
4. Look at every frame in a browser, light and dark, and put the screenshots in the PR.

**Files:** the three in *Files likely touched*, no others.

**Tests**, in `test/mockup-to-read.test.ts`, as `mockup-copies` does it

- AC-1: nothing to prove here; TASK-310 and TASK-311 do.
- AC-2: "each width has a closed series, an open one, a single book and one with no books", and the open one's books are in series order.
- AC-3: "the empty list, the add form's error, and a grip and *Move to top* for each line"; no frame offers an old list.
- AC-4: "the index names it and prints it whole": the row, and the notes inside the section. `mockups-index.test.ts` holds the line range. Run `scripts/screen.ps1 toread` once by hand.
- AC-5: "tokens `globals.css` defines only, none `--danger`", and 44px for each phone control.

**Risks**

- A long list is hard to order by dragging, so *Move to top* is on every line.
- Other mockup tests read the whole file: run every `test/mockup*.test.ts`.

**Size:** 3 files. **Follow-ups:** what the order needs stored is already in TASK-310's Context.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
