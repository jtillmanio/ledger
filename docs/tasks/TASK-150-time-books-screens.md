---
id: TASK-150
title: 0.14f The books screens that wait a second are timed and explained
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 583039d
---

# TASK-150 — 0.14f The books screens that wait a second are timed and explained

## Goal

Every books screen has a measured server time against the development database, cold and warm, and each one that takes over half a second warm has a named cause, fixed here when the fix is one query.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.14f The books screens that wait a second are timed and explained (M9 in `docs/06-tasklist.md`; Phase 0's, listed beside 0.14e; not a cutover gate). Feature F-04. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- Owner intake, 2026-11-24 (*some db calls seem to take a second*). 0.14c measures what a page costs the browser on the preview (`scripts/perf/measure.mjs`, `routes.mjs`, `budget.json`); nothing times the server's side against a real database.
- **The development database only.** Loading screens through the running app (`npm run dev`) may read the development database without asking (owner, 2026-10-09). Anything aimed at it directly (`EXPLAIN` through `psql`, a query log) is touching a database that isn't `TEST_DATABASE_URL`: the plan names it and asks first (CLAUDE.md). Production is never timed.
- **Where the time goes.** The query waves are in `src/db/queries.ts` (raw SQL, `postgres.js`, `prepare: false` for Neon's pooler); `test/query-budget.test.ts` counts each route's `sql` calls. Neon suspends an idle compute, so a cold load includes the wake: the report keeps cold and warm apart.
- **A fix here is one query or one wave.** An index is a migration and asks first; anything larger becomes a roadmap entry (Follow-ups).
- Decisions: D-158, D-160 (how the preview measures). Architecture: `docs/02-architecture.md` § Performance budget.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
`docs/perf/books-server-timing.md` lists every books route with its cold and
warm server time against development and a cause for each one over 500 ms
warm; each fix made here has a test that would have failed before it (a query
count in `test/query-budget.test.ts`, or an `EXPLAIN` assertion), and a second
run recorded in the same file shows each fixed route under 500 ms warm.
- [x] AC-2: Given `npm run dev` against the development database, when the timing script loads each books route in `scripts/perf/routes.mjs` (the book sheet, Library, Status, Plan, Shelves, Series, Top, Coming out, Add, the dashboard), then `docs/perf/books-server-timing.md` records, per route, the server time of each query wave for a cold load (after the database has sat idle past Neon's suspend) and a warm one.
- [x] AC-3: Every route over 500 ms warm has one named cause in the file, backed by its measurements: a query with its `EXPLAIN (ANALYZE)`, waves that could run as one, the database waking (cold only), or time outside the database (DB time under 500 ms, shown beside a production-build timing). *(Widened by the owner, 2026-11-30, at review: the Library's cause was none of the first three, and the roadmap Check asks only for "a cause". Was: "the query and its `EXPLAIN (ANALYZE)` output, the waves that could run as one, or the database waking (cold only)".)*
- [x] AC-4: Each fix this task makes has a test that fails before it: a lower `sql` call count for that route in `test/query-budget.test.ts`, or an assertion on the query's plan against the test database.
- [x] AC-5: The timing script reads `.env`'s `DATABASE_URL` through the app only, and refuses when the env file it is given sets `LEDGER_LIVE=true` (it is never pointed at production).

## Out of scope

- A new index or any migration (asks first; its own entry).
- Budgets in `scripts/perf/budget.json` (0.14c, 0.14e own them) and the preview's Lighthouse run.
- Timing production, or comics routes.

## Files likely touched

- `scripts/perf/server-timing.mjs` — new: loads each books route cold and warm and records the server's waves.
- `src/lib/server-timing.ts` or `src/db/index.ts` — a `Server-Timing` header (or a dev-only log) per query wave, off in production.
- `src/db/queries.ts` — the one-query fixes, if any.
- `docs/perf/books-server-timing.md` — new: the two runs and the causes.
- `test/query-budget.test.ts` — the fixed routes' counts.
- `package.json` — a `perf:server` script.

## Verification

- Automated: `test/query-budget.test.ts` (AC-3); a unit test that the timing script refuses an env file with `LEDGER_LIVE=true` (AC-4).
- Manual: `npm run dev`, wait out Neon's suspend, run `npm run perf:server` → expected: the report lists every books route with cold and warm times, and a cause beside each route over 500 ms warm.

## Follow-ups

- Every screen's first load after Neon's five-minute suspend waits about a second for the compute to wake (the intake's "a second"); whether production should keep scaling to zero is a Neon setting and a cost → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The Library ships 1.09 MB of HTML for its first 500 books (145–156 ms on the server in a production build) → not tracked: what the page weighs in the browser is 0.14c's, already budgeted (`library` in `scripts/perf/budget.json`)
- AC-3's closed list of causes didn't cover the Library's (time outside the database) → not tracked: done in this PR (the owner widened AC-3 at review, 2026-11-30)

## Plan

Approved 2026-11-30 (owner: "approved", recommendations taken: the task stays whole at 7–9 files, since the Check
binds the measurement, the fixes and the second run to one file; `EXPLAIN (ANALYZE)` of the slow routes' SELECTs
may run against the development database through node with `.env`'s `DATABASE_URL`).

Every books route already runs in one wave (`test/query-budget.test.ts`), so a slow screen is more likely one slow
query or the database waking than waves that could merge; which fixes exist is known only after the first run.

1. **Dev-only query log.** `src/lib/query-log.ts` (new) wraps the client `src/db/index.ts` exports: only when
   `LEDGER_QUERY_LOG` names a file and `NODE_ENV` isn't `production`, each tagged-template query appends one JSON
   line (start, end, the head of its SQL). `sql.unsafe`, `sql(identifier)` and every other property pass through
   unwrapped. A log, not a `Server-Timing` header: a server component can't set response headers.
2. **The timing script.** `scripts/perf/server-timing.mjs` (new; `npm run perf:server`): reads `--env` (named `--env-file` at the plan gate, renamed in review: node takes that flag itself)
   (default `.env`) and refuses when it sets `LEDGER_LIVE=true`; never connects to a database itself; starts
   `next dev` on port 3150 with that file's values and the log on; signs in through `/api/login` with
   `APP_PASSCODE`; takes every books route in `scripts/perf/routes.mjs` (15, a superset of AC-2's ten; a `resolve`
   route takes the first matching link on its `from` page). A compile pass first (discarded), then per route: wait
   `--idle` minutes (default 6, past Neon's 5-minute suspend), a cold load, a warm load. Each load's log lines are
   grouped into waves by the query budget's rule (a wave starts when nothing is in flight) and written, with the
   load's total time, to `docs/perf/books-server-timing.md`.
3. **Causes.** Each route over 500 ms warm gets one named cause in the file: a query and its `EXPLAIN (ANALYZE)`,
   waves that could run as one, or the database waking (cold only).
4. **Fixes.** Each one-query fix is brought to the owner as a plan revision before it is written: `src/db/queries.ts`,
   with a test that fails before it (a lower count in `test/query-budget.test.ts`, or a plan assertion against the
   test database); then a second run in the same file. An index or anything larger is a roadmap entry.
5. `perf:server` in `package.json` and `docs/COMMANDS.md` (not in Files likely touched: CLAUDE.md keeps every
   command there).

**Files**
- `src/lib/query-log.ts` — new: the dev-only wrapper.
- `src/db/index.ts` — export the client through it.
- `scripts/perf/server-timing.mjs` — new: the runner, its pure helpers exported for the test.
- `test/server-timing.test.ts` — new: refusal, waves, wrapper on and off.
- `docs/perf/books-server-timing.md` — new: the two runs and the causes.
- `package.json` — `perf:server`.
- `docs/COMMANDS.md` — the command (flagged: not in the list).
- `src/db/queries.ts`, `test/query-budget.test.ts` — only for a fix, after a plan revision.

**Test strategy**
- AC-1, AC-2, AC-3: the report file itself (the first run, the causes, the second run); manual check as in Verification.
- AC-4: per fix, `test/query-budget.test.ts` (a lower count) or a plan assertion, each failing before the fix.
- AC-5: `test/server-timing.test.ts` › "refuses an env file that sets LEDGER_LIVE=true" (the function) and
  "the script exits non-zero on a live env file before starting anything" (spawned).
- The log: `test/server-timing.test.ts` › "groups queries into waves", "records each query's start and end",
  "leaves the client unwrapped in production or without LEDGER_QUERY_LOG".

**Risks**
- An open pooled connection may keep Neon awake, or the first query after a suspend may fail; the run records
  what happened rather than hiding it.
- Dev renders slower than production: the file keeps the total and the database's time apart and says so.

## Review log

- Measure: first run (15 routes, 6 min idle; shelf unresolved: development has no shelf) | production-build probe of the Library (145–156 ms) | second run (books, library, universe: outliers rechecked) | third run (shelf, on a bare shelf made and undone through the app)
- Verify R1 PASS | CI R1 PASS (e0f0101, every area)
- Spec R1 CHANGES (shelf not timed, wrong reason; cold range; AC-3 SPEC GAP) | Schema R1 APPROVE (3 MINOR) → fixed in 289a2b1 | Verify R2 PASS | CI R2 PASS
- Spec R2 CHANGES (AC-3 SPEC GAP only; note: refuse .env.live before reading) | Schema R2 APPROVE → owner widened AC-3; .env.live refused unread, flag renamed `--env` (node takes `--env-file`) in 06f08f6 | Verify R3 PASS
- Audit R1 PASS (12 tests, all FAILS-TO-LOAD against base: new modules; static review OK; tree restored)
- Spec R3 APPROVE (round 3 and the close-out follow-ups check) | Schema not re-run (its files untouched since R2)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 3 (spec 3, schema 2)
- First-pass AC FAILs: 1 (AC-1: the shelf route untimed) and 1 SPEC GAP (AC-3, widened by the owner)
- Plan revisions after approval: 1 (the script's `--env-file` flag renamed `--env`)
