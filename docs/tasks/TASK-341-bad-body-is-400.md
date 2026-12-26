---
id: TASK-341
title: 6.16 A malformed request body is a 400, not a 500
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-341 — 6.16 A malformed request body is a 400, not a 500

## Goal

A request the app can't read is refused, with nothing written, on every route.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.16 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- Findings: `docs/review/tech-debt.md` § TD-29. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- Unguarded today: `progress/book`, its `note`, `position`, `rank` and `read`, `progress/issue` and `progress/range`, 15 or so places. Seven more parse inside a `try`. The rest use `.catch(() => null)`.
- 38 route files hold their own `bad()`: the seven routes above take the shared one, and the others move over when their file is open.
- TASK-235, 247, 268, 269, 274 and 276 add music routes: this goes first.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
a vitest sends each body-reading route a non-JSON body and gets a
400, and the row counts of the tables it writes are unchanged.
- [ ] AC-2: Given JSON that is `null`, a number, a string or a list, each of the seven progress routes answers 400 and writes nothing.
- [ ] AC-3: The test finds the body-reading routes by itself, so a new route is covered without editing it.

## Out of scope

- The longest allowed id (TD-35) and converting the other `bad()` copies.

## Files likely touched

- `src/lib/api-body.ts` (new)
- the seven progress routes
- `test/bad-body.test.ts` (new)

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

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
