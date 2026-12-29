---
id: TASK-309
title: 5.20 To read someday: the series and the books, on one list (1 of 4) — mockup frames
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
lane: books
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-309 — 5.20 To read someday: the series and the books, on one list (1 of 4) — mockup frames

## Goal

The list of series and books you mean to read someday is drawn before it is built, so its place and shape are settled first.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.20 (M17; owner intakes 2026-12-01 and 2026-12-04). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 4** (`workflow.splitPolicy: split`): TASK-309 the frames, TASK-310 the storage and writes, TASK-311 the screen, TASK-312 bringing the old list in (its merge ticks 5.20).
- **Stop and ask at plan time**, since the frames answer both:
  1. A page of its own (proposed `/books/to-read`, from the books nav and the Library's *To read → Someday*), or the Library's Someday redrawn.
  2. Whether the list has an order of its own; the old tab's was by hand.
- **What it lists:** Someday books of one series as one line under the series' name (*Bloodsworn Saga · 3 books*) that opens to them in series order; a single book on its own; a series with no book yet, reading *No books added yet*. A line's book can be planned (2.3's picker) or started (5.30).
- **Also drawn:** adding a series by name and author, starting one, and the review that offers the old list's lines to accept or skip (TASK-312). TASK-218's review on `/books/started` is the nearest pattern (`design/mockups.html` § `started`).
- `design/mockups.html` is large: print one screen with `scripts/screen.ps1 <data-id>`. The figures in it are sample data (D-7).
- Decisions: D-210 (4), D-37, D-108, D-7. Rules: `.claude/rules/ui.md`. Hard rule 6: tokens only, nothing red.
- *From TASK-329 (6.40, PR #685):* the introduction of `design/mockups-index.md`, which this task edits anyway, is out of date: it says ~540KB for 40 screens (3 MB and 73 on 2026-12-29), and that the scripts look for `data-id="<id>"`. They print from the screen's own `<section class="screen…">` tag, which has to start its line.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of its clauses; it draws what TASK-310 to TASK-312 build):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding *First Law* by Joe Abercrombie
puts one entry on the list and no `books` row; starting it puts *The
Blade Itself* at Someday, removes the series' own entry, and lists the
book under *First Law*; the import
offers each `reason = series` row of a fixture `wishlist_review.csv`,
and only the accepted ones are listed. A Someday book with no series is
listed on its own, two Someday books of one series are one line naming
the series, and a book planned for 2027-Q1 or On deck is not listed. In
the browser (0.11) at 390 and 1280px, the series line opens to its books
in series order, a book's *Plan…* opens 2.3's picker, and axe passes.
- [ ] AC-2: `design/mockups.html` holds the list at phone, 834px and desktop widths, with a closed series line, an open one, a single book and a series with no books yet.
- [ ] AC-3: It holds the empty list, the add-a-series form with its error, and the old list's review with a line accepted and one skipped.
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

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
