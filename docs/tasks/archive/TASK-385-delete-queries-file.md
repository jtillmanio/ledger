---
id: TASK-385
title: 6.80 `queries.ts` is split by subject (5 of 5) — importers use the modules, and the old file goes
status: Done
depends_on: [TASK-384]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: owner
plan_status: approved
planned_at_commit: 29d6d8f3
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the end state. *6.79's* is that entry's Check, for this file):
6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
a stand-in replace the module the screen now reads.
- [x] AC-2: `git grep` for `queries.ts` and for an import of the old module finds nothing in `src`, `test`, `scripts`, `.claude` or an open task; the PR lists each remaining mention and why it is history.
- [x] AC-3: `test/db-split.test.ts` fails if `src/db/queries.ts` exists again.
- [x] AC-4: The five tests with a stand-in for `@/db/queries` replace the module their screen reads, and each still fails when its screen's data is wrong (the PR shows one).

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

None. The open tasks that named the old file are corrected in PR #729.

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `29d6d8f3`. The owner approves it by merging the PR that adds it, before any code._

**Tried first.** Steps 2 to 4 were run on a scratch copy outside the repo, with `queries.ts` deleted: 111 files changed in `src` and 109 in `test`. `tsc` and `eslint` reported nothing. The tests that need no database ran: 2,996 passed, and 7 failed because the copy had no `.git` and not all of `.claude/`. Five of the six stand-in tests are among those that passed; `follows.test.ts` and every other test that needs the database has only been type-checked.

**Is this plan stale?** The script reads the code as it is when it runs, so an importer added or changed on `main` since `29d6d8f3` doesn't make the plan stale; nor does another PR's change to a document below. It is stale if `src/db/queries.ts`, a module it re-exports from, or one of the six stand-in tests has changed, or if a note was added to Context.

### Steps

1. **`.claude/` first**, with Edit, because a refusal there must show before anything else is built. If an edit is refused, don't try another way: do the other steps, push, and end `blocked`, naming the refused edit.
   - `.claude/kit.json` `largeFiles`: delete the entry for `*src/db/queries.ts`. Add one for `*src/db/book-add-writes.ts` (56,416 bytes, `~55 KB`), worded like its neighbours'. It is the one module the split made that is over 50,000 bytes; measure again with `wc -c src/db/*.ts`.
   - The four other `.claude/` places in the first table below.
2. **`test/db-split.test.ts`** (AC-3), before the file goes, so that it is seen to fail:
   - `GONE` becomes `["writes", "queries"]`. Run it: "src/db has no queries module again" must fail, naming the file.
   - With both files in `GONE`, the parts about an old file that still exists can never run again. Delete them: `reExported`, the `if (GONE.includes(old)) return;` line with the two tests after it ("left none of them declared in the old file", "is re-exported by the old file …"), and "src/db/%s.ts holds nothing but named re-exports". Take the unused `old` out of the `describe.each` callback. "exists, declares each name once, and exports all but its own" stays, for every module.
   - Say it in the past in the comments at the top, on `Moved` and on `GONE`: both files are gone.
3. **The tests that hold the old path as text**, by hand. No type-check and no import search finds these.
   - **`test/media-lookups.test.ts`**: `PROBE`, a made-up file inside a string, imports `ProgressRow` from `@/db/queries`. It becomes `@/db/progress-queries`.
   - `test/test-projects.test.ts`: the example `import type { InboxNote } from "../src/db/queries";` takes `../src/db/shared-queries`.
   - `test/ci-scope.test.ts` (five places) and `test/upkeep-jobs.test.ts` (three): `src/db/queries.ts` as an example path becomes `src/db/plan-queries.ts`. `test/release.test.ts` no longer names it.
   - `test/module-boundaries.test.ts`: take `queries` out of `SHARED`, and the sentence about it out of the comment above. In the made-up files `src/db/queries.ts` becomes `src/db/shared-queries.ts`, which `SHARED` lets import from books. The case "not queries.ts re-exporting a part …" becomes "a shared module may take a value from a medium `SHARED` names for it, and not from another": keep its books and watch lines, and drop the comics line, since no shared module may import comics any more. It stays because it is the one made-up case of that list.
