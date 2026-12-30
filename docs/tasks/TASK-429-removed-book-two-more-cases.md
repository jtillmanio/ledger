---
id: TASK-429
title: 5.7d Two cases where a removed book still isn't brought back
status: Ready
depends_on: [TASK-307]
size: M
model: opus
autonomy: attended
ui: false
lane: calibre
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-429 — 5.7d Two cases where a removed book still isn't brought back

## Goal

A book you removed from *Coming out* is never doubled by a near spelling in Calibre, and adding it again can always be undone.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.7d (M17). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The near spelling:** `planRun` (`src/db/calibre-sync.ts`) matches a removed book through its second index, `away`, and uses the answer only when it is `matched`. A `proposed` one falls through to `create`. A live book's `proposed` match still wins.
- **What a waiting pair can lead to.** `decideCalibrePair` (`src/db/calibre-writes.ts`) refuses a merge into a soft-deleted book, and `planRun` looks a merge up among live books only. So a pair that waits on a removed book can't be answered *Merge* unless both learn to bring it back. **For the plan gate:** proposed, *Merge* brings the book back at the next sync, as an exact match does (`restore`), and *Keep separate* creates the second book.
- **The undo:** `undoRelease` (`src/db/book-add-undo.ts`) refuses when a book it counts as created has a Calibre id or a shelf place. A restored book can have had both before *Remove*.
- Only what the book had **before** the add may be let past. A shelf place or a Calibre id gained since still refuses, so the add's answer (`restored`) has to say what was there. The client sends that answer back: check it as the other fields are checked.
- TASK-264 and TASK-265 change the same sync. Rules: `.claude/rules/schema.md`.
- *Settled in the lanes PR, so don't ask again:* *Merge* brings the removed book back at the next sync, and *Keep separate* creates the second book.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
with the test database: a sync whose payload has a near spelling of a
removed book's title, by its author, lists it under *waiting* and creates
no second `books` row; and *Remove* of a wanted book that is on a shelf,
then a Coming out add of it, then that add's Undo, answers 200 and leaves
the book soft-deleted, its original `release_date` and its shelf place
kept.
- [ ] AC-2: Given a removed book's title under another author, the sync lists it under *waiting* as *same title*; given a live book and a removed one that both nearly match, it waits on the live one.
- [ ] AC-3: Given a waiting pair whose Ledger book was removed, *Merge* then the next sync leaves one live book with that Calibre id, and *Keep separate* then the next sync leaves the removed one removed and creates the other. (As the plan gate settles it.)
- [ ] AC-4: Given a restored book put on another shelf after the add, the add's Undo answers 409 and changes nothing; the same for a Calibre id gained after it.
- [ ] AC-5: Given a book the add created, not restored, its Undo refuses for a shelf place or a Calibre id as it does today.

## Out of scope

- A book removed any other way than from *Coming out*.
- Showing waiting books in the Inbox (4.8, TASK-263).

## Files likely touched

- `src/db/calibre-sync.ts`, `src/db/calibre-writes.ts`
- `src/db/book-add-undo.ts` (`undoRelease`) and `src/db/book-add-writes.ts` (the restore that answers `restored`)
- `src/app/settings/calibre/page.tsx`, only if a waiting pair must say its book was removed

## Verification

- Automated: `test/calibre-sync.test.ts`, `test/releases.test.ts`, `test/calibre-decide.test.tsx`.
- Manual: on the development app, remove a wanted book that is on a shelf, add it again, press *Undo* → expected: it is gone from *Coming out*, and no error shows.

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
