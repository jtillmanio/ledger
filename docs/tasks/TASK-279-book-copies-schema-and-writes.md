---
id: TASK-279
title: 5.53 Name your copies, and say which one you listened to (2 of 4) — the table, the copy writes and every reader
status: Review
depends_on: [TASK-278]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 21fd3716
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the migration, the two named copies, the refused duplicate, the filter, the sync's `#owned`, and the read keeping or losing its copy on a delete and its Undo. TASK-281 proves the finish, TASK-280 and TASK-281 the browser half):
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
- [x] AC-2: Given books with paper, audiobook, both and no copies before the migration, up → down → up leaves each with the formats it had, and the Library's four *Owned* filters list the same books before and after.
- [x] AC-3: Given *Jim Dale* and *Full cast* on one book, renaming *Full cast* to *jim dale* is refused (409, naming the copy that has it) and changes nothing; an unnamed copy beside a named one of the same format is allowed.
- [x] AC-4: Given a `want` copy inserted by the test, no *Owned* filter, `owned` line, paste review or `#owned` value counts it.
- [x] AC-5: Existing callers of `POST /api/books/owned` and its undo behave as before for a book with at most one copy per format (`test/owned-copies.test.ts` passes, changed only where it names the table).
- [x] AC-6: No new column or table has a `user_id`; `test/export-tables.test.ts` passes with the new table.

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

- What the plan gate settled on the table's shape, the refusals and the down file → docs/review/decisions.md § D-255 (approved at plan)
- TASK-280 needs the route's shapes, the 409 of a toggle with several copies, and the `change` a toggle answers → docs/tasks/TASK-280-book-copies-screens.md § Context (approved at plan)
- TASK-281: `read_events.copy_id` exists; a copy's undos already keep or refuse on the reads that name it → docs/tasks/TASK-281-listen-names-its-copy.md § Context (approved at plan)
- TASK-282: owning a format whose unnamed copy is wanted writes nothing yet, and the copy writes touch `own` copies only → docs/tasks/TASK-282-collection-reads-and-want-writes.md § Context (approved at plan)
- The undo of an add to Someday, a plan period or a shelf ignores copies a created book has gained since (so since 5.17) → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- `read_events.copy_id` has no index (schema review) → not tracked: the log is small, recorded in D-255
- `docs/DIAGRAMS.md` draws the books in § 2, not § 1, and still shows `books.genre`, dropped by 4.5 → docs/DIAGRAMS.md § 2 (approved at plan)

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Approved by the owner with its recommendations, 2026-12-18._

**Settled at the gate** (the Context's *Stop and ask*): a new table with the rows copied over, then `owned_copies` dropped; `read_events.copy_id` lands here, in the same migration.

Steps

1. **Schema**, migration `0057_book_copies`: `book_copies(id serial, book_id → books cascade, format, name NULL, state DEFAULT 'own')`; CHECKs on `format`, `state` and `name <> ''`; unique on `(book_id, format, lower(coalesce(name, '')))`; `read_events.copy_id` → `book_copies`, `ON DELETE SET NULL`. Every `owned_copies` row becomes an unnamed `own` row; the old table goes.
2. **Down**, `drizzle/down/0057_book_copies.sql`: one `owned_copies` row per book and format with an `own` copy. Lossy, since the old table can't hold them: a second copy, names, *want* rows and the reads' links go.
3. **Readers** (`own` only, one answer per format): `listBooks`, `bookDetail`, `bookMatches`, the sync's `#owned`.
4. **Existing writes**: `setOwned` true writes an unnamed copy unless the format is owned under any name; false removes the one copy, and is refused (409) with several, since it can't say which. Removing a copy that had a name or a read naming it also answers a `change` its undo can send back; the answer is otherwise as before. `writeDestination` writes an unnamed copy for a book with none of the format. `undoOwned` takes back only that row, and refuses once it is named or a read names it. The undos' *nothing else* guards (`undoOwned`, `undoRelease`) count any copy, a wanted one too: it is something added since.
5. **New writes** in `src/db/writes.ts`: `addCopy`, `renameCopy`, `removeCopy` and `undoCopyChange`, under the book's lock. A taken name is refused, naming the copy that has it. The delete's undo puts back the copy, its id and its links.
6. **Route** `src/app/api/books/owned/route.ts`: `POST { bookId, format, name }` adds; `PATCH { copyId, name }` renames, `{ copyId, remove: true }` removes, `{ undo: change }` undoes. The toggle's `POST { bookId, format, owned }` stays.
7. **Docs**: `.claude/rules/schema.md`, `docs/03-data-model.md`, `docs/DIAGRAMS.md` § 2, `docs/06-tasklist.md`'s entity map, D-255.

Files: `src/db/schema.ts`, `drizzle/0057_book_copies.sql` with its meta and down file, `src/db/writes.ts`, `src/db/queries.ts`, `src/db/calibre-sync.ts`, `src/db/export-tables.ts`, `src/app/api/books/owned/route.ts`, the docs above; `test/book-copies.test.ts` and `test/book-copies-migration.test.ts` (new); every test and browser spec that names `owned_copies` (the table's name only).

Test strategy

- AC-1 (this part), AC-3: `test/book-copies.test.ts` (two named copies, the refused duplicate, the filter, the sync, the read through a delete and its Undo; rename and unnamed beside named). The migration half: `test/book-copies-migration.test.ts`.
- AC-2: `test/book-copies-migration.test.ts`, up → down → up in a rolled-back transaction, with `listBooks` run inside it.
- AC-4: `test/book-copies.test.ts`, a `want` row against each reader.
- AC-5: `test/owned-copies.test.ts`, the table's name changed only.
- AC-6: `test/export-tables.test.ts`.
- By hand: the migration against the last released commit's schema and `etl/views.sql` (594ff2ba); `npm run test:db:reset`.

Risks: the old code errors on `owned_copies` for the minute between Release's migration and its promote (START-HERE Step 13 accepts this for a drop). Over 8 files, already one part of a split, no UI.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | Touched specs R1 56 of 57 (book-detail.spec.ts:259, a 0.0001 layout shift under `next dev`; passed alone, and in CI) | Migration from the last release (594ff2ba) with its views: PASS, 38 views kept, rows carried over | Spec R1 APPROVE (3 notes: the refusal's wording → matched to the mockup) | Schema R1 APPROVE (5 MINOR: 3 → notes in TASK-280, 281 and 282; no index on `copy_id` and the drop's `CASCADE` kept, the preview having run 0057) | Claude PR review: no issues | CI R1 and R2: runners could not reach github.com, no test failed | CI R2 rerun PASS (every area, 10 shards, on ac30701) | Audit R1 PASS (33 mutations; one survivor, `undoRelease`'s copies guard → tests added, which fail without it) | Verify R2 PASS | Follow-ups check APPROVE (2 notes: D-255 and TASK-282's note reworded)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