4. **The rewrite, and the six stand-ins.**
   - Write a script file with the Write tool in the session's temp folder and run it by path (`node <temp>/point-imports.mjs <repo root>`); never inline code. It isn't committed. It loads TypeScript with `createRequire(<repo root>/package.json)`, reads the name → module map from the export lists of `src/db/queries.ts`, and edits by syntax tree every `.ts`/`.tsx` under `src` and `test` with a real import of the old module (`@/db/queries`, `../src/db/queries`, `./queries`). It throws on a name the map doesn't hold, and on a shape it doesn't know.

     | Shape | Trial count | What it becomes |
     |---|---|---|
     | `import { … } from` | 134 | One import per module in the old one's place, sorted by module, in the old specifier's style. `type` markers and `as` names stay; an import left with types only is `import type { … }`. Wrap at 140 characters |
     | One variable or type alias for the whole module: `let q: typeof import(…)` then `q = await import(…)`; `const q = await import(…)`; `type Queries = typeof import(…)` | 75 files | Find the names used on it (`q.name`, `typeof q.name`, `Queries["name"]`). One module (43 files): only the path changes. Two to six: the type is `typeof import(A)` and, on the next lines, `& typeof import(B)`; the value is `{ ...(await import(A)), ...(await import(B)) }`, one module a line. `test/status.test.ts` shows the form |
     | `const { a } = await import(…)`, `(await import(…)).a` | 2 and 2 | The module that has the name |
     | `import("…").Name` as a type | 7 | The module that has the type |

     In `test/plan-rail.test.ts` some callbacks have a `q` of their own: ask the type checker (`getSymbolAtLocation`) which declaration a use belongs to, not the name alone.
   - The script leaves `vi.mock("@/db/queries", …)` alone and prints where each is. Split the six by hand (AC-4), one `vi.mock` per module, values unchanged:

     | Test | `vi.mock` for (`@/db/…`) |
     |---|---|
     | `follows.test.ts` | `follow-queries`: the same `importOriginal` spread with `finishOffer` wrapped |
     | `inbox.test.tsx` | `comics-queries`: `lastTouchedRun`; `shared-queries`: `unresolvedNotes`, `parkedReview`; `plan-queries`: `planReminder`, `quarterClose`, `endedQuarterInHand` (read through `src/db/carry.ts`); `follow-queries`: `startedSeriesCount`; `collection-queries`: `bookNameDifferences` |
     | `library-page.test.tsx`, `word-count-screens.test.tsx` | `library-queries`: `listBooks`, `listCounts`, `OWNED_FILTERS`; `shared-queries`: `inboxCount`; `book-status-queries`: `TO_READ_LEVELS`, `booksInFlight`, `booksUpNext`, `booksDone`, `booksListenNext` |
     | `list-totals.test.tsx` | `comics-queries`: `listRuns`, `trackSummary`; `library-queries`: `listBooks`, `listCounts`, `OWNED_FILTERS`; `shared-queries`: `inboxCount` |
     | `year-chips.test.tsx` | `library-queries`: `listBooks`, `listCounts`, `OWNED_FILTERS`; `shared-queries`: `inboxCount` |

   - Then `git rm src/db/queries.ts`. Its `Raw SQL against the views…` comment goes with it. Don't add a file to `test` that re-exports the modules: that would be the old file again.
