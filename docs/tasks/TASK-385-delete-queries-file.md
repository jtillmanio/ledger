---
id: TASK-385
title: 6.80 `queries.ts` is split by subject (5 of 5) — importers use the modules, and the old file goes
status: Ready
depends_on: [TASK-384]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-385 — 6.80 `queries.ts` is split by subject (5 of 5) — importers use the modules, and the old file goes

## Goal

Each screen and route names the module it depends on, and the old file is gone.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3 and § Decisions to change. Decision: D-282.
- **Split, 5 of 5**, and this part ticks 6.80.
- **Only import lines change** in `src` and `test`: 111 files in `src` and about 100 tests at `266c378d`. Do it with a script that reads `docs/review/db-split-map.md`, then let the type-check find what it missed. Over eight files for that reason.
- **Merge when nothing else is open:** it touches a line in many files, so any open branch will conflict.
- **Documents that name the file as where things are** change: `.claude/kit.json` (`largeFiles`: this file goes, and any module over about 50 KB joins), `.claude/project/spec-reviewer.md`, `.claude/rules/schema.md`, `.claude/rules/ui.md`, `docs/schema-notes.md`, `docs/02-architecture.md` § 4, `docs/03-data-model.md`, `docs/HANDOFF.md`, `docs/DIAGRAMS.md`, `README.md`, open entries in `docs/05-roadmap.md` (never a **Check:** line), and open task files. Reviews, decisions, Done entries and `docs/archive/` are history and stay.
- **Five tests replace `@/db/queries` with a stand-in:** `test/follows.test.ts`, `test/inbox.test.tsx`, `test/library-page.test.tsx`, `test/list-totals.test.tsx`, `test/year-chips.test.tsx`. A stand-in for a module the screen no longer reads does nothing, so each must change.
- `watch-queries.ts` and `franchise-queries.ts` keep their names; don't catch them in a search for `queries.ts`.
- `test/write-rules.test.ts` lists `STARTED_GROUPS` under `queries`, a name that is already gone: drop the entry. `test/ci-scope.test.ts` and `test/release.test.ts` use the old path as an example: use a module that exists.
- *From TASK-374 (6.79, PR #657):* `STARTED_GROUPS` has already left `write-rules`' list, so there is no entry to drop.
- *From TASK-381 (6.80, PR #709):* a sixth test replaces `@/db/queries` with a stand-in: `test/word-count-screens.test.tsx`.
- *From TASK-382 (6.80, PR #715):* the `Raw SQL against the views…` comment in `queries.ts` is about the whole file. It goes when the file does, since `.claude/rules/schema.md` holds the rule.
- *From PR #712 (TASK-380, 6.79), what worked for the old writes file:*
  - A script that edits by syntax tree needed four shapes: a named `import` (one per module, sorted); `const { … } = await import(…)`; one variable or type alias for the whole module (`typeof import(A) & typeof import(B)`, `{ ...(await import(A)), ...(await import(B)) }`); and `import("…").Name` as a type. It takes the name → module map from the old file's export lists.
  - `test/db-split.test.ts`: add `queries` to `GONE`. That alone drops the old-file tests for its modules.
  - `test/module-boundaries.test.ts`: `queries` leaves `SHARED`, and the case that says `SHARED` lets `queries.ts` re-export books and comics parts has nothing left to say there.
  - Besides the documents listed above, the old file was named in comments in `src`, `test` and `etl/views.sql` (one in a comment inside a query string), in `docs/STATUS.md`, and by path in open findings of `docs/review/test-audit.md`, which got one bullet in § Closing a finding.

- *From TASK-383 (6.80, PR #721):* two header comments can be said better when those files are next touched. `book-status-queries.ts` lists four "tabs", but *Listen next* is a group inside *Up next*, not a tab. `collection-queries.ts` says "the books you own by series", but `collection()` also serves the *Want* tab and the books in no series.
- *From TASK-384 (6.80, PR #724):* `queries.ts` now holds only its export lists and the `Raw SQL against the views…` comment. `db-split` "holds nothing but named re-exports" ends by itself once `queries` is in `GONE`. The comment above `SHARED` in `test/module-boundaries.test.ts` has a sentence about `queries` that goes with its entry. `src/db/carry.ts` is the one module in `src/db` that imports from `@/db/queries`.
- *From TASK-384 (6.80, PR #724):* comments in `etl/views.sql` name `src/db/queries.ts` (seven places at this PR, one of them about `keepGoing`, which moved to `book-dashboard-queries.ts`). AC-2's `git grep` doesn't cover `etl/`, so look there too.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the end state. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [ ] AC-2: `git grep` for `queries.ts` and for an import of the old module finds nothing in `src`, `test`, `scripts`, `.claude` or an open task; the PR lists each remaining mention and why it is history.
- [ ] AC-3: `test/db-split.test.ts` fails if `src/db/queries.ts` exists again.
- [ ] AC-4: The five tests with a stand-in for `@/db/queries` replace the module their screen reads, and each still fails when its screen's data is wrong (the PR shows one).

## Out of scope

- Any change to a function.
- Sending a comics-only change to the comics browser tests alone (it would change D-173).

## Files likely touched

- `src/db/queries.ts` (deleted)
- the importers in `src` and `test`; the documents above
- `test/db-split.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`; `npm run test:no-e2e`; the whole browser suite in CI.
- Manual: `npm run dev`, open each medium's dashboard, a book, a run and `/plan` → expected: as before.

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
