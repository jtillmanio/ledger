---
id: TASK-426
title: 6.111 Adding again after an Undo works as it did the first time (1 of 2) — a run's numbers, and the new series question
status: Ready
depends_on: [TASK-371, TASK-376]
size: M
model: opus
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-426 — 6.111 Adding again after an Undo works as it did the first time (1 of 2) — a run's numbers, and the new series question

## Goal

An issue you add, take back and add again gets the number it had, and a searched issue asks a question that fits it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.111 (M21; screen audit, batch AC). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Add issues*, checked on `main` at `ef0dad9f`:
  - SA-104: an add at the end starts from `Math.max(0, ...placed.map((r) => r.sequence))` in `src/db/writes.ts`, and `placed` includes removed placements. Count from the highest live one.
  - SA-105 (owner: keep the question, change the words): `src/lib/bulk-review.ts` offers *Keep as typed* for every new series, searched or typed. A searched one says *Add as a new series*; a typed or pasted one keeps its words. `IssueSearch.tsx`'s row says *✓ Added* as soon as it is chosen.
- **TASK-080 keeps numbers as they are after a removal, on purpose.** This changes only where an add at the end starts. The write already moves every row above the insertion point up by the batch, removed ones included, so `(run_id, sequence)` stays unique: the constraint is deferred (R0-15). Prove that with a removed row at the end.
- What a removed row's restore does with its old number (a removal's *Undo* after such an add) must still work: the test covers it.
- Waiting for an answer before making a series is deliberate: keep it (the bulk-entry rule in `CLAUDE.md`).
- TASK-376 moves the comics writes, TASK-370 and TASK-371 change how the two components send.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on numbering and the series question, TASK-427 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), from a note's *Resolve*, in Add issues and in Add books:
add, press *Undo*, and what you typed or chose is back; add again, and the
message says *inbox note resolved* and the note is gone from the Inbox; an issue
added at the end of a 12-issue run, undone and added again is number 13 both
times; a searched issue from a series not in the catalog asks *Add as a new
series*, and its row doesn't say *✓ Added* until it is answered.
- [ ] AC-2: Given a run of 12 whose number 13 was removed long ago, a new issue at the end is 13, and undoing that old removal puts its issue back with no two rows sharing a number.
- [ ] AC-3: Given an add in the middle of a run, and one at the start, the numbers are as today.
- [ ] AC-4: Given a searched issue waiting for its answer, its row says it is chosen and what it waits for, and the panel, the bar and the row agree.
- [ ] AC-5: Choosing *Drop* takes the issue out of the panel and its row offers *Add* again.
- [ ] AC-6: The question and the row meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Closing holes already in a run's numbers.
- What *Undo* gives back to the page (TASK-427).

## Files likely touched

- `src/db/writes.ts` or the module TASK-376 moved it to, `src/lib/bulk-review.ts`
- `src/components/AddIssues.tsx`, `src/components/IssueSearch.tsx`

## Verification

- Automated: `test/bulk-insert.test.ts`, `test/undo.test.tsx`, `test/issue-search.test.tsx`, `test/review-table.test.tsx`.
- Manual: add an issue to the end of a run, *Undo*, add it again → expected: the same number both times.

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
