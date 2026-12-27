---
id: TASK-365
title: 6.75 The rating, free-id and whole-number rules have one home (1 of 2) — the rating rule
status: Ready
depends_on: [TASK-364]
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-365 — 6.75 The rating, free-id and whole-number rules have one home (1 of 2) — the rating rule

## Goal

The rule for a rating, 0.5 to 5 in half steps, belongs to no medium, so music and games use it without reaching into watch.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.75 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-4. Decision: D-282.
- **Split, 1 of 2.** This part is the rating. TASK-366 is the free id and the whole number, and ticks 6.75.
- `RATING_MIN`, `RATING_MAX` and `isRating` move from `src/db/watch-writes.ts` to `src/lib/rating.ts`. They are used in `watch-writes.ts`, `music-writes.ts`, and the watch and music status routes; `WatchWrite.tsx` builds its list of ten ratings by hand and takes it from there too.
- The database's own checks on a rating (`src/db/schema.ts`) stay as they are.
- Take music's entry off TASK-364's named list.
- *From TASK-364 (6.73, PR #642):* music has three lines on that list (`ACROSS_MEDIA` in `test/module-boundaries.test.ts`), one for each name; take off all three. The test reads `src/db` only, so `src/app/api/music/status/route.ts` isn't on it: AC-1's *no music file imports from a watch module* needs an assertion that covers routes too.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the rating clause and *no music file imports from a watch module*; TASK-366 proves the rest):
`npm test`: a test fails when a second copy of any of the three rules is written
in `src/`; no music file imports from a watch module; and the status, shelf,
franchise, view, artist and add tests pass with their expected values
unchanged.
- [ ] AC-2: Given `isRating`, 0.5, 3 and 5 are accepted, and 0, 0.25, 5.5, "3", NaN and null are refused.
- [ ] AC-3: The rating menu in `WatchWrite.tsx` still offers 0.5 to 5 in the same order.

## Out of scope

- The free-id and whole-number rules (TASK-366).
- Any change to the scale.

## Files likely touched

- `src/lib/rating.ts` (new)
- `src/db/watch-writes.ts`, `src/db/music-writes.ts`
- `src/app/api/watch/status/route.ts`, `src/app/api/music/status/route.ts`
- `src/components/WatchWrite.tsx`
- `test/shared-rules.test.ts` (new), `test/module-boundaries.test.ts`

## Verification

- Automated: `test/shared-rules.test.ts` (new) fails on today's code; `test/watch-status.test.ts`, `test/music-status.test.ts`; `npm run test:no-e2e`.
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
