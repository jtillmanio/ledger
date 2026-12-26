---
id: TASK-362
title: 6.74 A new medium is missed nowhere
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-362 — 6.74 A new medium is missed nowhere

## Goal

Adding a medium makes the type-check name every place that still needs its words or its link, so music and games can't quietly show another medium's.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.74 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Review: `docs/review/architecture-review.md` § AR-5. Decision: D-282. **TASK-231 waits for this.**
- **To change:** `progressNavHref` in `src/components/nav/items.ts`; `waitingLabel` and `ProgressEmpty` in `src/components/ProgressRows.tsx`; `parkedMedia` in `src/lib/inbox.ts`; the written-out medium type on `ProgressRow` in `src/db/queries.ts`. Each becomes a `Record` or a type taken from `MEDIA` (`src/lib/last-medium.ts`).
- **`MEDIA` stays the one list.** Orders differ on purpose: the navigation runs Comics, Books, Watch and `/progress`'s chips run Books, Comics, Watch (frame E9). Keep both.
- **A medium can be in the shell before it has rows on `/progress`** (music, between TASK-231 and TASK-244) or a parked group (TASK-234). A lookup says so by name for that medium; it never falls through to *All* or to books by accident.
- The inbox's `KINDS` is also a database constraint (`inbox_kind_check`) and already has music, so it stays a list of its own.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npx tsc --noEmit` fails, naming each lookup, when a medium is added to `MEDIA`
and nothing else changes; and `npm test` passes with every expected word and
link unchanged for books, comics and watch.
- [ ] AC-2: `/progress`'s chips and the navigation keep today's order, and `test/progress-lib.test.ts`, `test/progress-rows.test.tsx` and `test/nav-items.test.tsx` pass with no expected value changed.

## Out of scope

- Adding music to `MEDIA` (TASK-231) or to `/progress` (TASK-244).
- The inbox's kinds and `resolveHref`.

## Files likely touched

- `src/lib/last-medium.ts`, `src/lib/progress.ts`, `src/lib/inbox.ts`
- `src/components/nav/items.ts`, `src/components/ProgressRows.tsx`
- `src/db/queries.ts`: the type only

## Verification

- Automated: `test/progress-lib.test.ts`, `test/progress-rows.test.tsx`, `test/nav-items.test.tsx`, `test/inbox.test.ts`; the PR shows the type errors from adding a medium to `MEDIA` and nothing else.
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
