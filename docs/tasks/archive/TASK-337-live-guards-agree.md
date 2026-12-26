---
id: TASK-337
title: 6.51 Every guard on live data refuses the same values
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-337 — 6.51 Every guard on live data refuses the same values

## Goal

A live flag that is set to anything but false stops every script that could replace or strain live data, whichever shell you use.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.51 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-49, TD-58. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `etl/load.sh`, `etl/rebuild.sh`, `etl/load-comics.sh`: the `case` on the flag. The rule to copy is the PowerShell one, `etl/load.ps1:56`.
- `scripts/perf/server-timing.mjs`: `parseEnv` and `refuseLive`. Node's own `parseEnv` (`node:util`) is already used by `scripts/lib/worktree-slot.mjs`.
- `test/load-scripts.test.ts` runs the PowerShell loaders this way already.
- Decisions: D-18, D-128. Hard rule 5: no test reaches a real database.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: `load.sh`, `rebuild.sh` and `load-comics.sh`, run for real against
an address nothing answers at, each refuse on `true`, `on` and `ture` and name
the flag, and get past the guard on `false`, `0`, `no` and empty; the timing
script refuses `LEDGER_LIVE=true # note`.
- [x] AC-2: Given `LEDGER_LIVE` set to `false`, `0`, `no` or nothing, `load.sh` goes on to its next step, as today.
- [x] AC-3: Given a window variable or an env file with `LEDGER_LIVE=on`, the timing script refuses too.

## Out of scope

- Deleting the books load (TD-48): it waits for the owner's answer.

## Files likely touched

- `etl/load.sh`, `etl/rebuild.sh`, `etl/load-comics.sh`
- `scripts/perf/server-timing.mjs`, `scripts/perf/server-timing.d.mts`
- `test/load-scripts.test.ts`, `test/server-timing.test.ts`

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS on the first commit | Spec APPROVE, schema APPROVE
- Audit PASS (read, not run) | CI PASS
- Outside the file list: `scripts/lib/db-refresh.mjs`, which had the same narrow list.
- Merged as 23eeb0de (PR #588). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
