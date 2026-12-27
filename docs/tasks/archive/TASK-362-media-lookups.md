---
id: TASK-362
title: 6.74 A new medium is missed nowhere
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 2698e658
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

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npx tsc --noEmit` fails, naming each lookup, when a medium is added to `MEDIA`
and nothing else changes; and `npm test` passes with every expected word and
link unchanged for books, comics and watch.
- [x] AC-2: `/progress`'s chips and the navigation keep today's order, and `test/progress-lib.test.ts`, `test/progress-rows.test.tsx` and `test/nav-items.test.tsx` pass with no expected value changed.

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

- 6.74 for the parked review: music's `PARKED_GROUP` entry has to change from `null` when music gets its group; nothing flags one left behind → docs/tasks/TASK-234-music-parked.md § Context
- 6.74 for `/progress`: music's `ON_PROGRESS`, `WAITING` and `EMPTY` entries turn on together, and the SQL in `progressRows` isn't covered by the type check. The words for exactly one missing book are untested, as before this task → docs/tasks/TASK-244-music-on-progress.md § Context

## Plan

_Approved by the owner in session, 2026-12-26 ("approve plan with recommendations"), who also said no input was needed, so the task runs in an Opus session although its `model` is sonnet._

**Steps**

1. `src/lib/progress.ts`: `ON_PROGRESS: Record<Medium, boolean>`, in the chips' order (E9), says which media have rows. `MEDIUMS` derives from it; `MediumChip` is `"all" | Medium`.
2. `src/components/nav/items.ts`: `progressNavHref` reads `ON_PROGRESS`, so the nav can't open a chip the page doesn't draw. A medium with `false` opens *All*, by name.
3. `src/components/ProgressRows.tsx`: `MEDIUM_NAME`, `MEDIUM_ICON`, the waiting words and the empty state's words and link are `Record<Medium, …>`. The last two take `null` for a medium with no rows yet. `waitingLabel` loses its `books` default.
4. `src/lib/inbox.ts`: `parkedMedia` walks `MEDIA` through `PARKED_GROUP: Record<Medium, keyof ParkedMedia | null>`; comics is `null` (nothing in comics is parked).
5. `src/db/queries.ts`: `ProgressRow.medium` is `Medium` (the type only).

**Files:** the five above; `test/media-lookups.test.ts` (new, not in "Files likely touched"); `test/progress-rows.test.tsx` (cases added, no expected value changed).

**Test strategy**

- AC-1: `test/media-lookups.test.ts` type-checks the real files with one more medium in `MEDIA` and expects an error at each lookup, by name, and nowhere else; it also pins every word and link for books, comics and watch. The PR shows the whole `npx tsc --noEmit` output for the same edit.
- AC-2: the three named test files, unchanged in every expected value.

**Test-audit findings:** none. U8-note-too-long (`noteText`) and E2-universe-page-nav (a `NAV_ITEMS` entry) are in these files but not in code the plan changes.

**Risks:** `ProgressRows.tsx` is a UI file, so CI's `/progress` and inbox browser specs are the check that nothing on screen moved. No schema, no split.

**Follow-ups:** a note to TASK-234 and to TASK-244, naming the entries each turns on for music.

## Review log

- Verify R1 PASS (6,062 vitest) | Schema R1 APPROVE | Spec R1 CHANGES (books' and comics' name and glyph pinned nowhere; plan's Files line not met) → fixed | Verify R2 PASS (6,064 vitest) | Spec R2 APPROVE | Audit R1 PASS (37 of 38 mutations caught; the survivor is on behaviour this task kept) | Claude's PR review: no issues.
- CI: the run on `46d05c5f` was cancelled by the next push, with nothing failed. The run on `ace7de7a` PASS, every project on ten shards.
- Close-out head 240eec06: CI PASS, Vercel PASS (docs only, the first preview serves it), drift merge as-is. Accepted under the owner's instruction to accept once the PR is green.
- ui-verifier not run: it can't sign in from a worktree. Nothing on screen changes; the words and links are pinned by tests that also pass on the old code, and CI's browser specs cover `/progress` and the inbox.
- Vercel: deployed `46d05c5f`; refused `ace7de7a` (tests only) for the account's daily limit of 100 deployments.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0 (one plan gap)
- Plan revisions after approval: 0
