---
id: TASK-369
title: 6.77 Every route reads its body the same way (3 of 3) — each undo's check sits beside its type
status: Ready
depends_on: [TASK-368, TASK-380]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-369 — 6.77 Every route reads its body the same way (3 of 3) — each undo's check sits beside its type

## Goal

What an Undo sends back is checked beside the type it checks, so changing one without the other is hard to do.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.77 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7, step 4. Decision: D-282.
- **Split, 3 of 3**, and this part ticks 6.77. It waits for TASK-380 so that each check goes straight to its final module.
- **Already right:** `isFranchiseChange`, `isFollowChange`, `isHideChange`, `isMusicChange`, `isRemoveChange`, `isAddChange`.
- **To move, with the small checks only they use:** `parked/review` (`validChange`), `progress/book` (`validNote`, `validPlanRow`, `validChange`), its `note`, `position`, `rank` (`validRows`, `validChange`) and `read` (`validCopied`, `validRedate`, `validLogged`), `watch/status` (`validRow`, `validChange`), `watch/views` (`isChange`), `books/owned` (`parseChange`, `parseCopy`) and `plan` (`parseMove`). Look for others with `grep -rnE ': unknown[^)]*\)' src/app/api`.
- **The plan's move may be checked twice:** `parseMove` in `src/app/api/plan/route.ts` and `parsePlanMove` with the plan writes. Compare them. If they accept different things, stop and ask which is right.
- A check in `src/db` may use `src/lib`; it must not import a route.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-367 and TASK-368 proved it for every route; this part must keep it passing):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [ ] AC-2: A test fails when a file under `src/app/api` defines a check for a type that `src/db` exports.
- [ ] AC-3: Given an undo with a field missing, of the wrong kind, or unknown, each route named above answers the status and message it answers today, and writes nothing.

## Out of scope

- What any undo accepts.
- `progress/issue`'s `validPrior`, which moves with its write (TASK-386) if that comes first.

## Files likely touched

- the ten route files above
- the `src/db` modules that own each type: `settings-writes.ts`, `book-status-writes.ts`, `book-read-writes.ts`, `book-copy-writes.ts`, `plan-writes.ts`, `watch-writes.ts`, `watch-view-writes.ts`
- `test/bad-body.test.ts`

## Verification

- Automated: the source test fails on the code before this task; every undo suite passes unchanged; `npm run test:no-e2e`.
- Manual: none; nothing on screen changes.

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
