---
id: TASK-319
title: 5.46 A finish puts nothing On deck past a subseries you aren't following
status: Ready
depends_on: [TASK-215, TASK-248]
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with subseries W (books 1 and 2) of series D (books 1 to 4),
nothing planned, book 1 Reading and W followed `off`, finishing book 1
places no book On deck and writes no follow; with W not followed, the same
finish follows W and puts book 2 On deck, as before; with W `off` and book
2 read, finishing book 1 follows D and puts book 3 On deck.
- [ ] AC-2: Given a book in no subseries whose series is `off` with books left, finishing it places nothing On deck, as today.
- [ ] AC-3: Given W `off` with book 2 left, when book 1's finish is undone, then the book's status, the follows and the plan are as they were before it.
- [ ] AC-4: Given D followed `reading` by hand and W `off` with a book left, finishing book 1 places nothing On deck and leaves both follows as they were.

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
