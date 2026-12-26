# Architecture review, 2026-12-26

**Reviewed commit: `cb0b652b`** (`main`, 2026-12-26). Every `path:line` is a line
at that commit. Nothing here is built or decided: each proposal waits for the
owner, and an accepted one becomes a roadmap entry.

## Summary

The structure is sound. Pages read, routes write, components take only types from
the database code, and nothing in `src/db` imports the interface. Three things will
cost more with each medium added:

1. **Two files hold most of the database code.** `src/db/writes.ts` is 5,849 lines
   and `src/db/queries.ts` is 4,998, out of 17,667 in `src/db`. `writes.ts` is
   mostly books, yet every other medium imports its shared helpers from it.
2. **Nothing enforces the boundaries.** They hold today because each change was
   careful.
3. **Rules that every medium needs live inside one medium's file**, or are copied.

**Both files should be split, by subject, with no behaviour change.** I mapped every
declaration and its uses. `queries.ts` has no circular dependencies between its
subjects. `writes.ts` has two small ones: one pair of subjects stays together, and
moving some twenty small declarations breaks the other.

| ID | Proposal | Cost | Risk | Benefit | When |
|---|---|---|---|---|---|
| AR-1 | Make the build and a test enforce the boundaries | S | low | high | first |
| AR-2 | Split `writes.ts` into 17 modules | L, 7 PRs | low to medium | high | before 6.18 |
| AR-3 | Split `queries.ts` into 17 modules | L, 5 PRs | low | high | before 6.18; PRs may alternate with AR-2's |
| AR-4 | Give the rules every medium shares a neutral home | M, 4 PRs | low to medium | high | before TASK-267 |
| AR-5 | One list of media, so the compiler names what a new one needs | S, 1–2 PRs | low | medium to high | with or before TASK-231 |
| AR-6 | Let each medium own its part of `/progress` | M, 2 PRs | medium | medium | before TASK-244 |
| AR-7 | Finish the shared request code, on the server and in the browser | M, 4 PRs | low | medium | before the music routes |
| AR-8 | Move the comics mark's write out of its route | S | low to medium | small | with AR-2's comics move |

Costs use the roadmap's sizes. *What games would need* is after the proposals.

**Decisions for the owner** are under *Questions for the owner*. The main one is
whether to split before 6.18 (*Drop `user_id`*). I recommend yes.

## How it fits together today

```
page (server)     requireUserId → one wave of read functions → row types as props
                                          ↓
                  src/db/queries.ts, watch-queries.ts, franchise-queries.ts
                                          ↓
                  etl/views.sql (everything derived) → tables

tap (client)      fetch → route handler → apiUserId → check the body
                                          ↓
                  src/db/writes.ts, watch-writes.ts, music-writes.ts, …
                                          ↓
                  answers { change } → toast with Undo → router.refresh()
                                       Undo sends { change } back; 409 if it moved
```

What the import graph shows:

- **Components don't run database code**, except two server components that are meant
  to: `src/components/nav/InboxCount.tsx` and `LastRun.tsx`. About 74
  component files import row types only, which are erased at build.
- **There are no circular value imports in `src/db`.** The only one in `src/` is
  `ToastOffer.tsx` with `Undo.tsx`, which is a deliberate lazy load.
- **SQL outside `src/db`** is in five places: the caches in `src/lib/hardcover.ts`,
  `metron.ts` and `musicbrainz.ts`, the export route, and
  `src/app/api/progress/issue/route.ts` (AR-8).
- **Who imports the two big files:** `writes.ts` has 76 importers in `src/` (34 routes,
  23 components for types, 11 `src/db` modules, 8 `src/lib` files) and 42 tests.
  `queries.ts` has 111 and 99.

## Proposals

### AR-1: Make the build and a test enforce the boundaries

**Problem.** Three rules keep the code in order: the browser never gets database
code, `src/db` never imports the interface, and one medium doesn't reach into
another. None is checked.

- `import "server-only"` is in `src/lib/tmdb.ts:20` and `src/lib/musicbrainz.ts:22`,
  but not in `src/db/index.ts`, `src/lib/hardcover.ts` or `src/lib/metron.ts`.
- `eslint.config.mjs` has the Next presets and no import rule.
- One medium already reaches into another: `src/db/music-writes.ts:31` and
  `src/app/api/music/status/route.ts:6` take the rating rule from `watch-writes.ts`.

**Options.**

- **A. Do nothing.** It has held so far, but AR-2 and AR-3 create about 30 modules
  whose directions would also be unchecked.
