---
id: TASK-373
title: 6.78 The browser sends a write one way (4 of 4) — planning
status: Ready
depends_on: [TASK-372]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-373 — 6.78 The browser sends a write one way (4 of 4) — planning

## Goal

Every write in the app is sent the one way, and a component that builds its own fails a test.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 4 of 4**, and this part ticks 6.78.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `PlanSheet.tsx` has eleven calls, some of them reads, which stay. The file is guarded: read it in ranges.
- A closed quarter's refusal is put into words by `plan-open`. Keep them.
- *From PR #738 (TASK-370, 6.78):* `refusal` (`plan-open`) now takes `send`'s refusal. `RebalanceSheet.tsx` still holds a `Response`, so it reads the body itself where it calls `refusal`: that goes when it calls `send`. Its own `send` hides the import. `undoError(res)` in `src/lib/undo-refusal.ts` goes once nothing holds a `Response`; `refusedUndo` stays.

*From PR #741 (TASK-372, 6.78):*

- `send` takes `PUT` too (`PlanRecipe` sends one).
- A refusal doesn't throw, and TypeScript notices a missing `!res.ok` only where the body is read as its success type: not on an undo or a write whose answer is ignored.
- A file's own `send` hides the import: rename it first. A 2xx that isn't JSON throws.
- A helper that both reads and writes has to split: the `GET` stays a plain `fetch` with no `content-type` and no `JSON.stringify`, or the list still counts the file.
- Tests the audit needed: a 500 case doesn't cover a refusal; for each status a file singles out, also give **another** status the route's words and check they don't show, or a widened condition passes.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part empties the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [ ] AC-2: The test's named list is empty, and given a component that builds a JSON write itself the test fails and names the file.
- [ ] AC-3: A move into a quarter that is over shows the words it shows today.

## Out of scope

- Reads (`GET`).
- Splitting `PlanSheet.tsx`.

## Files likely touched

- `CarriedNotice.tsx`, `CloseRows.tsx`, `FinishSeries.tsx`, `LookBack.tsx`, `PlanDraft.tsx`, `PlanRecipe.tsx`, `PlanSheet.tsx`, `RebalanceSheet.tsx` in `src/components`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the plan component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, move a book between quarters and Undo; review a quarter that ended → expected: as before.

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
