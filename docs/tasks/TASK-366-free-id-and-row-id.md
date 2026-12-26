---
id: TASK-366
title: 6.75 The rating, free-id and whole-number rules have one home (2 of 2) — the free id and the whole number
status: Ready
depends_on: [TASK-365]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-366 — 6.75 The rating, free-id and whole-number rules have one home (2 of 2) — the free id and the whole number

## Goal

Choosing an unused id, and checking that a number fits the database, are each written once.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.75 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-4. Decision: D-282. Findings: `docs/review/tech-debt.md` § TD-11 and § TD-14.
- **Split, 2 of 2**, and this part ticks 6.75.
- **Two ways of freeing an id, on purpose:** `-2`, `-3` and so on (`franchise-writes.ts`, `title-shelf-writes.ts`, `watch-view-writes.ts`, `writes.ts` in two places) and a repeated `-x` (`src/lib/issue-slug.ts`, `music-catalog.ts`, `writes.ts` in one). An id is stored and linked to, so **each caller keeps the way it has.** They go in `src/lib/issue-slug.ts`.
- **The largest integer** (2147483647) is typed out in about 20 files: `grep -rnE '2_?147_?483_?647' src`. One module holds the number and the check for a row id (1 or more). Checks that differ (0 allowed, text allowed) keep their own rule and use the number.
- `src/lib/hardcover.ts`, `tmdb.ts` and `musicbrainz.ts` each check the same way under their own name; use the shared one.
- Over eight files because the number is typed in so many; each edit is one line.
- Best before 6.79, which moves the code in `writes.ts`. If that has started, the callers are in the modules `docs/review/db-split-map.md` names.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-365 proved the rating clause; this part proves the rest):
`npm test`: a test fails when a second copy of any of the three rules is written
in `src/`; no music file imports from a watch module; and the status, shelf,
franchise, view, artist and add tests pass with their expected values
unchanged.
- [ ] AC-2: Given ids `a` and `a-2` taken, the numbered way answers `a-3`; given `a` and `a-x` taken, the other answers `a-x-x`; and with `a` free both answer `a`.
- [ ] AC-3: Given the row-id check, 1 and 2147483647 are accepted, and 0, -1, 1.5, 2147483648, "1" and null are refused.

## Out of scope

- Changing any stored id, or which way a caller frees one.
- The longest allowed book id (TD-35).

## Files likely touched

- `src/lib/issue-slug.ts`; `src/lib/row-id.ts` (new)
- `src/db/writes.ts`, `franchise-writes.ts`, `title-shelf-writes.ts`, `watch-view-writes.ts`, `music-catalog.ts`, `music-writes.ts`, `watch-writes.ts`, `watch-queries.ts`, `queries.ts`
- the routes and `src/lib` files the grep above lists
- `test/shared-rules.test.ts`

## Verification

- Automated: `test/shared-rules.test.ts` fails on today's code; the add, shelf, franchise, view and artist suites pass unchanged; `npm run test:no-e2e`.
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
