---
id: TASK-380
title: 6.79 `writes.ts` is split by subject (7 of 7) — importers use the modules, and the old file goes
status: Done
depends_on: [TASK-379]
size: M
model: sonnet
autonomy: attended
ui: false
lane: split
merge: owner
plan_status: approved
planned_at_commit: 4024d3a7
---

# TASK-380 — 6.79 `writes.ts` is split by subject (7 of 7) — importers use the modules, and the old file goes

## Goal

Each screen and route names the module it depends on, and the old file is gone.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.79 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-2 and § Decisions to change. Decision: D-282.
- **Split, 7 of 7**, and this part ticks 6.79.
- **Only import lines change** in `src` and `test`: 67 files in `src` and 42 tests at `266c378d`. Do it with a script that reads `docs/review/db-split-map.md`, then let the type-check find what it missed. Over eight files for that reason.
- **Merge when nothing else is open:** it touches a line in many files, so any open branch will conflict.
- **Documents that name the file as where things are** change: `.claude/kit.json` (`largeFiles`: this file goes, and any module over about 50 KB joins), `.claude/project/spec-reviewer.md`, `.claude/rules/schema.md`, `.claude/rules/ui.md`, `docs/schema-notes.md`, `docs/02-architecture.md` § 4, `docs/03-data-model.md`, `docs/HANDOFF.md`, `docs/DIAGRAMS.md`, `README.md`, open entries in `docs/05-roadmap.md` (never a **Check:** line), and open task files. Reviews, decisions, Done entries and `docs/archive/` are history and stay.
- D-48, D-57 and D-69 already point at the new homes (D-282).
- *From TASK-379 (6.79, PR #704):*
  - `writes.ts` is 66 lines of named re-exports, so its lists are also the script's map from a name to its module.
  - 70 files in `src` import it, five of them in `src/db`: `music-writes`, `queries` and `watch-writes` as `./writes`, `calibre-sync` and `carry` as `@/db/writes`. A few more name it in a comment.
  - 42 tests load it while they run (`await import("../src/db/writes")`, often into one variable typed `typeof import(…)`), so a script that only rewrites `import … from` lines misses them. `test/collection.test.ts` takes a type from it.
  - In `test/db-split.test.ts`, the test "src/db/writes.ts holds only named re-exports" and the re-export test for its modules go with the file.
  - In `test/module-boundaries.test.ts`, `writes` leaves `SHARED` (a test fails while it lists a module that is gone), and the made-up `src/db/writes.ts` in its cases needs another name. `test/write-rules.test.ts` has a made-up one too.
  - Also naming it, and not listed above: `docs/STATUS.md` and three comments in `etl/views.sql`.
  - For `largeFiles`: `book-add-writes.ts` is the largest of the new modules, at 49.6 KB.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the end state: the file gone, no mention but history, no circular import, and every suite green):
in each move PR, a script shows that every declaration's text is the same before
and after (only `export` may differ) and that the exported names are the same;
at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
except as history, 6.73's test finds no circular import, and every suite is
green with no expected value changed.
- [x] AC-2: `git grep` for `writes.ts` and for an import of the old module finds nothing in `src`, `test`, `scripts`, `.claude` or an open task; the PR lists each remaining mention and why it is history.
- [x] AC-3: `test/db-split.test.ts` fails if `src/db/writes.ts` exists again.

## Out of scope

- Any change to a function.
- Sending a comics-only change to the comics browser tests alone (it would change D-173).

## Files likely touched

- `src/db/writes.ts` (deleted)
- the importers in `src` and `test`; the documents above
- `test/db-split.test.ts`

## Verification

