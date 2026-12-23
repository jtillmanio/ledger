---
id: TASK-307
title: 5.7c A book removed from Coming out comes back, never twice
status: Review
depends_on: [TASK-159]
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: add1d81e
---

# TASK-307 — 5.7c A book removed from Coming out comes back, never twice

## Goal

A book you removed from Coming out is brought back when it turns up again, in Calibre or in an add, and never becomes a second copy of itself.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.7c (M17; from TASK-159, PR #364). Feature F-37. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **What a removed book is:** soft-deleted, its `releases` row kept, no `book_status` row. `removedBooks` finds one by title and author and `restoreRemoved` brings it back (`src/db/writes.ts`), both under `addLock`.
- **The sync** builds its plan in `planRun` (`src/db/calibre-sync.ts`), which matches live books only. It restores the removed book, then follows its rule for a matched book with no status (D-185: `unlisted`). The sync compares names through `cleanKey` and `removedBooks` by `lower()`: the plan says which one decides here.
- **The add's undo** is `undoRelease`, which deletes the `releases` row of a book the add made or restored. The entry (`AddedEntry`) has to carry what the restore replaced: the date, its `source`, and the last move (`was_date`, `moved_on`; D-252). The browser sends the entry back to `DELETE /api/books`, so the route parses the new part and refuses a malformed one.
- An add of several (`addPicked`, 5.55) restores removed books too, each perhaps on its own day (`dates`).
- `releases_source_check` and `releases_moved_check` hold: a source only with a date, the two move columns both or neither.
- TASK-264 and TASK-265 also change `src/db/calibre-sync.ts`. Whichever is built later rebases.
- Decisions: D-185, D-252, D-35. Rules: `.claude/rules/schema.md` (*Soft delete only*; *A release date says where it came from*). Hard rules 4 and 5.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
with the test database: a sync whose payload has the title and author of
a book removed from Coming out restores that `books` row (one row of
that title, no second), writes its `book_status` as `unlisted` and lists
it under *in*; and *Remove*, then a Coming out add of the same title and
author, then that add's Undo, leaves the book soft-deleted with its
original `release_date`, so a later add restores it again.
- [x] AC-2: Given a removed book dated by Hardcover that had moved once, when an add to Coming out restores it on another date and that add is undone, then its `releases` row has the first date, source, `was_date` and `moved_on` again.
- [x] AC-3: Given two removed books restored by one add of several, when it is undone, then both are soft-deleted, each with its own original date.
- [x] AC-4: Given a book the add created (not restored), when the add is undone, then its `releases` row is gone and the book soft-deleted, as today.
- [x] AC-5: Given an undo entry whose restored date is malformed, `DELETE /api/books` answers 400 and changes nothing.

## Out of scope

- A removed book under a near spelling, or by another author: the sync's review decides those (4.4, 4.10).
- Any new screen or wording.

## Files likely touched

- `src/db/calibre-sync.ts`: the match against removed books
- `src/db/writes.ts`: `restoreRemoved`, `AddedEntry`, `undoRelease`
- `src/app/api/books/route.ts` and `src/lib/book-add.ts`: the entry's new part, sent and parsed
- `test/calibre-sync.test.ts`, `test/releases.test.ts`, `test/books-picked.test.ts`

## Verification

- Automated: `test/calibre-sync.test.ts` (one row, `unlisted`, listed under *in*), `test/releases.test.ts` (remove, add, undo, add), `test/books-picked.test.ts` (several).
- Manual: in `npm run dev`, remove a book from Coming out, add it again with another date, press Undo, add it once more → expected: one book each time, never two.

## Follow-ups

- The sync creates a second book from a near spelling of a removed one, or its title under another author, instead of holding it → docs/05-roadmap.md § 5.7d (new)
- An add's undo refuses a restored book that kept a shelf place or a Calibre id (*Remove* leaves both) → docs/05-roadmap.md § 5.7d (new)
- Of two Calibre books with one name where the removed book holds the higher id, the first waits on the removed book and the second is skipped → not tracked: needs a duplicate pair in Calibre; live books have the same ordering limit

## Plan

Approved in advance by the owner ("approve plan with recommendations", 2026-12-23).

1. `src/db/calibre-sync.ts`: `loadLedger` marks a book *Remove* took off Coming out (soft-deleted, a `releases` row, no status). `planRun` matches a record against those only when no live book matched, with a second `LedgerIndex`, so the sync's own comparison (`cleanKey`, and source names) decides, not `lower()`. A removed book found by its Calibre id comes back too; any other removed book stays skipped. The run restores it (`restoreRemoved`), then the matched-book rule applies, and it is always listed under *in*.
2. `src/db/writes.ts`: `restoreRemoved` exported; `AddedEntry.restored` (`bookId`, `date`, `source`, `wasDate`, `movedOn`), read by `writeDestination` before it overwrites a restored book's release; `addBook` and `addPicked` answer it; `undoRelease` puts those values back and deletes only the rows the add inserted.
3. `src/app/api/books/route.ts`: parses `restored`, 400 when malformed. `src/lib/book-add.ts` (`undoAdd`) and `src/components/AddBooks.tsx` (the two entries it builds) send it. No visible change.
4. `.claude/rules/schema.md` § *A release date says where it came from* and § *Calibre is the source of truth*: the two new rules.

Tests: AC-1 `test/calibre-sync.test.ts` and `test/releases.test.ts`; AC-2, AC-4, AC-5 `test/releases.test.ts`; AC-3 `test/books-picked.test.ts`; the screen sending `restored`: one test in `test/e2e/releases.spec.ts`.

Size: over 8 files only by counting tests; one behaviour, kept whole. Model: the task says opus, this session is Sonnet 5.6; carried on because the owner asked for no input.

## Review log

Verify R1 PASS | Spec R1 APPROVE (two wording fixes made) | Schema R1 APPROVE (3 minor: one fixed, two in Follow-ups) | Audit R1 PASS | UI NOT RUN (a deny rule blocked reading the passcode; e2e `releases.spec.ts` covers add then Undo on the screen) | Drift R1 merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