- **B. `server-only` in `src/db/index.ts`, and one test that reads the imports.** The
  test style is already used (`test/plan-client.test.ts`, `test/ci-scope.test.ts`),
  and `vitest.config.ts:14` already stubs `server-only`.
- **C. An ESLint import plugin.** It reports in the editor, but adds a dependency and
  configuration for what a short test can say.

**Recommendation: B.** The test needs no database. It fails on a value import from
`src/components` to `src/db` (the two above are named exceptions), on any import from
`src/db` to `src/components`, on a circular value import in `src/db`, and on one
medium's module importing another's. Today's cross-medium imports start as a named
list that may only shrink.

**Cost** S. **Risk** low: the build fails at once if a client file reaches the
database. `server-only` covers `hardcover.ts` and `metron.ts` too, since both import
`src/db`.

**Path.** One PR: the import, the test, the list of exceptions.

### AR-2: Split `src/db/writes.ts`

**Problem.**

- **Finding anything needs a search.** At about 330 KB the file is guarded from being
  read whole (`.claude/kit.json:82`), and 18 open tasks name it or `queries.ts`.
- **It is every medium's base.** `music-writes.ts`, `watch-writes.ts`,
  `watch-catalog.ts`, `watch-seasons.ts`, `music-catalog.ts`, `franchise-writes.ts`,
  `watch-view-writes.ts` and `title-shelf-writes.ts` take helpers or types such as `Tx`,
  `addLock`, `textArray`, `shelfName` and `resolveNote` from it. None of these is about
  books.
- **Only books and comics are built this way.** Watch and music already have a module
  for each subject.

**Options.**

- **A. Leave it.** No cost now, and 6.18 then changes 66 exported signatures in one file.
- **B. One file per medium** (`book-writes.ts`, `comics-writes.ts`). It is simple, but
  books would still be about 5,000 lines.
- **C. One module per subject, flat in `src/db`, named like today's siblings.**
- **D. A folder per medium** (`src/db/books/…`). It is tidy, but it also moves nine
  files that are fine where they are, and shared parts such as the inbox belong to no
  folder.

**Recommendation: C.** Line counts are approximate. They include comments.

| Module | Holds | Lines | Imports values from |
|---|---|---|---|
| `write-base.ts` | `Tx`, `Period`, `lockBook`, `addLock`, `textArray`, `shelfName`, date stamps, status lists, `RefusedStatus` | 90 | nothing |
| `inbox-writes.ts` | saving, resolving and reopening a note | 50 | — |
| `settings-writes.ts` | reading settings | 50 | — |
| `calibre-writes.ts` | a Calibre decision | 30 | — |
| `listen-writes.ts` | the listen queue | 165 | base |
| `comics-writes.ts` | issues, marks, the run queue | 520 | — |
| `book-copy-writes.ts` | copies you own or want | 320 | base |
| `book-shelf-writes.ts` | shelves | 380 | base |
| `book-release-writes.ts` | release dates, wanted removals | 110 | base |
| `book-name-writes.ts` | renames and kept names | 220 | base |
| `book-read-writes.ts` | the read log, its dates **and the year ranking** | 750 | base |
| `plan-writes.ts` | placing, moving, ordering, On deck | 725 | base, reads, listen |
| `follow-writes.ts` | follows, the next book On deck, started series | 520 | base, plan |
| `book-status-writes.ts` | `saveBookStatus` and its undo | 600 | base, reads, plan, listen, follows |
| `plan-quarter-writes.ts` | closing, carrying, evening out a quarter | 430 | base, plan, status |
| `book-add-writes.ts`, with `book-add-undo.ts` | every way a book is added, and the undo | 880 + 350 | base, plan, copies, shelves, inbox, listen |

I ran this layout against the file's declarations: **no circular value imports.** A
few pairs refer to each other's types only, which the build erases. Three declarations
move away from where they sit now: `StartAfterFinish` goes with the reads, and `isDecked`
and its types with the follows.

The two loops, and what breaks them:

- **Reads and ranks call each other**, because re-dating a read changes its year's
  ranking. They stay in one module.
- **Plan, add, shelves and copies form a loop** over a few helpers. `promote` and
  `toRead` (`writes.ts:3392-3427`) move beside the plan code, and `addLock`,
  `textArray` and `shelfName` move to the base.

