---
id: TASK-312
title: 5.20 To read someday: the series and the books, on one list (4 of 4) — the old To-Read tab, reviewed once
status: Ready
depends_on: [TASK-310, TASK-311]
size: M
model: opus
autonomy: attended
ui: true
lane: books
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-312 — 5.20 To read someday: the series and the books, on one list (4 of 4) — the old To-Read tab, reviewed once

## Goal

The series on your old To-Read tab are offered once, and the ones you accept join the list.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.20 (M17; owner intakes 2026-12-01 and 2026-12-04). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 4 of 4.** Its merge ticks 5.20.
- **The source** is `etl/data/wishlist_review.csv` (tracked in git): the rows with `reason = series`, each with `raw_entry`, `title` and `author`. All of them read `decision = drop`, which was for the cutover's load and is no answer here.
- *First Law - Joe Abercrombie*, the entry's own example, is in the file with `reason = new`, not `series`. **Ask at plan time** whether the `new` rows (and any others) are offered too; the Check names `reason = series` alone.
- **Stop and ask at plan time: how the rows reach the app.** The deployed app has no `etl/` folder. Proposed: a script the owner runs that posts them to a route behind the passcode, as the Calibre sync does, so nothing writes to the live database directly (D-18). Where skipped lines are remembered is part of the same question (a new column or table is the owner's call).
- **Each line resolves** to a series by name and author, by TASK-308's rule. One already in the Ledger with a book is offered as a follow (TASK-310), and says so.
- `src/components/StartedSeries.tsx` (5.37) is the pattern: a review done once, line by line, each decision with its Undo.
- Decisions: D-111 (the wishlist's rows), D-210, D-218 (5.37's review). Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Hard rules 5 and 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the import):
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
- [ ] AC-2: Given a line skipped, it is not offered again after a reload or a second import of the same file.
- [ ] AC-3: Given a line whose series has a book in the Ledger, accepting it follows the series and adds no entry.
- [ ] AC-4: Given the same series on two lines, accepting one leaves one entry on the list.
- [ ] AC-5: Given nothing is accepted, no row is written to `books`, `book_series` or the list.
- [ ] AC-6: The review meets the UX floor (`docs/04-design.md` § 10): its done and error states drawn, each line's two buttons named for the series, 44px on the phone, focus moving to the next line, nothing resolving to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The *no author* and *similar* rows, unless the owner asks for them at the plan.
- Changing `etl/extract.py` or the file.

## Files likely touched

- `scripts/` (new) and a route in `src/app/api/` (new), as the plan settles
- a writes module in `src/db/`, chosen at plan time, and a reads module in `src/db/`, chosen at plan time
- `src/components/` (new): the review
- `docs/COMMANDS.md`, if a command is added
- `test/to-read-import.test.ts` (new), with a fixture CSV

## Verification

- Automated: `test/to-read-import.test.ts` (offered, accepted, skipped, twice), a component test for the review.
- Manual: with `npm run dev`, offer the file, accept one line and skip one → expected: one new line on the list, and neither offered again.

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
