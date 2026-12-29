---
id: TASK-428
title: 0.21 Two worktrees set up at once never share a test database
status: In progress
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
lane: pilot
merge: owner
plan_status: approved
planned_at_commit: 10869470
---

# TASK-428 — 0.21 Two worktrees set up at once never share a test database

## Goal

Two sessions can set up a worktree at the same moment and neither one's tests ever touch the other's database.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.21 (Phase 0). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Where it goes wrong:** `scripts/worktree-slot.mjs` reads every other worktree's `.env.worktree`, asks the test server for its databases, then writes its own claim. Nothing holds the choice between the read and the write. `claimSlot` (`scripts/lib/worktree-slot.mjs`) is pure and stays so.
- **The lock** is proposed on the test server: a Postgres advisory lock held while the script reads the claims and writes its own. Advisory locks are per database, so every worktree must take it in the same one: the main checkout's `TEST_DATABASE_URL`, which the script already connects to.
- The claims have to be read **after** the lock is held, and the claim written before it is let go. The session's lock goes by itself if the script dies.
- The database URL is only ever the test one (hard rule 5). `workflow.worktreeSetup` in `.claude/kit.json` runs the script; `workflow.wipLimit` is 2.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
a test starts the claim for two worktrees at the same moment, ten
times, and they get different databases and ports each time; a claim whose
worktree is gone doesn't block the next. *(Check proposed by Claude, 2026-12-27;
the owner agrees it by merging or edits it first.)*
- [ ] AC-2: Given a slot already claimed by a worktree that `git worktree list` still names, a new claim takes the next database that exists, as today; run again in the same worktree, the script keeps its claim and writes nothing.
- [ ] AC-3: Given a script stopped while it holds the lock, the next one gets the lock without anyone clearing it.
- [ ] AC-4: Given another script holding the lock for longer than a set limit, the script exits 1 and says what it waited for; it never claims without the lock.
- [ ] AC-5: Given no free database, the message still names the `createdb` command, and the lock is let go.

## Out of scope

- Creating the missing test database by itself.
- Raising `workflow.wipLimit`.
- The ui-verifier's ports.

## Files likely touched

- `scripts/worktree-slot.mjs`: the lock around the read and the write
- `scripts/lib/worktree-slot.mjs`: only if a helper belongs there
- `test/worktree-slot.test.ts`

## Verification

- Automated: `test/worktree-slot.test.ts`: the ten rounds run the real script for two temporary worktrees at once, with the list of databases the fixture's own.
- Manual: run the script in two new worktrees from two terminals at once → expected: two different databases and ports.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- (approved at plan) The script reads the worktree list by hand beside `parseWorktrees` → not tracked: already in `docs/review/tech-debt.md` § TD-62

## Plan

_Planned by the `pilot` lane on 2026-12-29 against `main` at `10869470`. The owner approves it by merging the PR that adds it, before any code._

**What happened on 2026-12-27.** It was this race. The sessions for TASK-356 and TASK-374 each started `npm ci` and then the claim, 15 seconds apart, so both claims ran at about the same moment. Both printed `ledger_test_2`.

**The design**

- One transaction on the main checkout's `TEST_DATABASE_URL` holds the lock. Inside it, in this order: take the lock, run `git worktree list`, read the other worktrees' `.env.worktree`, list the databases, choose with `claimSlot`, write this worktree's file. The commit lets the lock go.
- The lock is `pg_advisory_xact_lock(hashtext('ledger:worktree-slot'))`, the form `src/db` uses. It belongs to the transaction and not the session, so it also works through a connection pooler (START-HERE's option A, a Neon branch).
- The wait limit is `lock_timeout`, set for that transaction only with `set_config('lock_timeout', <ms>, true)`. Past it Postgres raises `55P03`. The default is 30 seconds: a claim holds the lock for well under one.
- Tried on the test server with postgres.js 4 on Windows: a waiter with a 500 ms limit got `55P03` after 560 ms, and after the holder was killed the next one had the lock in 3 ms.

**Steps**

1. `scripts/worktree-slot.mjs`: two options, read with `parseArgs` from `node:util`. Worktree setup passes neither.
   - `--databases <a,b,c>`: use these names instead of asking the server. The tests need it, because CI's server has one database and a test shouldn't create more.
   - `--wait-ms <n>`: the wait limit, default 30000. Refuse anything but a whole number from 1 up, before connecting: `0` would mean no limit to Postgres.
   - An unknown option or a bad value exits 1 with one line, and writes nothing.
2. `test/worktree-slot.test.ts`: write the tests below. Run them before step 3: those marked *red* must fail because nothing takes the lock.
3. `scripts/lib/worktree-slot.mjs` (and its `.d.mts`): add `withSlotLock(sql, waitMs, body)`. It opens `sql.begin`, sets the limit, takes the lock, and returns what `body(tx)` returns. The client is passed in, so the file still imports no database package. `claimSlot` doesn't change. Correct the header, which calls the whole file pure.
4. `scripts/worktree-slot.mjs`: do the reading, choosing and writing inside `withSlotLock`.
   - Unchanged, and before any connection: the main checkout does nothing, and a worktree that has a claim keeps it. Both must still work with the server down.
   - If the main `.env` has no `TEST_DATABASE_URL`, or an invalid one, print `claimSlot`'s own error and exit 1 without connecting.
   - Move the worktree list inside the lock too: a worktree made while the script waited must count.
   - Never call `process.exit` inside the transaction. Return the claim, `await sql.end()`, then print and exit.
   - `55P03`: exit 1 with `worktree-slot: waited <n> s for another worktree's claim to finish (lock 'ledger:worktree-slot' in <database> on <host:port>). Nothing was claimed; run it again.` Never print the URL: it can hold a password.
   - Any other database error: exit 1 with `could not reach the test server: ` and `e.message || e.code` (a refused connection can have an empty message). There is no path that claims without the lock.
   - Say in the header comment what the lock is for (0.21).
5. `docs/COMMANDS.md`, the script's entry: it waits its turn, up to 30 seconds, and what the two options are for.
6. Run the manual check below, then `verify.full`.

**Files**

- `scripts/worktree-slot.mjs`: the options, the lock, the two error messages
- `scripts/lib/worktree-slot.mjs`: `withSlotLock`
- `scripts/lib/worktree-slot.d.mts`: its type (not in the task's list; the tests' type-check reads it)
- `test/worktree-slot.test.ts`
- `docs/COMMANDS.md`: the script's entry (not in the task's list)

