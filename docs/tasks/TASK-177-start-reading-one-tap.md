---
id: TASK-177
title: 5.30 Start a book in one tap from the Library
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 86c89eef
---

# TASK-177 — 5.30 Start a book in one tap from the Library

## Goal

A book you find in the Library starts in one tap, *Start reading* on a search result or *Start reading* / *Start listening* in a row's `⋯`, with today as its start and a toast to change the date or undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.30 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Ability to set reading very easily for library or search.* Not a cutover gate.
- Today: a Library row's status sits behind its badge (`src/components/BookStatus.tsx`): tap it, then *Reading*, then Save or Esc on *Started* (1.17b, D-131: entering Reading or Listening writes today at once and opens *Started* on *Today*). The row's `⋯` is `src/components/BookRowMenu.tsx`. Global Search (6.1) isn't built.
- **What's new:** with a search typed (`?q=`), a To read or Unlisted row shows *Start reading* at its end, 44px on the phone as Coming out's *Got it* (`src/components/GotIt.tsx`, 5.7); every To read and Unlisted row's `⋯` offers *Start reading* and *Start listening*. One tap saves the status with today's start and no date step; the toast says so and offers *Change date* (opens the *Started* control on *Today*) and Undo. 6.1's book results carry the same verb when it lands.
- **Decisions row at plan time:** this is a second way in beside D-131's, which asks the date at once (`workflow.decisions` is `propose`).
- The status write is `saveBookStatus` through `POST /api/progress/book` (`src/app/api/progress/book/route.ts`), with its undo (`undoBookStatus`); entering Listening or Reading takes a queued book off the listen queue in the same transaction (5.14). Nothing new is stored.
- 5.24 (TASK-171) changes what a Library search lists; the two touch the same page, so whichever lands second rebases on the other.
- Screen: `blist` in `design/mockups.html`; the button and the menu items are redrawn (`ui.redrawFiles`).
- Test pattern: `test/e2e/book-list-search.spec.ts`, `test/e2e/status.spec.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/list?q=<a To read book's title>`, one tap on its *Start reading* makes the badge *reading*, stores today as an exact start, and lists the book under In flight → Reading; Undo puts it back To read with no start; *Change date* opens *Started* on *Today*; a Read row shows no button; without a search, a To read row's `⋯` holds *Start reading* and *Start listening* and the second lists it under Listening; axe passes.
- [x] AC-2: Given an Unlisted book found by a search, *Start reading* makes it Reading, and Undo puts it back Unlisted (expected: the status it had, not To read).
- [x] AC-3: Given a To read book planned in a quarter, *Start reading* leaves its plan row as a status change from the badge does today (expected: the same write, so the same plan outcome).
- [x] AC-4: A Reading, Listening, DNF, Parked or Read row shows no *Start reading* button and no *Start …* items in its `⋯`.
- [x] AC-5: The Library meets the UX floor (`docs/04-design.md` § 10) for what this adds: *Start reading* a real button named with the book's title, 44px on the phone and 32px from the tablet up; the toast's *Change date* and Undo real buttons; focus kept on the row after the tap; screenshots at each `ui.viewports` width.

## Out of scope

- Global Search (6.1), whose book results get the verb when it lands.
- *Start reading* on the plan page, the status screens or the dashboard's *Or keep going* (which has its own **Start**, 2.2d).
- Changing D-131's flow from the badge.

## Files likely touched

- `src/app/books/list/page.tsx`: the button on a search result's To read or Unlisted row
- `src/components/BookRowMenu.tsx`: *Start reading* and *Start listening*
- a small client component for the one-tap write and its toast, beside `src/components/GotIt.tsx`
- `test/e2e/book-list-search.spec.ts` or a new `test/e2e/start-reading.spec.ts`: AC-1 to AC-4
- `docs/review/decisions.md`: the decisions row
- `design/mockups.html`, `design/mockups-index.md` (`blist`; `ui.redrawFiles`)

## Verification

- Automated: a browser spec for AC-1 to AC-4 at 390 and 1280px with axe.
- Manual: search a To read title, tap *Start reading* → expected: badge *reading*, toast with *Change date* and Undo; Undo → back To read with no start.

## Follow-ups

