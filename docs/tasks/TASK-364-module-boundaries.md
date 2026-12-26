---
id: TASK-364
title: 6.73 The boundaries between modules are checked
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-364 — 6.73 The boundaries between modules are checked

## Goal

A change that lets the browser reach the database code, or ties one medium's module to another's, fails a check instead of depending on someone noticing.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.73 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-1. Decision: D-282. **Both splits (6.79, 6.80) wait for this.**
- `server-only` goes in `src/db/index.ts`. Next resolves it itself and `vitest.config.ts` already stubs it; `src/lib/tmdb.ts` and `musicbrainz.ts` import it today. Check that nothing outside Next and vitest loads `src/db/index.ts` (`scripts/`, `test/e2e/`).
- **The test needs no database**, so it goes in vitest's no-database project (`scripts/lib` decides which files those are; `vitest.config.ts`). Read imports from the syntax tree, as `test/write-rules.test.ts` does, and leave out type-only imports.
- **Today's imports across media** start as the named list: `music-writes.ts` takes the rating rule from `watch-writes.ts` (6.75 removes it), and `queries.ts` takes `nextSeasonSql` from `watch-queries.ts` (6.82 removes it). Franchises are watch's own. The shared helpers in `writes.ts` aren't a medium's until 6.79 gives them a module; say how the test treats that file.
- The list may only shrink: an entry nothing uses any more fails the test.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
`npm test`: a test fails on a value import from `src/components` to `src/db`
(`InboxCount.tsx` and `LastRun.tsx` excepted by name), on any import from
`src/db` to `src/components`, on a circular value import inside `src/db`, and
on one medium's module importing another's that isn't on its named list; and
`npm run build` fails when a client component imports `@/db`.
- [ ] AC-2: Given a source set the test builds itself, each of the four breaks is reported with the file and what it imports, and a type-only import is not.
- [ ] AC-3: Given an entry on the named list that no file needs, the test fails and names it.
- [ ] AC-4: The PR shows `npm run build` failing with `import { db } from "@/db"` added to a client component, and passing without it.

## Out of scope

- Removing the imports on the named list (6.75, 6.82).
- Sorting `src/lib` into folders.
- An ESLint plugin.

## Files likely touched

- `src/db/index.ts`
- `test/module-boundaries.test.ts` (new)

## Verification

- Automated: `test/module-boundaries.test.ts`; `npm run test:no-e2e`; `npm run build`.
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
