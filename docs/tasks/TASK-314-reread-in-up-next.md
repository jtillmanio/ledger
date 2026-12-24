---
id: TASK-314
title: 5.32 Show a planned reread in Up next
status: Review
depends_on: [TASK-173, TASK-220]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 6d27e21a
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

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a Read book with a reread planned in the quarter you're in
is listed by `quarterShelf` and `booksUpNext` at its place in the
quarter's order, marked a reread, and is not counted in Someday. In the
browser (0.11) at 390px, the books dashboard's *Up next* and
`/books/status`' Up next show it tagged *Reread*.
- [x] AC-2: Given a reread first in this quarter and nothing in hand, *Between books* offers it, and starting it makes the book Reading and keeps its earlier read.
- [x] AC-3: Given a Read book with a reread planned second of three in a quarter, when it is set to DNF, then its plan row is gone and the other two are 1 and 2; Undo puts all three back in order.
- [x] AC-4: Given a planned reread started with *Read again*, its plan row stays, as today.
- [x] AC-5: Given a reread shown in a quarter on Status, reordering the quarter's rows saves and keeps the reread in the order.
- [x] AC-6: Both screens meet the UX floor (`docs/04-design.md` § 10): the tag is text, not colour alone; rows keep their height and 44px targets on the phone; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- Decision: setting a Read book to To read or DNF takes its planned reread off the plan (amends D-206) → docs/review/decisions.md § D-274 (approved at plan)
- `docs/03-data-model.md` said a quarter's reread waits for 5.32, and `.claude/rules/schema.md` didn't say which moves take the row out → docs/03-data-model.md § 3. Views and .claude/rules/schema.md (approved at plan)
- A reread already started (Reading) and then set to DNF or To read keeps its quarter or year row, as any planned book does (approved at plan) → not tracked: accepted, and recorded in D-274
- A reread left in a quarter that ended now shows under that quarter in Status' *Up next*, and the quarter's review doesn't list it yet → docs/tasks/TASK-316-quarter-close-rereads.md § Context
- Two status undos can leave a plan row that disagrees with the book: To read's, after the book was planned in another period, and a finish's, after a reread was planned → docs/05-roadmap.md § 5.67 (new)
- Reread rows left on To read or DNF books by moves made before this change aren't cleaned up: deleting them is yours to decide → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- No committed test presses *Start* on an offered reread, so the page passing the book's status to the thumb bar is unproven (test-auditor). A throwaway browser test on this branch showed the toast *Was read* and an Undo that restores everything → not tracked: accepted, one line, and the thumb bar's half is in `test/thumb-bar.test.tsx`

## Plan

_Approved by the owner at the start, "approve plan with recommendations" (2026-12-23)._

**What a status write does to a Read book's planned reread** (its `reread` row, in a quarter, a year or On deck), in the write's transaction, the period closing up, `unplanned` holding the place for the undo:

| From Read to | The reread row |
|---|---|
| To read | goes (new): it would show as a plain To read book |
| DNF | goes (new): it would hide and still hold a place |
| Reading, Listening (*Read again*) | stays in a quarter or a year (5.26), goes from On deck (5.39), as today |
| Read (a re-date) | stays, as today |
| Parked, Unlisted | can't happen: both writes refuse a Read book (`PARKS_FROM`, `UNLISTS_FROM`) |

A row without `reread` (planned there and finished) is never touched.

**Steps**

1. Tests first: the reads, the moves off Read and their undo, the offer, the two components.
2. `queries.ts`: one shared rule, *still to read there* (To read, or Read with a `reread` row), in `quarterShelf` (answers `reread`), `keepGoing`'s offer and `booksUpNext` (quarters and the year lane; Someday's count unchanged).
3. `writes.ts`: the *Read again* block covers To read and DNF at any period. `undoBookStatus` already restores `unplanned` and refuses once the book has a planned reread again.
4. `api/progress/book/route.ts`: the undo's check accepts one reread row on a To read or DNF change from Read; anything else is still a 400.
5. Screens: the grey *Reread* tag on `PlanShelf`'s card (under the title), *Between books*' offer and Status' quarter rows (`PlanQuarter`, beside the title so a long one never clips it), whose control starts from Read. The thumb bar's *Start* on a reread says *Was read*.
6. `design/mockups.html` § `bdash` and § `status` redrawn, with notes; the three "waits for 5.32" comments and the docs below corrected.
7. Browser: the Check and a reorder at 390px in `plan-reread.spec.ts`; the existing 5.39 floor test also carries a quarter reread, so no page visit is added at the other widths.

**Files not in *Files likely touched***: `src/app/api/progress/book/route.ts` (step 4), `src/components/PlanQuarter.tsx` (Status draws its quarter rows there, so `status/page.tsx` needs no change), `src/components/ThumbBar.tsx` and `src/app/books/page.tsx` (step 5), `src/app/globals.css` (the title-and-tag line), `etl/views.sql` and `etl/test_views.sql` (comments only), `docs/03-data-model.md`, `.claude/rules/schema.md`, `docs/review/decisions.md`.

**Tests**

- AC-1: `plan-reread.test.ts` "5.32 …: the shelf and Up next list it"; `plan-reread.spec.ts` "Check (5.32)".
- AC-2: `books-dashboard.test.ts` "Between books offers a reread"; starting it is `plan-reread.test.ts` (AC-4's).
- AC-3, AC-4: `plan-reread.test.ts` "a move off Read".
- AC-5: `plan-reread.spec.ts` "Check (5.32)" (Move up), `plan-reread.test.ts` (the order saved).
- AC-6: `plan-reread.spec.ts` floor test, and ui-verifier's screenshots.

**Added while building** (AC-6): a quarter row’s ⋯ on Status was 32px on the phone; it is 44px now, by On deck’s rule in `globals.css`. `test/thumb-bar.test.tsx` covers the bar’s *Start* on a reread.

**Size**: over 8 files, kept whole: each change is a few lines of one behaviour, and the reads without the write (or the reverse) would show a wrong row. No schema change.

**Risks**: `src/db/` runs every browser area in CI; the owner has approved `e2e-growth`.

## Review log

Verify R1 FAIL (4 mockup index line-range tests) → fixed | CI R1 FAIL (the same 4; 10/10 e2e passed) | Verify R2 FAIL (`books-picked.test.ts`, 5 s timeouts: a bloated local test database, recreated) | Verify R3 PASS | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS | Drift: PR #545 conflicted in `design/mockups-index.md` → rebased on 5c801393 | after the rebase tsc, eslint, 414 tests in 10 files and `plan-reread.spec.ts` PASS; the full local chain left to CI (owner asked for a quicker merge) | UI: ui-verifier NOT RUN (a deny rule blocks the passcode in a worktree); checked by the implementing session instead, not independently: CI's screenshots at 360, 412, 768, 1024 and 1280, and a throwaway spec at 390, PASS | CI R2 PASS (tests, 10/10 e2e)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
