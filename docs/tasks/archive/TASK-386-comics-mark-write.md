---
id: TASK-386
title: 6.81 The comics mark is written in `src/db`
status: Done
depends_on: [TASK-376]
size: S
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 29d6d8f3
---

# TASK-386 — 6.81 The comics mark is written in `src/db`

## Goal

Marking an issue read or unread is written where every other write is, and works exactly as before.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.81 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-8. Decision: D-282.
- **Today** `POST` in `src/app/api/progress/issue/route.ts` deletes and inserts `issue_progress` itself. `redateIssue`, which `PATCH` calls, is already in `comics-writes.ts` (TASK-376); the mark joins it.
- **What must not change:** the read belongs to the placement (hard rule 3), only a placement the app still shows can be marked (404), `prior` is read in the same transaction as the write, and its date travels as Postgres text so that Undo is exact to the microsecond.
- The route keeps the body check, the answers and the status codes, a date Postgres can't read (400) included. `validPrior` moves with its type.
- TASK-354 (6.64) strengthens these tests. Better after it.
- Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
`npm test`: a test fails when a route under `src/app/api/progress` writes a table
itself, and the issue-progress route tests pass with their expected answers
and status codes unchanged.
- [x] AC-2: Given a read dated to the microsecond, marking it unread and undoing gives back the same `completed_at` and precision.
- [x] AC-3: Given a placement removed from its run, or whose issue or run is deleted, marking it read answers 404 and writes nothing.

## Out of scope

- What a mark does, and its date rules.
- Range marking, which is already in `src/db`.

## Files likely touched

- `src/app/api/progress/issue/route.ts`, `src/db/comics-writes.ts`
- `test/placement-progress.test.ts`, and the source check beside it

## Verification

- Automated: `test/placement-progress.test.ts`; the source check fails on today's code; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark an issue read, Undo, mark it again, change its date, Undo → expected: each step as before.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-394 has to start a stopped run again inside each mark's own transaction, and needs to know the one tick is now `markIssue` → `docs/tasks/TASK-394-stop-a-run-storage.md` § Context
- The source check reads imports, so a progress route that opened a Postgres client of its own would pass it → not tracked: only `src/db/index.ts` imports the client, and a second one would stand out in review

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `29d6d8f3`._

### Steps

1. **The source check first**, in `test/module-boundaries.test.ts`, which already reads every import in `src/` from the syntax tree, in any spelling. A route can write a table only with the connection, so the rule is: no file under `src/app/api/progress` imports a value from `src/db/index.ts` (`db`, `sql`, the tables). It fails now, naming the issue route. With made-up cases: each spelling caught (named, renamed, namespace, relative, lazy), a type import and a `src/db` module not, nor another folder's route (`/api/export` reads through `sql`).
2. **One test more for AC-2** in `test/placement-progress.test.ts`: a read at a fixed `…07.123456` with precision `approximate`, unmarked and undone. Today's test uses `now()`, whose microseconds are not chosen. It passes before the move and after it.
   And one for AC-1, from the plan check: the four refusals' own words, which no test read.
3. **`src/db/comics-writes.ts` gets the write**, statements unchanged:
   - `markIssue(userId, placementId, restore?)`: the check that the placement, its issue and its run are live, then the one transaction that reads `prior` `FOR UPDATE` and inserts. Answers `{ prior }`, or null when there is no such placement, as `redateIssue` does.
   - `unmarkIssue(userId, placementId)`: the delete, answering the row it took.
   - `isIssuePrior`: `validPrior`, with its two constants, beside `IssuePrior`, which the route's own `Prior` copies and which replaces it.
   - `redateIssue` keeps its statements; it only shares the two-column `prior` selection.
4. **The route keeps** the session check, the body check and its two messages, every status code, and the 400 for a date Postgres can't read (`BAD_DATE`, `pgCode`): what an error means to the caller is the route's. The order of the checks doesn't change.
5. The touched suites, then `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`. Close-out: 6.81 ticked, its `docs/06-tasklist.md` row, `Done`, archived.

### Files

- `src/app/api/progress/issue/route.ts`, `src/db/comics-writes.ts`
- `test/module-boundaries.test.ts` (the source check; not in *Files likely touched*, which says "the source check beside it": the import reader is here), `test/placement-progress.test.ts`

All level 2 or below. No schema, no migration, no screen.

### Tests

| AC | Proof |
|---|---|
| AC-1 | `test/module-boundaries.test.ts` "no route under src/app/api/progress takes the database connection, so none writes a table itself (6.81)", failing before step 3, and its made-up cases; `test/placement-progress.test.ts`, `test/reading-log.test.ts`, `test/dates-eastern.test.ts`, `test/spine-marks.test.tsx`: no existing test changes |
| AC-2 | `test/placement-progress.test.ts` "untick then undo restores an exact now() read to the microsecond", and the new "… a read dated to the microsecond, with its precision" |
| AC-3 | `test/placement-progress.test.ts` "will not mark a placement removed from its run" and "will not mark a placement whose %s is removed, and writes nothing" (issue, run) |

AC-2 and AC-3 are behaviour that must not change, so their tests pass before the move too. They are shown to bite by breaking the moved code (a `Date` for the text; each of the three `deleted_at` conditions taken out) and seeing them fail.

**Test-audit findings:** none open. `U4-mark-dead-issue` and `U4-mark-dead-run` have their `Fixed:` lines (PR #649). The open ones on `comics-writes.ts` (`U4-queue-restore-again`, `U4-queue-lock`) are in functions this doesn't change.

### Risks

- *The most used write in comics.* Nothing in it is rewritten: the live check stays before the transaction, where it is now.
- *How a read's date is written* is on the *Owner merges* list when it changes. It doesn't here: the same `::timestamptz` cast, the same column default.

### Follow-ups found while planning

- TASK-394 has to start a stopped run again inside every mark's own transaction: it needs to know the one tick is `markIssue`, whose live check is outside its transaction → `docs/tasks/TASK-394-stop-a-run-storage.md` § Context

## Review log

Plan check R1 PASS (a separate agent) | Verify R1 PASS | Schema R1 APPROVE | Spec R1 APPROVE (one gap noted, closed: the source check covers the schema file too) | Audit R1 PASS (its note on an existing read's date closed with one assertion) | Close-out check APPROVE | Verify R2 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