**Keep `writes.ts` as a list of re-exports while code moves**, so no importer changes
in a move PR. Name each export instead of using `export *`: some private helpers must
become visible to a sibling module, and they shouldn't become part of what routes can
import. The last PR points importers at the real modules and deletes the list.

**Cost** L in total. Each PR is S or M, and nearly all of its lines are moves.

**Risk** low to medium:

- **Locks and transactions** are the part worth care. The order is add, ranking, book
  row, plan, then listen. Moving a function doesn't change it, so no body may be edited
  in a move PR.
- **Conflicts with open work.** No PR is open today. Take one move at a time, and merge
  it before the next starts.
- **Tests that read the source as text** need changing first: `test/write-rules.test.ts`
  (reads `writes.ts` and lists which names stay private), `test/query-fragments.test.ts:29`,
  `test/quarter.test.ts:42` and `test/year-rank-migration.test.ts:142`. Left alone, a
  *written once* count would read a nearly empty file. Some would fail, and a check
  that nothing appears would pass without checking anything.
- **Browser tests:** any change under `src/db` runs every area (D-173), so each PR gets
  the full suite.

**Path.**

1. Make those four tests read every module in `src/db`, not one file name. Update
   `largeFiles`.
2. `write-base.ts`, and point the watch, music, franchise and shelf modules at it.
3. The modules that need only the base: inbox, settings, calibre, listen, comics, copies,
   shelves, releases, names.
4. Reads with ranks, then plan.
5. Follows, status, quarter.
6. Add and its undo.
7. Point importers at the modules, delete `writes.ts`, update the documents listed
   under *Decisions to change*.

**Proof for each move:** a throwaway script compares every declaration's text before
and after (only `export` may differ) and the list of exported names, beside the
type-check, the full tests and `git diff --color-moved`.

### AR-3: Split `src/db/queries.ts`

**Problem.** As AR-2: about 290 KB, guarded, with 66 exported functions that take `userId`. It
also mixes media. `parkedReview` (`:2325`) counts books and titles, `progressRows`
(`:4637`) reads every medium, and `queries.ts:2` imports from `watch-queries.ts`.

**Options.** The same four. **Recommendation: C again.** This file is the easier of
the two: its subjects have no loops even before anything moves.

| Module | Lines | Notes |
|---|---|---|
| `query-parts.ts` | 160 | The shared SQL pieces at `:3366-3500`: `latestRead`, `bookWords`, `ownedFormats`, … |
| `comics-queries.ts` | 690 | Runs, issues, tracks, the queue |
| `library-queries.ts` | 300 | The list, its filters, `listOrder`, `STILL_TO_READ` |
| `book-status-queries.ts` | 200 | The three status tabs |
| `book-top-queries.ts` | 115 | Year rankings |
| `book-detail-queries.ts` | 200 | One book and its reads |
| `collection-queries.ts` | 140 | Copies, kept names |
| `grouping-queries.ts` | 390 | Series, universes, authors |
| `shelf-queries.ts` | 110 | |
| `follow-queries.ts` | 215 | Follows, the finish offer, started series |
| `plan-queries.ts` | 580 | Capacity, years, quarters, On deck |
| `plan-pick-queries.ts` | 365 | Suggestions and the planning search |
| `plan-recipe-queries.ts` | 395 | Recipe, draft, surprise, finish a series |
| `book-dashboard-queries.ts` | 310 | In hand, year so far, keep going |
| `book-add-queries.ts` | 295 | Matching and searching before an add |
| `progress-queries.ts` | 455 | `/progress` (AR-6) |
| `shared-queries.ts` | 300 | Inbox, settings, parked, releases, Calibre runs, health |

**Cost** L in total, S or M for each PR. **Risk** low: reads only, no locks. Five test
files replace `@/db/queries` with a stand-in. The re-export list keeps them working,
and the last PR must update them.

**Path.**

