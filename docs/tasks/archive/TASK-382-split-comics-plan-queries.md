---
id: TASK-382
title: 6.80 `queries.ts` is split by subject (2 of 5) — comics and the plan
status: Done
depends_on: [TASK-381]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 491161d8
---

# TASK-382 — 6.80 `queries.ts` is split by subject (2 of 5) — comics and the plan

## Goal

The comics reads and the three kinds of plan read each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 2 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Four modules, about 2,030 lines, one commit each: comics, plan, picks (suggestions and search), then recipe (with the draft, the surprise and finishing a series).
- `RunRow` goes with comics.
- *From TASK-381 (6.80, PR #709):* the scripts (`move.mjs`, `lines.mjs`, `compare.mjs`) are in that PR's body; start from its `move.mjs` and change `HEAD`, `STAY`, `HOME` and the files `lines.mjs` reads.
- *From TASK-381 (6.80, PR #709):* the types `queries.ts` uses from the write modules now come from the module that declares each (TASK-380). A new module names that file (the script's `HOME`): `BookCopy`, `CopyState` and `OwnedFormat` in `book-copy-writes.ts`; `AutoKind`, `FollowKind` and `FollowState` in `follow-writes.ts`.
- *From TASK-381 (6.80, PR #709):* when a section heading stays in `queries.ts`, the script's cut leaves two blank lines under it; take one out.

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

- `src/db/comics-queries.ts`, `src/db/plan-queries.ts`, `src/db/plan-pick-queries.ts`, `src/db/plan-recipe-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, the plan and run suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The scripts are in PR #715's body, with a `FREE` that is used and `found !== 1`; `STAY` has to name both the `Raw SQL against the views…` comment and the `books` heading when `TO_READ_LEVELS` moves → docs/tasks/TASK-383-split-book-queries.md § Context
- `plan-queries.ts` and `plan-pick-queries.ts` take the type `ToReadLevel` from `./queries` too, as `library-queries.ts` does; all three are re-pointed when `book-status-queries.ts` exists → docs/tasks/TASK-383-split-book-queries.md § Context
- The `Raw SQL against the views…` comment goes when the file does, since `.claude/rules/schema.md` holds the rule → docs/tasks/TASK-385-delete-queries-file.md § Context
- U2-draft-new-genre-year, U2-genre-order, U3-carried-start, U3-close-deleted, U3-close-order, U3-genres-order, U3-rest-order-get and P30-issue-this-run in `docs/review/test-audit.md` are open on code that moved, and still name `src/db/queries.ts` → not tracked: they stay open there, and the next change to those functions finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `queries.ts` at `491161d8` (after PR #712, which ended 6.79): every declaration left in it is on the map, and none the map lists is gone. The whole move was tried on copies outside the repo with the script below, by the planner and again by the checker, on that `queries.ts` and on the one before #712: the four modules came out the same each time. It type-checked, the comparison found nothing lost or changed, eslint was clean on the changed files, and the two source-reading tests passed after the move. Before it, the 12 new `db-split` tests failed. Nothing that needs the database was run.

**Steps**

0. `gh pr list`: no open PR may change `src/db/queries.ts` or be another split part (none was open at planning). If one is, end with the outcome `blocked` and name it. Then `git fetch origin main`; if `main` has moved, `git rebase origin/main` (the branch holds only this plan). Then note the base commit (`git rev-parse HEAD`) for the scripts.
1. **Scripts**, saved as files in the session temp folder, not in the repo, and run from the project's folder. `gh pr view 709 --json body --jq .body` holds `move.mjs`, `lines.mjs` and `compare.mjs`, each a `js` block that starts with a comment naming it. Change them as *Changes to the scripts* says.
2. **One module at a time, one commit each,** in the order of steps 3 to 6. For each:
   - Add that module's entry (*Test entries*) to `test/db-split.test.ts` and run `node scripts/test-files.mjs test/db-split.test.ts test/module-boundaries.test.ts`. The module's three `db-split` tests fail. Keep the output for the PR.
   - Run the move script, make the hand edit the step names, then `npx tsc --noEmit` and the same two tests: all pass. Commit.
3. `node <temp>/move.mjs comics-queries.ts`: 32 declarations; the script prints 673 lines. It also prints that the comment `Raw SQL against the views…` stays in `queries.ts`: it is about the whole file, and later parts' reads are still under it.
4. `node <temp>/move.mjs plan-queries.ts`: 36 declarations, 557 lines. `queries.ts` imports back `TOP_GENRES` and `planPeriod`.
5. `node <temp>/move.mjs plan-pick-queries.ts`: 17 declarations, 358 lines. The heading *Plan a year or a quarter: the suggestions* goes with it. The script prints `pruned in …: today` (an import only a parameter's name matched) and that `queries.ts` imports back `SUGGESTION_REASONS SuggestionReason PlanSuggestion planRoom`, for the recipe that goes next: both are expected. The cut leaves two blank lines in `queries.ts` above `planRecipe`'s comment (*The quarter recipe (task 5.60, TASK-298): its slots in order…*): take one out with Edit before the commit.
6. `node <temp>/move.mjs plan-recipe-queries.ts`: 23 declarations, 391 lines. The heading *Draft my quarter* goes with it. The script prints `pruned in …: today` again, and that `queries.ts` imports back nothing. `queries.ts` has about 2,370 lines left, with no double blank line.
7. `npm run lint` on the four commits together.
8. Read the imports and the re-export lists at the top of all five files. Expected:
   - `plan-queries.ts` and `plan-pick-queries.ts` take the type `ToReadLevel` from `./queries`; its own module comes in TASK-383. It is an `import type`, erased at build, so there is no circle.
   - `plan-pick-queries.ts` takes `planPeriod` from `./plan-queries`. `plan-recipe-queries.ts` takes `planPeriod` from `./plan-queries`, `planRoom` and the suggestion names from `./plan-pick-queries`, and `readingSettings` from `./shared-queries`. No import goes the other way.
   - No new module names `./writes`.
   - `queries.ts` still imports one value from the new modules, `TOP_GENRES`, for a read that moves in a later part.
   - `queries.ts` re-exports by name what the map lists as *Exported today*: 28 from comics, 32 from plan, 14 from picks, 15 from recipe. `TOP_GENRES`, `planPeriod` and `planRoom` are on no list.
9. `node <temp>/compare.mjs <base> src/db/queries.ts`: the same number of declarations before and after (1,096 at planning), 108 moved, 214 exported names before and after, "nothing lost, changed or written twice". `node <temp>/lines.mjs <base>`: only imports, export lists and the four header lines differ. Both outputs and the three scripts go in the PR.
10. The two touched tests with `test/query-fragments.test.ts` and `test/write-rules.test.ts`, then `verify.full`.

**Changes to the scripts** (PR #709's)

- `compare.mjs` runs as it is.
- `lines.mjs`: in `after`, the files are `"queries.ts", "comics-queries.ts", "plan-queries.ts", "plan-pick-queries.ts", "plan-recipe-queries.ts"`.
- `move.mjs`: `found !== 3` becomes `found !== 1`, and these replace `HEAD`, `FREE` and `STAY`. `HOME` can stay as it is: no declaration in these four modules uses a type from a write module.

  ```js
  const HEAD = {
    "comics-queries.ts": "// The comics reads: the runs, their issues, the reading queue and what adding issues looks up",
    "plan-queries.ts": "// The plan's own reads: the quarter that ended, the capacity, the pace, the rail and the plan's rows",
    "plan-pick-queries.ts": "// What to plan next: the suggestions, the plan's search and its filters",
    "plan-recipe-queries.ts": "// Filling a quarter: the recipe, the draft, the surprise and finishing a series",
  };
  const FREE = {
    "plan-pick-queries.ts": /^\/\* ── Plan a year or a quarter: the suggestions /,
    "plan-recipe-queries.ts": /^\/\* ── Draft my quarter /,
  };
  const STAY = { "comics-queries.ts": /^\/\* Raw SQL against the views in etl\/views\.sql\./ };
  ```

**Test entries**

- `test/db-split.test.ts`: the four modules join the `queries` part of `MOVED`, after `"src/db/shared-queries.ts"`, names copied from the map: *Exported today* is `exported`, *Shared with a sibling module only* is `shared`, *Private* is `own` (leave out one the map says is "none"). `GONE` stays as it is. The tests themselves don't change.
- `test/module-boundaries.test.ts` needs no change, though *Files likely touched* lists it: `comics-.+` and `plan-.+` already give the new modules their medium, and `queries` may import from books and comics.

**Files**

- `src/db/comics-queries.ts`, `src/db/plan-queries.ts`, `src/db/plan-pick-queries.ts`, `src/db/plan-recipe-queries.ts` (new): the moved reads
- `src/db/queries.ts`: loses them and re-exports their names
- `test/db-split.test.ts`: the four entries
- At close-out: this file, and the notes in TASK-383 and TASK-385 (*Follow-ups*). `docs/review/db-split-map.md` needs no correction.

Six code files, no schema, no UI: no split. No importer of `@/db/queries` changes, and no test's stand-in for it: the screens still read the old file.

**Test strategy**

- AC-1: this part's share is AC-2's script. `npm run test:no-e2e` passes with no expected value changed, and `module-boundaries` "hold: components and the database, circles in src/db, and one medium and another" finds no circular import. The clause on stand-ins is TASK-385's. AC-1 stays unticked.
- AC-2: `compare.mjs`'s output in the PR. `db-split` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `db-split` "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the four modules; all fail before the move.
- No browser spec is added or changed, so none runs locally; CI runs the suite.

**Test-audit findings:** none taken. U2-draft-new-genre-year, U2-genre-order, U3-carried-start, U3-close-deleted, U3-close-order, U3-genres-order and U3-rest-order-get (and the P3 P30-issue-this-run) are open on code that moves, but no function changes; the earlier parts did the same.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it.

**If `main` changes `queries.ts` during the build:** don't merge the two sides by hand. Take `main`'s `queries.ts` and `test/db-split.test.ts`, delete the four new modules and do steps 2 to 6 again. Step 9 then compares with the new base commit.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is. No new service or key.

**Follow-ups**, written at close-out, each note headed `*From TASK-382 (6.80, PR #<n>):*`; none needs approval:

- The scripts are in this PR's body, with a `FREE` that is used and `found !== 1`; `STAY` has to name both the `Raw SQL against the views…` comment and the `books` heading when their first declaration (`TO_READ_LEVELS`) moves → `docs/tasks/TASK-383-split-book-queries.md` § Context
- `plan-queries.ts` and `plan-pick-queries.ts` take the type `ToReadLevel` from `./queries` too, as `library-queries.ts` does; all three are re-pointed when `book-status-queries.ts` exists → `docs/tasks/TASK-383-split-book-queries.md` § Context
- The `Raw SQL against the views…` comment goes when the file does, since `.claude/rules/schema.md` holds the rule → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- The eight findings under *Test-audit findings* still name `src/db/queries.ts` → not tracked: they stay open in `docs/review/test-audit.md`, and the next change to those functions finds each by its test file and break

## Review log

_Filled by /implement-task. One line per round._

`Verify R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS | UI n/a (no screen) | Drift R1 merge as-is`

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