- Automated: `test/db-split.test.ts`, `test/module-boundaries.test.ts`; `npm run test:no-e2e`; the whole browser suite in CI.
- Manual: `npm run dev`, open each medium's dashboard, a book, a run and `/plan` → expected: as before.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- (approved at plan) What worked here, for the last part of 6.80: the script's four shapes, `GONE` in `test/db-split.test.ts`, `queries` leaving `SHARED`, and the places a document names the file → `docs/tasks/TASK-385-delete-queries-file.md` § Context
- TASK-394, TASK-425 and TASK-426 still say TASK-376 "moves" writes that it has moved (the spec reviewer's note; not caused by this branch) → not tracked: each already names the module that has the code now, so the wording misleads no one

## Plan

_Planned by the `split` lane on 2026-12-29 against `main` at `4024d3a7`. The owner approves it by merging the PR that adds it, before any code._

**Tried first.** The rewrite in step 4 was run on a scratch copy of `src` and `test` outside the repo: 113 files changed (70 in `src`, 43 in `test`), `writes.ts` deleted. `tsc` and `eslint` reported nothing, and the real-source tests of `test/module-boundaries.test.ts` passed: no circle, no import across media. Nothing of the scratch copy is in the repo, and no test that needs the database has run on it.

**Is this plan stale?** The script reads the code as it is when it runs, so an importer added or changed on `main` since `4024d3a7` doesn't make the plan stale; nor does another PR's change to a document below. It is stale if `src/db/writes.ts` or a module it re-exports from has changed, or if a note was added to Context.

### Steps

1. **`.claude/` first**, with Edit, because a refusal there must show before anything else is built. If an edit is refused, don't try another way: do the other steps, push, and end `blocked`, naming the refused edit.
   - `.claude/kit.json`: delete the `largeFiles` entry for `*src/db/writes.ts`. Then measure the modules (`wc -c src/db/*.ts`): one the split made that is over 50,000 bytes gets an entry worded like its neighbours'. Today none is (`book-add-writes.ts` is 49,603).
   - `.claude/rules/schema.md`: the six places in the table below.
2. **`test/db-split.test.ts`** (AC-3), before the file goes, so that it fails:
   - Key `MOVED` by the old module's bare name, `writes` and `queries`, not its path, and work the path out where it is needed: `` `src/db/${old}.ts` ``. AC-2 wants no `writes.ts` in `test`, this file included.
   - Add `const GONE = ["writes"]` with a comment: the old files that are deleted; 6.80's last part adds `queries`.
   - Add `it.each(GONE)("src/db has no %s module again", …)`: the paths in `DB` that match `src/db/<name>.ts`, `src/db/<name>.tsx` or `src/db/<name>/…` are `[]`. Run it now: it must fail, naming the file.
   - "exists, declares each name once, and exports all but its own" stays for every module, unchanged.
   - "left none of them declared in the old file" and "is re-exported by the old file …" are for old files that still exist: inside the one `describe.each`, define them only `if (!GONE.includes(old))`. Today that leaves them no module until 6.80 moves its first.
   - Delete the test "src/db/writes.ts holds only named re-exports". Reword the header comment without the file's name.
3. **The two tests with a made-up `writes.ts`.** The cases and what they prove don't change, only the pretend file's name.
   - `test/module-boundaries.test.ts`: take `writes` out of `SHARED` and out of the comment above it. In the made-up `db`, and in every case that imports from it, `src/db/writes.ts` becomes `src/db/inbox-writes.ts` and `@/db/writes` becomes `@/db/inbox-writes`. It is a real module that `SHARED` lists and that has no medium, which is what the old name was there. The test "not writes.ts re-exporting a part split off it …" becomes one about `queries.ts`, which `SHARED` still lets re-export books and comics parts until 6.80 ends; its three cases stay.
   - `test/write-rules.test.ts`: in the made-up files, `src/db/writes.ts` becomes `src/db/all-writes.ts` and `@/db/writes` becomes `@/db/all-writes`. The expected lists don't change.
4. **The rewrite.** Write a script file with the Write tool in the session's temp folder and run it by path (`node <temp>/point-imports.mjs <repo root>`); never inline code. It isn't committed. It loads TypeScript with `createRequire(<repo root>/package.json)`, reads the name → module map from the export lists of `src/db/writes.ts`, and edits by syntax tree every `.ts`/`.tsx` under `src` and `test` that has a real import of the old module (`@/db/writes`, `./writes`, `../src/db/writes`). Text in a string literal isn't an import, so step 3's cases are untouched. It throws on a name the map doesn't hold. Four shapes:
   - **`import { … } from`**: one import per module, in the old one's place, sorted by module, in the old specifier's style. `type` markers and `as` names are kept; an import left with types only is written `import type { … }`. Lines wrap at 140 characters, as the files do now.
   - **`const { a, b } = await import(…)`**: the module that has those names (all of today's have one).
   - **One variable for the whole module** (`let w: typeof import(…)`, then `w = await import(…)`; or `const w = await import(…)`): find each name used on the variable (`w.name`, and `typeof w.name` in a type), over the file for a `let`, over the enclosing block for a `const`. One module: only the path changes. Two to five modules: the type is `typeof import(A) & typeof import(B)` and the value `{ ...(await import(A)), ...(await import(B)) }`, one module a line. Every `w.name` call then stays as it is, and `await import` still runs after `DATABASE_URL` is set, which is why these tests load it late.
   - **`import("…").AddedEntry`** as a type (`on-deck-rank`, `releases`): the module that has the type.

   Then `git rm src/db/writes.ts`. Don't add a file to `test` that re-exports the modules: that would be the old file again.
5. **Prove only imports changed** (AC-1's script). A second temp script parses each file under `src` at the base commit (`git show $(git merge-base HEAD origin/main):<path>`) and now, drops import declarations and comments, and compares the rest: no difference, in any file. For `test`, read `git diff -U0`: besides the tests of steps 2 and 3, each changed line is an import, a `typeof import`, or a comment. Put both results in the PR.
6. **The comments** in the table below, by hand with Edit.
7. **The documents** in the table below. Change the path, not the rule.
8. Run the two greps under AC-2. Then `/verify`: `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`.
9. Close-out: roadmap 6.79 ticked, `✅` on its row in `docs/06-tasklist.md`, this task `Done` and archived, the follow-ups placed. Run AC-2's greps again after the archive step: this file names the old one too.

Commits: step 1; steps 2 to 4 together, so that no commit has a failing test; step 6; step 7; close-out.

### Where each mention goes

Line numbers are `4024d3a7`'s; find the place by its text. *Module* is in `src/db/`.

| File | What it names | Module |
|---|---|---|
| `.claude/rules/schema.md:55` | rank helpers | `book-read-writes.ts` |
| `.claude/rules/schema.md:81` | `keepBookName`, `unkeepBookName` | `book-name-writes.ts` |
| `.claude/rules/schema.md:181` | listen-queue helpers | `listen-writes.ts` |
| `.claude/rules/schema.md:207` | plan helpers | `plan-writes.ts` |
| `.claude/rules/schema.md:287` | copy helpers | `book-copy-writes.ts`; but `writeDestination` is in `book-add-writes.ts` and `undoCopies` in `book-add-undo.ts`: say so |
| `.claude/rules/schema.md:302` | the range mark's raw SQL (D-57) | `*-writes.ts`, as D-282 (5) words it |
| `docs/schema-notes.md:71`, `:165`, `:290` | ranks; `undoBookName`; `seriesFor` | `book-read-writes.ts`; `book-name-writes.ts`; `book-add-writes.ts` |
| `docs/schema-notes.md:349`, `:465`, `:530` | plan helpers; copies; `setFollowPass` | `plan-writes.ts`; `book-copy-writes.ts`; `follow-writes.ts` |
| `docs/02-architecture.md:74` | the *Writes* row | "the `src/db/*-writes.ts` modules, one per subject, and `book-add-undo.ts`; what they share is in `write-base.ts` (D-282)" |
| `docs/03-data-model.md:821`, `:824` | plan helpers; `setFollowPass` | `plan-writes.ts`; `follow-writes.ts` |
| `docs/05-roadmap.md:5582` (5.7d, the only open entry but 6.79) | `undoRelease` | `book-add-undo.ts` |
| `docs/STATUS.md:150` | what is built | `src/db/*-writes.ts` |
| `etl/views.sql:779` | who calls `plan_capacity_on` | `plan-writes.ts` and `plan-quarter-writes.ts` |
| `etl/views.sql:1036`, `:1192` | `deckNext` | `follow-writes.ts` |
| `src/app/api/listen-queue/route.ts:11`, `src/db/schema.ts:671`, `test/listen-queue.test.ts:4` | listen queue | `listen-writes.ts` |
| `src/app/api/queue/route.ts:10`, `test/run-queue.test.ts:3` | comics queue | `comics-writes.ts` |
| `src/db/calibre-sync.ts:261`, `:1002` | `removedBooks`; `latestRead` | `book-add-writes.ts`; `book-read-writes.ts` |
| `src/db/schema.ts:315`, `:484`, `:570` | `createBooks`; `rankRead`; plan helpers | `book-add-writes.ts`; `book-read-writes.ts`; `plan-writes.ts` |
| `src/db/title-shelf-writes.ts:10`, `:18` | book shelves; `refuseDestination` | `book-shelf-writes.ts`; `book-add-writes.ts` |
| `src/lib/book-add.ts:44`, `:49`, `:113` | `shelfName`; `OWNED_FORMATS`; `createBooks` | `write-base.ts`; `book-copy-writes.ts`; `book-add-writes.ts` |
| `src/lib/parked.ts:11` | `PARKS_FROM` | `write-base.ts` |
| `src/lib/finish-series.ts:2`, `src/lib/plan-draft.ts:3`, `src/lib/plan-open.ts:6` | `placeMany`; `placeMany`; `assertOpen` | `plan-writes.ts` |
| `test/books-picked.test.ts:2` | `addPicked` | `book-add-writes.ts` |
| `test/follow-started-migration.test.ts:4` | `followFinish` | `follow-writes.ts` |
| `test/plan-added-at.test.ts:2`, `test/plan-period.test.ts:6` | plan helpers | `plan-writes.ts` |

Open tasks (`docs/tasks/`). Only the path changes, in Context or *Files likely touched*; never an acceptance criterion. A task finished by then is history: skip it.

| Task | Module |
|---|---|
| TASK-265 | `calibre-writes.ts` |
| TASK-267, TASK-273 | `listen-writes.ts` |
| TASK-310, TASK-312 | "a writes module in `src/db/`, chosen at plan time": where the list is stored is still open there |
| TASK-316 | `plan-quarter-writes.ts` (two places) |
| TASK-320 | `follow-writes.ts` (two places) |
| TASK-325 | `book-release-writes.ts`, and `book-add-writes.ts` with `book-add-undo.ts` for the add's release |
| TASK-394 | `comics-writes.ts`; its `queries.ts` stays, "or its module after 6.80" |
| TASK-415 | `book-add-writes.ts` |
| TASK-425 | `inbox-writes.ts` (two places) |
| TASK-426 | `comics-writes.ts` (two places) |
| TASK-429 | `undoRelease`: `book-add-undo.ts`; the restore: `book-add-writes.ts` |
| TASK-433 | `book-status-writes.ts` (two places) |

`docs/HANDOFF.md`, `docs/DIAGRAMS.md`, `README.md`, `.claude/rules/ui.md` and `.claude/project/` don't name the file any more: nothing to change.

**One line more than the task asks for:** `docs/review/test-audit.md` § Closing a finding. A change closes the open findings on the code it touches by grepping that file for the source path, and 13 open findings still give the old path. Their entries stay as written; one bullet says which module has the code now. Write each path in full, so the grep finds it, and leave out a finding fixed by then:

- `plan-quarter-writes.ts`: E2-planned-no-figures, U3-carry-order, U3-rest-order-move
- `follow-writes.ts`: U3-deck-deleted, U3-deck-sub-order
- `comics-writes.ts`: U4-queue-restore-again, U4-queue-lock
- `book-read-writes.ts`: U8-rank-deleted, P23-redate-undo-start
- `book-status-writes.ts`: P9-pos-undo-status
- `book-name-writes.ts`: P9-name-undo-changed, P9-name-undo-taken
- `book-shelf-writes.ts`: P24-shelf-desc-undo

**What stays, as history** (the PR lists these): `docs/review/**` (findings, audits, decisions, the split map), `docs/archive/**`, `docs/tasks/archive/**`, `docs/design-briefs/2026-11-mediums-roadmap-excerpt.md` (a dated excerpt), Done entries and every **Check:** in `docs/05-roadmap.md`, 6.79's own entry and its row in `docs/06-tasklist.md`, the prompt for the finished task 1.5 in `docs/CLAUDE-CODE-PROMPTS.md`, the `split` lane's description in `docs/AUTO-MERGE.md` § The lanes, and the comment in `drizzle/0047_follow_started_series.sql` (an applied migration is never edited).

### Files

- `src/db/writes.ts`: deleted
- 70 importers in `src`, 43 in `test`: import lines (step 4 finds them; `git grep -lP "/writes['\"]" -- src test` lists them, with the made-up cases of step 3)
- `test/db-split.test.ts`, `test/module-boundaries.test.ts`, `test/write-rules.test.ts`: steps 2 and 3
- The files in the two tables: a path in a comment or a sentence
- Not in the task's list: `docs/STATUS.md` and `etl/views.sql` (both in its Context, from TASK-379), and `docs/review/test-audit.md`. The kit says a task never edits `docs/STATUS.md`, which is regenerated from the roadmap; the roadmap's **Check:** outranks that, so this one path changes and no count does

**Size check:** far over eight files, kept whole. The task says so and why: every change is the same one, and the old file can't go while anything imports it. No schema, no migration, no view changes (comments only, so no `db:generate`).

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | Step 5's script. `test/module-boundaries.test.ts` "hold: components and the database, circles in src/db, and one medium and another". `verify.full` green, the whole browser suite green in CI. In `git diff` of `test`, no expected value changes but the made-up file's name in `module-boundaries` |
| AC-2 | Both print nothing after the close-out: `git grep -nP "(?<![\w-])writes\.ts" -- src test scripts .claude "docs/tasks/TASK-*.md"` and `git grep -nP "/writes(\.[jt]sx?)?['\"]" -- src test scripts .claude "docs/tasks/TASK-*.md"`. The first keeps `music-writes.ts` and the like out. The same first grep over the whole repo gives the PR's list of what remains |
| AC-3 | `test/db-split.test.ts` "src/db has no writes module again": fails before step 4 and passes after. Also put an empty `src/db/writes.ts` back, see it fail, delete it |

No browser spec changes, so none runs locally. ui-verifier doesn't apply: components take only types from these modules, and nothing on screen changes. The task's manual walk goes in the PR's *Manual verification (owner)*.

*For the test-auditor:* only AC-3's test is new. Against the code before the task it fails because the file exists. The other changed tests are meant to pass on both sides.

**Test-audit findings:** none to close. No function changes.

### Risks

- **A branch open at the same time.** One that imports the old file passes its own CI, then breaks `main` if it merges after this. `npm run drift` tells a branch behind a change in `src/db/` to update first, and the merge gate reads that, so a lane's PR is safe. For a PR the owner merges, the check is theirs to run: this PR's *Manual verification (owner)* says to look at the open PRs first. On 2026-12-29 two are open, #701 and #705; neither imports the file. #705 also changes `.claude/kit.json`, so expect a small rebase.
- **`{ ...a, ...b }` hides a name both modules export.** The 17 modules export no name twice (checked on `4024d3a7`).
- **A test's loading order.** Spreading loads each module when the old line did, after `DATABASE_URL` is set. A plain `import` at the top would not: never turn one of these into that.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS → R2 PASS (after the review fix) | Spec R1 APPROVE | Schema R1 APPROVE (1 MINOR, fixed) | Audit R1 PASS
- AC-1 is left unticked: its script, its no-mention and no-circle clauses and the local suites pass; the browser suite runs only in CI.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1 (spec), 1 (schema), 1 (audit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