5. **Prove only imports changed** (AC-1's script). A second temp script parses each file under `src` and `test` at the base commit (`git show $(git merge-base HEAD origin/main):<path>`) and now, drops import declarations and comments, and compares the rest. `src`: no difference in any file. `test`: read `git diff -U0` for each file that differs; besides steps 2 to 4, every changed line is an `await import` or a `typeof import`. Put both results in the PR.
6. **The comments** in the first table, by hand with Edit. Also the two headers TASK-383 noted in Context: `book-status-queries.ts` (three tabs, *In flight*, *Up next* and *Done*; *Listen next* is a group in *Up next*) and `collection-queries.ts` (the *Want* tab and books in no series too).
7. **The documents** in both tables. Change the path, not the rule.
8. Run the two greps under AC-2, and `git grep -nP "(?<![\w-])queries\.ts" -- etl` (nothing). Then `/verify`: `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`.
9. **AC-4's breaks**, one at a time, each put back after (see *Test strategy*).
10. Close-out: roadmap 6.80 ticked, `✅` on its row in `docs/06-tasklist.md`, this task `Done` and archived. Run AC-2's greps again after the archive step: this file names the old one too.

Commits: step 1; steps 2 to 4 together, so that no commit has a failing test; step 6; step 7; close-out.

### Where each mention goes

Line numbers are `29d6d8f3`'s; find the place by its text. *Module* is in `src/db/`.

| File | What it names | Module |
|---|---|---|
| `.claude/project/schema-reviewer.md:3` | the data-layer files | `*-queries.ts`, `*-writes.ts` |
| `.claude/project/spec-reviewer.md:6` | every new read | `src/db/*-queries.ts` (and `query-parts.ts`) |
| `.claude/rules/schema.md:302` | raw SQL for anything joining views | the `src/db/*-queries.ts` modules |
| `.claude/rules/ui.md:130` | where a screen's query goes | "the `src/db/*-queries.ts` module of its subject" |
| `README.md:81` | every read | `db/*-queries.ts`; add a line for `db/*-writes.ts`, which has none |
| `docs/02-architecture.md:73` | the *Reads* row | "the `src/db/*-queries.ts` modules, one per subject; what they share is in `query-parts.ts` (D-282)" |
| `docs/03-data-model.md:84`, `docs/HANDOFF.md:127` | `readyToRead()` | `comics-queries.ts` |
| `docs/03-data-model.md:780` | the caller of `plan_sheet` that filters | `plan-pick-queries.ts` |
| `docs/DIAGRAMS.md:443` | server components read | `db/*-queries.ts` |
| `docs/perf/books-server-timing.md:19`, `src/lib/query-log.ts:7` | every logged read | the `src/db/*-queries.ts` modules |
| `docs/schema-notes.md:170`, `:343`, `:464` | `bookNameDifferences`; `STILL_TO_READ`; `collection` | `collection-queries.ts`; `library-queries.ts`; `collection-queries.ts` |
| `docs/STATUS.md:62`, `:100`, `:148` | 6.80 under way, twice; what is built | Say the split of `src/db` (6.79, 6.80) is finished; the reads are in `src/db/*-queries.ts`. Change no count |
| `docs/05-roadmap.md:3148` (2.4), `:3352` (2.5), `:4368` (3.6b), `:5492` (5.6) | `upNext`; the run's read segments; the ordinal; `issueDetail` | `comics-queries.ts` |
| `docs/05-roadmap.md:6589` (5.35b) | `quarterClose` | `plan-queries.ts` |
| `etl/views.sql:723`, `:779` | who passes the day | `plan-queries.ts` |
| `etl/views.sql:1037`, `:1259` | `keepGoing`; `draftPool` | `book-dashboard-queries.ts`; `plan-recipe-queries.ts` |
| `etl/views.sql:1299`, `:1303`, `:1417` | `planSuggestions`; `SUGGESTION_REASONS`; `planEverything` | `plan-pick-queries.ts` |
| `src/db/book-read-writes.ts:42` | the lateral joins | "`latestRead` in `query-parts.ts`" |
| `src/db/music-writes.ts:25` | where the reads don't sit | `music-queries.ts` |
| `src/db/schema.ts:320` | `bookNameDifferences` | `collection-queries.ts` |
| `src/db/watch-queries.ts:18` | the other media's reads | "as the other `*-queries.ts` modules are for theirs" |
| `src/lib/calibre-log.ts:7` | the sync's runs | `shared-queries.ts` |
| `src/lib/finish-series.ts:3`, `src/lib/plan-draft.ts:4`, `src/lib/plan-recipe.ts:4`, `test/plan-draft.test.ts:3` | `seriesFinish`; `quarterDraft`, `quarterSwap`; `recipeFill`; `draftPool` | `plan-recipe-queries.ts` |
| `src/lib/library-sort.ts:175`, `src/lib/list-sort.ts:5` | `libraryOrder`; `listOrder` | `library-queries.ts` |
| `src/lib/plan-filters.ts:3` | the reads that filter | `filterTests` in `query-parts.ts` |
| `test/plan-recommended.test.ts:6`, `test/plan-search.test.ts:2` | `planSuggestionViews`; `planSearch` | `plan-pick-queries.ts` |

`etl/views.sql` and `schema.ts` change in comments only: no migration, no `db:generate`.

Open tasks (`docs/tasks/`). Only the path changes, in Context or *Files likely touched*; never an acceptance criterion. A task finished by then is history: skip it.

| Task | Module |
|---|---|
| TASK-234, TASK-263 (two places), TASK-265 | `shared-queries.ts` |
| TASK-244 | `progress-queries.ts` |
| TASK-310, TASK-312 | "a reads module in `src/db/`, chosen at plan time" |
| TASK-316 (three places) | `quarterClose`: `plan-queries.ts` (two); `booksUpNext`: `book-status-queries.ts`, with `STILL_TO_READ` in `library-queries.ts` |
| TASK-320 (two places) | `book-dashboard-queries.ts` |
| TASK-321 (two places) | `library-queries.ts` |
| TASK-322 (two places) | `book-detail-queries.ts` |
| TASK-391 (three places) | `comics-queries.ts`; its note that TASK-382 "moves `nextUnread` out" says it has moved |
| TASK-394 (two places) | `comics-queries.ts`; *In the middle of* is `progress-queries.ts` |
| TASK-406 | `watch-queries.ts`: the count is about shows in flight |
| TASK-414 (two places) | `shared-queries.ts` (`inboxCount`); drop the note that this task deletes the file |
| TASK-417 (two places) | `book-detail-queries.ts` |
| TASK-424 (three places) | `progressRows`: `progress-queries.ts`; `seriesPage`: `grouping-queries.ts`, so no longer "in the same file"; drop "TASK-385 moves …" |
| TASK-430 (three mentions) | the Collection: `collection-queries.ts`; `seriesToFinish`: `plan-recipe-queries.ts` |
| TASK-431 (two places) | `plan-recipe-queries.ts` |

**One line more than the task asks for**, as TASK-380 did for the writes: `docs/review/test-audit.md` § Closing a finding. A change closes the open findings on the code it touches by grepping that file for the source path, and 17 open findings still give the old one. Their entries stay as written; one bullet, beside the one for 6.79, says which module has the code now. Write each path in full, and leave out a finding fixed by then:

- `src/db/plan-queries.ts`: U3-carried-start, U3-close-deleted, U3-close-order, U3-genres-order, U3-rest-order-get
- `src/db/book-status-queries.ts`: U3-days-guessed-finish, U3-done-deleted, U3-inflight-deleted
- `src/db/book-add-queries.ts`: U4-catalog-year, U4-search-removed
- `src/db/query-parts.ts`: U2-draft-deleted
- `src/db/plan-recipe-queries.ts`: U2-draft-new-genre-year
- `src/db/plan-pick-queries.ts`: U2-genre-order
- `src/db/shared-queries.ts`: U3-parked-title
- `src/db/library-queries.ts`: P6-unlisted-genres
- `src/db/grouping-queries.ts`: E2-universe-started-follow-only
- `src/db/comics-queries.ts`: P30-issue-this-run

**What stays, as history** (the PR lists these): `docs/review/**` (findings, audits, decisions, the split map), `docs/archive/**`, `docs/tasks/archive/**`, `docs/design-briefs/2026-11-mediums-roadmap-excerpt.md` (a dated excerpt), Done entries and every **Check:** in `docs/05-roadmap.md`, 6.80's own entry and its row in `docs/06-tasklist.md`, the prompts for the finished tasks 1.5 and 1.9 in `docs/CLAUDE-CODE-PROMPTS.md`, and the `split` lane's description in `docs/AUTO-MERGE.md` § The lanes.

### Files

- `src/db/queries.ts`: deleted
- 111 importers in `src` and 99 test files: imports (step 4 finds them; `git grep -lP "/queries['\"]" -- src test` lists them, with step 3's strings)
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/media-lookups.test.ts`, `test/test-projects.test.ts`, `test/ci-scope.test.ts`, `test/upkeep-jobs.test.ts`: steps 2 and 3
- The six stand-in tests: step 4
- The files in the two tables, `src/db/book-status-queries.ts` and `src/db/collection-queries.ts`: comments and sentences
- Not in the task's list: `.claude/project/schema-reviewer.md`, `docs/STATUS.md`, `docs/perf/books-server-timing.md`, `docs/review/test-audit.md`. The kit says a task never edits `docs/STATUS.md`, which is regenerated from the roadmap; the roadmap's **Check:** outranks that, so its three sentences change and no count does

**Size check:** far over eight files, kept whole. The task says so and why: every change is the same one, and the old file can't go while anything imports it. No schema, no migration, no view changes.

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | Step 5's script. `test/module-boundaries.test.ts` "hold: components and the database, circles in src/db, and one medium and another". `verify.full` green, the whole browser suite green in CI. No expected value about the app changes: in `git diff` of `test`, only the example paths of step 3 and the dropped comics line. The stand-in clause is AC-4 |
| AC-2 | Both print nothing after the close-out: `git grep -nP "(?<![\w-])queries\.ts" -- src test scripts .claude "docs/tasks/TASK-*.md"` and `git grep -nP "/queries(\.[jt]sx?)?['\"]" -- src test scripts .claude "docs/tasks/TASK-*.md"`. The first keeps `watch-queries.ts` and the like out. The same first grep over the whole repo gives the PR's list of what remains |
| AC-3 | `test/db-split.test.ts` "src/db has no queries module again": fails before step 4 and passes after. Also put a one-line `src/db/queries.ts` back, see it fail, delete it |
| AC-4 | The breaks below, each seen to fail, all listed in the PR |

**AC-4's breaks.** First, point each `vi.mock` at a module that doesn't exist (`@/db/not-…`): the file must fail, which proves the screen reads that stand-in. In the trial all 16 in the five page tests did. Then give each test wrong data:

| Test | Wrong data | What failed in the trial |
|---|---|---|
| `inbox.test.tsx` | `lastTouchedRun` answers `"wrong"` | "each note's Resolve is a named link into the add flow its kind names, with the text and the note" and 3 more |
| `library-page.test.tsx` | `listCounts`' `parked: 7` | "follows Unlisted, named Parked with its count, and links to status=parked" and 1 more |
| `list-totals.test.tsx` | a total of 6 on both books | "/books/list prints the query's total, not the rows it holds" |
| `word-count-screens.test.tsx` | `listBooks` answers `[]` | "prints the count as every screen does" and 1 more |
| `year-chips.test.tsx` | a genre named *No year* | "draws no chip that filters by year, and no No year chip" |
| `follows.test.ts` | `finishOffer` never throws | Not run in the trial (it needs the test database). Expect "an offer that can't be read leaves the finish saved, with no offer" |

No browser spec changes, so none runs locally. ui-verifier doesn't apply: nothing on screen changes. The task's manual walk goes in the PR's *Manual verification (owner)*.

*For the test-auditor:* only AC-3's test is new. Against the code before the task it fails because the file exists, and so do three `module-boundaries` tests on the real source, as `queries` is no longer listed as shared. The other changed tests are meant to pass on both sides, the stand-in tests too: the old file only re-exports the modules they replace (the five page tests were run against the old code). What proves those is AC-4's breaks.

**Test-audit findings:** none to close. No function changes.

### Risks

- **A stand-in that misses a name no longer says so at once.** With one stand-in, a name left out threw *No export is defined on the mock*. Now a name from a module without a stand-in comes from the real module, which in the `no-database` project fails on a host that can't exist. `list-totals` and `year-chips` read the real `TO_READ_LEVELS` that way, a constant, and pass.
- **A branch open at the same time.** One that imports the old file passes its own CI, then breaks `main` if it merges after this. `npm run drift` tells a branch behind a change in `src/db/` to update first, and the merge gate reads that, so a lane's PR is safe. For a PR the owner merges, the check is theirs: this PR's *Manual verification (owner)* says to look at the open PRs first. On 2026-12-30 none is open.
- **`{ ...a, ...b }` hides a name both modules export.** The modules export no name twice (checked on `29d6d8f3`).
- **A test's loading order.** Spreading loads each module when the old line did, after `DATABASE_URL` is set. A plain `import` at the top would not: never turn one of these into that.

**Open questions:** none.

**Follow-ups:** none that another task has to read. The open tasks that name the old file are corrected here (second table).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS on `40b3dd28` (tsc, lint, `test:no-e2e`: 285 files, 7,205 tests, 20 skipped; Python 446).
- AC-3 and AC-4 breaks: 23 runs, each failed as it should, each file put back.
- Spec R1 APPROVE | Schema R1 APPROVE, no findings | Audit R1 PASS | ui-verifier: not applicable.
- AC-1's browser suite runs only in CI, on PR #729.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
