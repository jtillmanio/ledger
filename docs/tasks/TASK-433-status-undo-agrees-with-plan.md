---
id: TASK-433
title: 5.67 A status undo never leaves a plan row that disagrees with the book
status: Ready
depends_on: [TASK-314]
size: S
model: opus
autonomy: attended
ui: false
lane: books
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-433 — 5.67 A status undo never leaves a plan row that disagrees with the book

## Goal

Undoing a status change is refused when the plan has moved on since, so the plan never says something untrue about a book.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.67 (M17). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The function:** `undoBookStatus` (`src/db/book-status-writes.ts`). It looks at the plan when the book goes back to no status, Unlisted or Parked, and when it has plan rows to put back. The two cases here fall between.
- **Case 1**, back to Read with a plain row planned since. When the To read called off a planned reread, the check for rows to put back looks only for the same period or another reread, so a plain row in Q2 passes. A row that was there **before** the write must not refuse it: a Read book keeps rows for reads finished where they were planned (5.26).
- **Case 2**, back to To read or Reading while a `reread` row exists.
- The check reads the plan under the plan lock, taken after the book's lock, as the function does now. Every refusal comes before the first write: returning false later would still commit.
- No date and no column changes. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a Read book with a reread planned in 2027-Q1 is set to To
read, then planned in 2027-Q2; undoing the To read is refused and the book
is still To read with one plan row, in Q2. A To read book is finished and a
reread planned in 2027-Q2; undoing the finish is refused and the book is
still Read with that reread. With nothing planned in between, both undos
work as today.
- [ ] AC-2: Given a Read book with a plain row from a read finished in 2026-Q4, set to To read and undone with nothing planned between, it is Read again and that row is still there.
- [ ] AC-3: Given a To read book finished, a reread of it put On deck, then the finish undone, the undo is refused; the same for a book that was Reading or Listening.
- [ ] AC-4: Given a finish that put another book On deck, a refusal for this reason leaves that book On deck.
- [ ] AC-5: A refused undo answers 409 with the sentence a changed plan already gives (6.70), and every table reads as it did before.

## Out of scope

- Repairing books already left this way.
- Undoing a plan move, or an add.

## Files likely touched

- `src/db/book-status-writes.ts` (`undoBookStatus`)
- `test/plan-reread.test.ts`

## Verification

- Automated: `test/plan-reread.test.ts`, with every case above; the existing undo tests pass unchanged.
- Manual: finish a book, plan its reread, then press the finish's *Undo* if it is still showing → expected: it says why it can't.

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
