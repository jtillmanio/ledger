---
id: TASK-367
title: 6.77 Every route reads its body the same way (1 of 3) — the music, watch and Parked routes
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: b1d10a97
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves it for the music, watch and Parked routes, with every other route on the test's named list; TASK-368 empties the list):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [x] AC-2: Given a body that isn't JSON, `null`, a list or a text, each write route here answers the status and message it answers today, and writes nothing.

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

- `jsonValue` is there for a route that answers `null` or a body that isn't JSON apart from `{}`; the source test finds a private reader only on a parameter called `req` or `request`; and it covers part of TASK-368's AC-3 already → docs/tasks/TASK-368-other-route-bodies.md § Context

## Plan

_Approved by the owner in advance ("approve plan with recommendations"), 2026-12-27. Built in an Opus session, though the task says sonnet: the owner asked for no stops._

**Steps**

1. `test/bad-body.test.ts`: pin today's status and message for every write route here, sent no body, a body that isn't JSON, `null`, a list and a text (AC-2). It passes on today's code, and must still pass after the move.
2. Same file: a source test that fails when a route has its own refusal or body reader (AC-1). Routes TASK-368 moves are on a named list that must match exactly, so a route fixed or added shows up.
3. `src/lib/api-body.ts`: add `jsonValue`, the parsed JSON or `undefined` when the body isn't JSON. `jsonBody` is built on it.
4. Move the 18 routes to `bad` and `jsonBody`. Four read with `jsonValue`, because `jsonBody`'s `{}` would change their answer: `watch/seasons` (`{}` checks every show, `null` is refused), `music/status` and `watch/status` (a POST that isn't an object has its own message, a list another), `parked/review` (not JSON has its own message).

**Files**: the 18 routes under *Files likely touched*, `test/bad-body.test.ts`, and `src/lib/api-body.ts` (not in that list; step 3).

**Test strategy**

- AC-1: `test/bad-body.test.ts` "no route has its own refusal or body reader, but the ones still to move" and "names a route's own refusal or body reader, and nothing in a route that uses the shared ones"; the watch, music and Parked suites unchanged.
- AC-2: `test/bad-body.test.ts` "answers it as it always has, and writes nothing", one per route and method.

**Test-audit findings**: none open on these files (U8-music-401 is fixed).

**Risks**: a route whose answer changes in silence; step 1 is written first for that.

**Size**: 20 files, small edits, no schema or UI. Already one of three.

**Follow-ups**: TASK-368 needs to know about `jsonValue`.

## Review log

Verify R1 PASS (6,241 vitest, SQL, ETL, tsc, lint) | Spec R1 APPROVE | Audit R1 PASS | Schema n/a | UI n/a | Follow-ups check APPROVE | Drift R1 update first (behind 2; test/db-source.ts) → rebased, no conflict | short check PASS | CI R1 PASS (run 52171716686, 10 of 10 shards) | Vercel R1 rate limited → R2 PASS on 4d49e924 (empty commit)

Break check: `jsonBody` in the four `jsonValue` routes fails 6 tests, at least one per route.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
