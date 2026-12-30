---
id: TASK-316
title: 5.35b A planned reread left in a quarter that ended is reviewed too
status: Ready
depends_on: [TASK-213, TASK-214, TASK-220]
size: M
model: opus
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-316 — 5.35b A planned reread left in a quarter that ended is reviewed too

## Goal

A reread you planned and never started is part of the quarter's review, so it isn't left behind in a quarter that is over.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.35b (M17; from TASK-214, PR #420). Feature F-23. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The entry is older than 5.39. Stop and ask at plan time.** It leaves out *On deck* because On deck "takes no reread" (5.26). Since 5.39 (TASK-220, D-218 (4)) it does. The Check still says *Next quarter* and *Someday* only, and it is the contract: build those two unless the owner edits the Check. *Park* stays out either way, since a Read book can't be parked.
- **The read** is `quarterClose` (`src/db/plan-queries.ts`): `decide` and `due` take `status = 'to_read'` alone. A row needs to say it is a reread, so the screen offers the right verbs and the tag.
- **The write** is `decideLeftover` (`src/db/plan-quarter-writes.ts`), To read only today; the route is `src/app/api/plan/close/route.ts`. It refuses a verb a reread can't take, writing nothing.
- `planMove` keeps `reread` between quarters. *Next quarter* also counts on the ended quarter's record (`countCarried`, 5.62), and its undo takes it off.
- **The rows** are `src/components/CloseRows.tsx`, used by the review sheet and by the planning sheet's *Left from Q4*; the due line and the Inbox row read `due`.
- Size M, not the roadmap's S: the read, the write and the rows.
- *From TASK-314 (5.32, PR #548):* a reread left in a quarter that ended is on Status' *Up next* now (`booksUpNext` in `src/db/book-status-queries.ts`, `STILL_TO_READ` in `src/db/library-queries.ts`), under that quarter, until it is decided here. *Someday* should take it off that list too.
- Decisions: D-210 (3), D-206, D-218 (4), D-256. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan`.
- *Settled in the lanes PR, so don't ask again:* build what the Check says, *Next quarter* and *Someday*. *On deck* isn't offered.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with today 2027-01-01 and a Read book R with a planned reread
in 2026-Q4 that hasn't started, the review is due and lists R with
*Next quarter* and *Someday* only; *Next quarter* puts R's reread at the
end of 2027-Q1 with `reread` kept and its Undo puts it back; *Someday*
removes its plan row and leaves it Read. In the browser (0.11) at 390 and
1280px: R's row shows two buttons, each with an Undo; nothing resolves to
`--danger`; axe passes.
- [ ] AC-2: Given R decided *Someday*, its Undo puts the row back in 2026-Q4 at its place with `reread` still set.
- [ ] AC-3: Given a request to park R, the route refuses it and R's plan row is unchanged.
- [ ] AC-4: Given R started before the quarter ended, it is carried as a book in hand and is not listed to decide, as today.
- [ ] AC-5: Given R is the only book left, the dashboard's line and the Inbox row show it as due, and both go once it is decided.
- [ ] AC-6: R's row meets the UX floor (`docs/04-design.md` § 10): tagged *Reread* in text, each button named for the book, 44px on the phone, focus moving to the next row; screenshots at each `ui.viewports` width.

## Out of scope

- Rereads left in quarters before the one that just ended.
- The To read books' four verbs.

## Files likely touched

- `src/db/plan-queries.ts`: `quarterClose`
- `src/db/plan-quarter-writes.ts`: `decideLeftover`
- `src/app/api/plan/close/route.ts`
- `src/components/CloseRows.tsx`
- `design/mockups.html`
- `test/quarter-close.test.ts`, `test/close-rows.test.tsx`, `test/e2e/quarter-close.spec.ts`

## Verification

- Automated: `test/quarter-close.test.ts` (due, both verbs, undo, the refusal), `test/close-rows.test.tsx` (two buttons, the tag), `test/e2e/quarter-close.spec.ts` with axe.
- Manual: none beyond the tests: the review opens only once a quarter has ended.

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
