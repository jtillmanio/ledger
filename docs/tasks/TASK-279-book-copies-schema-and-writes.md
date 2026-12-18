---
id: TASK-279
title: 5.53 Name your copies, and say which one you listened to (2 of 4) — the table, the copy writes and every reader
status: Draft
depends_on: [TASK-278]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-279 — 5.53 Name your copies, and say which one you listened to (2 of 4) — the table, the copy writes and every reader

## Goal

A book can hold several named copies of one format, and everything that asks what you own still gets the same answer.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.53 Name your copies, and say which one you listened to (M17; owner intake 2026-12-18). Feature F-73, F-58. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 4** (`workflow.splitPolicy: split`). TASK-278 drew it, TASK-280 and TASK-281 build the screens.
- **Today:** `owned_copies(book_id, format)`, primary key both (`src/db/schema.ts`), written by `setOwned`, by `writeDestination`'s owned branch and undone by `undoOwned` (`src/db/writes.ts`).
- **Every reader moves with it:** `listBooks`' *Owned* filter and `owned` line, `bookDetail`, `bookMatches` (`match_owned`, `near_owned`) in `src/db/queries.ts`; the sync's `#owned` in `src/db/calibre-sync.ts`; `undoRelease` and `undoOwned`'s checks that a created book has nothing else. Each reads `own` copies, one answer per format. TASK-286's add and TASK-295's *Own it* filter move too if they landed first.
- **Stop and ask at plan time** (schema). Proposed: `book_copies(id serial, book_id, format, name text NULL, state)`, unique on book, format and `lower(coalesce(name, ''))`; `read_events.copy_id` nullable, `ON DELETE SET NULL`. Ask: a new table with the rows copied over, or `owned_copies` altered in place; and whether `read_events.copy_id` is added here (proposed, one migration) for TASK-281.
- **A name** is stored as a shelf's is (NFKC, trimmed, spaces collapsed, `shelfName`). Removing a copy deletes its row, as a format's does today (no catalog row, D-152); the reads that named it keep everything but the copy, and the Undo puts back the copy, its id and those links.
- It replaces a table, so it ships `drizzle/down/<tag>.sql` and an up → down → up test asserting rows. Down can hold one copy per format: the plan says what it does with the rest. Production is only as new as the last Release: drop dependent views by `pg_depend` and test the migration against the oldest live `etl/views.sql`.
- `.claude/rules/schema.md` § What you own is rewritten in this PR, and `docs/03-data-model.md` § 4.1's 5.53 row says *Built*; `docs/DIAGRAMS.md` § 1 is redrawn.
- *Wanted* copies have no writer until TASK-282: only the `state` column and its readers' `own` filter land here.
- Decisions: D-249, D-85, D-91, D-132, D-152, D-133. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 5 and 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the migration, the two named copies, the refused duplicate, the filter, the sync's `#owned`, and the read keeping or losing its copy on a delete and its Undo. TASK-281 proves the finish, TASK-280 and TASK-281 the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book with an unnamed `audio` copy from before the migration
keeps it, and up → down → up leaves every book with the formats it had.
*The Sorcerer's Stone* given audiobook copies *Jim Dale* and *Full cast*
has two copies; a second *full cast* is refused. The Library's *Audiobook*
filter lists the book once and the sync's `#owned` names `audio` once. A
finish from Listening with *Full cast* chosen stores that copy on the
read; its Undo removes the read. Deleting the copy keeps the read with no
copy, and the delete's Undo puts both back. In the browser (0.11) at 390
and 1280px: the sheet adds, renames and removes a copy, each with Undo;
finishing a listen of that book asks which copy, and finishing one with a
single copy doesn't; axe passes.
- [ ] AC-2: Given books with paper, audiobook, both and no copies before the migration, up → down → up leaves each with the formats it had, and the Library's four *Owned* filters list the same books before and after.
- [ ] AC-3: Given *Jim Dale* and *Full cast* on one book, renaming *Full cast* to *jim dale* is refused (409, naming the copy that has it) and changes nothing; an unnamed copy beside a named one of the same format is allowed.
- [ ] AC-4: Given a `want` copy inserted by the test, no *Owned* filter, `owned` line, paste review or `#owned` value counts it.
- [ ] AC-5: Existing callers of `POST /api/books/owned` and its undo behave as before for a book with at most one copy per format (`test/owned-copies.test.ts` passes, changed only where it names the table).
- [ ] AC-6: No new column or table has a `user_id`; `test/export-tables.test.ts` passes with the new table.

## Out of scope

- Any screen (TASK-280).
- Asking which copy at a finish (TASK-281).
- Writing a wanted copy (TASK-282).
- An ISBN, a price or a purchase date on a copy (D-249).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`, `drizzle/down/00NN_*.sql`: the table
- `src/db/writes.ts`: add, rename and remove a copy, with undos; `setOwned`, `writeDestination`, `undoOwned`
- `src/db/queries.ts`, `src/db/calibre-sync.ts`: the readers
- `src/db/export-tables.ts`: the table
- `src/app/api/books/owned/route.ts`: naming, renaming and removing a copy
- `.claude/rules/schema.md`, `docs/03-data-model.md`, `docs/DIAGRAMS.md`

## Verification

- Automated: `test/book-copies.test.ts` (new), a migration test beside `test/reading-log-migration.test.ts`, `test/owned-copies.test.ts`, `test/calibre-sync.test.ts`, `test/export-tables.test.ts`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly.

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
