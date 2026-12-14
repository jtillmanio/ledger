---
id: TASK-201
title: 8.6 Title shelves (1 of 2) — the writes, the kind guard, and Add these to a shelf as one write
status: Done
depends_on: [TASK-182, TASK-188]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 8ff91dd7
---

# TASK-201 — 8.6 Title shelves (1 of 2) — the writes, the kind guard, and Add these to a shelf as one write

## Goal

Shelves can hold films and shows in your own order with a note each, a book can't go on a title shelf nor a title on a book shelf, and what a filtered list shows can go on a shelf in one write you can undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.6 Title shelves (M24). Feature F-34. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (the writes and a bulk add with its undo, then shelf pages and a list action, are API and UI across more than eight files).
- **As book shelves are** (5.1: `createShelf`, `moveOnShelf`, the note and the name refusal in `src/db/writes.ts`; `src/app/api/shelves/route.ts`, `src/app/api/shelves/[id]/route.ts`), on `shelves.kind = 'titles'` with TASK-182's `shelf_titles` (`ordinal`, `note`; data model 2.5e). Taking a title off closes the gap, as 5.1b does for books.
- **The kind guard** refuses a book on a title shelf and a title on a book shelf, in the write (400).
- **Add these to a shelf…** takes the titles the list shows (TASK-188's filters, or a saved view) in the list's order and adds them to a new or existing title shelf in one write with one undo; after that the shelf doesn't follow the filter. 8.10's person page reuses it (TASK-206).
- Whether a shelf name in use is refused within title shelves or across both kinds: the plan asks (5.1 refuses within book shelves, D-159).
- Decisions: D-159; data model 2.5d, 2.5e. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a book cannot be added to a title shelf, and vice versa; *Add these to a shelf…* for three titles adds three `shelf_titles` rows in list order, Undo removes all three, and a title added to the catalog afterwards does not join the shelf. TASK-202 proves the screen and ticks 8.6):
test that a book cannot be added to a title shelf, and vice versa.
A shelf holding a film and a show renders both, in shelf order, each with its
note. *Add these to a shelf…* on a list filtered to three titles adds three
`shelf_titles` rows in list order, Undo removes all three, and a title added
to the catalog afterwards does not join the shelf.
- [x] AC-2: Adding a title already on the shelf records no second row; the bulk add skips it and keeps the others in list order.
- [x] AC-3: Moving a title on a three-title shelf keeps ordinals 1–3 contiguous; removing the second closes the gap.
- [x] AC-4: A title soft-deleted after it was shelved is on no shelf's read.

## Out of scope

- The shelf pages and the list action on screen (TASK-202).
- *Add these to a shelf…* on a person page (8.10, TASK-206).

## Files likely touched

- `src/db/writes.ts` — title shelf writes, the guard, the bulk add and its undo
- `src/app/api/shelves/route.ts`, `src/app/api/shelves/[id]/route.ts` — titles
- `src/db/queries.ts` — a title shelf's read
- `test/title-shelves.test.ts` (new)

## Verification

- Automated: `test/title-shelves.test.ts`.
- Manual: None beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- (approved at plan) Decision: a shelf name in use is refused within title shelves only; a shelf of the other kind that a write is given is a 400 `wrong-kind`; the routes are `/api/watch/shelves`. → docs/review/decisions.md § D-229
- (approved at plan) TASK-202 reads the `/api/watch/shelves` routes; rename and delete (5.49) are not written for title shelves. → docs/tasks/TASK-202-title-shelves-screen.md § Context
- One optional note from the schema review, parity with the book side, not changed: an add's undo can't tell that a row it added was removed and re-added by hand with no note in between, as the book add's undo can't. → not tracked: same limit as the book add's undo, accepted as is

## Plan

_Approved by the owner in the `/implement-task` invocation ("approve plan with recommendations"), 2026-12-14._

