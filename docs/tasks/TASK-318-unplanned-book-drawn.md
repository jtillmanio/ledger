---
id: TASK-318
title: 5.45b The book in hand you didn't plan is drawn where it takes room (2 of 2) — on the strip, the rail and the list
status: Ready
depends_on: [TASK-317]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-318 — 5.45b The book in hand you didn't plan is drawn where it takes room (2 of 2) — on the strip, the rail and the list

## Goal

When a book you didn't plan is taking room this quarter, you can see it there, in grey, instead of wondering where the words went.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.45b (M17; from TASK-254, PR #470). Feature F-21. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** Its merge ticks 5.45b.
- **Three places:** the dashboard's strip (`src/components/QuarterStrip.tsx`), the plan rail (`src/components/PlanRail.tsx`, with `RailDrag.tsx`) and the plan page's quarter list (`src/components/PlanQuarterRows.tsx`). First in each, grey, its words left.
- **The Check and the entry differ on one point. Ask at plan time.** The entry says tapping it opens the book; the Check says the strip's block is *not a button*. A link to the book satisfies both: it is not a button, and it opens the book. Proposed: a link in all three places.
- `stripFrame` (`src/lib/plan-rail.ts`) lays the blocks against the room left after the unplanned book, because nothing drew it. Once it is drawn, that allowance goes, or the words are counted twice.
- **Never** draggable, offered a move, ranked, or given a hue: a book's hue marks a planned block.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, and read CI's `e2e-budget` summary.
- Decisions: D-224, D-138, D-119. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `bdash`, § `plan`; geometry in `design/Plan Rail Spec.dc.html` (protected). Hard rule 6.
- *From TASK-317 (5.45b, PR #561):* read the books with `unplannedInHand(userId, period)` (`src/db/queries.ts`): title, author, words left (null when unknown), `estimated` and the quarter, in the order to draw them. `quarterBlocks`, `planRail` and `planRows` still answer planned books only.
- *From TASK-317 (5.45b, PR #561):* a book finished unplanned doesn't join the quarter's read count, as today (settled at TASK-317's plan), so the grey row goes with the finish and *1 of 4 read* becomes *1 of 3 read*.
- *From TASK-317 (5.45b, PR #561), open question for the plan:* the Check asks `npm run test:e2e` for *Even out*'s line, but on the real date the sheet replaces that line with *Not until every quarter is open* until the middle of September (5.34b). TASK-317 proves it in `test/even-out-unplanned.test.tsx` with every quarter open. Does that clause of the Check move to `npm test` before 5.45b is ticked?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; *Even out*'s line is TASK-317's):
(proposed; the owner agrees it by merging or edits it first)
`npm run test:e2e`: with this quarter holding One (92k), Two (read, 30k)
and Three (100k), and the hero Reading with no plan row (146k), the
dashboard strip draws four blocks, the hero's first, grey and not a
button, and *1 of 4 read*; the plan rail's column for the quarter lists
the hero first and it can't be dragged; the planning page's quarter
lists four rows; *Even out*'s delta line counts the hero's 146k in the
quarter; nothing writes a `reading_plan` row.
- [ ] AC-2: Given the hero drawn on the strip, the blocks' words and the rule fall where `plan_capacity`'s planned words and capacity put them, and no words are drawn twice.
- [ ] AC-3: Given the grey row focused by keyboard, Enter opens the book, and closing its sheet returns focus to the row.
- [ ] AC-4: Given the hero finished or put down, the grey row is gone from all three places after the refresh.
- [ ] AC-5: Given an unplanned book of unknown length, the quarter list names it with no word figure, and the strip and rail draw no block for it.
- [ ] AC-6: All three meet the UX floor (`docs/04-design.md` § 10): the row says in text that it isn't planned, not by grey alone; its target is 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- *Add it to this quarter* on the grey row: the picker does that from the book.
- Books in hand in a quarter you're not in.

## Files likely touched

- `src/components/QuarterStrip.tsx`, `src/components/PlanRail.tsx`, `src/components/PlanQuarterRows.tsx`
- `src/lib/plan-rail.ts`: `stripFrame`
- `src/app/books/page.tsx`, `src/app/books/plan/page.tsx`
- `src/app/globals.css`, `design/mockups.html`
- `test/plan-page.test.tsx`, `test/e2e/books-dashboard.spec.ts`, `test/e2e/plan-rail.spec.ts`

## Verification

- Automated: `test/plan-page.test.tsx` (the list, the frame), `test/e2e/books-dashboard.spec.ts` and `test/e2e/plan-rail.spec.ts` (the Check's fixture, no drag, axe).
- Manual: in `npm run dev`, start a book you haven't planned → expected: a grey block first on the strip, and first in this quarter on the plan page.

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
