---
id: TASK-314
title: 5.32 Show a planned reread in Up next
status: Ready
depends_on: [TASK-173, TASK-220]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-314 — 5.32 Show a planned reread in Up next

## Goal

A reread you planned for this quarter shows in Up next, on the dashboard and on Status, in the place you gave it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.32 (M17; from TASK-173, PR #403, and TASK-220, PR #431). It extends 5.26 (F-23). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The reads:** `quarterShelf` and `booksUpNext` (`src/db/queries.ts`). `booksUpNext` already lists a reread On deck and flags it `reread`; the quarter and year rows are what's missing. `keepGoing` leaves out what the shelf holds, and *Between books* offers the shelf's first book, so both follow.
- **Starting it** from the shelf or *Between books* is *Read again* (5.26), as it is for a reread On deck (TASK-221).
- **The tag** exists: `<span className="bdg dn plan-reread">Reread</span>` in `StatusBookRow.tsx` and `OnDeckRow.tsx`. `PlanShelf.tsx` has none yet.
- **A book moved off Read keeps its reread row** (TASK-220's note): under To read it shows as a plain To read book, and under DNF or Unlisted it hides but still holds a place, so a reorder can be refused. This task takes the reread row out on any move off Read except *Read again*, in the status write's transaction, and the quarter closes up; that write's Undo puts it back at its place. It changes a write to `reading_plan`, so the plan names each status and what happens.
- Size M, not the roadmap's S: two reads, the status write and two screens.
- Decisions: D-206, D-218 (4), D-37, D-101. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `bdash`, § `status`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a Read book with a reread planned in the quarter you're in
is listed by `quarterShelf` and `booksUpNext` at its place in the
quarter's order, marked a reread, and is not counted in Someday. In the
browser (0.11) at 390px, the books dashboard's *Up next* and
`/books/status`' Up next show it tagged *Reread*.
- [ ] AC-2: Given a reread first in this quarter and nothing in hand, *Between books* offers it, and starting it makes the book Reading and keeps its earlier read.
- [ ] AC-3: Given a Read book with a reread planned second of three in a quarter, when it is set to DNF, then its plan row is gone and the other two are 1 and 2; Undo puts all three back in order.
- [ ] AC-4: Given a planned reread started with *Read again*, its plan row stays, as today.
- [ ] AC-5: Given a reread shown in a quarter on Status, reordering the quarter's rows saves and keeps the reread in the order.
- [ ] AC-6: Both screens meet the UX floor (`docs/04-design.md` § 10): the tag is text, not colour alone; rows keep their height and 44px targets on the phone; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Counting a reread in Someday or in any To read total.
- The plan page and rail, which draw rereads already.

## Files likely touched

- `src/db/queries.ts`: `quarterShelf`, `booksUpNext`
- `src/db/writes.ts`: `saveBookStatusIn` and its undo
- `src/components/PlanShelf.tsx`, `src/components/BetweenBooks.tsx`, `src/app/books/status/page.tsx`
- `design/mockups.html`
- `test/plan-reread.test.ts`, `test/books-dashboard.test.ts`, `test/status.test.ts`, `test/e2e/plan-reread.spec.ts`

## Verification

- Automated: `test/plan-reread.test.ts` (the reads, the moves off Read, their undo), `test/books-dashboard.test.ts` (the offer), `test/e2e/plan-reread.spec.ts` at 390px.
- Manual: in `npm run dev`, plan a Read book for this quarter → expected: it is in Up next on the dashboard and on Status, tagged *Reread*.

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
