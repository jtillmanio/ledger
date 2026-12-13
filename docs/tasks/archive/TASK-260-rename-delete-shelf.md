---
id: TASK-260
title: 5.49 Rename a shelf, and delete one
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 7a11472a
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given a deleted shelf that was followed *Reading* with an unread book, the plan sheet's *Next on shelf* doesn't offer its book and `/progress` has no row for it, and after Undo both do again.
- [x] AC-3: Given *+ New shelf*'s Undo (`DELETE` on a bare shelf), it still removes the row outright as before, and a rename or delete of a titles shelf, another reader's shelf or a missing one is a 404 that writes nothing.
- [x] AC-4: The shelf page meets the UX floor (`docs/04-design.md` § 10): the name's edit control has an accessible name (*Rename shelf*), Esc cancels the edit, *Delete shelf* is reachable by keyboard from the page's menu, nothing resolves to `--danger` (a delete with Undo is no warning).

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

- The data model lists every added column by task: a 5.49 row for `shelves.deleted_at` → docs/03-data-model.md § 4.1 By task (approved at plan)
- The page's Undo after *Delete shelf* opens the shelf again rather than staying on Shelves (a choice the Check leaves open) → not tracked: recorded in the mockup's notes (§ shelves, the task 5.49 bullet) and `ShelfMenu`'s comment
- `shelfWrite` raises the refusal toast for any non-undo PATCH answering 409; today only a rename does (spec-review note) → not tracked: no other shelf PATCH answers 409, and the comment names the rename
- The five 400-validation tests also pass on the pre-task code, which answers 400 to any body it doesn't know (test-audit note) → not tracked: they guard the new validation and map to no AC
- `deleteShelf` stamps `now()` (the transaction's start); `clock_timestamp()` would make two deletes' stamps differ in every case (schema-review MINOR) → not tracked: two deletes are separate transactions, so their stamps differ; accepted
- `design/mockups-index.md`'s line ranges are stale for every screen but `shelves` (corrected here) → not tracked: `scripts/screen.ps1` finds a screen by its `data-id`, not by the range

## Plan

**Steps**

1. Schema: `shelves.deletedAt` (`timestamptz`, nullable, commented as the other soft deletes); `npm run db:generate` writes `drizzle/<tag>.sql` + meta. An added column: no down file.
2. Writes (`src/db/writes.ts`): `lockShelf(tx, userId, id, { deleted })` locks a live shelf by default (so every existing write, and `undoCreateShelf`, refuses a deleted shelf as missing), a deleted one only for the delete's undo. `shelfNamed` reads live shelves and can skip one id. `ownShelf` (an add's shelf) reads live shelves. New, each under `addLock` (a name is checked and taken in one step): `renameShelf` → `ShelfRename { shelfId, prior, name }` or `{ taken }`; `undoShelfRename` (refused when the name changed since or a live shelf has the old name); `deleteShelf` → `ShelfDelete { shelfId, deletedAt }` (the stored stamp as text, so the undo knows it is this delete's); `undoDeleteShelf` (refused unless it is still that delete, and when a live shelf has the name now). `shelf_books`, `shelf_follows` untouched.
3. Route (`src/app/api/shelves/[id]/route.ts`): `PATCH { name }` (400 empty or over `MAX_FIELD`, 409 `You already have a shelf called X.` with `name`), `PATCH { delete: true }`, and their undos through `PATCH { undo }` (`{ shelfId, prior, name }`, `{ shelfId, deletedAt }`). `DELETE` stays *+ New shelf*'s undo, unchanged.
4. Readers filter `deleted_at IS NULL`: `shelf_progress` (`etl/views.sql`; `follow_queue`, `follow_next` and `plan_suggestions`' shelf members read it), `shelfList`/`shelfDetail` (through it), `bookShelves`, `shelfFor`, `followable`, a book's shelves and shelf ids (`bookDetail`), the search's *on N shelves*, `progressRows`' `members`, `shelfDetail`'s books read.
5. UI: `ShelfHeading` holds `InlineText` (single line, required, `Rename shelf`, Esc cancels, Enter saves, toast *Renamed to Cozy* with Undo; a 409 says the name in use, not *Couldn't save*). Inside the `h1` the button reads only the name (no sr-only prefix; named *Rename shelf* by `aria-describedby`), so the heading's text stays the shelf's name. `InlineText` gains `required`, `describedBy`, a `saved` function, and a refusal message. A `⋯` *More for <shelf>* `Menu` beside the heading holds *Delete shelf* (not `danger`): delete → `router.replace("/books/shelves")` + toast *Deleted <shelf>*; Undo → back to the shelf's page (as it was), its books in order.
6. Mockup: `design/mockups.html` § `shelves` draws the heading being renamed and the menu's *Delete shelf* at 390 and 1280px, plus the list with the toast; `design/mockups-index.md` row updated.
7. Tests first, then code; `verify.full`, the touched spec at w390-light, w360-light (and w1280-light for its tag).

**Files**: `src/db/schema.ts`, `drizzle/00xx_*.sql` + `drizzle/meta/*` (generated), `src/db/writes.ts`, `src/db/queries.ts`, `etl/views.sql`, `src/app/api/shelves/[id]/route.ts`, `src/app/books/shelves/[id]/page.tsx`, `src/components/ShelfBooks.tsx`, `src/components/InlineText.tsx` (not in the list: the heading needs required/describedBy), `src/app/globals.css` (not listed: the heading's edit field and the menu's place), `design/mockups.html`, `design/mockups-index.md`, `test/shelves.test.ts`, `test/e2e/shelves.spec.ts`.

**Test strategy**
- AC-1 (database half): `test/shelves.test.ts` § *rename and delete (task 5.49)*: rename *Comfort reads* → *Cozy* keeps id, books, notes, follow; Undo puts it back; a taken name (other case) is 409 with that name and changes nothing; delete sets `deleted_at`, keeps `shelf_books`/`shelf_follows`; `shelfList`, `shelfDetail`, `GET /api/shelves`, `bookDetail`'s shelves, `shelf_progress`, `progressRows` leave it out, and list it again after Undo; a new shelf takes the name, a new id, and the delete's Undo is then 409 with nothing changed.
- AC-1 (browser): `test/e2e/shelves.spec.ts`, one test tagged `@at-w390-light` and `@at-w1280-light`: rename in place on Enter (URL unchanged), Esc cancels, *Delete shelf* by keyboard from the menu → `/books/shelves` without it + toast, axe and nothing red with the toast up, Undo → back with its books in order. The note test's blur click moves off the heading (now a button).
- AC-2: vitest: a deleted shelf followed Reading with an unread book: `plan_suggestions`' `next_on_shelf` and `followNext` omit its book and `progressRows` has no row; after Undo both do.
- AC-3: vitest: `DELETE` on a bare shelf still removes the row; rename/delete of a titles shelf, another reader's or a missing one is 404 writing nothing; a write (note, move, rename) to a deleted shelf is 404.
- AC-4: in the e2e test: textbox named *Rename shelf*, Esc restores the name, menu reached by Tab + Enter + arrow keys, the floor's no-`--danger` check.

**Risks**: the heading as a button changes what a click on it does (one existing test clicks it to blur). Production lags: the migration only adds a column, and the views rebuild after it.

**Size check**: 14 files, schema and UI together: over the split threshold. Recommended **whole**, not split: the roadmap entry has one Check spanning both halves, the schema half is one nullable column D-227 already approved, and a split would ship a delete with no screen (or a screen with no write) in between. `autonomy: attended` already.

**Follow-ups (planned)**
- `docs/03-data-model.md` § 4.1 By task: a 5.49 row (`shelves.deleted_at`, built, migration tag, TASK-260, D-227): planning-doc update (approved at plan).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS (183 files, 3690 tests; 445 Python; shelves.spec.ts at w390-light + w360-light 17/17, the 5.49 test at w1280-light) | CI R1 PASS (every project, e2e-budget pass) | Claude PR review: no issues | Spec R1 APPROVE (resumed after a rate limit) | Schema R1 APPROVE | Audit R1 PASS (every AC proven; restoration OK) | UI R1 PASS (360, 390, 412, 768, 1024, 1280; on the worktree's TEST database) | Drift R1 update first (behind 2; both changed src/app/globals.css) → rebased | Verify R2 PASS (3694 tests; shelves.spec.ts 17/17 + the 5.49 test at w1280-light) | CI R2 PASS on 0f196d40 (every project, e2e-budget pass) | Drift R2 merge as-is | Lighthouse skipped (LIGHTHOUSE_MODE unset, D-158)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
