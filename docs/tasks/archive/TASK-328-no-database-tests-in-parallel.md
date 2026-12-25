---
id: TASK-328
title: 0.20b Test files that need no database run in parallel
status: Done
depends_on: [TASK-327]
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 5c801393
---

# TASK-328 — 0.20b Test files that need no database run in parallel

## Goal

`npm test` gets faster again: files that never open a database stop waiting in line behind those that share one.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.20b. Its **Check:** is AC-1, verbatim. Listed in `docs/06-tasklist.md` beside 0.20.
- Architecture: `docs/02-architecture.md` § 8. Testing strategy.
- **Measured 2026-12-23**: 97 of the 230 files (2,026 tests) don't mention `testSql`, `requireTestUrl` or `TEST_DATABASE_URL`. All of them passed with both database URLs unreachable: 18 to 23 s six at a time, against about 47 s in tests plus each file's start-up in a serial run. The whole suite: 412 s with 0.20's reset, 334 s with this as well and 0.20's six `TRUNCATE`s gone (one run each, under other sessions' load).
- `src/db` reads `DATABASE_URL` when imported, and `test/global-setup.ts` loads `.env`, where that is the **development** database. A file sorted into the wrong project must not reach it.
- Decisions: D-11 (`TEST_DATABASE_URL` only), D-141 (`verify.full` is the local gate).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): `npm test` runs the files that need no database in parallel, then
the rest one at a time, and the two together run every test `main` runs, with
none newly skipped. A test holds that every test file is in exactly one of the
two, and that a file naming `testSql`, `requireTestUrl` or
`TEST_DATABASE_URL` is in the one-at-a-time one. A file in the parallel one
that opens a connection fails with an error naming the no-database project, and
reaches neither the test nor the development database. `npm test` passes five
times in a row, and in two worktrees at once; the PR gives its time before and
after, the two runs back to back, with the after the shorter.
- [x] AC-2: Given `TEST_DATABASE_URL` unset, or naming the same database as `DATABASE_URL`, `npm test` still refuses before any test file runs, in either project (expected: `scripts/lib/testdb.mjs`'s message and a non-zero exit).
- [x] AC-3: `node scripts/test-files.mjs` given one file of each kind runs both and passes, with no change to its command.

## Out of scope

- A database per worker (not chosen, roadmap 0.20).
- Changing any test, or `scripts/lib/testdb.mjs`.
- Running CI's vitest in shards.

## Files likely touched

- `vitest.config.ts`: the two projects
- `scripts/lib/test-projects.mjs` (new): which project a file is in
- `test/test-projects.test.ts` (new)
- Docs: `docs/02-architecture.md` § 8, `docs/COMMANDS.md`, `.claude/project/test-runner.md` and `.claude/project/test-auditor.md` (the failure line's form)

## Verification

- Automated: `test/test-projects.test.ts` (new); the whole of `npm test`.
- Manual: add a throwaway test file that imports `../src/db` and queries, run it, delete it → expected: it fails with `Caused by: Error: getaddrinfo ENOTFOUND this-file-runs-in-the-no-database-project.invalid`.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: files that need no database run in parallel, and a database per worker is not chosen → not tracked: already in `docs/tasks/TASK-327-reset-leaves-no-files.md` § Follow-ups, approved at its plan, to be recorded at its close-out
- No automated test shows a file in `no-database` seeing the unreachable URLs in its own `process.env`; the tests check the configured value and that a query on it fails (test audit) → not tracked: the manual step showed it on 2026-12-24
- Only an order that puts `db-reset.test.ts` after `books-load.test.ts` would notice the row-count clean-up going missing (test audit) → not tracked: `db-reset.test.ts` then fails by name, and vitest's order varies between runs

## Plan

_Provisional: depends on TASK-327. This order matters: the timings compare against its result._

**Steps**

1. `scripts/lib/test-projects.mjs`: `usesDatabase(text)` is `/requireTestUrl|testSql|TEST_DATABASE_URL/`; `splitTestFiles(root)` walks `test/` and `src/` for `*.test.ts(x)` and returns `{ database, noDatabase }`; `NO_DATABASE_ENV` sets `TEST_DATABASE_URL` and `DATABASE_URL` to two different databases on `this-file-runs-in-the-no-database-project.invalid`. A file that only mentions a name lands in `database`: slower, never unsafe.
2. `vitest.config.ts`: keep `resolve` and `globalSetup` at the root, and replace `include` and `fileParallelism` with `projects`, both `extends: true`:
   - `no-database`: `include: noDatabase`, `fileParallelism: true`, `maxWorkers: Math.min(6, availableParallelism())`, `env: NO_DATABASE_ENV`, `sequence: { groupOrder: 0 }`;
   - `database`: `include: database`, `fileParallelism: false`, `sequence: { groupOrder: 1 }`, with the comment on why.
   `env` also reaches child processes a test starts, and `loadDotEnv` never overrides a variable already set.
3. `test/test-projects.test.ts` (below).
4. Docs: "one file at a time" in `docs/02-architecture.md` § 8; `docs/COMMANDS.md` (`npx vitest run --project no-database` needs no database running, only the URL set); the two `.claude/project` files: a failure now reads `FAIL  |database| test/x.test.ts > …`.
5. Time `npm test` before and after, back to back, then the five runs and the two-worktree run.

**Files**: the three code files and four docs above.

**Test strategy**

- AC-1: `test-projects.test.ts`: the two lists don't overlap and together equal an independent listing of the test files; every file naming one of the three is in `database`; the resolved config gives `no-database` both unreachable URLs, and they pass `checkTestUrl` as two different databases. The manual step proves the error. Totals compared with `main`'s.
- AC-2: run `npm test` with the variable set empty, and with both URLs equal; record both outputs in the Review log.
- AC-3: `node scripts/test-files.mjs test/format.test.ts test/follows.test.ts`.

**Risks / open questions**

- `review-table.test.tsx` alone takes about 8 s and sets the parallel project's floor.
- A timing-sensitive test could flake with six files at once: five runs are the check. Lower `maxWorkers` before touching a test.

**Size check**: S, three code files in one layer.

**Revision 1 (owner, 2026-12-25).** `testTimeout: 30_000` on `no-database` only; `maxWorkers` stays at 6. In the two-worktree run `test/copy-pass.test.ts` (a `git show` per cited file) passed the 5 s default. Lowering `maxWorkers`, the plan's remedy, did not fix it: 5.8 s at 4 workers, against 2 to 3 s when nothing else runs. `test/eslint-ignores.test.ts` took 20 s on its first load after `npm ci`. `database` keeps 5 s, which caught the slow query #567 fixed.

Also: `scripts/lib/test-projects.d.mts`, because `allowJs` is off and every module there has one. Since #567 the setup before every run connects to the test database, so `--project no-database` needs it up (step 4 said it did not).

**Revision 2 (owner, 2026-12-25).** Lifts *Changing any test* for one file: `test/books-load.test.ts` clears the planner's row counts when it ends, with the statement `test/global-setup.ts` now exports as `FORGET_ROW_COUNTS`. Its loader applies `etl/views.sql`, which ends in `ANALYZE`, so #567's test in `test/db-reset.test.ts` failed whenever it ran later: 2 of 5 full runs, and reproduced on `main`'s own config. No other database test that applies the views or runs a loader leaves counts behind (each run alone).

Also: a case in `test/test-projects.test.ts` that vitest collects tests in route-style folders (`[runId]`, `(.)book`), from the PR review. The paths work unescaped: the matcher accepts a path equal to its pattern.

## Review log

- Verify R1 PASS (tsc, lint, `test:no-e2e`) | CI R1 PASS | Spec R1 CHANGES (AC-1's repeat runs, the AC-2 outputs and the PR's times not recorded yet; no code finding)
- Two worktrees R1 FAIL (`copy-pass.test.ts`, 5 s timeout) → plan revision 1
- Drift R1 update first (behind 12; `docs/02-architecture.md` conflict with #567) → rebased, both paragraphs kept
- Verify R2 PASS, `npm test` 494 s → 386 s | CI R2, R3 PASS | Spec R2: approve once the repeat runs pass | PR review: glob characters in paths, not a fault (tested), test case added
- Two worktrees R2 PASS | Five runs R1 FAIL (runs 2 and 4, `db-reset.test.ts`, a fault on `main`) → plan revision 2
- Drift R2 update first (behind 2) → rebased, no conflict
- On 8fc479cd: Verify R3 PASS | CI R4 PASS | Five runs R2 PASS (469, 311, 402, 424 and 313 s; 5,608 passed and 14 skipped in each) | Two worktrees R3 PASS (alongside run 1)
- Merged as 6be8c073 (PR #557) before the close-out; its tree is 8fc479cd's
- Spec R3: no finding, approve once the five runs pass (they did) | Audit R1 PASS
- Manual step (2026-12-24, both URLs set to other hosts): `Error: getaddrinfo ENOTFOUND this-file-runs-in-the-no-database-project.invalid`; the throwaway file is deleted
- AC-3: `node scripts/test-files.mjs test/format.test.ts test/follows.test.ts`, 118 passed; the test-auditor repeated it and AC-2
- AC-2: `npm test`, `--project no-database` and `--project database` each exit 1 with no test run. Unset: `Error: TEST_DATABASE_URL is not set. Tests never fall back to DATABASE_URL; see START-HERE 'Test database'.` Same as `DATABASE_URL`: `Error: TEST_DATABASE_URL points at the same database as DATABASE_URL. Refusing: tests truncate.`

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 3 (spec), 1 (audit)
- First-pass AC FAILs: 1 (AC-1)
- Plan revisions after approval: 2
