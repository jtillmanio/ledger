---
id: TASK-193
title: 8.5 Franchises (1 of 2) — the writes, the TMDB collection offer, and combined progress
status: Review
depends_on: [TASK-184]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: a5126eb7
---

# TASK-193 — 8.5 Franchises (1 of 2) — the writes, the TMDB collection offer, and combined progress

## Goal

Franchises can be made by hand or from a film's TMDB collection, nest one level, hold films and shows together, and count a fully watched show as watched.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.5 Franchises (M23). Feature F-52. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (writes, a new TMDB call, an offer in the add flow, and a page with a toggle and a tree are API and UI). This part is the data side; TASK-194 draws it.
- **From TMDB:** a film's `belongs_to_collection` (stored as `titles.tmdb_collection_id` by TASK-183) and `/collection/{id}` (a call added to `src/lib/tmdb.ts`) give the collection's films in release order; the add's answer (TASK-184) carries an offer to *Create* or *Join* that franchise. **Cross-media franchises are hand-curated**: TMDB has no TV equivalent, and nothing links films to shows.
- **Writes:** create, rename, nest under one parent (one level only: a parent that has a parent is refused), add and remove titles, set `release_ordinal` and `chronology_ordinal` (nullable: *unplaced in chronology*). Each with an Undo payload.
- `franchise_progress` (TASK-182) counts a show by `show_progress.state` (`watched`, and `caught_up` as the plan confirms) and a film by `title_status`.
- Decisions: data model 2.5d (a franchise is a fact, a shelf an opinion). Rules: `.claude/rules/schema.md`.
- *From TASK-182 (8.1, PR #421), open question for the plan:* the schema review left the reverse foreign keys unindexed (`franchise_titles.title_id`, `shelf_titles.title_id`, `watch_events.title_id` / `season_id` / `rewatch_of`, `franchises.parent_id`); add the ones this task's reads (a title's franchises, combined progress) use.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: adding a film in a TMDB collection offers to create or join that franchise (the add's answer carries the offer); a hand-made franchise accepts both a film and a show; `franchise_progress` counts a fully-watched show as watched via `show_progress`. TASK-194 proves the screen and ticks 8.5):
test that adding a film in a TMDB collection offers to create or join
that franchise; that a hand-made franchise accepts both a film and a show; and
that `franchise_progress` counts a fully-watched show as watched via
`show_progress`.
- [x] AC-2: Nesting a franchise under one that already has a parent answers 400 and writes nothing.
- [x] AC-3: Joining a collection's franchise with a film already in it records no second row; accepting the offer for a new collection creates the franchise with its films in release order.
- [x] AC-4: Given a franchise of two films and a show, with one film watched and every season of the show watched, `franchise_progress` reads 2 of 3.

## Out of scope

- The franchise page, the toggle and the offer on screen (TASK-194).
- The dashboard's Position rail (8.7, TASK-197).

## Files likely touched

- `src/lib/tmdb.ts` — `/collection/{id}`
- `src/db/writes.ts` — franchise writes and the offer's accept
- `src/app/api/watch/franchises/route.ts` (new), `src/app/api/watch/franchises/[id]/route.ts` (new)
- `src/app/api/watch/titles/route.ts` — the offer in the add's answer
- `test/franchises.test.ts` (new), `test/fixtures/tmdb-collection-*.json` (new)

## Verification

- Automated: `test/franchises.test.ts`.
- Manual: None beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: accepting a collection's *Create* offer adds every film of the collection (each a `to_watch` add), in release order, unplaced in story order; the accept names the title, never the collection; with the schema rule it implies → docs/review/decisions.md § D-231 and .claude/rules/schema.md § Schema and data-model rules (the franchises bullet) (approved at plan)
- `franchise_progress` counts a franchise's own titles only, not its children's, and a franchise keeps the row of a title removed since (spec review R1): TASK-194's page read filters `titles.deleted_at` and decides whether a parent shows its children's progress → docs/tasks/TASK-194-franchise-page.md § Context (approved at plan)
- The reverse keys this task doesn't read (`shelf_titles.title_id`, `watch_events.title_id` / `season_id` / `rewatch_of`) stay unindexed → not tracked: no planned read uses them from the title's side; a task whose read does adds its index, as this one did (approved at plan)
- No deferred UNIQUE on `(franchise_id, release_ordinal)`, as `listen_queue` has (schema review R1, optional) → not tracked: every writer renumbers under the franchise row's lock (`setMembers`), the rule now in .claude/rules/schema.md; the reviewer accepted it
- A SQL assertion of `franchise_progress` alone in `etl/test_views.sql` (test audit, optional) → not tracked: the view is TASK-182's and unchanged here; `test/franchises.test.ts` proves it through the writes, as the Check asks

## Plan

Approved by the owner at the plan gate with its recommendations ("approve plan with recommendations", 2026-12-14).

**Recommendations taken (open questions settled):**
- *Auto-populate* (roadmap 8.5, product brief "the Dune, LOTR, and John Wick collections populate automatically"): accepting a *Create* offer reads `/collection/{id}` and puts **every film of the collection** in the new franchise, in release order. A film not yet in the Ledger is added as an add with no status chosen adds it (one `/movie/{id}` read each, `to_watch`), so it is tracked like any other title. Candidate decision, below.
- The accept names the title, not the collection: `POST /api/watch/franchises { fromTitle }`. The server reads `titles.tmdb_collection_id`, so a forged collection id can't be sent. A franchise for that collection already there → *Join* (this film only); none → *Create*.
- `release_ordinal` is contiguous 1…N in a franchise (as a shelf's ordinal). A *Create* numbers the collection's films by release date (undated last). A *Join* or a hand add places the title by `release_year` among the members (a NULL year goes last) and shifts the later ones up. *Set release* moves a title to position k. `chronology_ordinal` is contiguous 1…M over the placed titles. NULL is *unplaced*. Setting k moves it, and setting NULL closes the gap.
- Removing a title deletes its `franchise_titles` row and closes the gap. There is no `deleted_at` column, a membership is not a catalog row (D-168's rule for shelves), and the undo puts the row back at its ordinals. Adding a column would need to be asked first.
- Nesting refuses (400, nothing written): a parent that has a parent, a franchise as its own parent, and a franchise that has children of its own, since nesting it would make two levels. A missing parent is 404. `parentId: null` un-nests.
- Indexes (TASK-182's open question): `franchise_titles (title_id)` (a title's franchises, the offer's membership check), `franchises (parent_id)` (the children check), and UNIQUE `franchises (tmdb_collection_id)` (one franchise per collection, so *Join* is well defined and two concurrent *Create*s can't both succeed). The other reverse keys (`shelf_titles`, `watch_events`) aren't read by this task and stay as they are.
- Writes go in a new `src/db/franchise-writes.ts`, as `watch-view-writes.ts` is, not in the 257 KB `writes.ts`.

**Steps**
1. `src/lib/tmdb.ts`: `toTitle` also returns the film's `collection` (`{ id, name }` from `belongs_to_collection`); `readCollection(id)` → `{ id, name, posterPath, parts: [{ tmdbId, name, releaseDate }] }` in release order (undated last, then TMDB's order); `toCollection` parses it. Unit tests in `test/tmdb.test.ts`.
2. Schema: the three indexes in `src/db/schema.ts`; `npm run db:generate` → `drizzle/0054_*.sql` (adds only, no down file needed); `npm run test:db:reset` on this worktree's test DB.
3. `src/db/watch-writes.ts`: factor `addTitle`'s transaction body into `writeAdd(tx, …)` and `undoAddTitle`'s into `undoAddIn(tx, …)` so the accept reuses both in its own transaction. `Added` carries `collection`. Behaviour unchanged (watch-add tests stay green).
4. `src/db/franchise-writes.ts` (new): `franchiseOffer(titleId, collection)` → `{ kind: 'create', collectionId, name } | { kind: 'join', franchiseId, name } | null` (null when the film has no collection or is already a member); `acceptOffer(userId, titleId)`; `createFranchise(name, parentId?)`; `renameFranchise`; `nestFranchise(id, parentId | null)`; `addToFranchise` / `removeFromFranchise`; `setReleaseOrdinal`; `setChronologyOrdinal`; `undoFranchise(change)`. Each answers a change that the undo puts back while nothing has moved since (otherwise false → 409). One transaction each, a `FOR UPDATE` lock on the franchise row, and an advisory lock per collection for the create.
5. `src/app/api/watch/titles/route.ts`: the add's answer carries `offer`.
6. `src/app/api/watch/franchises/route.ts` (new): POST `{ name, parentId? }` (create by hand), `{ fromTitle }` (accept the offer; TMDB's failures as the add answers them), `{ undo: change }`. `src/app/api/watch/franchises/[id]/route.ts` (new): PATCH `{ name }`, `{ parentId }`, `{ titleId, add|remove: true }`, `{ titleId, release: n }`, `{ titleId, chronology: n | null }`. A malformed body is 400, as is a forged undo (never a 500).
7. `test/franchises.test.ts` (new) and `test/fixtures/tmdb-collection-illustrative.json` (new; collection 999001, which `tmdb-movie.json` belongs to; three parts, one of them that film).

**Files**: `src/db/watch-catalog.ts` (*plan revision after schema review R1*: `upsertPeople` split out of `writeTitle` so a *Create* locks every film's people in one order), `src/lib/tmdb.ts`, `src/db/schema.ts`, `drizzle/0054_*.sql` + `drizzle/meta/*` (generated), `src/db/watch-writes.ts`, `src/db/franchise-writes.ts` (new, *not in Files likely touched*: replaces `src/db/writes.ts`), the three routes, `test/franchises.test.ts`, `test/tmdb.test.ts`, the fixture.

**Test strategy** (`test/franchises.test.ts` unless named)
- AC-1: "adding a film in a TMDB collection answers a Create offer, then Join once its franchise exists"; "a hand-made franchise holds a film and a show"; "franchise_progress counts a show with every season watched as watched (and caught_up too)".
- AC-2: "nesting under a franchise that has a parent is a 400 and writes nothing" (plus own-children and self).
- AC-3: "joining with a film already in the franchise records no second row"; "accepting a Create offer makes the franchise with the collection's films in release order".
- AC-4: "two films and a show, one film watched and every season watched: franchise_progress reads 2 of 3".
- Undo for each write, and a 409 when something changed since. `test/tmdb.test.ts`: `toCollection`'s order and `toTitle`'s `collection`.

**Risks**: a Create on a large collection makes one TMDB read per missing film (capped at 50 parts, read 10 at a time); any failure writes nothing. The refactor of `addTitle` is covered by `watch-add.test.ts`.

**Size**: 8 source files plus generated migration and fixtures, schema indexes and API, no UI. Kept whole: the indexes are this task's own open question.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (every area, 10/10 shards) | Spec R1 APPROVE | Schema R1 CHANGES (MAJOR people-row deadlock in a multi-film Create; MINOR id race, NUL bytes) → fixed in 225cfc3b
- Verify R2 PASS | CI R2 PASS | Spec R2 APPROVE | Schema R2 APPROVE (two cosmetic nits → fixed at close-out) | Audit R1 PASS (franchises.test.ts fails to load at base; 3 tmdb tests DISCRIMINATING)
- Close-out check APPROVE | Verify R3 1 failure: `test/eslint-ignores.test.ts` timed out at 5 s while the machine was loaded (a 963 s run); passes alone, and the diff touches no lint config
- Drift R1 update first (behind 2: 8.6's title-shelf writes changed `src/db/`, and `package.json` gained a script) → rebased, no conflict | Verify R4 PASS (188 files, 3881 tests)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`src/db/watch-catalog.ts`: `upsertPeople`, from schema review R1)
