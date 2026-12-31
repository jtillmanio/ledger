---
id: TASK-372
title: 6.78 The browser sends a write one way (3 of 4) — books
status: Ready
depends_on: [TASK-371]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-372 — 6.78 The browser sends a write one way (3 of 4) — books

## Goal

Every write from a books screen is sent the one way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 3 of 4.** TASK-370 wrote `send` and the named list.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `useBookWrite.ts` holds back a refresh and offers a rank or a follow; none of that moves. `CopyRefused` in `OwnedToggles.tsx` already carries a route's reason to the screen.
- A failed book add has three wordings today (TD-31). Keep all three.
- Over eight files because each has its own copy; each edit is a few lines.

*From PR #739 (TASK-371, 6.78):*

- `sendOutside` (`src/lib/send.ts`) is `send` for a route that asks an outside service: a 5xx comes back as a refusal with its `status` and `body`, not as a throw. A books route that asks Hardcover and words its own 502 or 503 needs it. A search also checks that the body has a `status`, so a gateway's own page reads as a failed request.
- A file's own function or variable called `send` hides the import: rename it first.
- A 2xx that isn't JSON throws, also where the caller never read the body before. Check each route answers JSON on success.
- What worked: add each screen's refusal, 500, dropped and refused-Undo cases to `test/failure-lines.test.tsx` and run them green on the old code, commit, then convert.
- An Undo that showed a 409's reason throws `refusedUndo(back)`; one that threw a plain `Error` keeps it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part takes its files off the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [ ] AC-2: No file listed below is on the test's named list.
- [ ] AC-3: A book add refused because the book is already there shows the message it shows today.

## Out of scope

- Planning (TASK-373).
- `CollectionList.tsx`, which builds no JSON body.
- Saying a failed add one way (TD-31).

## Files likely touched

- `AddBooks.tsx`, `AllReads.tsx`, `BookNote.tsx`, `BookPosition.tsx`, `BookSearch.tsx`, `BookShelves.tsx`, `BookStatus.tsx`, `CalibreDecide.tsx`, `NewShelf.tsx`, `OwnedToggles.tsx`, `ParkedRow.tsx`, `PasteBooks.tsx`, `RankSorter.tsx`, `releasesCall.ts`, `sendName.ts`, `ShelfBooks.tsx`, `StartedSeries.tsx`, `TopBooks.tsx`, `useBookWrite.ts`, `WholeList.tsx` in `src/components`
- `src/lib/book-add.ts`, `src/lib/follow-offer.ts`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the books component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, finish a book, rate it, then Undo → expected: the offers and the toast are as before, and the book goes back as it was.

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
