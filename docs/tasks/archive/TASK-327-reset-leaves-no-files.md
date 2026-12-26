---
id: TASK-327
title: 0.20 A test's reset leaves no files behind
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 5c801393
---

# TASK-327 — 0.20 A test's reset leaves no files behind

## Goal

`npm test` on the owner's machine takes minutes, not half an hour, and a test database no longer fills with hundreds of thousands of files, with every test kept as it is.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.20. Its **Check:** is AC-1, verbatim. Listed in `docs/06-tasklist.md` beside 0.19.
- Architecture: `docs/02-architecture.md` § 8. Testing strategy.
- **Measured 2026-12-23** (PostgreSQL 18.6 on Windows, NTFS, two other worktrees' suites running for most of it):
  - One `truncateAll`: 325 new files, 294 ms median on empty tables. A run calls it 3,104 times, so about a million files.
  - `TRUNCATE` was active in 50–84% of samples of the two running suites, on CPU in file creation, not waiting on locks.
  - Checkpoints synced 130,000 to 1,360,000 files each and took up to 3,569 s. `ledger_test_2`, freshly recreated, was back to 493,000 files in its next run, and fell from 784,000 to 473,000 once that run ended. Idle databases sit at about 680.
  - `follows` and `plan-filters` (146 tests): 68.3 s with today's reset, 43.8 s truncating only the tables that hold rows, 24.6 s deleting. Truncating fewer tables is not enough: `CASCADE` still rewrites the empty ones.
  - The whole suite once with a `DELETE` reset: 412 s, no failures, 28,500 files. The 1,604 s it compares with is an earlier run under a different load, so AC-1's pair is still to be measured.
- **CI** (`main`'s run 51494439397): vitest took 476 s on the runner, 230 files, 5,281 passed and 1 skipped. Windows skips 11: the `.sh` twins.
- Row order: a deleted row's space can be reused, so a query with no `ORDER BY` may return rows in another order than after a `TRUNCATE`. Two full runs showed no such failure; if one appears, it is a missing `ORDER BY` to report, not a test to loosen.
- Decisions: D-11 (`TEST_DATABASE_URL` only), D-141 (`verify.full` is the local gate).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): `test/db-reset.test.ts` fails on the reset before this change and
passes after it: with rows in tables `truncateAll` names, in one it reaches
only by cascade and in one with a used serial column, one call leaves them
empty and the next serial value at its start; no table, index or sequence it
clears changes its file on disk (`pg_relation_filenode`); and the tables and
sequences it covers are exactly those the old `TRUNCATE … RESTART IDENTITY
CASCADE` rewrote. `npm test` runs every test `main` runs with none newly
skipped, passes five times in a row, and passes in two worktrees at once. The
PR gives `npm test`'s time on the owner's machine before and after, the two
runs back to back, with the after at most half the before, and CI's vitest time
beside `main`'s.
- [x] AC-2: Given a role that may not set `session_replication_role` (a Neon test branch), `truncateAll` runs the old `TRUNCATE … RESTART IDENTITY CASCADE` (expected: the statement chosen for such a role is that one).
- [x] AC-3: Given a call to `truncateAll` that finishes or fails, `session_replication_role` on that connection is what it was before, so foreign keys are enforced in the test that follows (expected: an insert naming a missing parent is refused).
- [x] AC-4: No test is deleted, skipped or loosened: the diff to existing test files is the removed `TRUNCATE` lines and their comments only.

## Out of scope

- Running test files in parallel (0.20b), and a database per worker (not chosen, roadmap 0.20).
- The test server's settings (`fsync`, checkpoints), and recreating or dropping any database.
- The other `TRUNCATE`s in test files: the single-table ones take 3 to 16 ms, `comics-load` and `books-load` test the loaders, the rest run in a few tests.
- The `TRUNCATE`s in `etl/load*.ps1` / `.sh`.
- `e2e-guard`'s one-off `playwright-transform-cache` failure (Follow-ups).

## Files likely touched

- `test/db.ts`: `truncateAll`
- `test/db-reset.test.ts` (new)
- `test/follows.test.ts`, `test/follow-next.test.ts`, `test/on-deck-next.test.ts`, `test/plan-filters.test.ts`, `test/plan-recommended.test.ts`, `test/plan-suggestions.test.ts`: the redundant `TRUNCATE`
- Docs: `docs/02-architecture.md` § 8, `docs/COMMANDS.md`

## Verification

- Automated: `test/db-reset.test.ts` (new) passes, and its no-new-files test fails against the old `truncateAll`; the whole of `npm test`.
- Manual: five full runs in a row, and one with a second worktree's suite running → expected: no failures, and the test database's folder ends far below 100,000 files.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- D-284: tests reset by deleting rows, not `TRUNCATE`; files that need no database run in parallel (0.20b); a database per worker is not chosen → `docs/review/decisions.md` § Decisions (owner-settled) (approved at plan)
- `test/e2e-guard.test.ts` failed once with "UNKNOWN: unknown error, open … playwright-transform-cache". Playwright names a cache file by a hash of the source file's full path, so two worktrees don't write the same one, and `PWTEST_CACHE_DIR` per worktree would not separate the seven Playwright processes the test itself starts at once. Eight cold-cache runs passed, so the cause is unproven → not tracked: not reproduced; look again if it recurs
- `db-reset.test.ts` compares the reset with a `TRUNCATE` built from the same `RESET_TABLES`, so a table dropped from that list goes unnoticed there (test audit) → not tracked: optional hardening; the list was unchanged by this task
- It checks that a privilege is asked about, not which one (test audit) → not tracked: optional hardening; the code names `session_replication_role`

## Plan

**Steps**

1. `test/db-reset.test.ts` first, on the old `truncateAll`: its no-new-files test must fail there. Record that in the Review log.
2. `test/db.ts`: keep the table list as one constant. `resetStatement(canReplicate: boolean)` returns the `DO` block below, or the old `TRUNCATE` when the role can't set `session_replication_role`. `truncateAll(sql)` asks `has_parameter_privilege(current_user, 'session_replication_role', 'SET')` once per client (a `WeakMap`), then runs the statement. Name and signature stay, so no caller changes (`test/e2e/global-setup.ts` too).
3. The `DO` block, one round trip (benchmarked alone: 6 ms median, no file changed; the old statement rewrote 79 tables and sequences. The two full trial runs sent the same deletes and `setval`s as separate statements, with the table list cached per client, so this block has not yet run the whole suite):
   - save `session_replication_role`, set it to `replica` with `set_config(…, true)`, and put it back at the end. The setting is local to the transaction, so a failure restores it too;
   - find the tables on every call, not from a cache, because migration tests change them: a recursive query from the listed tables through `pg_constraint` (`contype = 'f'`, `confrelid` → `conrelid`);
   - for each, `DELETE` only if `EXISTS` finds a row; then `setval(seq, seqstart, false)` for each sequence it owns (`pg_depend.deptype IN ('a', 'i')`).
4. Remove the `TRUNCATE book_universes, book_subseries[, reading_settings] CASCADE` line that follows `truncateAll` in the six files' `beforeEach`, with its comment (it says `truncateAll` leaves those tables; it no longer does).
5. Docs: `docs/02-architecture.md` § 8's Vitest row ("`TRUNCATE` in `beforeEach`") and a sentence on why; `docs/COMMANDS.md`'s `npm test` line.
6. Time it: `npm test` on `main`'s `test/db.ts`, then on the branch, back to back in one worktree after `npm run test:db:reset` each time. No quiet machine is needed: the pair shares its load, and CI's runner gives a clean second pair. Then the five runs and the two-worktree run.

**Files**: the eight under *Files likely touched*, and the two docs.

**Test strategy**

- AC-1: `db-reset.test.ts`. (a) Rows in `users`, `authors`, `books`, a cascade-only table (`book_subseries`) and one with a `serial` column; after the call they are empty and the next serial value is its start. (b) `pg_relation_filenode` of every public table, index and sequence is the same before and after. (c) In a transaction that is rolled back, the old `TRUNCATE` is run and the relations whose filenode changed are compared with the reset's own list.
- AC-2: `resetStatement(false)` is the old statement, and `resetStatement(true)` holds no `TRUNCATE`. No role is created: roles are shared by every database on the server.
- AC-3: after a call, and after one made to fail inside a transaction, `current_setting('session_replication_role')` is `origin` and an orphan insert is refused.
- AC-4: `git diff origin/main -- test` read line by line; test totals compared with `main`'s.

**Risks / open questions**

- Row order (Context): five full runs are the check.
- A test that sets `session_replication_role` itself or resets inside its own transaction: grep before step 2.
- The gain on CI is unmeasured: Linux makes files faster, so expect less there.

**Size check**: M, eight files in one layer (tests).

## Review log

_Filled by /implement-task. One line per round._

- Merged as e36a43f7 (PR #552) before its close-out. The runs below are from that session's logs of 2026-12-24, read back on 2026-12-26. The timed runs were on 379643a2. After them the branch gained one commit (two lines of comment in `test/db-reset.test.ts`) and a clean rebase over #547 and #551; CI ran on the result
- On the old reset: 7 of `db-reset.test.ts`'s 12 tests fail, the no-new-files test among them (PR #552)
- Verify R1 PASS, before an earlier clean rebase (tsc, lint, `test:no-e2e`): 5,300 passed, 11 skipped; the database's folder ended at 6,223 files
- Before and after, back to back in one worktree: 1,359 s (5,293 passed, 11 skipped) → 357 s (5,305 passed, 11 skipped; the 12 more are `db-reset.test.ts`), 26% of the before
- Five runs in a row PASS: 357, 388, 314, 418 and 525 s, 5,305 passed and 11 skipped in each
- Two worktrees at once PASS: 425 and 475 s, the same totals in both
- CI's vitest: 476 s on `main` (run 51494439397, 5,281 passed, 1 skipped) → 309 s on the merged head (run 51529555720, 5,348 passed, 1 skipped)
- CI `check` PASS on the merged head | PR review: no issues
- AC-4: the six existing test files lose 10 lines, all the second `TRUNCATE` and its comments
- Found after the merge: the planner kept row counts taken while tables were empty, and `views-real-data` timed out on CI. Fixed in PR #567, with two tests in `db-reset.test.ts`
- Audit R1 PASS (2026-12-26): each of the 12 tests fails on an assertion when the behaviour it covers is broken
- Spec R1 APPROVE (2026-12-26, on e36a43f7): no code finding
- Accepted by the owner, 2026-12-26

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (audit), both after the merge
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