**Decisions the plan makes (the Context's open question and two more):**
1. **A shelf name in use is refused within title shelves only** (D-159's wording already leaves a titles shelf out of the book check, and a book shelf and a film shelf may both be *Favourites*). A shelf's id is still its name's slug across every shelf (`-2`, `-3`).
2. **The titles' routes sit under `/api/watch/shelves`**, not `/api/shelves`: the book routes keep their `bookId` bodies and their 404 for a titles shelf (`test/shelves.test.ts` pins both), and a static `/api/shelves/titles` would shadow a shelf whose slug is `titles`.
3. **The kind guard answers 400 `wrong-kind`** (a shelf of yours that holds the other kind), 404 for a shelf that is missing, another reader's or deleted. Today a book added to a titles shelf answers 409 *That shelf no longer exists.*, which is wrong; it becomes the 400.
4. **The bulk add takes the titles' ids in the order the list shows** (the screen sends what it shows, TASK-202); the write never re-runs a filter, so the shelf doesn't follow it. An id that is unknown or soft-deleted is skipped and counted, not an error.

**Steps**
1. `src/db/title-shelf-writes.ts` (new, as `watch-view-writes.ts` sits beside `writes.ts`): `createTitleShelf`, `addTitlesToShelf(userId, { shelfId } | { newShelf: name }, titleIds)` (one write: new rows at the end in list order, a title already on the shelf skipped, a new shelf made in the same transaction), `undoAddTitles`, `moveOnTitleShelf` / `undoTitleShelfMove`, `takeOffTitleShelf` / `undoTakeOffTitleShelf` (closes the gap, 5.1b), `saveTitleShelfNote` / `undoTitleShelfNote`, `saveTitleShelfDescription` / `undoTitleShelfDescription`, `undoCreateTitleShelf`. Every one locks the `shelves` row first (kind `titles`, live, yours); a bulk add or a create takes `addLock`.
2. `src/db/writes.ts`: `refuseDestination` answers `wrong-kind` for a titles shelf of yours (the book adds' kind guard); `Refused` gains it.
3. `src/app/api/books/route.ts`, `src/app/api/books/bulk/route.ts`: `wrong-kind` is a 400.
4. `src/db/watch-queries.ts`: `titleShelves(userId)` (name and live-title count, for the picker) and `titleShelfDetail(userId, id)` (live titles only, in shelf order, each with its note). Derived on read, never stored.
5. `src/app/api/watch/shelves/route.ts` (GET, POST `{ name }`, POST `{ titleIds, shelfId | newShelf }`, PATCH `{ undo }`) and `src/app/api/watch/shelves/[id]/route.ts` (PATCH note, to, remove, description, undo; DELETE = the create's undo).
6. `test/title-shelves.test.ts` (new), written first.

**Files:** the six above plus `test/title-shelves.test.ts`; none outside "Files likely touched" except the new `title-shelf-writes.ts` and `watch-queries.ts` in place of `queries.ts` (the watch reads live there, as `watchList` does), the new `/api/watch/shelves` routes in place of `/api/shelves`, and the two books routes for the 400. Follow-ups' docs at close-out.

**Test strategy** (`test/title-shelves.test.ts`, TEST database)
- AC-1: a book added to a titles shelf (`addBook`, and through `POST /api/books`) and a title to a book shelf (the route) are 400 and write nothing; a film and a show on a shelf read back in shelf order with their notes (`titleShelfDetail`); five titles seeded, `watchList` filtered to three, `addTitlesToShelf` adds three `shelf_titles` rows in the list's order (not insertion order), its undo removes all three (and a shelf it made), and a title added to the catalog afterwards is on no row.
- AC-2: a title already on the shelf records no second row; the bulk add skips it and keeps the others in list order.
- AC-3: a move on a three-title shelf leaves ordinals 1–3; taking the second off closes the gap; each undo puts the exact order back.
- AC-4: a title soft-deleted after it was shelved is in no read, and a move or note on it is refused.
- Also: another reader's shelf and a missing one 404; a name in use within title shelves is 409 but free against a book shelf; an undo after a later change is a 409 that writes nothing.

**Risks:** the shelf-name scope is a candidate decision (placed at close-out). The existing book item routes keep their 404 for a titles shelf.

**Follow-ups planned:** a decisions-log row for the name scope and the 400 (propose, approved with this plan); a note in TASK-202's Context naming the `/api/watch/shelves` routes and that rename and delete (5.49) are not written for title shelves, which the roadmap entry doesn't ask for.

## Review log

Verify R1 PASS (186 files, 3825 tests) | Spec R1 CHANGES (Check's list sliced from four titles; bulk route's 400 untested) → fixed, test-only | Schema R1 APPROVE | Audit R1 PASS (one tautological test dropped) | CI R1 cancelled by the review-fix push → CI R2 PASS (b79003f) | Verify R2 PASS (close-out head) | Follow-ups check R1 APPROVE | Drift exit 0 after one rebase | Verify R3 PASS (3834 tests) | CI red twice on main's series.spec.ts:706 (task 5.50, fixed by #481) → rebased → CI PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (PASS), plus one on the close-out head
- Review rounds: 1 (spec CHANGES for two test gaps, fixed; schema APPROVE)
- First-pass AC FAILs: 0 (the test run caught one undo bug before the first push: a created shelf's undo deleted rows before refusing)
- Plan revisions after approval: 0