1. `query-parts.ts`, library, then the shared reads (releases use library's order).
2. Comics, plan, picks and recipe.
3. Status, detail, collection, follows, groupings, shelves, top.
4. Dashboard, add, progress.
5. Point importers at the modules, delete `queries.ts`.

**A later option, not part of this:** once modules are named by medium, the CI map
could send a change in `comics-queries.ts` to the comics browser tests alone. That
changes D-173 and gives up some safety, so leave it until the split has settled.

### AR-4: Give the rules every medium shares a neutral home

**Problem.** What the media repeat falls into three groups.

**Already one rule, in the wrong place:**

| Rule | Where it is | Who borrows it |
|---|---|---|
| Rating, 0.5 to 5 in half steps | `watch-writes.ts:40-44` | music's write and route; games need it next |
| `nextSeasonSql` | `watch-queries.ts` | `queries.ts:2`, for `/progress` alone. It is watch's own, so AR-6 removes the borrowing |
| `Tx`, `addLock`, `textArray`, `shelfName` | `writes.ts` | every medium. AR-2 moves them |

**Written more than once:**

- **Moving an item in an ordered list.** `moveOnShelf` (`writes.ts`) and
  `moveOnTitleShelf` (`title-shelf-writes.ts`) are the same steps line for line.
  `moveInQuarter` (`writes.ts:1981`) does a simpler version. The run queue (`:2850`)
  and the listen queue (`:2967`) share a second method that shifts a range of positions.
  TASK-267 (artist lists), `game_queue` and `shelf_games` would add three more.
- **Finding a free id** is in five places (TD-14), and `music-catalog.ts:21` has a sixth,
  slightly different one.
- **The database's largest integer** is typed out in many files (TD-11).

**The same shape, but not the same rule:** saving a status and undoing it.
`saveBookStatus`, `saveWatchStatus` and `saveAlbumStatus` each lock, read the old row,
check, log an event, write, and answer what an undo needs.

**Options.**

- **A. Copy again for artist lists and games.**
- **B. Share small pure functions, and keep each medium's tables and transactions its
  own.**
- **C. One status engine and one ordered-list layer that take a table as an argument.**

**Recommendation: B.**

- `src/lib/rating.ts` holds the rating rule.
- `src/lib/order.ts` holds one pure `moveTo(order, id, place, live)` that answers the
  new order. The two shelves and `moveInQuarter` use it. New lists do the same: read the
  order, call `moveTo`, write positions 1 to N. Leave the two queues as they are.
- TD-14's `freeId` goes in `src/lib/issue-slug.ts`, and TD-11's check in a small module of
  its own.

**Not C.** A book's status write also moves reads, ranks, the plan, the listen queue and
follows. A film's touches seasons, and an album's touches songs. A shared engine would be
mostly exceptions, and its bugs would reach every medium. TD-10 and data model 2.5e
already rule out the table argument for shelves.

**Cost** M. **Risk** low for ratings, ids and integers, medium for ordering, which has
undo behind it and a test suite on each side.

**Path.** (1) Rating. (2) `freeId` and the integer check. (3) `moveTo` with its own tests,
used by both shelves; this is most of TD-10. (4) `moveInQuarter`.

### AR-5: One list of media

**Problem.** Adding a medium means finding every place that names them. Some are lists,
and some are conditions the compiler can't check:

| Place | How it names media |
|---|---|
| `src/lib/last-medium.ts:8` | `MEDIA`; *Start on* follows it |
| `src/lib/progress.ts:12` | its own list |
| `src/lib/inbox.ts:11`, `:89`, `:133` | two lists and a chain of `if`s |
| `src/components/nav/items.ts:122` | `books` or `comics` or `watch`, else *All* |
| `src/components/ProgressRows.tsx:16`, `:92-102` | conditions on `watch` |
| `src/db/queries.ts:4568` | a written-out type |

A missed condition doesn't fail. The new medium quietly gets another medium's words or
link.

**Options.** (A) Leave it and rely on a checklist. (B) Turn the conditions into lookups
typed `Record<Medium, …>`, so leaving one out is a type error. (C) One large object per
medium holding its links, words and queries.

**Recommendation: B.** `MEDIA` stays the one list. `progress.ts` derives from it, minus any
medium with no rows yet, named explicitly. C would bring server code and browser code into
one module.

**Cost** S. **Risk** low; the words on screen stay the same. **Path.** One PR for the
lookups, best before TASK-231 adds music to the shell. The inbox can be a second PR: its
kinds are also a database constraint, so its list stays separate on purpose.

### AR-6: Let each medium own its part of `/progress`

**Problem.** `progressRows` (`queries.ts:4637`) is one function of about 385 lines around one
SQL statement for books, comics, shows and franchises. TASK-244 adds artists, and 10.3 adds
games. Each edits a statement that every medium depends on.

**Options.**

- **A. Keep extending it.**
- **B. One query per medium, merged in TypeScript.** It is easy to read, but the page's order
  then depends on JavaScript sorting names exactly as Postgres does. That is a behaviour risk.
- **C. Keep one statement and build it from pieces.** Each medium's module exports its
  common table expressions and its final `SELECT`, all with the same columns. `/progress`
  joins them and sorts once.

**Recommendation: C.** Order, nesting and the number of round trips stay as they are.
postgres.js already builds queries from pieces in this file. Do the same for
`parkedReview`, whose count is one sub-select per medium.

**Cost** M. **Risk** medium: it is a large statement. Compare the rows before and after over
the test fixtures, in every sort order. **Path.** (1) Pull out watch's piece, which also ends
the borrowing of `nextSeasonSql`. (2) Pull out comics and books. Do this after AR-3's progress
move and before TASK-244.

### AR-7: Finish the shared request code

**Problem, server.** `src/lib/api-body.ts` exists (6.16) with `jsonBody` and `bad`. Seven
routes use it, and 32 of the 66 still define their own `bad`. Checks on an undo's token are
split: watch's removal and add, franchises, and music's three writes keep theirs beside the
type in `src/db`, while about ten live in route files (`api/plan/route.ts:160`,
`api/books/owned/route.ts:103`, `api/watch/views/route.ts:60` and others). There, a change to
the token's type and a change to its check are easy to separate.

**Problem, browser.** 48 files in `src/components` and `src/lib` build a JSON request by
hand, 76 times, and 14 read a refusal's reason themselves. Three small wrappers do this
already, each a little differently: `src/lib/plan-client.ts`, `franchise-client.ts` and
`listenCall` in `listen-queue.ts`.

**Options.** (A) Leave it. (B) One `send` function and the existing server helpers, adopted
in passes. (C) A single hook for every write, with its toast, undo and refresh.

**Recommendation: B.** `franchiseWrite` (`franchise-client.ts:14`) already has the right
rules: a refusal comes back as a value with its reason, and a dropped connection or a server
error throws, so a caller can offer *Retry*. Move it to `src/lib/send.ts` under a neutral
name. Not C: the write hooks differ on purpose. Books hold back a refresh and offer a rank
or a follow, and watch waits for the re-read.

**Cost** M. **Risk** low; answers and messages don't change. **Path.** (1) The remaining
`bad` and body readers: the rest of TD-29. TD-29 says to do this before the music routes.
(2) `send.ts`, used by the three wrappers and `WatchWrite`. (3) The other components, by
area. (4) Move each token check beside its type, along with AR-2's move of that type.

### AR-8: Move the comics mark's write out of its route

**Problem.** `src/app/api/progress/issue/route.ts:47` and `:64` delete and insert
`issue_progress` in the route itself. Every other progress write is in `src/db`, where the
architecture says writes live (§ 4).

**Options.** (A) Leave it. (B) Move it to `comics-writes.ts` unchanged. **Recommendation:
B.** **Cost** S. **Risk** low to medium, because this is the most used write in comics; its
answers and status codes must stay the same. **Path.** One PR after AR-2's comics move.

## What games would need

Phase 10 of the roadmap covers the product. This is what the code needs.

**New, following music's layout:** `src/lib/igdb.ts`, `src/db/game-catalog.ts`,
`game-writes.ts`, `game-queries.ts`, a games part of `etl/views.sql`, and routes under
`src/app/api/games/`. No table is shared with another medium, except the shelf, inbox and
settings tables that already serve all of them.

**Existing places that change:**

| Place | Change | Made easier by |
|---|---|---|
| Media list, navigation, *Start on*, chips | games joins | AR-5 |
| `/progress` | a games piece | AR-6 |
| `/parked` and `parkedReview` | a *Games* group and count (D-182) | AR-6 |
| `game_queue`, `shelf_games` | two more ordered lists | AR-4 |
| Rating | the same scale, if the owner wants it | AR-4 |
| `shelves_kind_check`, `inbox_kind_check`, `inbox_one_link_check` | constraints gain games; the inbox needs a link column | a schema question for 10.1 and 10.2 |
| `src/db/export-tables.ts` | every new table but the cache | — |
| `scripts/lib/ci-scope.mjs`, `scripts/perf/routes.mjs` | games' paths and routes; the `games` test area exists already (`e2e.mjs:104`) | — |
| `docs/SERVICES.md` | the two IGDB key names | — |

**Four points to settle in 10.1's plan:**

- **Two kinds of game.** Use watch's pattern: the status row carries `play_style`, and a
  constraint says which statuses each style allows. Views and writes then can't disagree.
- **The IGDB client.** Copy `musicbrainz.ts`: a cache table whose pace row is shared by every
  server instance, and the answers in `src/lib/outside.ts`. Don't merge the cache clients
  first. They differ in pacing and freshness, and a common one isn't needed yet.
- **The IGDB access token.** Unlike the other services' keys, it is fetched while running and
  expires. Keep it in memory, not in the cache table: the nightly `pg_dump` takes every table.
- **The data model number.** Roadmap 10.1 says games will be data model 2.22, but that
  number is already *A listen is a read*. Games need the next free one.

**Not needed for games:** AR-2 and AR-3. Games would have their own modules either way. The
split helps because books work and games work would stop sharing files.

## Decisions to change

No rule needs to change. Three decisions name a file that would no longer exist, so **one
new decision should amend where they point**, when AR-2 and AR-3 are accepted:

| Decision | What it says | What changes |
|---|---|---|
| D-48 | Drizzle for writes, raw SQL in `src/db/queries.ts` | the location: `src/db/*-queries.ts` |
| D-57 | A one-statement write may be raw SQL in `src/db/writes.ts` | the location: `src/db/*-writes.ts` |
| D-69 | Plan writes go only through the helpers in `writes.ts` | the location: `src/db/plan-writes.ts` |

The last PR of each split also updates every document that names the old files:
`.claude/kit.json` (`largeFiles`), `.claude/project/spec-reviewer.md`,
`.claude/rules/schema.md`, `.claude/rules/ui.md`, `docs/schema-notes.md` and
`docs/02-architecture.md` § 4.

**Kept as they are:** D-91 (single user), data model 2.5e (typed tables, not one table for
every medium), D-182 (one parked review), D-178 (navigation), and D-173 (browser test
areas), apart from the later option in AR-3.

## Order

1. **AR-1**, so the later moves are checked.
2. **AR-4's rating and ordering, AR-5, and AR-7's server half**, ahead of the music tasks that
   would copy them (TASK-231, 235, 267).
3. **AR-2 and AR-3**, one PR at a time, with AR-8 after the comics move.
4. **AR-6**, before TASK-244.
5. **6.18.** It must change every table and query in one migration. After the split its diff
   is spread over small named files instead of two very large ones.
6. The rest of AR-7, whenever an area is open for other work.

Steps 2 and 3 can swap. If music starts now, step 2 matters more.

## Looked at and left alone

- **Refreshing the whole page after a write** (`router.refresh()`). It re-runs the page's
  queries, but it keeps every figure right without a cache to clear. I found no measurement
  showing it is too slow.
- **Views in one `etl/views.sql`** (1,998 lines). Views depend on each other in order, and one
  file makes that order plain.
- **`src/lib` holding rules, API clients and a few hooks together.** AR-1 guards the part that
  matters, which is server code in the browser. Sorting it into folders would touch many
  imports for little gain.
- **Components importing answer types from route files** (12 files). These are types only.
- **The two join tables for shelves**, and `title-shelf-writes.ts` as a module.
- **Large components** such as `PlanSheet.tsx` (1,385 lines), and `globals.css` (3,680
  lines). They are outside this review's question.

## Small document fixes

Found while reading, not changed here:

- `docs/review/decisions.md` ends with *The next new decision is D-281*, but D-281 exists.
- `docs/05-roadmap.md` 10.1 names data model 2.22, which is taken (above).
- `docs/03-data-model.md` § 1 says 32 tables and migrations to `0013`, and its table of groups
  has no watch or music.
- `docs/02-architecture.md` § 4 lists only `queries.ts` and `writes.ts` for reads and writes,
  and leaves out TMDB and MusicBrainz as services the app talks to.

## Questions for the owner

1. **Split before or after 6.18?** I recommend before. Splitting first moves code whose
   signatures then change. Splitting after means one very large 6.18 diff in two files.
2. **Delete the two old files at the end, or keep them as re-export lists?** I recommend
   deleting them. Kept, they hide which module a screen depends on.
3. **Do music's next tasks wait for step 2 of the order?** I recommend that TASK-231 waits for
   AR-5, and TASK-267 for AR-4's ordering. The other music tasks needn't wait.

## How this was checked

- **Counted by script:** imports between files, and which declaration uses which inside the two
  big files, using the TypeScript parser. The proposed layouts were run through the same
  script. It matches by name, so the type-check is still the final word on each move.
- **Read:** the architecture and data model documents in the parts used, the decisions cited,
  the technical debt review, the four media's status, ordering and undo code, and the routes
  and hooks cited.
- **Not done:** nothing was moved or built, no test was run against a proposed layout, and no
  page was timed. Line counts for modules are estimates.
