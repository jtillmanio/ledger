---
id: TASK-310
title: 5.20 To read someday: the series and the books, on one list (2 of 3) — storage, writes and the list
status: Ready
depends_on: [TASK-309, TASK-308]
size: M
model: opus
autonomy: attended
ui: false
lane: books
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-310 — 5.20 To read someday: the series and the books, on one list (2 of 3) — storage, writes and the list

## Goal

A series you mean to start can be kept before any book of it is in the Ledger, and one read answers the whole someday list.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.20 (M17; owner intakes 2026-12-01 and 2026-12-04). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3.** TASK-309 drew it; TASK-311 is the screen. The old list isn't imported (D-296).
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* the storage is Claude's choice, whatever fits best. The plan names it, and approving the plan approves the schema change.
- **The list has one order, set by hand,** across series and single books, so a place has to be stored for each line. Being on the list stays derived for a single book and for a series with Someday books; only the place is stored. The plan says what happens to a place when its line leaves and comes back (AC-4), and a line with no place comes last. It also adds the write that moves a line, with its Undo.
- **The choices for storage.** Either a `book_series` row with no books plus a follow state, or a new table with no `user_id` (D-91), added to `src/db/export-tables.ts` in the same PR (hard rule 7). Weigh the first against extract's rule that drops a series left with no book, and against the Series, Progress and follow reads, which would all meet a series with no books.
- The first has nowhere to keep a single book's place, so the leaning is a new table that holds both the series with no books and every line's place.
- **Single books are Someday's:** `to_read_level`'s `someday`, derived; nothing but the place is stored (D-37, D-210 (4), D-296).
- **Leaving the list:** a series' own entry goes when its first book arrives, by any route (an add, a paste, the Calibre sync). Derived is safest: the list leaves out an entry whose series has a live book.
- **A series already in the Ledger** with a book is followed instead (1.15). Ask which state (proposed *Tracking*: you haven't started it).
- **Matching a series by name and author** is TASK-308's rule. Use it, don't write a second one.
- *Starting it* goes through the existing add writes (`addBook`), so its Undo is theirs.
- Decisions: D-37, D-42, D-91, D-108, D-210. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 4 and 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves its `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding *First Law* by Joe Abercrombie
puts one entry on the list and no `books` row; starting it puts *The
Blade Itself* at Someday, removes the series' own entry, and lists the
book under *First Law*. A Someday book with no series is
listed on its own, two Someday books of one series are one line naming
the series, and a book planned for 2027-Q1 or On deck is not listed. In
the browser (0.11) at 390 and 1280px, the series line opens to its books
in series order, a book's *Plan…* opens 2.3's picker, and axe passes.
- [ ] AC-2: Given *First Law* by Joe Abercrombie already on the list, adding it again in another case is refused with a reason and leaves one entry.
- [ ] AC-3: Given a series with a live book in the Ledger, adding it puts no entry on the list and follows the series; the answer says which happened.
- [ ] AC-4: Given an entry, *Remove* takes it off and its Undo puts it back at its place.
- [ ] AC-5: Given a book of a listed series arriving from the Calibre sync, the series' own entry is no longer listed.
- [ ] AC-6: Given a series' only Someday book soft-deleted, neither the book nor its line is listed.

## Out of scope

- The screen (TASK-311), and importing the old list (D-296).
- Looking the series up on Hardcover to add all its books: 5.55's *Whole series* does that.

## Files likely touched

- `src/db/schema.ts` and a migration in `drizzle/`, if the owner picks a table
- `src/db/export-tables.ts`, with a table
- a writes module in `src/db/`, chosen at plan time: add, remove and their undos
- a reads module in `src/db/`, chosen at plan time: the list
- `src/app/api/` (new route)
- `test/to-read-someday.test.ts` (new), `test/export-tables.test.ts`

## Verification

- Automated: `test/to-read-someday.test.ts`, `test/export-tables.test.ts`; `npm run test:db:reset` applies the migration.
- Manual: none beyond the tests: no screen yet.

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
