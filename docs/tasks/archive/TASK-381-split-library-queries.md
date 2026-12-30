---
id: TASK-381
title: 6.80 `queries.ts` is split by subject (1 of 5) — the shared SQL pieces, the Library and the shared reads
status: Done
depends_on: [TASK-375]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: aeb38735
---

# TASK-381 — 6.80 `queries.ts` is split by subject (1 of 5) — the shared SQL pieces, the Library and the shared reads

## Goal

The SQL pieces every books screen uses, the Library and the reads shared by all media each have a module of their own.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 1 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Three modules, about 780 lines, in this order: `query-parts.ts`, `library-queries.ts`, then `shared-queries.ts`, whose releases use the Library's order.
- Reads only, so no locks. It waits for TASK-374 (the tests) and TASK-375 (`test/db-split.test.ts`); after that the two splits may take turns.
- Tell TASK-364's test that `query-parts.ts` and `shared-queries.ts` belong to no medium.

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

- `src/db/query-parts.ts`, `src/db/library-queries.ts`, `src/db/shared-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/query-fragments.test.ts`; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- What the next part needs: where the scripts are (this PR's body), and the types `queries.ts` still takes from `./writes` with the modules that declare them, for the script's `HOME`: `BookCopy`, `CopyState` and `OwnedFormat` in `book-copy-writes.ts`; `AutoKind`, `FollowKind` and `FollowState` in `follow-writes.ts`; and the two blank lines the script's cut leaves under a heading that stays → docs/tasks/TASK-382-split-comics-plan-queries.md § Context
- `library-queries.ts` takes the type `ToReadLevel` from `./queries`; it is re-pointed when `book-status-queries.ts` exists → docs/tasks/TASK-383-split-book-queries.md § Context
- A sixth test replaces `@/db/queries` with a stand-in: `test/word-count-screens.test.tsx`; the task lists five → docs/tasks/TASK-385-delete-queries-file.md § Context
- P6-unlisted-genres, U3-parked-title and U2-draft-deleted in `docs/review/test-audit.md` are open on code that moved, and still name `src/db/queries.ts` → not tracked: they stay open there, and the next change to those functions finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `queries.ts` at `aeb38735`: all 266 declarations are on it, and none it lists is gone. The whole move was tried on a copy outside the repo with the script below. It type-checked after each module, the comparison found nothing lost or changed, and the two source-reading tests passed after it and failed before it. Nothing that needs the database was run.

**Steps**

0. `gh pr list`: no open PR may change `src/db/queries.ts` or be another split part. The likely one is TASK-380's; #706 was only its plan. If one is open, end with the outcome `blocked` and name it. Note the base commit (`git rev-parse HEAD`) for the scripts.
1. **Scripts**, saved as files in the session temp folder, not in the repo, and run from the project's folder:
   - `gh pr view 704 --json body --jq .body` holds `move.mjs` and `lines.mjs`; the same for PR 661 holds `compare.mjs`. Each is a `js` block that starts with a comment naming the script.
   - Change `move.mjs` as *Changes to the move script* says. `compare.mjs` runs as it is.
   - In `lines.mjs`, `before` reads `queries.ts`; `after` reads `queries.ts` and the three new modules.
2. **One module at a time, one commit each,** in the order of steps 3 to 5. For each:
   - Add that module's entries (*Test entries*) to the two tests and run both (`node scripts/test-files.mjs test/db-split.test.ts test/module-boundaries.test.ts`). The module's three `db-split` tests fail. For `query-parts` and `shared-queries`, `module-boundaries` "every src/db module has a medium or is on the shared list…" fails too, since `SHARED` names a file that isn't there yet. Keep the output for the PR.
   - Run the move script, then `npx tsc --noEmit` and the two tests: all pass. Commit.
3. `node <temp>/move.mjs query-parts.ts`: 22 declarations; the script prints 149 lines.
4. `node <temp>/move.mjs library-queries.ts`: 13 declarations, 297 lines. It also prints that the heading `books` stays in `queries.ts`, because later parts' books reads are still under it. The cut leaves two blank lines below that heading: take one out with Edit before the commit.
5. `node <temp>/move.mjs shared-queries.ts`: 19 declarations, 297 lines. `queries.ts` has about 4,300 lines left.
6. `npm run lint` on the three commits together: the export lists and imports are the script's own layout, and the trial had no lint error.
7. Read the imports and the re-export lists at the top of all four files. Expected:
   - `library-queries.ts` takes the type `ToReadLevel` from `./queries`, whose own module comes in TASK-383. It is an `import type`, erased at build, so there is no circle.
   - `library-queries.ts` takes `OwnedFormat` from `./book-copy-writes`, and `shared-queries.ts` takes `ReleaseSource` from `./book-release-writes`. Neither names `./writes`: TASK-380 deletes it, and a new file that named it would break `main` without a conflict to warn of it.
   - `queries.ts` re-exports by name: `WithTotal`; the Library's 7; the shared reads' 19. The 19 names shared with a sibling only (16 in `query-parts.ts`, 3 in `library-queries.ts`) are on no list.
8. `node <temp>/compare.mjs <base> src/db/queries.ts`: 1,096 declarations before and after, 54 moved, 214 exported names before and after, "nothing lost, changed or written twice". `node <temp>/lines.mjs <base>`: only imports, export lists and the three header lines differ. Both outputs and the three scripts go in the PR.
9. The touched tests with `test/query-fragments.test.ts` and `test/write-rules.test.ts`, then `verify.full`.

**Changes to the move script** (PR #704's `move.mjs`)

- `OLD` is `"src/db/queries.ts"`. The map's half is `[1]` of the split, not `[0]`. Every `"./writes"` in it becomes `"./queries"`, and its printed messages say `queries.ts`. The header it writes says `(6.80, D-282)`.
- These three replace `HEAD`, `FREE` and `STAY`:

  ```js
  const HEAD = {
    "query-parts.ts": "// The SQL pieces the books reads share: each rule is written once, here",
    "library-queries.ts": "// The Library's list, its chips and the orders every book list shares",
    "shared-queries.ts": "// The reads no one screen owns: health, releases, the inbox, settings, the parked review and the Calibre log",
  };
  const FREE = {};
  const STAY = { "library-queries.ts": /^\/\* -+ books \*\/$/ };
  // A type writes.ts only passes on: the new module names the file that declares it.
  const HOME = { OwnedFormat: "./book-copy-writes", ReleaseSource: "./book-release-writes" };
  ```

- Before `const modImports = imports.map(…`, add this, and start that line with `homed.map(` instead of `imports.map(`. (`"./writes"` here stays as it is.)

  ```js
  const homed = imports.flatMap((i) => { const by = new Map();
    for (const x of i.specs) { const f = (i.from === "./writes" && HOME[x.local]) || i.from; by.set(f, [...(by.get(f) ?? []), x]); }
    return [...by].map(([f, specs]) => ({ ...i, from: f, specs })); });
  ```

- `queries.ts` has no export list yet, so the first one goes below the imports: `const lastExport = sf.statements.filter(ts.isExportDeclaration).at(-1) ?? sf.statements.filter(ts.isImportDeclaration).at(-1);`

**Test entries**

- `test/db-split.test.ts`: `"src/db/queries.ts": {}` in `MOVED` gets the three modules, names copied from the map: *Exported today* is `exported`, *Shared with a sibling module only* is `shared`, *Private* is `own`. The tests themselves don't change.
- `test/module-boundaries.test.ts`:
  - `MEDIUM`: `library-.+` joins the books pattern.
  - `SHARED`: `"query-parts": []` and `"shared-queries": ["books"]`. The second may import from books because its releases use `bookListOrder`.
  - `ACROSS_MEDIA` stays: `nextSeasonSql` is still imported by `queries.ts`.

**Files**

- `src/db/query-parts.ts`, `src/db/library-queries.ts`, `src/db/shared-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`
- At close-out: this file, and the notes in TASK-382, TASK-383 and TASK-385 (*Follow-ups*). `docs/review/db-split-map.md` needs no correction.

Six code files, no schema, no UI: no split. No importer of `@/db/queries` changes, and no test's stand-in for it: the screens still read the old file.

**Test strategy**

- AC-1: this part's share is AC-2's script. `npm run test:no-e2e` passes with no expected value changed, and `module-boundaries` "hold: components and the database, circles in src/db, and one medium and another" finds no circular import. The clause on stand-ins is TASK-385's. AC-1 stays unticked.
- AC-2: `compare.mjs`'s output in the PR. `db-split` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `db-split` "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the three modules; all fail before the move.

**Test-audit findings:** none taken. P6-unlisted-genres (`listCounts`), U3-parked-title (`parkedBooks`) and U2-draft-deleted (`notOnSheet`) are open on code that moves, but no function changes; the earlier parts did the same.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it.

**If TASK-380 merges first**, before the build or during it (its plan is PR #706): `writes.ts` is gone, `queries.ts` imports its types from the modules that declare them, `writes` has left `SHARED`, and `MOVED` is keyed `queries`, not `"src/db/queries.ts"`.
- Before the build: nothing else changes. Put the entries under the key `MOVED` has. The script runs as described and its `HOME` does nothing.
- During it: don't merge the two sides by hand. Take `main`'s `queries.ts` and both tests, delete the three new modules and do steps 2 to 5 again. Never bring back `./writes` or `writes` in `SHARED`.
- Either way, step 8 compares with the new base commit, and the first follow-up leaves out its `HOME` part.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is. No new service or key.

**Follow-ups:** the four under *Follow-ups*, written at close-out. None needs approval.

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
