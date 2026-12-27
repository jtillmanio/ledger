---
id: TASK-365
title: 6.75 The rating, free-id and whole-number rules have one home (1 of 2) — the rating rule
status: Done
depends_on: [TASK-364]
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: d85e0b26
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the rating clause and *no music file imports from a watch module*; TASK-366 proves the rest):
`npm test`: a test fails when a second copy of any of the three rules is written
in `src/`; no music file imports from a watch module; and the status, shelf,
franchise, view, artist and add tests pass with their expected values
unchanged.
- [x] AC-2: Given `isRating`, 0.5, 3 and 5 are accepted, and 0, 0.25, 5.5, "3", NaN and null are refused.
- [x] AC-3: The rating menu in `WatchWrite.tsx` still offers 0.5 to 5 in the same order.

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

- D-214 and D-244 still name `src/db/watch-writes.ts` as the rating rule's home → not tracked: D-282 accepts AR-4, which names `src/lib/rating.ts`, and an old decision's row isn't rewritten
- The album sheet needs a rating control, and `RatingSelect` is in `WatchWrite.tsx`, a watch module a music file can no longer import from → docs/tasks/TASK-233-artist-page-and-album-sheet.md § Context
- `title_status.rating` and `season_status.rating` have no CHECK, as `album_status.rating` does (schema-reviewer) → not tracked: it predates this task, every watch write already goes through `isRating`, and a CHECK is a schema change for the owner to ask for

## Plan

Approved by the owner when starting the session ("approve plan with recommendations"), 2026-12-27.

**Steps**

1. `test/shared-rules.test.ts` (new): the rule's values, the rating menu as rendered, and a scan of `src/` for a second copy. `test/module-boundaries.test.ts`: music's three lines leave `ACROSS_MEDIA`, and a new rule covers every music file in `src/`, routes and types included. See both fail on today's code.
2. `src/lib/rating.ts` (new): `RATING_MIN`, `RATING_MAX`, `isRating`, moved as they are, and `RATINGS`, the ten values in order.
3. `watch-writes.ts`, `music-writes.ts` and both status routes import from it; `watch-writes.ts` re-exports nothing. `WatchWrite.tsx` takes `RATINGS` from it.

**Files:** the eight under *Files likely touched*, no others in code.

**Test strategy**

- AC-1: `test/shared-rules.test.ts` "the rating rule is written in src/lib/rating.ts alone"; `test/module-boundaries.test.ts` "no music file imports from a watch module"; the existing status, shelf, franchise, view, artist and add tests, not edited.
- AC-2: `test/shared-rules.test.ts` on `isRating`.
- AC-3: `test/shared-rules.test.ts` renders `RatingSelect` and reads its options.

**Test-audit findings:** none. The open ones on these files are in code this doesn't change.

**Risks:** the scan reads the shapes a copy takes (the names, the half-step check, the list, the range), not every possible spelling. `src/db/schema.ts` is exempt: its CHECKs stay. TASK-366 adds its two rules to the same table in the test.

**Size:** eight files, no schema, nothing on screen changes.

## Review log

Verify R1 PASS (vitest 6112 passed and 14 skipped, SQL views, 446 Python; the browser suite is CI's)
Spec R1 APPROVE | Schema R1 APPROVE | their optional points taken: the watch pattern, two more copy spellings, the rule's comment
Verify R2 PASS (vitest 6114 passed and 14 skipped) | Audit R1 PASS | CI R1 PASS (ab08bfb7, every browser shard)
Not re-reviewed after R1: the fixes are the reviewers' own suggestions, in two test files and a comment; the audit read them
UI not run: nothing on screen changes, and ui-verifier can't sign in from a worktree; the menu is rendered in `test/shared-rules.test.ts` and CI's watch specs use it
Close-out check R1 APPROVE | CI R2 PASS (7b724fdd, every browser shard) | Vercel refused by the daily limit, then PASS on 1a228252 | accepted
The session ran on Opus, not the task's `sonnet`: the owner asked for no stops

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
