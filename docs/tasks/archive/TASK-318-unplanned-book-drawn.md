---
id: TASK-318
title: 5.45b The book in hand you didn't plan is drawn where it takes room (2 of 2) — on the strip, the rail and the list
status: Done
depends_on: [TASK-317]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: d5e00a29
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

- [x] AC-1 (roadmap **Check:**, verbatim; *Even out*'s line is TASK-317's):
(proposed; the owner agrees it by merging or edits it first)
`npm run test:e2e`: with this quarter holding One (92k), Two (read, 30k)
and Three (100k), and the hero Reading with no plan row (146k), the
dashboard strip draws four blocks, the hero's first, grey and not a
button, and *1 of 4 read*; the plan rail's column for the quarter lists
the hero first and it can't be dragged; the planning page's quarter
lists four rows; *Even out*'s delta line counts the hero's 146k in the
quarter; nothing writes a `reading_plan` row.
- [x] AC-2: Given the hero drawn on the strip, the blocks' words and the rule fall where `plan_capacity`'s planned words and capacity put them, and no words are drawn twice.
- [x] AC-3: Given the grey row focused by keyboard, Enter opens the book, and closing its sheet returns focus to the row.
- [x] AC-4: Given the hero finished or put down, the grey row is gone from all three places after the refresh.
- [x] AC-5: Given an unplanned book of unknown length, the quarter list names it with no word figure, and the strip and rail draw no block for it.
- [x] AC-6: All three meet the UX floor (`docs/04-design.md` § 10): the row says in text that it isn't planned, not by grey alone; its target is 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- `docs/04-design.md` § 6 says every block is a `<button>`; the grey one is a link, and § 14 says it again under *Plan* → docs/04-design.md § 6, § 14 (approved at plan)
- Candidate decision: how the unplanned book is drawn (a grey link, never hatched, never in a stack with planned books) → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (approved at plan; waits there for your yes)

## Plan

_Approved by the owner at the invocation, 2026-12-24 ("approve plan with recommendations", "no input needed from me"). The questions below are settled as recommended._

**Settled at plan**

- *Button or link?* A **link** to the book in all three places: not a button (the Check), and it opens the book (the entry).
- *Hatched past the rule?* **No.** The grey block stays grey wherever the rule falls: no amber hatch or ring, and no `--brand` ring on the strip when it is the hero. Amber is a decision to make, and `plan_overage` never counts this book; the overage is still the books ranked last. The figure and the planned blocks say the quarter is over.
- *Said in text.* The list row has a *Not planned* tag and *146k left*; the strip's head says *1 of 4 read · 1 not planned*; the rail's legend keys the grey block; each block's name says *words left, not planned*.
- *Which target is 44px?* The list row. A block keeps the rail's 24px floor, as every block does (`docs/04-design.md` § 6, § 10).
- *Two small ones.* Side by side and under 24px each, they fold into a grey stack of their own, a link to In flight, which lists them. Never one stack with planned books: that stack's sheet offers Move.
- *More unplanned words than a column holds (1000k).* The grey block is clipped, and the planned books fold into the +N button in the 24px left at the top.
- *Even out's clause of the Check.* On the real date the sheet draws that line only from the middle of September (5.34b), so TASK-317's `test/even-out-unplanned.test.tsx` proves it, with every quarter open. The Check's text is unchanged; the PR says which suite proves which clause.

**Steps**

1. Tests first, seen to fail.
2. `src/lib/plan-rail.ts`: `RailBook.unplanned`; `handBlocks`; `layoutColumn` draws them first, apart and never over; the names; `stripFrame` loses its allowance.
3. `PlanRail`, `BlockPopover`, `RailLegend`: the grey link, not draggable; its hover words; the key.
4. `QuarterStrip`, `PlanQuarterRows`: the unplanned books first, and their text.
5. Both pages read `unplannedInHand`.
6. `globals.css`; `design/mockups.html` (`bdash`, `plan`) and its index.
7. Browser specs: the Check's fixture, the keyboard, the floor, screenshots at each width.

