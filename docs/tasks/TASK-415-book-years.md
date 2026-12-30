---
id: TASK-415
title: 6.103 A book's year is a year
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
lane: calibre
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-415 — 6.103 A book's year is a year

## Goal

Every book shows a publication year that could be true, and sorts by it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.103 (M21; screen audit, batch U). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-69 in `docs/review/screen-audit.md` § *Book detail (`/book/[id]`)*, checked on `main` at `ef0dad9f`. The 11 in `etl/data/book_details.csv`: *The Power of Habit* 24, *Rage and Ruin* 26, *The Screaming Staircase* 8, *The Nature of Middle-Earth* 2, *Hammered* 1, *Blue Mars* 199, *The Caged Queen* 29, *Voyage of the Basilisk* 18, *Gate of the Feral Gods* 4, *The Strangled Queen* 22, *The Sea of Trolls* 1.
- **A twelfth, found while writing this:** *The Iliad* is 801, beside *The Odyssey* at -700. Probably meant to be before year 1. Look it up with the others.
- Real and kept: *The Arabian Nights* 800, *The Aeneid* -19, *The Art of War* -500, *Le Morte d'Arthur* 1485, and years a little ahead (2028, 2030). *Blue Mars* at 199 shows that *below 100* alone doesn't catch them all, so the rule may need more than a floor.
- **The correct years come from a source the PR names, one line each,** and the owner sees the list before it is committed.
- Two ways in: `etl/enrich_books.py`, whose rows `etl/extract.py` folds in, and `src/db/backfill.ts` in the app, which fills an empty year. Adding a found book (`BookSearch`, `book-add-writes.ts`) takes the same field. One rule, stated once for each language.
- **For the plan gate: how the live books are corrected.** `load` and `rebuild` refuse against production (D-18) and the backfill only fills an empty year, so changing the file changes development alone. A small data migration that corrects these books by id, only where the year is still the wrong one, is proposed. It writes `books`, never a progress table.
- Years are printed in `BookDetail.tsx` (three places), `BookSearch.tsx`, the Library's row and an author's page: one formatter in `src/lib/format.ts`. 0 isn't a year.
- TASK-322 and TASK-331 change `BookDetail.tsx`. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
no book in the file has a year below 100 AD unless it is on a short list of old
works; an import given a new book with the year 4 leaves the year empty and
reports the book by name; a book stored as -700 says *Published 700 BC*, and
*Le Morte d'Arthur* keeps 1485.
- [ ] AC-2: The formatter gives *1485* for 1485, *700 BC* for -700, and nothing for null and 0; every place that prints a year uses it.
- [ ] AC-3: Given a dry run of the enrichment with a new book at year 4, the report names the book and the year; a book on the old-works list isn't reported.
- [ ] AC-4: *Published* order puts *The Odyssey* before *Le Morte d'Arthur* and a book with no year last.
- [ ] AC-5: The live correction runs twice with the same result, and leaves alone a year someone has changed since.
- [ ] AC-6: Where a year is shown, the UX floor (`docs/04-design.md` § 10) holds; screenshots at each `ui.viewports` width.

## Out of scope

- Checking every year against a second source.
- Editing a year by hand in the app.

## Files likely touched

- `etl/enrich_books.py`, `etl/data/book_details.csv`, `src/db/backfill.ts`
- `src/lib/format.ts`, `src/components/BookDetail.tsx`, `src/components/BookSearch.tsx`, `src/app/books/list/page.tsx`
- `drizzle/` (a data migration, if agreed)

## Verification

- Automated: `test/format.test.ts`, `test/hardcover-backfill.test.ts`, `test/library-sort.test.ts`, `npm run test:etl`.
- Manual: open *Gate of the Feral Gods* → expected: a year in this century.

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
