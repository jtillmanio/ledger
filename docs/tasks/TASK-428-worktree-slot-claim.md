---
id: TASK-428
title: 0.21 Two worktrees set up at once never share a test database
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
lane: pilot
merge: owner
plan_status: none
planned_at_commit:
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
