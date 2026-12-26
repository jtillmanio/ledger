---
id: TASK-345
title: 6.57 The outside clients share their plumbing (1 of 2) — the clients
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-345 — 6.57 The outside clients share their plumbing (1 of 2) — the clients

## Goal

A fix to a wait or a failure is made once for every outside service, before Spotify joins them.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.57 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-20. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `src/lib/metron.ts`, `hardcover.ts`, `tmdb.ts`, `musicbrainz.ts`. `failureStatus` is the same in the last two.
- The default waits (60, 60, 10 and 1 seconds) differ on purpose, and so does each client's pacing: neither moves.
- TASK-245, 274 and 277 add Spotify.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this task's part of it):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: one test says how a `Retry-After` is read (seconds, missing, not a
number, below 1, each client's own default) and which status each failure
answers with; every client's and route's own tests pass with their expected
values unchanged; and a test fails when a client reads the header itself.
- [x] AC-2: No client's timeout, default wait or freshness changes.

## Out of scope

- The cache tables' reads, which differ by table.
- The routes: part 2.

## Files likely touched

- `src/lib/outside.ts` (new)
- the four clients
- `test/outside.test.ts` (new)

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Spotify's client should use `src/lib/outside.ts` → docs/tasks/TASK-245-spotify-follows-matching.md § Context, and TASK-274's and TASK-277's

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS, 5,788 passed (all of #619) | Spec APPROVE
- Audit PASS (read, not run) | CI PASS
- Merged as f0d8565f (PR #619). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
