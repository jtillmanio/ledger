---
id: TASK-340
title: 6.54 A detail page reads its data once
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-340 — 6.54 A detail page reads its data once

## Goal

Opening a detail page directly does half the database work it does today. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.54 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-32. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `src/app/book/[id]/page.tsx`, `src/app/comics/[runId]/issue/[issueId]/page.tsx`, `src/app/watch/title/[id]/page.tsx`, its `season/[n]/page.tsx`, `src/app/watch/person/[id]/page.tsx`: `generateMetadata` and the page each call the loader.
- The pattern: React's `cache()`, as in `src/components/nav/InboxCount.tsx`.
- `test/query-budget.test.ts` counts a page's statements.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: for each of the five pages, rendering its title and its page in one
request sends each statement once.
- [x] AC-2: Two requests for the same page read the database twice: nothing is kept between requests.
- [x] AC-3: An unknown id is still not found on all five.

## Out of scope

- The sheets, which already read once.

## Files likely touched

- the five `page.tsx` files
- `test/detail-pages-once.test.ts` (new)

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
