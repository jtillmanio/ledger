---
id: TASK-351
title: 6.61 Unused code goes from the app and the scripts (2 of 2) — the scripts
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-351 — 6.61 Unused code goes from the app and the scripts (2 of 2) — the scripts

## Goal

No script can overwrite an approved file by accident, and the typecheck knows the Node version that runs.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.61 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-26, TD-46, TD-50, TD-60, TD-62. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `etl/volumes.py`, its line in `README.md` and its mentions in `etl/extract.py` and `docs/`.
- `ranEveryProject` in `scripts/lib/ci-scope.mjs`; the comment about watch in `scripts/lib/e2e.mjs`.
- `@types/node` in `package.json`, with an `ignore` in `.github/dependabot.yml`. D-45: Node 22 everywhere.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm run verify`'s chain passes with `THRESHOLD`, `reverseName`,
`SeasonRowsSkeleton`, `ranEveryProject` and `etl/volumes.py` gone and
`@types/node` on 22, and a test fails when `.nvmrc` and `@types/node` name
different majors.
- [x] AC-2: `etl/data/volume_map.csv` is unchanged, and extract still reads it.

## Out of scope

- The books load (TD-48) and the comics load (TD-51).

## Files likely touched

- `etl/volumes.py` (deleted), `etl/extract.py`, `README.md`
- `scripts/lib/ci-scope.mjs`, `scripts/lib/ci-scope.d.mts`, `scripts/lib/e2e.mjs`, `test/ci-scope.test.ts`
- `package.json`, `package-lock.json`, `.github/dependabot.yml`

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

- Verify PASS, 5,609 passed (all of #620) | Spec notes on #620 fixed
- Audit PASS | CI PASS
- AC-2: no test covers extract reading `volume_map.csv`. The file is unchanged, and the test audit read it with extract's own function: 60 series, 66 rules.
- Merged as ea539f4a (PR #620). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
