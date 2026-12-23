---
id: TASK-319
title: 5.46 A finish puts nothing On deck past a subseries you aren't following
status: Review
depends_on: [TASK-215, TASK-248]
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: approved
planned_at_commit: 27be8467
---

# TASK-319 — 5.46 A finish puts nothing On deck past a subseries you aren't following

## Goal

Finishing a book in a subseries you stepped away from no longer puts the wider series' next book On deck.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.46 (M17; from TASK-248, PR #458). Feature F-68. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The change** is in `deckNext` (`src/db/writes.ts`): today an `off` level is skipped before its books are looked at. `followFinish`, beside it, is the pattern: find the first level with a live book neither read nor DNF, and if that level is `off`, stop.
- A level with nothing left is still skipped whatever its follow, so a finished subseries hands on to its series.
- `deckNext` runs before `followFinish` and reads the follow without its lock. Keep that order and those locks.
- The doc comments on `deckNext` and `followFinish` describe today's difference and name 5.46: correct them.
- Decisions: D-226, D-224, D-218 (1). Rules: `.claude/rules/schema.md` (*A universe is a fact about the work; following is the user's choice*).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with subseries W (books 1 and 2) of series D (books 1 to 4),
nothing planned, book 1 Reading and W followed `off`, finishing book 1
places no book On deck and writes no follow; with W not followed, the same
finish follows W and puts book 2 On deck, as before; with W `off` and book
2 read, finishing book 1 follows D and puts book 3 On deck.
- [x] AC-2: Given a book in no subseries whose series is `off` with books left, finishing it places nothing On deck, as today.
- [x] AC-3: Given W `off` with book 2 left, when book 1's finish is undone, then the book's status, the follows and the plan are as they were before it.
- [x] AC-4: Given D followed `reading` by hand and W `off` with a book left, finishing book 1 places nothing On deck and leaves both follows as they were.

## Out of scope

- What a finish follows (5.41), and reread passes (TASK-320).
- The finish toast's wording.

## Files likely touched

- `src/db/writes.ts`: `deckNext`
- `test/on-deck-next.test.ts`

## Verification

- Automated: `test/on-deck-next.test.ts`: the Check's three cases and AC-2 to AC-4. A test there that expects today's fall-through changes with it.
- Manual: none beyond the tests.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The local vitest run is slow (27 minutes for 230 files, one at a time on one test database); `ledger_test_9`, `_8`, `_2` and `_2_old` also hold hundreds of thousands of leftover files, which may slow every TRUNCATE → not tracked: the owner starts it as its own work after this merges (2026-12-23), and that session proposes the roadmap entry

## Plan

Approved in advance by the owner with the /implement-task command (2026-12-23), on Claude's recommendations.

**Steps**

1. `test/on-deck-next.test.ts`: a new block with subseries W (books 1 and 2) of series D (books 1 to 4) and nothing planned; the AC-1, AC-3 and AC-4 cases with W `off` and a book left fail first.
2. `src/db/writes.ts`, `deckNext`: look for the level's next book first and skip a level with none, whatever its follow; then read the follow, and at `off` return null instead of going on to the series. Still before `followFinish`, the follow still read without its lock, `placeDecked` unchanged.
3. The doc comment on `deckNext` says it stops where `followFinish` stops. `followFinish`'s own comment already describes only itself; it gains one clause naming `deckNext` as stopping there too.

**Files**

- `src/db/writes.ts`: `deckNext` and the two comments
- `test/on-deck-next.test.ts`: the new block

**Test strategy** (all in `test/on-deck-next.test.ts`, *a finish stops at a subseries you aren't following (roadmap 5.46)*)

- AC-1: three tests, one per case of the Check
- AC-2: a book in no subseries, its series `off`
- AC-3: the finish places nothing, then its Undo leaves the status, follows and plan as before
- AC-4: D followed `reading` by hand, W `off`

**Risks**: none open. No schema, view, route or UI change. `test/follows.test.ts` already pins what the finish follows.

**Follow-ups**: none found while planning. TASK-320's Context already says what this changes for it.

## Review log

Verify R1 FAIL (test/e2e-guard.test.ts: Playwright's shared temp cache wouldn't open; 47/47 alone; the SQL and ETL suites not reached) → R2 stopped part-way, the owner sent the suites to CI | Spec R1 APPROVE (AC-2's test couldn't fail; fixed) | Schema R1 APPROVE | Audit R1 PASS | UI n/a | CI R1 PASS (run 51427930472, 9e72ad9b, every suite and all ten e2e shards)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (neither complete; CI ran the suites)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
