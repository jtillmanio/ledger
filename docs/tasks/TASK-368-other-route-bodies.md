---
id: TASK-368
title: 6.77 Every route reads its body the same way (2 of 3) — the books, plan, comics and shared routes
status: Ready
depends_on: [TASK-367]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-368 — 6.77 Every route reads its body the same way (2 of 3) — the books, plan, comics and shared routes

## Goal

Every route in the app refuses a bad request through the same helper, and a new route with its own copy fails a test.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.77 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282. Finding: `docs/review/tech-debt.md` § TD-29.
- **Split, 2 of 3.** TASK-367 did music, watch and Parked, and left the rest on the test's named list. TASK-369 is the undo checks.
- `jsonBody` answers `{}` for anything that isn't an object. Most routes here read `null` instead and refuse it, so check each route that a missing body, `null`, a list and a text still get the answer they get today.
- Over eight files because every route has its own copy; each edit is a few lines.
- Eight routes have the same private `body()` (`listen-queue`, `queue`, `releases`, `plan`, `plan/close`, `plan/draft`, `plan/rebalance`, `plan/series`); `books/started` and `calibre/sync` name theirs `json` and `bodyOf`. `calibre/sync` is sent gzipped, so its reader stays, as a named exception.
- *From TASK-367 (6.77, PR #660):* `src/lib/api-body.ts` also has `jsonValue`: the parsed body, or `undefined` when it isn't JSON. Use it only where `{}` would change the answer, for example a route with its own message for a body that isn't JSON. TASK-367 recorded each route's answers from the old code first and pinned them in `ANSWERS` in `test/bad-body.test.ts`; do the same here.
- *From TASK-367 (6.77, PR #660):* the source test's named list is `STILL_TO_MOVE`, and "names a route's own refusal or body reader…" covers part of AC-3. Its detector (`ownCopies`) finds a reader only on a parameter called `req` or `request`, so `(r: Request) => r.json()` would pass.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part empties the named list, except an exception the test explains):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [ ] AC-2: Given a body that isn't JSON, `null`, a list or a text, each write route here answers the status and message it answers today, and writes nothing.
- [ ] AC-3: Given a route with its own `bad` or body reader added, the test fails and names the file.

## Out of scope

- Checks on an undo's change (TASK-369).
- The planning routes' shared period checks (TD-30, done in 6.56).
- What any route accepts or answers.

## Files likely touched

- `src/app/api/books/` (ten files), `calibre/`, `follows`, `inbox`, `listen-queue`, `metron/search`, `plan/` (nine files), `queue`, `releases`, `runs/[runId]/issues`, `settings`, `shelves`, `shelves/[id]`
- `test/bad-body.test.ts`

## Verification

- Automated: the source test with an empty list; the books, plan, shelves, comics and settings suites pass unchanged; `npm run test:no-e2e`.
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
