---
id: TASK-323
title: 5.55b Adding one and adding several save the same
status: Ready
depends_on: [TASK-286, TASK-287]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a Hardcover result in a series added by its own *Add to
Someday*, and the same result checked and added by the bar, create a book
with the same series and position; with Add books opened from an inbox note,
adding two checked books resolves the note in the same transaction, and one
Undo removes both books and reopens it; an add that is refused leaves the
note open.
- [ ] AC-2: Given a Hardcover result in no series, both buttons create it with no series.
- [ ] AC-3: Given a book already in your library, adding its result by either button leaves its series and number as they were.
- [ ] AC-4: Given a note already resolved in another tab, adding two checked books adds them, says nothing about a note, and its Undo leaves the note resolved.
- [ ] AC-5: Given `note` that isn't a note's id, `POST /api/books/bulk` answers 400 and writes nothing.
- [ ] AC-6: The add of several from a note meets the UX floor (`docs/04-design.md` § 10): its toast says *inbox note resolved* as a single add's does, fits at 360px, and is announced once; screenshots at each `ui.viewports` width.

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