**Files**

- `src/lib/plan-rail.ts`: the layout, the names, `stripFrame`
- `src/components/PlanRail.tsx`, `QuarterStrip.tsx`, `PlanQuarterRows.tsx`: the three places
- `src/components/RailLegend.tsx`, `BlockPopover.tsx` (not in *Files likely touched*): the key, the hover words
- `src/app/books/page.tsx`, `src/app/books/plan/page.tsx`: the read
- `src/app/globals.css`; `design/mockups.html`, `design/mockups-index.md` (the frames)
- `test/plan-rail.test.ts`, `test/plan-page.test.tsx`, `test/books-dashboard.test.ts`, `test/e2e/books-dashboard.spec.ts`, `test/e2e/plan-rail.spec.ts`

**Test strategy**

- AC-1: `books-dashboard.spec.ts` (the strip), `plan-rail.spec.ts` (the rail, no drag, the list, no `reading_plan` row); *Even out*'s line, `test/even-out-unplanned.test.tsx` (TASK-317)
- AC-2: `test/plan-rail.test.ts` (the frame, the layout), `test/plan-page.test.tsx` (against `plan_capacity`)
- AC-3: `plan-rail.spec.ts` (Enter, Esc, focus)
- AC-4: `test/plan-page.test.tsx` (each status), `books-dashboard.spec.ts` (✓ finished and Undo), `plan-rail.spec.ts` (put down from the row's sheet)
- AC-5: `test/plan-page.test.tsx`, `test/plan-rail.test.ts`
- AC-6: both specs (axe, contrast, targets, `--danger`, screenshots at each width)

**Risks:** the loading skeleton of the dashboard's card must keep its height, so the strip's text goes in a line that is already there. A small grey block beside a small planned one: each needs its own 24px.

**Size:** over 8 files, no schema. Kept whole: it is already the second half of a split, and the three places share one change to the rail.

**Revision 1** (while verifying): `test/query-budget.test.ts` and `docs/02-architecture.md` § 7. Each page asks one more query, `unplannedInHand`, in the wave it already has: `/books` 18 → 19, `/books/plan` 9 → 10. Raising either needs a reason in the doc, which is there. `test/books-dashboard.test.ts` needed no change.

**Revision 2** (from the spec review): keyboard focus now shows on every block of the rail and the strip. The blocks' own rings came later in `globals.css` than the focus ring and hid it, on the new grey link and grey stack as on the planned ones (AC-6). Checked in both specs.

## Review log

Verify R1 FAIL (`query-budget.test.ts`: one more read on each page → budget raised, Revision 1) → R2 PASS → R3 PASS → R4 PASS → R5 PASS | Spec R1 CHANGES (planned books above the column hatched though they fit a capacity over 1000k; a strip block's focus ring hidden) → R2 APPROVE → R3 APPROVE (the fifth lane's ring added) | Close-out check APPROVE | Audit R1 PASS (an optional assertion not taken: the page test has it) | PR review R1 no issues, but its job failed for opening no file (#563 fixes that check) | CI R1, R2 superseded by a push and a label → R3 PASS (run 51707058304, every area) | Drift R1 merge as-is

UI: ui-verifier didn't run, since it can't sign in from a worktree. The two specs' screenshots were read instead (360, 768 and 1280px, light; the dashboard at 360px in dark too), which isn't an independent check.

AC-1's *Even out* clause is proven by `test/even-out-unplanned.test.tsx` (TASK-317) in `npm test`.

No preview deployed for the heads up to c860b76d: each failed before its build, most likely because Neon's 10 branches were taken, five by other open PRs (#565 failed the same way). It deployed on c072e71c, once #559 and #563 had merged.

The worktree's test database is `ledger_test_11`, made for this task: `ledger_test_2` to `_10` were claimed by other worktrees.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 5
- Review rounds: 3
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
