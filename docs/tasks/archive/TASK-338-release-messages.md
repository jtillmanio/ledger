---
id: TASK-338
title: 6.52 Release and backup messages give advice that works
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-338 — 6.52 Release and backup messages give advice that works

## Goal

When Release or the nightly backup finds the database and the app out of step, it says what to do now, not what worked before the cutover.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.52 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-55. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `scripts/lib/release.mjs`: `backupSkewProblem`, `releaseProblems`. Comments of the same age in `.github/workflows/release.yml` and `backup.yml`, and `docs/START-HERE.md` Step 13.
- `test/release.test.ts` holds the old words.
- Decisions: D-18, D-128. Never start Release, a dry run included.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: no message from `backupSkewProblem` or `releaseProblems` names `npm
run rebuild`; a database behind its app is told to run Release with Dry run
unticked; and a migration with the live flag off is still refused, saying the
repo variable `LEDGER_LIVE` is missing or wrong.
- [x] AC-2: `releaseProblems` refuses in exactly the cases it does today: only words change.

## Out of scope

- Any change to what Release or the backup does.

## Files likely touched

- `scripts/lib/release.mjs`
- `.github/workflows/release.yml`, `.github/workflows/backup.yml` (comments and one message)
- `docs/START-HERE.md`
- `test/release.test.ts`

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

- Verify PASS, 5,609 passed | Spec notes on #620 fixed
- Audit PASS | CI PASS
- Not run: Release and the backup, which reach the live database. Only words and comments changed in them.
- Merged as ea539f4a (PR #620). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
