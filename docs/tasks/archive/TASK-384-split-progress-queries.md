---
id: TASK-384
title: 6.80 `queries.ts` is split by subject (4 of 5) — the books dashboard, matching before an add, and `/progress`
status: Done
depends_on: [TASK-383]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: cee5f4f4
---

# TASK-384 — 6.80 `queries.ts` is split by subject (4 of 5) — the books dashboard, matching before an add, and `/progress`

## Goal

The last three subjects have modules of their own, and the old file holds no code.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.80 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-3. Decision: D-282.
- **Split, 4 of 5.**
- **Move only.** No declaration's text changes except `export`. Comments move with the code they describe. A fix you notice is a follow-up.
- **What goes where** is `docs/review/db-split-map.md` § `src/db/queries.ts`. A name listed there as *shared with a sibling module only* is exported from its module and kept off the re-export list; name each re-export, never `export *`.
- **One split PR at a time** across 6.79 and 6.80: check `gh pr list` first, and that no open PR changes `src/db/queries.ts`.
- A part over eight files is so because each subject gets a file; the lines are moves.
- Three modules, about 1,060 lines, one commit each.
- `progress-queries.ts` takes the `nextSeasonSql` import with it, so its entry on TASK-364's named list changes file. TASK-387 removes it.
- After this `queries.ts` is only a list of named re-exports.
- *From TASK-383 (6.80, PR #721):* the scripts are in that PR's body. `STAY` has to name the `Raw SQL against the views…` comment for `book-add-queries.ts`, whose first read is under it, and for any module moved after that one (`progress-queries.ts` in the map's order), since the comment then sits above its first read. `FREE` has to name the headings that go along: `add issues` for `book-add-queries.ts`, *The books dashboard* and *Next in what you follow as Reading* for `book-dashboard-queries.ts`, *In the middle of, and completed* for `progress-queries.ts`. The dashboard has two, so `found !== 1` has to allow it.
- *From TASK-383 (6.80, PR #721):* `progress-queries.ts` matches no pattern in `MEDIUM` (`test/module-boundaries.test.ts`), so it needs a place there or in `SHARED` (there with `["books"]`, since it takes `listOrder` from `library-queries.ts`). `book-add-` and `book-dashboard-` already match.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the script clause for its own moves; TASK-385 proves the rest. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [x] AC-2: The PR shows a script's output comparing every declaration before and after: same text apart from `export`, none lost, none written twice, and the old file exports the same names as before.
- [x] AC-3: `test/db-split.test.ts` lists this part's modules and fails on the code before it: each exists, and the old file declares none of their names.
- [x] AC-4: `src/db/queries.ts` holds only named re-exports.

## Out of scope

- Any change to a function's body, name or answer.
- Pointing importers at the new modules (the last part).

## Files likely touched

- `src/db/book-dashboard-queries.ts`, `src/db/book-add-queries.ts`, `src/db/progress-queries.ts` (new), `src/db/queries.ts`
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/progress-page.test.ts`, the dashboard and book-match suites; `npm run test:no-e2e`. A change under `src/db` runs the whole browser suite in CI (D-173).
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `queries.ts` now holds only its export lists and the `Raw SQL…` comment; what goes with the file, and `src/db/carry.ts`'s import of it → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- Comments in `etl/views.sql` name `src/db/queries.ts`, and `etl/` is outside TASK-385's `git grep` → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- `progress-queries.ts` is on `SHARED` with `["books"]`, and the named `nextSeasonSql` import is its → `docs/tasks/TASK-387-progress-watch-piece.md` § Context
- `progress-queries` needs `"comics"` on `SHARED` too once it takes the comics piece → `docs/tasks/TASK-388-progress-books-comics-pieces.md` § Context
- `book-add-queries.ts` holds three comics reads under a `book-` name, which `MEDIUM` counts as books → not tracked: the split map puts them there, no `src/db` module imports them across media, and the boundary test would fail if one did
- The two findings under *Test-audit findings* still name `src/db/queries.ts` → not tracked: they stay open in `docs/review/test-audit.md`, and the next change to `catalogSearch` finds each by its test file and break

## Plan

_A lane plan (`docs/AUTO-MERGE.md`): checked by an agent that didn't write it. Level 2, within `merge: 2`._

The map matches `queries.ts` at `cee5f4f4`: the 33 declarations left in it are exactly the ones it lists for these three modules. The whole move was tried on a copy outside the repo with the scripts below. It type-checked after each module, eslint was clean on the changed files, the comparison found nothing lost or changed, and `db-split` and `module-boundaries` failed before and passed after. The checker repeated all of it from this plan alone, with the same numbers. Nothing that needs the database was run.

**Steps**

0. `gh pr list`: no open PR may change `src/db/queries.ts` or be another split part (none was at planning; `gh pr view <n> --json files`). If one is, end with the outcome `blocked` and name it. Then `git fetch origin main`; if `main` has moved, `git rebase origin/main` (the branch holds only this plan). Then note the base commit (`git rev-parse HEAD`) for the scripts.
1. **Scripts**, saved in the session temp folder, not in the repo, and run from the project's folder. `gh pr view 721 --json body --jq .body` holds `move.mjs`, `lines.mjs` and `compare.mjs`, each a `js` block that starts with a comment naming it. Change them as *Changes to the scripts* says.
2. **One module at a time, one commit each,** in the order of steps 3 to 5. For each:
   - Add that module's entry (*Test entries*) to `test/db-split.test.ts` and run `node scripts/test-files.mjs test/db-split.test.ts test/module-boundaries.test.ts`. The module's three `db-split` tests fail. Keep the output for the PR.
   - Run the move script, then `npx tsc --noEmit` and the same two tests: all pass. Commit.
   - No move needs a hand edit in `src`. The line counts below are what the script prints.
3. `node <temp>/move.mjs book-dashboard-queries.ts`: 16 declarations, 304 lines; `queries.ts` imports back nothing.
4. `node <temp>/move.mjs book-add-queries.ts`: 11 declarations, 291 lines; imports back nothing. It prints that the `Raw SQL against the views…` comment stays in `queries.ts`.
5. `progress-queries.ts`. Before the move, add its `db-split` entry, the new `db-split` test and the three changes to `test/module-boundaries.test.ts` (*Test entries*). Seven tests fail: the module's three, the new one, and `module-boundaries` "hold: …", "are read from the real files: …" and "every src/db module has a medium …". Then `node <temp>/move.mjs progress-queries.ts`: 6 declarations, 458 lines; imports back nothing, and the same comment stays. All pass.
6. `npm run lint` on the three commits together.
7. Read the tops of the new files and all of `queries.ts`. Expected:
   - `book-dashboard-queries.ts` takes values from `./index`, `./query-parts` (`bookWords`), `./library-queries` (`STILL_TO_READ`) and `@/lib/finish-date`; `book-add-queries.ts` from `./index`, `./query-parts` (`ownedFormats`) and `@/lib/issue-slug`; `progress-queries.ts` from `./index`, `./watch-queries` (`nextSeasonSql`) and `./library-queries` (`listOrder`). Everything else they import is a type. None imports from `./queries`.
   - `queries.ts` is 71 lines (`wc -l`; the script's counts are one higher): 17 export lists, then the `Raw SQL against the views…` comment at the end, and no import. The comment is no code, and it stays: TASK-385's Context says it goes with the file.
   - The new lists name what the map gives as *Exported today*: 15 from the dashboard, 10 from adds, 6 from `/progress`. `REASON_ORDER` and `BookMatchRow` are private and on no list.
8. `node <temp>/compare.mjs <base> src/db/queries.ts`: the same number of declarations before and after (1,169 at planning), 33 moved, none "now exported", 214 exported names before and after, "nothing lost, changed or written twice". `node <temp>/lines.mjs <base>`: only imports, export lists and the three header lines differ. Both outputs and the three scripts go in the PR.
9. The two touched tests with `test/query-fragments.test.ts`, `test/write-rules.test.ts`, `test/progress-page.test.ts`, `test/list-sort.test.ts`, `test/books-dashboard.test.ts`, `test/add-book.test.ts`, `test/metron-search.test.ts` and `test/media-lookups.test.ts`, then `verify.full`.

**Changes to the scripts** (PR #721's)

- `compare.mjs` runs as it is.
- `lines.mjs`: in `after`, the files are `"queries.ts", "book-dashboard-queries.ts", "book-add-queries.ts", "progress-queries.ts"`.
- `move.mjs`: these replace `HEAD`, `FREE`, `OVER` and `STAY`:

  ```js
  const HEAD = {
    "book-dashboard-queries.ts": "// The books dashboard: Now, the quarter's shelf, On deck, the year so far and what to keep going",
    "book-add-queries.ts": "// Before an add: which comics issues and which books you already have, for a search or a pasted list",
    "progress-queries.ts": "// The /progress page's rows for books, comics and watch, and which titles you track",
  };
  const FREE = {
    "book-dashboard-queries.ts": /^\/\* ── (The books dashboard|Next in what you follow as Reading) \(/,
    "book-add-queries.ts": /^\/\* -+ add issues \*\/$/,
    "progress-queries.ts": /^\/\* ── In the middle of, and completed \(/,
  };
  const HEADINGS = { "book-dashboard-queries.ts": 2 };
  const OVER = /^\/\* Raw SQL against the views in etl\/views\.sql\./;
  const STAY = { "book-add-queries.ts": OVER, "progress-queries.ts": OVER };
  ```

  and `if (FREE[mod] && found !== 1)` becomes `if (FREE[mod] && found !== (HEADINGS[mod] ?? 1))`. Nothing else changes.

**Test entries**

- `test/db-split.test.ts`, in the `queries` part of `MOVED`, after `"src/db/book-top-queries.ts"`:

  ```ts
  "src/db/book-dashboard-queries.ts": {
    exported: [
      "InHandBook", "Level", "NextIn", "booksInHand", "ShelfBook", "PlannedShelfBook", "quarterShelf", "onDeck", "LastFinish",
      "lastFinish", "YearSoFar", "yearSoFar", "KeepLevel", "KeepGoing", "keepGoing",
    ],
    own: ["REASON_ORDER"],
  },
  "src/db/book-add-queries.ts": {
    exported: [
      "knownSeries", "CatalogHit", "catalogSearch", "takenIds", "LibraryHit", "librarySearch", "LibraryMatch", "authorSpelling",
      "libraryMatches", "bookMatches",
    ],
    own: ["BookMatchRow"],
  },
  "src/db/progress-queries.ts": {
    exported: ["ProgressKind", "ProgressNext", "ProgressRow", "ProgressRows", "progressRows", "trackedTitles"],
  },
  ```

- `test/db-split.test.ts`, a new test (step 5) above `it.each(GONE)`. It is about every old file that isn't gone, so it ends by itself when TASK-385 adds `queries` to `GONE` (tried):

  ```ts
  it.each(Object.keys(MOVED).filter((old) => !GONE.includes(old)))("src/db/%s.ts holds nothing but named re-exports", (old) => {
    const all = statements(`src/db/${old}.ts`);
    expect(all).not.toHaveLength(0);
    const other = all.filter((s) => !(ts.isExportDeclaration(s) && s.moduleSpecifier && s.exportClause && ts.isNamedExports(s.exportClause)));
    expect(other.map((s) => declared(s).join(", ") || s.getText())).toEqual([]);
  });
  ```

- `test/module-boundaries.test.ts` (step 5):
  - `ACROSS_MEDIA`: the one entry becomes `"src/db/progress-queries.ts imports nextSeasonSql from src/db/watch-queries.ts", // 6.82`.
  - `SHARED` gains `"progress-queries": ["books"]`, on the line of `"shared-queries"`. It is shared and not a medium's, since its rows are books, comics and watch, and TASK-387 (6.82) counts it among the shared modules. `queries: ["books", "comics"]` stays: it re-exports both.
  - The comment above `SHARED`: its last sentence becomes "`queries` only re-exports the parts 6.80 split it into, until that task's last part deletes it."

**Files**

- `src/db/book-dashboard-queries.ts`, `src/db/book-add-queries.ts`, `src/db/progress-queries.ts` (new): the moved reads
- `src/db/queries.ts`: loses them and re-exports their names
- `test/db-split.test.ts`: three entries and the AC-4 test
- `test/module-boundaries.test.ts`: the named import's file, and the new module's place
- At close-out: this file, and the notes in TASK-385, TASK-387 and TASK-388 (*Follow-ups*). `docs/review/db-split-map.md` needs no correction. The roadmap's 6.80 stays open: TASK-385 ticks it.

Six code files, all in *Files likely touched*; no schema, no UI. No importer of `@/db/queries` changes, and no test's stand-in for it: the screens still read the old file.

**Test strategy**

- AC-1: this part's share is AC-2's script. `npm run test:no-e2e` passes with no expected value changed, and `module-boundaries` "hold: components and the database, circles in src/db, and one medium and another" finds no circular import. The clause on stand-ins is TASK-385's. AC-1 stays unticked.
- AC-2: `compare.mjs`'s output in the PR. `db-split` "is re-exported by the old file for the names it exported before, and no others" keeps it true.
- AC-3: `db-split` "exists, declares each name once, and exports all but its own" and "left none of them declared in the old file", for each of the three modules; all fail before the move.
- AC-4: `db-split` "src/db/queries.ts holds nothing but named re-exports"; it fails until the last move.
- No browser spec is added or changed, so none runs locally; CI runs the suite.

**Test-audit findings:** none taken. U4-catalog-year and U4-search-removed are open on `catalogSearch`, which moves, but no function changes; the earlier parts did the same.

**Risks:** the text matches but a name is taken from the wrong module: the type-check, `write-rules` and schema-reviewer cover it.

**If `main` changes `queries.ts` during the build:** don't merge the two sides by hand. Take `main`'s `src/db/queries.ts` and the two tests, delete the three new modules and do steps 2 to 7 again. Step 8 then compares with the new base commit.

**Owner merges list:** nothing on it. No schema, date, read or ranking rule changes: the code moves with its text as it is. No new service or key.

**Follow-ups**, written at close-out, each note headed `*From TASK-384 (6.80, PR #<n>):*`; none needs approval:

- `queries.ts` now holds only its export lists and the `Raw SQL…` comment. `db-split` "holds nothing but named re-exports" ends by itself once `queries` is in `GONE`. The comment above `SHARED` in `test/module-boundaries.test.ts` has a sentence about `queries` that goes with its entry. `src/db/carry.ts` is the one module in `src/db` that imports from `@/db/queries` → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- `progress-queries.ts` is on `SHARED` (`test/module-boundaries.test.ts`) with `["books"]`, and the named import to take off is `src/db/progress-queries.ts imports nextSeasonSql from src/db/watch-queries.ts` → `docs/tasks/TASK-387-progress-watch-piece.md` § Context
- `progress-queries` is on `SHARED` with `["books"]`: it needs `"comics"` too once it takes the comics piece from `comics-queries.ts` → `docs/tasks/TASK-388-progress-books-comics-pieces.md` § Context
- The two findings under *Test-audit findings* still name `src/db/queries.ts` → not tracked: they stay open in `docs/review/test-audit.md`, and the next change to `catalogSearch` finds each by its test file and break

## Review log

_Filled by /implement-task. One line per round._

- Build: three modules, one commit each; 3, 3 and 7 tests failed before the moves. `compare.mjs 44c21adc`: 1,169 declarations before and after, 33 moved, 214 exported names, nothing lost or changed.
- Verify R1 PASS (tsc, lint, `test:no-e2e` in parallel parts: 7,250 passed, 20 skipped; ETL 446 OK)
- Spec R1 APPROVE | Schema R1 APPROVE (minor notes placed below) | Audit R1 PASS (13 tests fail on the code before, 101 pass after) | Claude's PR review: no issues
- Plan step 0 was missed: `main` had moved by #717 and #718 (CI and docs, no shared file) and the branch was not rebased at the start. `npm run drift` at close-out: merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
