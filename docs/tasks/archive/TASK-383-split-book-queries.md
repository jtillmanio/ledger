---
id: TASK-383
title: 6.80 `queries.ts` is split by subject (3 of 5) — status, a book, the Collection, follows, groupings, shelves and Top books
status: Done
depends_on: [TASK-382]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 31f0a77f
---

# TASK-383 — 6.80 `queries.ts` is split by subject (3 of 5) — status, a book, the Collection, follows, groupings, shelves and Top books

## Goal

Seven kinds of books read each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 3 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Seven modules, about 1,360 lines, one commit each. The Collection comes before a book's own page, and follows before groupings, since the later one uses the earlier.
- *From TASK-381 (6.80, PR #709):* `library-queries.ts` takes the type `ToReadLevel` from `./queries`. Point it at `book-status-queries.ts` when that exists; the type-check won't ask for it, since `queries.ts` will still re-export the name.
- *From TASK-382 (6.80, PR #715):* `plan-queries.ts` and `plan-pick-queries.ts` take the type `ToReadLevel` from `./queries` too. Point all three at `book-status-queries.ts` together.
- *From TASK-382 (6.80, PR #715):* the scripts are in that PR's body, with a `FREE` that is used and `found !== 1`. `TO_READ_LEVELS` sits under both the `Raw SQL against the views…` comment and the `books` heading, so `STAY` has to name both when it moves.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-385 proves the rest. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [x] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [x] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/book-status-queries.ts`, `book-detail-queries.ts`, `collection-queries.ts`, `follow-queries.ts`, `grouping-queries.ts`, `shelf-queries.ts`, `book-top-queries.ts` (new, in `src/db`)
- `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the status, series, shelves and follows suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The scripts are in PR #721's body. `STAY` has to name the `Raw SQL against the views…` comment for `book-add-queries.ts` and for any module moved after it, and `FREE` the headings that go along (the books dashboard has two) → `docs/tasks/TASK-384-split-progress-queries.md` § Context
- `progress-queries.ts` matches no pattern in `MEDIUM` (`test/module-boundaries.test.ts`), so it needs a place there or in `SHARED` → `docs/tasks/TASK-384-split-progress-queries.md` § Context
- The header comments of `book-status-queries.ts` and `collection-queries.ts` are narrower or looser than what the modules hold (schema review, optional) → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- The four findings under *Test-audit findings* still name `src/db/queries.ts` → not tracked: they stay open in `docs/review/test-audit.md`, and the next change to those functions finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `queries.ts` at `31f0a77f`: every declaration it lists for these seven modules is there. The whole move was tried on copies outside the repo with the script below, by the planner and again by the checker. It type-checked after each module, the comparison found nothing lost or changed, eslint was clean on the changed files, and the two source-reading tests passed after the move. Before it, the 21 new `db-split` tests failed. Nothing that needs the database was run.

**Steps**

0. `gh pr list`: no open PR may change `src/db/queries.ts` or be another split part (none was open at planning). If one is, end with the outcome `blocked` and name it. Then `git fetch origin main`; if `main` has moved, `git rebase origin/main` (the branch holds only this plan). Then note the base commit (`git rev-parse HEAD`) for the scripts.
1. **Scripts**, saved as files in the session temp folder, not in the repo, and run from the project's folder. `gh pr view 715 --json body --jq .body` holds `move.mjs`, `lines.mjs` and `compare.mjs`, each a `js` block that starts with a comment naming it. Change them as *Changes to the scripts* says.
2. **One module at a time, one commit each,** in the order of steps 3 to 9. For each:
   - Add that module's entry (*Test entries*) to `test/db-split.test.ts` and run `node scripts/test-files.mjs test/db-split.test.ts test/module-boundaries.test.ts`. The module's three `db-split` tests fail. Keep the output for the PR.
   - Run the move script, make the hand edits the step names, then `npx tsc --noEmit` and the same two tests: all pass. Commit.
   - The line counts below are what the script prints. `pruned in …: today` is expected in step 4 (an import only a parameter's name matched).
3. `node <temp>/move.mjs book-status-queries.ts`: 11 declarations, 194 lines. The script prints that two comments stay in `queries.ts`: `Raw SQL against the views…` and the `books` heading. It prints that `queries.ts` imports back `ToReadLevel`, for a type that moves in TASK-384. Hand edits:
   - In `library-queries.ts`, `plan-queries.ts` and `plan-pick-queries.ts`, `import type { ToReadLevel } from "./queries";` becomes `from "./book-status-queries";`. The type-check doesn't ask for it.
   - In `queries.ts`, take out one of the two blank lines under the `books` heading.
4. `node <temp>/move.mjs collection-queries.ts`: 7 declarations, 138 lines; `queries.ts` imports back `NameDifference bookNameDifferences`, for step 5. Hand edit: the `MEDIUM` line in `test/module-boundaries.test.ts` (*Test entries*). Without it the test says the module is unplaced.
5. `node <temp>/move.mjs book-detail-queries.ts`: 9 declarations, 197 lines; imports back nothing. Hand edit: in `collection-queries.ts`, `import type { OwnedBookCopy } from "./queries";` becomes `from "./book-detail-queries";`. The two modules then name each other, but this side is an `import type`, erased at build, so there is no circle.
6. `node <temp>/move.mjs follow-queries.ts`: 14 declarations, 206 lines; imports back `FollowPassCount PASS_JSON`, for step 7.
7. `node <temp>/move.mjs grouping-queries.ts`: 17 declarations, 381 lines; imports back nothing.
8. `node <temp>/move.mjs shelf-queries.ts`: 8 declarations, 110 lines; imports back nothing.
9. `node <temp>/move.mjs book-top-queries.ts`: 5 declarations, 112 lines; imports back nothing, and prints the same two comments again. Hand edit: take the `books` heading out of `queries.ts`, with the blank lines around it down to one. All it headed has moved, and the `add issues` heading comes next. `Raw SQL against the views…` stays. `queries.ts` has 1,103 lines left, with no double blank line.
10. `npm run lint` on the seven commits together.
11. Read the imports and the re-export lists at the top of the new files and `queries.ts`. Expected:
    - `book-status-queries.ts` takes values from `./query-parts`, `./library-queries` and `./plan-queries` (`TOP_GENRES`); `book-detail-queries.ts` from `./query-parts` and `./collection-queries`; `grouping-queries.ts` from `./query-parts`, `./library-queries` and `./follow-queries` (`PASS_JSON`); `shelf-queries.ts` from `./library-queries`. `collection-queries.ts`, `follow-queries.ts` and `book-top-queries.ts` take values from `./index` alone.
    - No module in `src/db` imports from `./queries`. `queries.ts` no longer imports `TOP_GENRES`.
    - `queries.ts` re-exports by name what the map lists as *Exported today*: 11 from status, 7 from the Collection, 8 from detail, 12 from follows, 16 from groupings, 8 from shelves, 5 from Top books. `PASS_JSON` is on no list.
12. `node <temp>/compare.mjs <base> src/db/queries.ts`: the same number of declarations before and after (1,169 at planning), 71 moved, 214 exported names before and after, "nothing lost, changed or written twice". `node <temp>/lines.mjs <base>`: only imports, export lists, the seven header lines and the `books` heading differ. Both outputs and the three scripts go in the PR; say there that the heading was taken out.
13. The two touched tests with `test/query-fragments.test.ts` and `test/write-rules.test.ts`, then `verify.full`.

**Changes to the scripts** (PR #715's)

- `compare.mjs` runs as it is.
- `lines.mjs`: in `after`, the files are `"queries.ts", "book-status-queries.ts", "collection-queries.ts", "book-detail-queries.ts", "follow-queries.ts", "grouping-queries.ts", "shelf-queries.ts", "book-top-queries.ts"`.
- `move.mjs`: these replace `HEAD`, `FREE` and `STAY`. Nothing else changes.

  ```js
  const HEAD = {
    "book-status-queries.ts": "// The books status screen's tabs: In flight, Up next, what to listen to next and Done",
    "collection-queries.ts": "// The Collection: the books you own by series, and where a source's title or author differs from yours",
    "book-detail-queries.ts": "// One book, for its sheet and its page: its facts, its reads and the copies you own",
    "follow-queries.ts": "// What you follow: what a book belongs to, a reread's count, a finish's offer and the started-series review",
    "grouping-queries.ts": "// The series, author and universe pages, and the lists of series and universes",
    "shelf-queries.ts": "// Your book shelves: the list, and one shelf with its books",
    "book-top-queries.ts": "// Top books: a year's finished reads in rank order, and what the rank sorter compares",
  };
  const FREE = {};
  const OVER = /^\/\* (Raw SQL against the views in etl\/views\.sql\.|-+ books \*\/$)/;
  const STAY = { "book-status-queries.ts": OVER, "book-top-queries.ts": OVER };
  ```

**Test entries**

- `test/db-split.test.ts`: the seven modules join the `queries` part of `MOVED`, after `"src/db/plan-recipe-queries.ts"`, in the order of the steps, names copied from the map: *Exported today* is `exported`, *Shared with a sibling module only* is `shared`, *Private* is `own` (leave out one the map says is "none"). `GONE` stays as it is. The tests themselves don't change.
- `test/module-boundaries.test.ts`: the books line of `MEDIUM` gains `collection-.+`, `grouping-.+` and `shelf-.+`, all three in step 4:

  ```ts
  [/^(?:book-.+|calibre-.+|collection-.+|follow-.+|grouping-.+|library-.+|listen-.+|plan-.+|shelf-.+|backfill|carry)$/, "books"],
  ```

  `title-shelf-writes` stays watch's: the pattern starts at the name's start.

**Files**

- `src/db/book-status-queries.ts`, `src/db/collection-queries.ts`, `src/db/book-detail-queries.ts`, `src/db/follow-queries.ts`, `src/db/grouping-queries.ts`, `src/db/shelf-queries.ts`, `src/db/book-top-queries.ts` (new): the moved reads
- `src/db/queries.ts`: loses them and re-exports their names
- `src/db/library-queries.ts`, `src/db/plan-queries.ts`, `src/db/plan-pick-queries.ts`: one import line each. Not in *Files likely touched*; the Context's notes ask for it
- `test/db-split.test.ts`: the seven entries
- `test/module-boundaries.test.ts`: the `MEDIUM` line
- At close-out: this file, and the notes in TASK-384 (*Follow-ups*). `docs/review/db-split-map.md` needs no correction.

Thirteen code files, no schema, no UI. Over eight, where the kit's size rule (`splitPolicy: split`) would propose a split: this already is one part of a split, and the Context settles that each subject gets a file. No importer of `@/db/queries` changes, and no test's stand-in for it: the screens still read the old file.

**Test strategy**

- AC-1: this part's share is AC-2's script. `npm run test:no-e2e` passes with no expected value changed, and `module-boundaries` "hold: components and the database, circles in src/db, and one medium and another" finds no circular import. The clause on stand-ins is TASK-385's. AC-1 stays unticked.
- AC-2: `compare.mjs`'s output in the PR. `db-split` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `db-split` "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the seven modules; all fail before the move.
- No browser spec is added or changed, so none runs locally; CI runs the suite.

**Test-audit findings:** none taken. U3-inflight-deleted, U3-done-deleted, U3-days-guessed-finish and E2-universe-started-follow-only are open on code that moves, but no function changes; the earlier parts did the same.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it.

**If `main` changes `queries.ts` during the build:** don't merge the two sides by hand. Take `main`'s `src/db/queries.ts`, `library-queries.ts`, `plan-queries.ts`, `plan-pick-queries.ts` and the two tests, delete the seven new modules and do steps 2 to 9 again. Step 12 then compares with the new base commit.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is. No new service or key.

**Follow-ups**, written at close-out, each note headed `*From TASK-383 (6.80, PR #<n>):*`; none needs approval:

- The scripts are in this PR's body. `STAY` has to name the `Raw SQL against the views…` comment for `book-add-queries.ts`, whose first read is under it, and for any module moved after that one (`progress-queries.ts` in the map's order), since the comment then sits above its first read. `FREE` has to name the headings that go along: `add issues` for `book-add-queries.ts`, *The books dashboard* and *Next in what you follow as Reading* for `book-dashboard-queries.ts`, *In the middle of, and completed* for `progress-queries.ts`. The dashboard has two, so `found !== 1` has to allow it → `docs/tasks/TASK-384-split-progress-queries.md` § Context
- `progress-queries.ts` matches no pattern in `MEDIUM` (`test/module-boundaries.test.ts`), so it needs a place there or in `SHARED` (there with `["books"]`, since it takes `listOrder` from `library-queries.ts`); `book-add-` and `book-dashboard-` already match → `docs/tasks/TASK-384-split-progress-queries.md` § Context
- The four findings under *Test-audit findings* still name `src/db/queries.ts` → not tracked: they stay open in `docs/review/test-audit.md`, and the next change to those functions finds each by its test file and break

## Review log

_Filled by /implement-task. One line per round._

- Build: seven modules, one commit each; `db-split` failed 3 tests before each move. `compare.mjs 71ddb2b5`: 1,169 declarations before and after, 71 moved, 214 exported names, nothing lost or changed.
- Verify R1 PASS (tsc, lint, `test:no-e2e` in parallel parts: 7,237 passed, 20 skipped; ETL 446 OK)
- Spec R1 APPROVE | Schema R1 APPROVE (two optional header-comment notes, placed below) | Audit R1 PASS (21 tests fail on the code before, 91 pass after) | Claude's PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
