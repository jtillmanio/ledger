---
id: TASK-323
title: 5.55b Adding one and adding several save the same
status: Review
depends_on: [TASK-286, TASK-287]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 71de6fc0
---

# TASK-323 — 5.55b Adding one and adding several save the same

## Goal

Whichever button adds a book, it lands in its series, and an inbox note you were resolving is resolved.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.55b (M17; from TASK-287, PR #528). Feature F-15. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The series:** `addPick` (`src/components/AddBooks.tsx`) builds its `hardcover` item without `series` and `position`. `chosenOf` (`src/lib/book-choice.ts`) builds the bar's with them. `parseHardcover` (`src/lib/book-items.ts`) and `addBook` already take both. One builder for both buttons would keep them from drifting again.
- **The note:** `POST /api/books` takes `note` and `addBook` resolves it with `resolveNote`; `addPicked` (`src/db/writes.ts`) and `POST /api/books/bulk { picked }` don't. `DELETE /api/books` already takes `note: { id, bookId }` to reopen one.
- **Stop and ask at plan time: which book the note points to.** A note links to one book (`inbox_one_link_check`), and several are added. Proposed: the first one checked. No schema change is needed for that.
- A note is resolved once: a later add from the same page is a plain add (`setNoteId(null)`).
- Size M, not the roadmap's S: the form, the route and the write.
- Decisions: D-250, D-61. Rules: `.claude/rules/ui.md`, `.claude/rules/schema.md`. Design: `design/mockups.html` § `add`, § `capture`. No new frame.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a Hardcover result in a series added by its own *Add to
Someday*, and the same result checked and added by the bar, create a book
with the same series and position; with Add books opened from an inbox note,
adding two checked books resolves the note in the same transaction, and one
Undo removes both books and reopens it; an add that is refused leaves the
note open.
- [x] AC-2: Given a Hardcover result in no series, both buttons create it with no series.
- [x] AC-3: Given a book already in your library, adding its result by either button leaves its series and number as they were.
- [x] AC-4: Given a note already resolved in another tab, adding two checked books adds them, says nothing about a note, and its Undo leaves the note resolved.
- [x] AC-5: Given `note` that isn't a note's id, `POST /api/books/bulk` answers 400 and writes nothing.
- [x] AC-6: The add of several from a note meets the UX floor (`docs/04-design.md` § 10): its toast says *inbox note resolved* as a single add's does, fits at 360px, and is announced once; screenshots at each `ui.viewports` width.

## Out of scope

- *Paste a list*, which takes no note.
- Filling in the series of books added before this.

## Files likely touched

- `src/components/AddBooks.tsx`, `src/lib/book-choice.ts`
- `src/app/api/books/bulk/route.ts`
- `src/db/writes.ts`: `addPicked`
- `test/books-picked.test.ts`, `test/add-book-sheet.test.tsx`, `test/inbox.test.ts`

## Verification

- Automated: `test/books-picked.test.ts` (the note resolved and reopened, the refusal), `test/add-book-sheet.test.tsx` (both buttons send the same book).
- Manual: in `npm run dev`, press *Resolve* on an inbox note, check two results and add them → expected: the note is gone from the Inbox, and Undo brings it back.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: an add of several from an inbox note links the note to the first book checked (approved at plan) → docs/review/decisions.md § D-272
- A run of `books-picked` killed mid-test would leave its refusing trigger on the test database's `inbox` (schema review, minor) → not tracked: the next `npm run test:db:reset` rebuilds the database
- An add of several that writes nothing still resolves the note and offers no Undo, as a single add does (schema review, minor) → not tracked: accepted, the same as a single add

## Plan

_Approved by the owner with `/implement-task` ("approve plan with recommendations"), 2026-12-23._

The note points to the first book checked (the proposed answer in Context).

Steps:
1. Tests first: `test/books-picked.test.ts` and `test/add-book-sheet.test.tsx`.
2. `src/lib/book-choice.ts`: one `hardcoverItem` builder, used by `chosenOf` and by a result's own button, so both send series and position.
3. `src/db/writes.ts`: `addPicked` takes `{ note }`, resolves it with `resolveNote` into the first item's book, after every refusal, and answers `note`.
4. `src/app/api/books/bulk/route.ts`: `note` on the `picked` body; 400 when it is not a note's id.
5. `src/components/AddBooks.tsx`: the bar's add sends the note, drops it once written, says *inbox note resolved*, and its Undo reopens it.
6. A browser test for AC-6 in `test/e2e/book-search.spec.ts`.

Files: the four above, their tests; docs at close-out (roadmap tick, task list, decisions).

Test strategy: AC-1 books-picked (same series by both routes; note resolved, undone, left open on a refusal) and add-book-sheet (both buttons send one item; the bulk add sends the note once); AC-2, AC-3, AC-4, AC-5 books-picked, AC-4's toast in add-book-sheet; AC-6 book-search.spec (toast at every width, one live region) and ui-verifier.

Risks: none open. No schema change.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | Schema R1 APPROVE | Spec R1 APPROVE | Claude PR review: no issues | Audit R1 PASS | UI R1 NOT RUN (a deny rule blocks reading the passcode from .env; AC-6 checked instead by the browser test at all six widths, its screenshots read by the implementing session, so not independent)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
