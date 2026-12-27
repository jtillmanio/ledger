---
id: TASK-366
title: 6.75 The rating, free-id and whole-number rules have one home (2 of 2) — the free id and the whole number
status: Done
depends_on: [TASK-365]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: e74b0acb
---

# TASK-366 — 6.75 The rating, free-id and whole-number rules have one home (2 of 2) — the free id and the whole number

## Goal

Choosing an unused id, and checking that a number fits the database, are each written once.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.75 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-4. Decision: D-282. Findings: `docs/review/tech-debt.md` § TD-11 and § TD-14.
- **Split, 2 of 2**, and this part ticks 6.75.
- **Two ways of freeing an id, on purpose:** `-2`, `-3` and so on (`franchise-writes.ts`, `title-shelf-writes.ts`, `watch-view-writes.ts`, `writes.ts` in two places) and a repeated `-x` (`src/lib/issue-slug.ts`, `music-catalog.ts`, `writes.ts` in one). An id is stored and linked to, so **each caller keeps the way it has.** They go in `src/lib/issue-slug.ts`.
- **The largest integer** (2147483647) is typed out in about 20 files: `grep -rnE '2_?147_?483_?647' src`. One module holds the number and the check for a row id (1 or more). Checks that differ (0 allowed, text allowed) keep their own rule and use the number.
- `src/lib/hardcover.ts`, `tmdb.ts` and `musicbrainz.ts` each check the same way under their own name; use the shared one.
- Over eight files because the number is typed in so many; each edit is one line.
- Best before 6.79, which moves the code in `writes.ts`. If that has started, the callers are in the modules `docs/review/db-split-map.md` names.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; TASK-365 proved the rating clause; this part proves the rest):
`npm test`: a test fails when a second copy of any of the three rules is written
in `src/`; no music file imports from a watch module; and the status, shelf,
franchise, view, artist and add tests pass with their expected values
unchanged.
- [x] AC-2: Given ids `a` and `a-2` taken, the numbered way answers `a-3`; given `a` and `a-x` taken, the other answers `a-x-x`; and with `a` free both answer `a`.
- [x] AC-3: Given the row-id check, 1 and 2147483647 are accepted, and 0, -1, 1.5, 2147483648, "1" and null are refused.

## Out of scope

- Changing any stored id, or which way a caller frees one.
- The longest allowed book id (TD-35).

## Files likely touched

- `src/lib/issue-slug.ts`; `src/lib/row-id.ts` (new)
- `src/db/writes.ts`, `franchise-writes.ts`, `title-shelf-writes.ts`, `watch-view-writes.ts`, `music-catalog.ts`, `music-writes.ts`, `watch-writes.ts`, `watch-queries.ts`, `queries.ts`
- the routes and `src/lib` files the grep above lists
- `test/shared-rules.test.ts`

## Verification

- Automated: `test/shared-rules.test.ts` fails on today's code; the add, shelf, franchise, view and artist suites pass unchanged; `npm run test:no-e2e`.
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A list position sent to the plan, queue and shelf routes has no upper limit → not tracked: no error can follow, since each write clamps it to the list's length first, or only sorts by it (the even-out undo)
- `isId` in `src/db/calibre-sync.ts` checks a Calibre id with no upper limit → not tracked: the ids are Calibre's own small numbers, sent only by the owner's `npm run calibre:sync`
- The source tests can't see every way to write a copy (an awaited query per try, `.some`, `Math.trunc`) (test-auditor) → not tracked: accepted as a limit of reading source with patterns; the usual spellings are covered

## Plan

Approved by the owner in the session's opening request (2026-12-27: "approve plan with recommendations"), which also
asked for no further input: the task is `model: sonnet` and ran on Opus.

**Steps**

1. Tests first, in `test/shared-rules.test.ts`: the two ways of freeing an id (AC-2), the row-id check (AC-3), and a
   detector for a second copy of each rule (AC-1). They fail on the code as it is.
2. `src/lib/row-id.ts` (new): `INT_MAX` and `isRowId`. `src/lib/issue-slug.ts`: `freeIdNumbered` and `freeIdX`.
3. Each id loop calls the helper for the way it already has. Each caller keeps its own query for the ids in use.
4. Each integer check calls `isRowId`; one that differs (0 allowed, text allowed, a cap passed in, SQL) uses `INT_MAX`.

**Files**

- `src/lib/row-id.ts` (new), `src/lib/issue-slug.ts`: the homes.
- Ids: `src/db/writes.ts`, `franchise-writes.ts`, `title-shelf-writes.ts`, `watch-view-writes.ts`, `music-catalog.ts`, and
  `src/db/calibre-sync.ts` (not in "Files likely touched": `freshId` is another `-x` loop, which asked the database once
  per try; it reads the taken ids in one query now and answers the same id).
- Numbers: `src/db/writes.ts`, `franchise-writes.ts`, `music-writes.ts`, `watch-writes.ts`, `queries.ts`,
  `watch-queries.ts`; `src/lib/book-items.ts`, `hardcover.ts`, `inbox.ts`, `musicbrainz.ts`, `tmdb.ts`; the routes
  `books/owned`, `books/search/list`, `calibre/decide`, `listen-queue`, `progress/book`, `progress/book/rank`,
  `progress/book/read`, `progress/issue`, `progress/range`, `runs/[runId]/issues`, `watch/status`, `watch/titles`.
- `test/shared-rules.test.ts`.

**Test strategy**

- AC-1: `shared-rules.test.ts` "one home for each rule"; the music clause is `test/module-boundaries.test.ts` (TASK-365);
  the status, shelf, franchise, view, artist and add suites pass with no edit to them.
- AC-2: `shared-rules.test.ts` "a free id (AC-2)". AC-3: `shared-rules.test.ts` "a row id (AC-3)".

**Test-audit findings:** none open on a function this changes.

**Risks:** an id is stored and linked to, so a caller given the other way would change ids; the suites for each caller pin
its way. The size is one-line edits (Context), so no further split.

## Review log

Verify R1 FAIL (`test/db-reset.test.ts`, 2: vitest's two projects were run as two processes, and the first to exit turned autovacuum back on) → R2 PASS (`npm test` whole, 6171 tests; tsc, lint, tokens, migrations, views and ETL passed in R1)
Spec R1 CHANGES (AC-1: the source tests missed common spellings of a copy) → R2 APPROVE, its optional point taken | Schema R1 APPROVE
Verify R3 PASS (6179 tests, after the wider patterns) | CI R1 PASS (49b4dae0, every browser shard)
Audit R1 PASS | its recommendation taken: a third holder in the Calibre test, seen failing without the query's wildcard
Verify R4 PASS (96f92255, 6180 tests) | Close-out check R1 APPROVE, one command name corrected
CI R2 PASS (da9049fd, every browser shard) | accepted
Schema not re-run: nothing it covers changed since it approved | UI not run: nothing on screen changes
Test-audit findings: none open on a function this changes
The session ran on Opus, not the task's `sonnet`: the owner asked for no stops

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2
- First-pass AC FAILs: 1
- Plan revisions after approval: 0