Five files, no schema, no UI: size S holds. `scripts/` is on the *Owner merges* list, which matches `merge: owner`, so close-out sets `Review`, not `Done`.

**Test strategy**

All in `test/worktree-slot.test.ts`, in a new `describe("the script: one claim at a time", { timeout: 60_000 }, …)`. Vitest already runs this file in the `database` project (its text names `TEST_DATABASE_URL`), where the default timeout is 5 s. Its header says nothing here touches a database: correct that to "takes a lock on the test database, and changes no row".

*The fixture:* a throwaway git repository in the temp folder with one commit and two worktrees, `a` and `b`, added with `--detach`.

- Copy the git config from `test/lane-worktree.test.ts` (name, email, no signing, `hooksPath = none`).
- Pass the temp folder through `realpathSync.native`, or a Windows short name makes the script miss which checkout it is in.
- The main checkout's `.env` holds `TEST_DATABASE_URL="<requireTestUrl()>"`. `<base>` below is that URL's database name, so expected names are `<base>_2` and so on, never `ledger_test_2`: in a worktree the base is itself `ledger_test_<n>`.
- `claim(cwd, ...args)` starts the real `scripts/worktree-slot.mjs` with `spawn` (not `spawnSync`, since two run at once) and resolves to `{ status, stdout, stderr }`.
- The test's own holder is a second `postgres` client that takes the same lock by its literal name. "Waiting" means `pg_locks` rows with `locktype = 'advisory' AND NOT granted` in this database, polled as `test/year-rank.test.ts` does.
- Clear both `.env.worktree` files before each test, and close the clients and delete the folder at the end.

| AC | Test | Before the lock |
|---|---|---|
| AC-1 | "two worktrees set up at the same moment get different databases and ports, ten times": each round, the holder takes the lock, both scripts start, the test waits until two are waiting, then lets go. Both exit 0, and the pair is `<base>_2`/3200 and `<base>_3`/3201 in either order | *red*: nobody waits |
| AC-1 | "a claim whose worktree is gone doesn't block the next": once with `git worktree remove --force`, once with the folder only deleted, so git still lists it. The next claim is `<base>_2` | passes: it already works, and must go on working |
| AC-1 | "a worktree made and claimed while the script waited is counted": with `a` waiting, add worktree `c` holding a claim on `<base>_2`, then let go. `a` gets `<base>_3` | *red* |
| AC-2 | "takes the next database, and keeps its claim when run again": `b` holds `<base>_2`, `a` gets `<base>_3`; the second run says "keeping", and the file's text and `mtimeMs` are the same | passes, as today |
| AC-3 | "a script stopped while it holds the lock doesn't hold up the next": a child process calls `withSlotLock` with a body that prints `held` and never ends. While it holds, a claim with `--wait-ms 300` exits 1; after `kill("SIGKILL")`, one with `--wait-ms 10000` exits 0 | *red* |
| AC-4 | "gives up after the limit, says what it waited for, and claims nothing": the holder keeps the lock, `--wait-ms 300`. Exit 1, stderr has `ledger:worktree-slot` and the database, not the URL, and there is no `.env.worktree` | *red* |
| AC-4 | "refuses a wait limit that isn't a whole number from 1 up": `0`, `-1`, `abc`. Exit 1, no file | *red* before step 1 |
| AC-5 | "with no free database it names the one to create, and lets the lock go": `b` holds `<base>_2`, the list ends there. Exit 1, stderr has `createdb` and `<base>_3`, no file. Then with `<base>_3` in the list and `--wait-ms 2000`, `a` gets it | passes before the lock, given step 1 |

Each run passes `--databases`. The AC-3 child is `node --input-type=module -e`, run from the project root so that `postgres` resolves, as the `loadDotEnv` test in the same file does.

*For the test-auditor:* the script from before this task doesn't know `--databases`, so against it every test fails on the option, which proves little. Break the lock instead: (a) take out the `pg_advisory_xact_lock` line, and (b) read the worktree list and the claims before `withSlotLock`. AC-1's ten rounds and the "made and claimed while" test must fail under each.

*Manual:* in two new worktrees made from this branch, run `node scripts/worktree-slot.mjs` from two terminals at once → two different databases and ports. Remove both with `git worktree remove`. It needs two free `ledger_test_<n>` databases; if there are none, report that and don't create any.

**Test-audit findings:** none. `docs/review/test-audit.md` lists no break for these files.

**Risks**

- The lock only binds worktrees whose branch has this change: each runs its own copy of the script. Rebase or remove older ones before a second lane starts.
- Two worktrees that already share a database aren't told: a worktree with a claim keeps it (AC-2). Deleting one's `.env.worktree` and running the script again fixes it, as TASK-374 did.
- If the server goes away between the write and the commit, the script reports a failure though the claim is written. That is safe: the next run keeps it.
- Run in the main checkout, these tests take the same lock a real setup takes, for a second or two at most. The 30-second limit covers that.

**Open questions:** none.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
