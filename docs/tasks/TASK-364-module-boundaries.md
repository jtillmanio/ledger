---
id: TASK-364
title: 6.73 The boundaries between modules are checked
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 2e7fe088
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

- [x] AC-1 (roadmap **Check:**, verbatim):
`npm test`: a test fails on a value import from `src/components` to `src/db`
(`InboxCount.tsx` and `LastRun.tsx` excepted by name), on any import from
`src/db` to `src/components`, on a circular value import inside `src/db`, and
on one medium's module importing another's that isn't on its named list; and
`npm run build` fails when a client component imports `@/db`.
- [x] AC-2: Given a source set the test builds itself, each of the four breaks is reported with the file and what it imports, and a type-only import is not.
- [x] AC-3: Given an entry on the named list that no file needs, the test fails and names it.
- [x] AC-4: The PR shows `npm run build` failing with `import { db } from "@/db"` added to a client component, and passing without it.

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

- TASK-364's test reads the media rule in `src/db` only, so the music status route's import of watch's rating rule isn't on its named list; TASK-365's "no music file imports from a watch module" needs its own assertion → docs/tasks/TASK-365-one-rating-rule.md § Context
- AC-4 and the Check: the build fails when the client component *uses* what it imports from `@/db`. An import nothing uses is erased, so that build passes and no database code reaches the browser → not tracked: the PR shows both builds; the wording is the owner's
- Type-only imports between media aren't reported (there are none); the Check doesn't say → not tracked: the owner's choice, one line to change
- A circle that leaves `src/db` and comes back through `src/lib` isn't reported (there are none) → not tracked: the Check says "inside `src/db`"
- In a route sheet, a browser Back within milliseconds of the refresh after a save, then Forward, still loses the sheet's count (`src/components/RouteSheet.tsx`, D-285) → not tracked: the code's own comment accepts it; only a test presses that fast

## Plan

Approved in advance by the owner ("approve plan with recommendations", 2026-12-26), who also asked for no stops, so an Opus session carried on with a `model: sonnet` task.

**Steps**

1. `test/module-boundaries.test.ts` (new, no database): one function takes a set of sources and returns every break and every list entry nothing needs. It runs on the real `src/` and on small sets the test writes. It fails first on the missing `server-only`.
2. `src/db/index.ts`: `import "server-only"`.
3. AC-4: `npm run build` with `import { db } from "@/db"` in a client component, then without; both results go in the PR.

**Files:** `src/db/index.ts`, `test/module-boundaries.test.ts`; nothing outside *Files likely touched*.

**How the rules are read**

- **Media:** a `src/db` module's medium comes from its file name (`book-`, `calibre-`, `backfill`, `carry`: books; `comics-`; `music-`; `watch-`, `franchise-`, `title-shelf-`: watch).
- **`writes.ts` and `queries.ts` are shared**, with `schema`, `index` and `export-tables`: any module may import them, and what they take from watch or music must be on the named list (`nextSeasonSql` is). They may import books' and comics' modules, whose code they hold: 6.79 and 6.80 leave them as re-export lists of those parts. A module that is neither a medium's nor shared fails the test, so each part 6.79 and 6.80 split off gets placed.
- **The named list goes by file and imported name**, so it can shrink one name at a time (TASK-387 AC-2). The two excepted components are held to it too.
- **`src/db` to `src/components` counts type-only imports.** The Check says "any import" there, and the roadmap outranks AC-2's "a type-only import is not". There is none today.
- **Between media, only value imports count.** The Check doesn't say which; Context and AC-2 leave type-only ones out. There is none today either, so the owner can have it the other way for one line.
- **An import the test can't follow is reported too** (spec review round 1): any spelling TypeScript takes is resolved, and a path with no file, or one computed at run time, fails.
- **`src/db` only for the media rule**, as Context's list says. The music status route also takes the rating rule from watch; TASK-365 removes it.

**Test strategy:** AC-1: *the boundaries in src/*, and the build. AC-2: *each break is reported…*. AC-3: *a name on a list that no file needs any more*. AC-4: by hand, two builds.

**Test-audit findings:** none on `src/db/index.ts`.

**Risks:** something outside Next and vitest loading `src/db/index.ts` would break on `server-only`. Checked with the import graph of `scripts/`, `test/e2e/` and the root configs: nothing does (`drizzle.config.ts` reads `schema.ts`).

**Revision (2026-12-26, after two red CI runs):** `test/e2e/watch-detail.spec.ts` is changed too. Its test for a browser Forward (#640) failed CI here twice. Repeated on a local build it failed 7 of 15 times with this task's `src/db/index.ts` and 8 of 15 with main's, so it isn't this change. It pressed Back once the refresh's response had arrived, sometimes before the sheet had put its count back on the history entry. It now waits for that count: 15 of 15 pass. Fixed here by `.claude/project/implement-task.md` (a flaky test is fixed on the branch, not run again).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS (with a clean `npm run build`) | Spec R1 CHANGES (an import the test couldn't resolve was skipped; the plan misquoted the Check) → fixed | Verify R2 FAIL (`db-reset.test.ts`: the reviewer's own vitest run reset the shared test database's settings, not the change) | CI R1 FAIL (`watch-detail.spec.ts:318`, w390-light) | Spec R2 APPROVE | Verify R3 PASS | CI R2 FAIL (the same) → repeated 15 times with and without the change, 7 and 8 failures: the test's own race from #640, fixed | Verify R4 PASS, with the whole spec | CI R3 PASS | Audit R1 PASS | Spec R3 APPROVE (the browser test and the close-out)

Schema review: not run, no migration, schema, view, query or load changed. UI: nothing on screen changed.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 3
- First-pass AC FAILs: 1 (AC-1, import spellings)
- Plan revisions after approval: 1 (`watch-detail.spec.ts`)
