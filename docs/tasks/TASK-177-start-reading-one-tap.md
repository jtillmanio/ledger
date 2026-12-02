---
id: TASK-177
title: 5.30 Start a book in one tap from the Library
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/list?q=<a To read book's title>`, one tap on its *Start reading* makes the badge *reading*, stores today as an exact start, and lists the book under In flight → Reading; Undo puts it back To read with no start; *Change date* opens *Started* on *Today*; a Read row shows no button; without a search, a To read row's `⋯` holds *Start reading* and *Start listening* and the second lists it under Listening; axe passes.
- [ ] AC-2: Given an Unlisted book found by a search, *Start reading* makes it Reading, and Undo puts it back Unlisted (expected: the status it had, not To read).
- [ ] AC-3: Given a To read book planned in a quarter, *Start reading* leaves its plan row as a status change from the badge does today (expected: the same write, so the same plan outcome).
- [ ] AC-4: A Reading, Listening, DNF, Parked or Read row shows no *Start reading* button and no *Start …* items in its `⋯`.
- [ ] AC-5: The Library meets the UX floor (`docs/04-design.md` § 10) for what this adds: *Start reading* a real button named with the book's title, 44px on the phone and 32px from the tablet up; the toast's *Change date* and Undo real buttons; focus kept on the row after the tap; screenshots at each `ui.viewports` width.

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
