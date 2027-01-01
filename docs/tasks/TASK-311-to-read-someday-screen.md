---
id: TASK-311
title: 5.20 To read someday: the series and the books, on one list (3 of 3) — the screen
status: Ready
depends_on: [TASK-309, TASK-310]
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-311 — 5.20 To read someday: the series and the books, on one list (3 of 3) — the screen

## Goal

Your old To-Read tab is back as one list: the series you mean to start and the single books, each one tap from being planned or started.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.20 (M17; owner intakes 2026-12-01 and 2026-12-04). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3.** Its merge ticks 5.20. TASK-309's frames settle where the list lives and how it looks: build those. TASK-310 has the read and the writes.
- **Reused:** the plan picker (`src/components/PlanPicker.tsx`, 2.3), the one-tap start (`src/components/StartBook.tsx`, 5.30), the row's cover and place line (`src/components/Cover.tsx`, `src/components/BookPlace.tsx`), and Add books as a sheet (`src/components/AddBooksButton.tsx`).
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* the list is a page of its own, `/books/to-read`, and its lines are ordered by hand. `src/components/ReorderList.tsx` has the drag, the keys and the announcements.
- **A series line opens in place:** a disclosure button with its state and count in its name.
- A new route needs its `loading.tsx` and `error.tsx`, and a row in the route table (`docs/02-architecture.md` § Routes and data access).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-37, D-210. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html`, the screen TASK-309 adds. Hard rule 6.
- *From TASK-389 (6.84, PR #756):* the new route's `error.tsx` takes Next's `retry`, not `reset`. Copy `src/app/progress/error.tsx`; `test/error-pages.test.tsx` finds the new one by itself and fails it if it calls `reset`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding *First Law* by Joe Abercrombie
puts one entry on the list and no `books` row; starting it puts *The
Blade Itself* at Someday, removes the series' own entry, and lists the
book under *First Law*. A Someday book with no series is
listed on its own, two Someday books of one series are one line naming
the series, and a book planned for 2027-Q1 or On deck is not listed. In
the browser (0.11) at 390 and 1280px, the series line opens to its books
in series order, a book's *Plan…* opens 2.3's picker, and axe passes.
- [ ] AC-2: Given a book on the list, when it is planned for a quarter, then its line leaves (or its series' count drops by one), and the toast's Undo brings it back.
- [ ] AC-3: Given a listed series with no books, *Start* opens Add books on that series, and after its first book is added the line shows the book under the series' name.
- [ ] AC-4: Given an empty list, the empty slate shows with one primary action.
- [ ] AC-5: The list meets the UX floor (`docs/04-design.md` § 10): empty, loading and error states drawn; the disclosure says open or closed; every control named and 44px on the phone; focus returns to its opener; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Importing the old list: the owner adds those series by hand (D-296).
- Filters by genre or length: the Library has them.

## Files likely touched

- `src/app/books/` (the page TASK-309 settles, with `loading.tsx` and `error.tsx`)
- `src/components/` (new): the list and its series line
- `src/components/nav/`: its way in, if it is a page
- `src/app/globals.css`, `docs/02-architecture.md` § Routes and data access
- a component test (new), `test/e2e/to-read.spec.ts` (new)

## Verification

- Automated: a component test (lines, counts, the empty slate), `test/e2e/to-read.spec.ts` at 390 and 1280px with axe.
- Manual: in `npm run dev`, open the list, open a series, plan one of its books → expected: it leaves the list, and Undo brings it back.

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
