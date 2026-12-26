---
id: TASK-367
title: 6.77 Every route reads its body the same way (1 of 3) — the music, watch and Parked routes
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-367 — 6.77 Every route reads its body the same way (1 of 3) — the music, watch and Parked routes

## Goal

The music and watch routes refuse a bad request through one shared helper, so the music routes still to come don't copy a private one.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.77 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282. Finding: `docs/review/tech-debt.md` § TD-29.
- **Split, 1 of 3.** TASK-368 is every other route; TASK-369 moves each undo's check beside its type, and ticks 6.77.
- **Use** `jsonBody` and `bad` from `src/lib/api-body.ts` (6.16), as `src/app/api/progress/` does.
- `jsonBody` answers `{}` for anything that isn't an object. Most routes here read `null` instead and refuse it, so check each route that a missing body, `null`, a list and a text still get the answer they get today.
- Over eight files because every route has its own copy; each edit is a few lines.
- TASK-360 (PR #630) edits `parked/watch` and `watch/status`. Start after it merges.
- Before the music routes to come: TASK-235, 247, 268, 269, 274 and 276.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves it for the music, watch and Parked routes, with every other route on the test's named list; TASK-368 empties the list):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [ ] AC-2: Given a body that isn't JSON, `null`, a list or a text, each write route here answers the status and message it answers today, and writes nothing.

## Out of scope

- Every other route (TASK-368).
- Checks on an undo's change (TASK-369).
- What any route accepts or answers.

## Files likely touched

- `src/app/api/music/`: `artists`, `not-for-me`, `search`, `status`, `tracks`
- `src/app/api/watch/`: `franchises`, `franchises/[id]`, `providers`, `search`, `seasons`, `shelves`, `shelves/[id]`, `status`, `titles`, `views`, `views/[id]`
- `src/app/api/parked/`: `review`, `watch`
- `test/bad-body.test.ts` (6.16's): the source test and its named list

## Verification

- Automated: the new source test in `test/bad-body.test.ts` fails on today's code; the watch, music and Parked suites pass unchanged; `npm run test:no-e2e`.
- Manual: none; nothing on screen changes.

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
