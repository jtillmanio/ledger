---
id: TASK-260
title: 5.49 Rename a shelf, and delete one
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-260 — 5.49 Rename a shelf, and delete one

## Goal

A shelf can be renamed in place on its page, and deleted with an Undo that brings it back exactly as it was.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.49 Rename a shelf, and delete one (M17; owner intake 2026-12-12). D-227 (3), **schema approved**: `shelves.deleted_at`. Depends on 5.1, 5.1b, 5.25 (all done). Feature F-34. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** a shelf's name is set once by *+ New shelf* (`createShelf` → `newShelf`, `src/db/writes.ts`), stored as `shelfName` writes it (NFKC, trimmed, spaces collapsed), refused when another of your book shelves has it, case and spacing aside (`shelfNamed`), with the id the name's slug (`-2`, `-3` on a clash), never regenerated. The only delete is that button's undo, `DELETE /api/shelves/[id]` → `undoCreateShelf` → `dropBareShelf`, refused once the shelf has a book, a description or a follow. `shelves` has no `deleted_at`. Every write to a shelf locks its row first (`lockShelf`); a shelf is made under `addLock`. `PATCH /api/shelves/[id]` takes one change per body and answers `{ change }`, which `PATCH { undo: change }` sends back.
- **Rename:** `PATCH { name }` through a `renameShelf` write under `addLock` (so a name is checked and taken in one step, as `newShelf` does), refusing a name another live shelf has (409 with that name) and an empty one (400); the id stays. Its undo puts the old name back, refused (409) when a live shelf has taken it since. The page's heading edits in place with `InlineText`, as the description does.
- **Delete:** a soft delete (hard rule 4). `DELETE` keeps its job as *+ New shelf*'s undo; *Delete shelf* is a new body (the plan picks it), setting `deleted_at`, keeping `shelf_books` (order, notes) and `shelf_follows`, and its undo clears `deleted_at`, refused (409) when a live shelf has taken the name meanwhile. Every reader filters `deleted_at IS NULL`: `shelfList`, the shelf page's query (a deleted shelf is a 404), Add books' *Shelf…* (`GET /api/shelves`, `bookShelves`-style lists), a book's shelves on its sheet, `shelf_progress`, `follow_queue` and `plan_suggestions`' shelf members (`etl/views.sql`), and `progressRows`' `members`. `shelfNamed` reads live shelves only, so a deleted shelf's name is free; `newShelf`'s slug check keeps reading every row, so a new id never reuses a deleted one's. The page's own menu holds *Delete shelf*; after it, `/books/shelves` opens with the Undo toast.
- Migration: `ALTER TABLE shelves ADD COLUMN deleted_at timestamptz` via `npm run db:generate`. An added column, so no down file; `test/export-tables.test.ts` already covers `shelves`. Production lags until Release (memory: migrations assume production lags): views that read `shelves` are rebuilt by `etl/views.sql` after the migration, as usual.
- Design: `design/mockups.html` § `shelves` (a shelf's page: its heading, description and menu; and the list). The mockup draws *Rename* and *Delete shelf* at 390 and 1280px before it is built (`ui.redrawFiles`). The undo toast is D-144's.
- Decisions: D-227, D-108 (shelf follows). Hard rules 4, 5, 6, 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test` on the test database: renaming shelf *Comfort reads* to
*Cozy* keeps its id, books, notes and follow, and its Undo puts *Comfort
reads* back; renaming it to another live shelf's name, case aside, is
refused with that name and changes nothing; deleting it sets
`shelves.deleted_at` and keeps its `shelf_books` and `shelf_follows`
rows, and then `shelfList`, the shelf page's query, the Add books shelf
list, a book's shelves, `shelf_progress` and `progressRows` leave it out;
Undo clears `deleted_at` and each lists it again; a new shelf may take a
deleted shelf's name, and that delete's Undo is then refused (409) with
nothing changed. In the browser (0.11) at 390 and 1280px: on a shelf's
page the name edits in place and saves on Enter; *Delete shelf* opens
`/books/shelves` without it, with an Undo toast; Undo brings it back
with its books in order; axe passes.
- [ ] AC-2: Given a deleted shelf that was followed *Reading* with an unread book, the plan sheet's *Next on shelf* doesn't offer its book and `/progress` has no row for it, and after Undo both do again.
- [ ] AC-3: Given *+ New shelf*'s Undo (`DELETE` on a bare shelf), it still removes the row outright as before, and a rename or delete of a titles shelf, another reader's shelf or a missing one is a 404 that writes nothing.
- [ ] AC-4: The shelf page meets the UX floor (`docs/04-design.md` § 10): the name's edit control has an accessible name (*Rename shelf*), Esc cancels the edit, *Delete shelf* is reachable by keyboard from the page's menu, nothing resolves to `--danger` (a delete with Undo is no warning).

## Out of scope

- Merging two shelves, or moving books between shelves.
- A trash or *Deleted shelves* list: Undo is the way back (a later idea if wanted).
- Titles shelves (8.6).

## Files likely touched

- `src/db/schema.ts`, `drizzle/<tag>.sql` (generated): `shelves.deleted_at`
- `src/db/writes.ts`: `renameShelf`, `deleteShelf` and their undos; `shelfNamed` reads live shelves
- `src/app/api/shelves/[id]/route.ts`: the rename and delete bodies and their undos
- `src/db/queries.ts`: the shelf readers filter `deleted_at IS NULL`
- `etl/views.sql`: `shelf_progress`, `follow_queue` (and the suggestions' shelf members) filter it
- `src/app/books/shelves/[id]/page.tsx`, `src/components/ShelfBooks.tsx`: the heading's in-place edit, the menu's *Delete shelf*
- `design/mockups.html`: § `shelves`

## Verification

- Automated: `test/shelves.test.ts` (AC-1's database half, AC-2, AC-3), `test/e2e/shelves.spec.ts` (rename, delete, Undo at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, rename a shelf → its URL stays; delete it → gone from `/books/shelves`, Undo → back with its books in order and notes.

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
