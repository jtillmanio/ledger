---
id: TASK-350
title: 6.61 Unused code goes from the app and the scripts (1 of 2) — the app
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-350 — 6.61 Unused code goes from the app and the scripts (1 of 2) — the app

## Goal

Nothing in the app is kept only for a test, and its comments say what is true.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.61 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-26, TD-46, TD-50, TD-60, TD-62. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `THRESHOLD` (`book-review.ts`), `reverseName` (`library-sort.ts`), `periodName` (`plan-rail.ts`, which is `quarterName` under a second name), `SeasonRowsSkeleton`.
- Props no caller sets: `now` on `CalibreSyncLine`, `className` on `RebalanceButton`, `rows` on `ListSkeleton` and `RunSkeleton`, `secondary` on `Waiting`.
- `seriesByBook` and `seriesOfBooks` in `hardcover.ts` have good tests: leave them for TASK-325, which opens that file.
- TASK-330 to 332 rework the skeletons.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm run verify`'s chain passes with `THRESHOLD`, `reverseName`,
`SeasonRowsSkeleton`, `ranEveryProject` and `etl/volumes.py` gone and
`@types/node` on 22, and a test fails when `.nvmrc` and `@types/node` name
different majors.
- [x] AC-2: No test is removed but those of a removed export.

## Out of scope

- Exports used only in their own file.

## Files likely touched

- `src/lib/book-review.ts`, `library-sort.ts`, `plan-rail.ts`
- `src/components/Skeleton.tsx`, `CalibreSyncLine.tsx`, `RebalanceButton.tsx`, `Waiting.tsx`
- their tests

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The stale comment at the top of `src/lib/hardcover.ts`, and `seriesByBook` and `seriesOfBooks`, which only tests use → docs/tasks/TASK-325-coming-out-edition-date.md § Context

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify: 5,651 passed and 1 failed (`copy-pass`: two sentences had moved, TASK-348), fixed and rerun with the tests around it, then whole in CI | Spec notes on #621 fixed
- Audit PASS | CI PASS
- Left to TASK-325, which changes the same file: the stale comment at the top of `src/lib/hardcover.ts`, and `seriesByBook` and `seriesOfBooks`.
- Merged as dadd5a60 (PR #621). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
