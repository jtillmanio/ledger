---
id: TASK-374
title: 6.79 `writes.ts` is split by subject (1 of 7) — the tests that read the file as text
status: Review
depends_on: [TASK-364]
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 1ad8ddfc
---

# TASK-374 — 6.79 `writes.ts` is split by subject (1 of 7) — the tests that read the file as text

## Goal

The tests that protect the book rules keep protecting them once the code is in many files.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2. Decision: D-282.
- **Split, 1 of 7.** TASK-375 to 380 move the code. This part serves 6.80 as well.
- **Four tests read one file by name:** `test/write-rules.test.ts` (each rule once in `writes.ts`, its unused exports, and which names stay private), `test/query-fragments.test.ts` (each rule once in `queries.ts`), `test/quarter.test.ts` (no quarter spelled out) and `test/year-rank-migration.test.ts` (a retired column named nowhere). They read every module in `src/db` instead.
- **Left alone, some would pass without checking anything.** Reading more files may also find a copy that was always there: report it as a finding, and give the test a named exception rather than fixing it here.
- `uncalled` in `write-rules` counts an import from `writes`. It must follow a name through a re-export list and from a sibling module.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part is the tests the moves rely on; TASK-380 proves the rest):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [x] AC-2: Given a second copy of a rule planted in another `src/db` module, each of the four tests that covers that rule fails; the PR shows it for each.
- [x] AC-3: Given a function exported from a module and named only on a re-export list, `write-rules` reports it as unused.

## Out of scope

- Moving any code.
- Fixing a copy the wider search finds.

## Files likely touched

- `test/write-rules.test.ts`, `test/query-fragments.test.ts`, `test/quarter.test.ts`, `test/year-rank-migration.test.ts`

## Verification

- Automated: those four, and `npm run test:no-e2e`.
- Manual: none.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Two rules are written twice (`booksNamed` and `bookMatches`; `latestRead` and `holdingsFor`), and five functions are called by tests alone → docs/05-roadmap.md § 6.83 (new)
- `STARTED_GROUPS` has left `write-rules`' list, so TASK-385 has no entry to drop → docs/tasks/TASK-385-delete-queries-file.md § Context
- Two sessions that set up worktrees at the same time were given the same test database → docs/05-roadmap.md § 0.21 (new)
- The export checks go by name: a local variable with a function's name counts as a use of it, an import written with a `.js` ending isn't followed, and no test covers `export { x }` of a module's own function → not tracked: accepted limits; the code has no case the first two hide, and the auditor's plant showed the third works

## Plan

_Approved by the owner in the `/implement-task` request (2026-12-27: "approve plan with recommendations"). Tests only: nothing under `src/` changes. The task is `model: sonnet`; it ran on Opus because the owner asked for no stops._

**Steps**

1. `test/db-source.ts`: read every module in `src/db`; `written(pattern)` names the top-level declaration each match is in. Expected values name declarations, not files, so a move PR changes none of them.
2. `query-fragments`: each rule is looked for in every module.
3. `write-rules`: the same. `uncalled` takes a set of files and follows a name through a re-export list and from a sibling module. The names only their own module uses are found wherever they are declared; one may be exported once a sibling imports it, and never goes on a re-export list. A listed name that is declared nowhere fails.
4. `quarter` and `year-rank-migration`: every module.
5. Plant a second copy of each rule in another module and show the test fail (AC-2).

**Files**

- `test/db-source.ts` (new; not in *Files likely touched*): one reader for the four tests
- `test/write-rules.test.ts`, `test/query-fragments.test.ts`, `test/quarter.test.ts`, `test/year-rank-migration.test.ts`

**Test strategy**

- AC-1: this part gives the moves their tests; `npm run test:no-e2e` is green.
- AC-2: a throwaway script plants each copy, runs the test and restores the file; its output goes in the PR.
- AC-3: `write-rules`, "a function named only on a re-export list".

**Copies the wider search finds** (named exceptions): the title and author match in `bookMatches` beside `booksNamed`; the latest-read join in `calibre-sync`'s `holdingsFor` beside `latestRead`; the quarter pattern in three CHECK constraints in `schema.ts`, which SQL has to spell out.

**Test-audit findings:** none (no source file changes).

**Risks:** a pattern that finds nothing also passes when it reads nothing, so the reader throws when it finds no module, and every list is compared whole.

## Review log

Verify R1 PASS | Spec R1 CHANGES (`export *`, a field's name counted as a call, an importer outside `src/db`) → fixed | Verify R2 PASS | Spec R2 APPROVE | Audit R1 PASS | CI R1 PASS

The first test run failed on rows another session was truncating: both worktrees had claimed `ledger_test_2` (0.21). This one moved to `ledger_test_3`. schema-reviewer and ui-verifier don't apply: only tests change.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
