---
id: TASK-368
title: 6.77 Every route reads its body the same way (2 of 3) — the books, plan, comics and shared routes
status: Done
depends_on: [TASK-367]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: e4855982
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part empties the named list, except an exception the test explains):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [x] AC-2: Given a body that isn't JSON, `null`, a list or a text, each write route here answers the status and message it answers today, and writes nothing.
- [x] AC-3: Given a route with its own `bad` or body reader added, the test fails and names the file.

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

- Four read-only plan routes (`plan/filters`, `look-back`, `search`, `suggestions`) and `progress/issue` write some 400s inline instead of calling `bad` → not tracked: they define no copy of their own, which is what the Check forbids, and answer the same JSON; whoever next edits one can use `bad`
- The source test finds a refusal named `bad` or written `{ error }`, not one by another name written `{ error: message }` → not tracked: the Check asks for a route's own `bad`, and a wider pattern would also catch the inline 400s above

## Plan

_Approved by the owner in advance ("approve plan with recommendations"), 2026-12-28. Built in an Opus session, though the task says sonnet: the owner asked for no stops._

**Steps**

1. `test/bad-body.test.ts`: record what the old code answers each body-reading method here (no body, not JSON, `null`, a list, a text) and pin it in `ANSWERS` (AC-2). It passes on today's code and must still pass after the move. The "JSON that isn't an object" check drops its folder filter, so every route is in it.
2. Move the routes to `bad` and `jsonBody`, inline `{ error }` 400s in the same files included. A 400 that carries another field (`reason`, `field`) stays as it is. Three routes read with `jsonValue`, because `{}` would change their answer: `books/backfill` (`{}` is a dry run), `plan/recipe` and `settings` (their own message for a body that isn't JSON).
3. `calibre/sync` keeps its gzip reader, as the one named exception; its refusal is `bad`.
4. `STILL_TO_MOVE` becomes the list of exceptions, each with its reason (AC-1). `ownCopies` also finds a reader on a `Request` parameter of any name (AC-3).

**Files**: the 31 routes under *Files likely touched*; `test/bad-body.test.ts`; not in that list: `test/settings.test.tsx`, `test/metron-search.test.ts` and `docs/review/test-audit.md` (the audit findings).

**Test strategy**

- AC-1: `test/bad-body.test.ts` "no route has its own refusal or body reader, but the named exceptions"; the books, plan, shelves, comics and settings suites pass unchanged.
- AC-2: `test/bad-body.test.ts` "answers it as it always has, and writes nothing", one per route and method.
- AC-3: `test/bad-body.test.ts` "names a route's own refusal or body reader, and nothing in a route that uses the shared ones"; and by hand, a route given its own copy fails the source test by name.

**Test-audit findings**: P5-settings-401 (`test/settings.test.tsx`) and U4-metron-401 (`test/metron-search.test.ts`), a signed-out request answers 401. U2-draft-route-drop is in the draft's GET, which this doesn't change.

**Risks**: a route whose answer changes in silence; step 1 comes first for that. `plan/decked` parses inside its `try`, so check a bad `decked` can't throw once it is outside.

**Size**: over 8 files, small edits, no schema or UI. Already one of three.

**Follow-ups**: none at plan.

## Review log

Verify R1 PASS (6,373 vitest, SQL, 446 ETL, tsc, lint) | Spec R1 APPROVE | Audit R1 PASS | Schema n/a | UI n/a | Follow-ups R1 APPROVE | Drift R1 merge as-is | CI R1 PASS (run 52231626153) | Vercel R1, R2 rate limited | Drift R2 update first (conflict in api/inbox) → rebased, both changes kept | Verify R2 PASS (6,388 vitest, SQL, 446 ETL, tsc, lint) | CI R2 PASS (run 52245828475, 10 of 10 shards) | Vercel R3 PASS on 9930cc2b | Drift R3 merge as-is

Break check: an unreadable body read as an empty object in the three jsonValue routes, both sign-in guards removed, and a private refusal and reader added to queue fail 8 tests, each the one meant for it.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