- Candidate decision: a second way in beside D-131, the one-tap start with *Change date* after the fact → docs/review/decisions.md § D-205 (approved at plan)
- 6.1's book results carry *Start reading* when Global Search lands → not tracked: already in docs/05-roadmap.md § 6.1 (*From 5.30*)
- *Start reading*'s name reads *Start reading this book* until the row hydrates (the title is read from the row, as the `⋯`'s *More for* name is), ui-verifier R1 → not tracked: accepted as the existing pattern; the button does nothing before hydration, and passing the title would add it to every search result's RSC payload
- After *Change date*, Esc and Undo, the row's status control stays open (ui-verifier R1) → not tracked: D-131's control behaves the same after an Undo; unchanged on purpose (out of scope: *Changing D-131's flow from the badge*)
- The `⋯`'s items are 36px on the phone (ui-verifier R1) → not tracked: the existing Menu pattern (above the 24px floor), not this task's

## Plan

Approved 2026-12-03 (owner: "approve plan with recommendations").

**Steps**

1. Toast (`src/components/Undo.tsx`): `UndoEntry` gains `action?: { label; run(opener) }`, a second button before Undo that writes nothing and leaves the toast up, and `onEnd?()`, run once when the entry leaves the stack without an undo (it expires or a newer push replaces it). `useBookWrite` passes both through (`action`, `onEnd` args).
2. `BookStatus`: `begin(next, opener)`, the one-tap write: `write(next)` with the badge's body (`POST /api/progress/book`, `{ bookId, status }`, the server stamps today), the page refresh held as D-131's *Reading* holds it, so the row is still there to answer *Change date*; the page refreshes when the toast ends (`onEnd`, unless *Started* is open: closing it refreshes), on Undo (already) or when *Started* closes (already). The toast offers *Change date*, which opens the row on *Started* on the stored start (*Today*, the D-131 `fresh` editor: another day re-dates the start alone) and focuses it. A new `start` prop draws *Start reading* in the status line on a To read or Unlisted row (named *Start reading* and the title); after the tap, focus moves to the row's badge.
3. `BookRowMenu`: *Start reading* and *Start listening* on a To read or Unlisted row, through `onStart(status, opener)`, wired as *Park* is.
4. `src/app/books/list/page.tsx`: `start` passed only while `?q=` is set (a search-less list adds nothing to the RSC payload).
5. `src/app/globals.css`: the button 44px on the phone, 32px from 768px (as *Got it*).
6. Tests (below), then the decisions row and the `blist` redraw.

**Files**

- `src/components/Undo.tsx` (not in the list): the toast's *Change date* button and `onEnd`.
- `src/components/useBookWrite.ts` (not in the list): passes `action` and `onEnd` to the toast.
- `src/components/BookStatus.tsx` (not in the list): the one-tap write, the button, *Change date*; it owns the row's status, so the badge follows.
- `src/components/BookRowMenu.tsx`: *Start reading*, *Start listening*.
- `src/app/books/list/page.tsx`: `start` on a search.
- `src/app/globals.css` (not in the list): the button's size.
- `test/undo.test.tsx` (not in the list): `action` and `onEnd`.
- `test/e2e/start-reading.spec.ts` (new): AC-1 to AC-5.
- `test/e2e/shard-times.json` (revision 1, after Verify R2): the new spec's time per project, so CI's shard plan stays within `test/e2e-shards.test.ts`'s 3% (as 5.24 did).
- `docs/review/decisions.md`: the decisions row.
- `design/mockups.html`, `design/mockups-index.md`: `blist` redrawn (a search frame with *Start reading*, the `⋯` with *Start reading* / *Start listening*, the toast with *Change date* and Undo).

The plan's own "Files likely touched" named a new client component beside `GotIt.tsx`; the write has to go through `BookStatus` so the badge, the date control and the Undo stay one control, so the button lives there instead.

**Test strategy**

- AC-1: `test/e2e/start-reading.spec.ts` › "one tap starts a To read book from a search" (390 and 1280; badge, exact start today in `book_status`, In flight → Reading, Undo, *Change date* on *Today*, a Read row with no button, the `⋯` without a search and *Start listening* → Listening; axe).
- AC-2: › "an Unlisted book starts, and Undo puts it back Unlisted".
- AC-3: › "a planned book's plan row ends as the badge leaves it" (two books in the same quarter, one by the badge, one by the tap, `reading_plan` rows compared).
- AC-4: › "no Start on a Reading, Listening, DNF, Parked or Read row".
- AC-5: › "the button meets the floor" (name, 44/32px, focus on the row's badge after the tap, the toast's buttons) and screenshots at each `ui.viewports` width.
- `test/undo.test.tsx`: the action button runs and the toast stays; `onEnd` runs on expiry and on replacement, never after Undo.

**Risks**

- Holding the refresh leaves the list as it was until the toast ends (as D-131's *Started* does): under the To read filter the started row stays, badge *reading*, for up to 8 seconds.
- Size: 11 files (> 8), UI only, no schema; kept whole: three are the mandated decisions row and redraw.

## Review log

Verify R1 not run (vitest from a lowercase `c:` cwd) → R2 FAIL(1: `e2e-shards.test.ts` balance, the new spec unpriced) → `shard-times.json` (plan revision 1), its three suites PASS | CI R1 PASS (check, e2e full 10/10, Vercel) | Spec R1 APPROVE | Audit R1 PASS | UI R1 PASS (360–1280, 0 console errors; notes in Follow-ups) | Claude PR review: no issues | Drift R1 update first (behind 1, #398: a conflict in docs/review/decisions.md, both appended a row and moved the next ID) → rebased, D-204 then D-205, next D-206 | Verify R3 PASS (3012 tests; start-reading.spec.ts 6/6 w390-light)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`test/e2e/shard-times.json`)
