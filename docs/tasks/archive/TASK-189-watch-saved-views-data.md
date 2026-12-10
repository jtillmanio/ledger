---
id: TASK-189
title: 8.3 Lists and season progress (4 of 5) — saved views: storage and membership, filter ∪ added − removed
status: Done
depends_on: [TASK-188]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 04c1434d
---

# TASK-189 — 8.3 Lists and season progress (4 of 5) — saved views: storage and membership, filter ∪ added − removed

## Goal

A named view keeps its filters and the titles you added or removed by hand, and its members are always worked out when read, never stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 4 of 5.**
- **Stop and ask at plan time** (the entry): 2.9's views are stored URLs, and a URL is the wrong place for a list of title ids. Proposed: `watch_views(id, name, filters jsonb)` and `watch_view_titles(view_id, title_id, kind IN ('added', 'removed'))`, both exported (hard rule 7). The entry's draft has `user_id`; D-91 drops it (hard rule 3). `filters` is TASK-188's URL shape.
- **Membership is computed in the query** (hard rule 2): *filter ∪ added − removed*. A view with no filters is entirely hand-picked; a title added later that matches joins on its own.
- **2.9 is not built** (`docs/05-roadmap.md` § 2.9 owns saved views for the run list and the master list, *the same component and storage*). This task stores watch's views first; the plan says whether the API and component are shaped for 2.9 to reuse, and that note goes to 2.9 as a follow-up.
- **Writes:** create, rename, delete (deleting a view changes no title), add, remove, put back; each with an Undo payload.
- Decisions: D-91, D-110. Data model § 4.1's 8.3 row. Rules: `.claude/rules/schema.md`.
- *From TASK-188 (8.3, PR #453):* `filters` is `src/lib/watch-filters.ts`'s `WatchFilter`: `{ kind?: "movie" | "tv"; genres?: string[] (every one must match); network?; studio?; person?: people.id; role?: "director" | "creator" | "cast"; length?: band }`, where a band belongs to the kind (films `under-2h | 2-3h | over-3h`, shows `1 | 2-4 | 5-plus`) and a band with no kind is dropped. Read a stored one through `parseWatchFilter(new URLSearchParams(watchFilterHref(filters).split("?")[1]))`, or store the object and run it through `watchList(filter)` (`src/db/watch-queries.ts`), which already takes it; `watchFilterHref(filter)` builds the link that reopens it, and `toggleGenre`, `withKind`, `withValue` and `withPerson` change one key. Validate `filters` on write with the parser's rules: unknown values are dropped, never an error.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a view saved as studio + film reopens with both filters set and includes a matching film added after it was saved; deleting the view changes no title; a film added by hand is a member though no filter matches it; a matching film removed from the view is absent there and still on the unfiltered list, and *Put back* restores it; a view with no filters holds exactly its additions. TASK-190 proves the screen and ticks 8.3):
test that marking every season watched flips the show's derived state
to `watched` with nothing written to `title_status`; that marking one of three
gives `watching` with `next_season = 2`; and that a film with no seasons still
reports correctly from `title_status`. Marking a watched film watched again
appends a second `watch_events` row with `rewatch_of` set to the first and
leaves one `title_status` row. The person filter for a director narrows the
list to titles crediting them as director, and the network filter *HBO* to
titles listing HBO. A show row shows its season and episode totals from
`show_progress`. A view saved as studio + film reopens with both filters set,
survives a reload, and includes a matching film added after it was saved;
deleting the view changes no title. A film added to that view by hand appears
in it with an *added* tag, though no filter matches it. A matching film
removed from the view is absent there, still appears on the unfiltered list,
and *Put back* restores it. A view with no filters shows exactly its
additions.
- [x] AC-2: No new table carries a `user_id`; both are in `src/db/export-tables.ts`; a title soft-deleted after it was added by hand is a member of no view.
- [x] AC-3: Renaming a view to a name already in use among views (case and spacing aside) is refused with 409 and writes nothing, as 5.1 refuses a shelf name.
- [x] AC-4: Adding a title the filter already matches stores no `added` row (or the plan's equivalent), so removing it later hides it.

## Out of scope

- The views' screen (TASK-190).
- Saved views on the run list and the Library (2.9).
- Order or notes on a view (a shelf's, 8.6).

## Files likely touched

- `src/db/schema.ts`, `drizzle/0042_*` — the two tables, if approved
- `src/db/export-tables.ts` — both
- `src/db/queries.ts` — membership
- `src/db/writes.ts`, `src/app/api/watch/views/route.ts` (new), `src/app/api/watch/views/[id]/route.ts` (new) — the writes
- `test/watch-views.test.ts` (new) — the Check's data clauses and the ACs

## Verification

- Automated: `test/watch-views.test.ts`, `test/export-tables.test.ts`.
- Manual: None beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Data model § 4.1's 8.3 row said storage was asked at the plan gate; it now records what was built (approved at plan) → `docs/03-data-model.md` § 4.1 By task (8.3 row)
- The storage decision and AC-4's equivalent (approved at plan) → `docs/review/decisions.md` § D-224
- 2.9 reuse: what it can take from watch's views, and that storage is per list (approved at plan) → `docs/05-roadmap.md` § 2.9 Run list, grouped track → block
- TASK-190: the read and write API it renders, and `watchViewList`'s two sequential reads for `/watch`'s query budget (approved at plan) → `docs/tasks/TASK-190-watch-saved-views-screen.md` § Context
- No index on `watch_view_titles.title_id` (schema-reviewer R1, minor) → not tracked: `shelf_titles` has none either, the table holds a handful of rows, and titles are only soft-deleted, so the cascade's scan never runs; adding one is a schema change for the owner to ask for
- An undo of a delete can recreate a view under any id the payload names (schema-reviewer R1, minor) → not tracked: a renamed view keeps its first slug, so checking the id against the name would refuse a real undo; single user, behind the passcode gate
- `test/eslint-ignores.test.ts` timed out at 5 s under the full local suite's load (Verify R2) and passed alone in 1.6 s → not tracked: the third local-only occurrence (TASK-195, TASK-220), never in CI; a test this task doesn't touch
- CI `e2e-budget`: main's own suite already projects 6.0 min a shard, over the 6.0 min ceiling (main's run 48498199173 warns the same), so every full-scope PR fails the gate; this PR adds no browser test. Main's recorded times (run 48498199173) total 60.28 min, 6.03 min a shard at ten: 1.7 s a shard, 17 s in all, over. Trimming that means editing browser specs, another task's branch → not tracked: the owner asked to lower it if possible, else label it; it can't be lowered in this PR, so PR #456 carries `e2e-growth` (owner, 2026-12-10). A trim like 0.17's (D-208; TASK-181 is Done) is the owner's to schedule

## Plan

Approved by the owner 2026-12-10 ("approve plan with recommendations"), storage included (the entry's stop-and-ask).

**Storage** (migration 0050, generated): `watch_views(id text PK, name text NOT NULL, filters jsonb NOT NULL DEFAULT '{}')` and `watch_view_titles(view_id → watch_views ON DELETE CASCADE, title_id → titles ON DELETE CASCADE, kind text CHECK IN ('added','removed'), PK (view_id, title_id))`, so a title is added or removed, never both. No `user_id` (D-91); both in `CATALOG_TABLES`. `id` is the name's slug, `-2`… while taken, never regenerated (shelves' rule). `filters` is the canonical `WatchFilter`, normalised on write and on read through `parseWatchFilter` (unknown values dropped, never an error). A name in use among views (case and spacing aside, `shelfName`'s normalisation) is refused in the write under a table lock, not by an index (5.1's rule). No down file: only new tables.

**Membership, derived on read** (hard rule 2): member = live title AND NOT removed AND ((filters non-empty AND filters match) OR added). The *added* tag = an `added` row AND the filters don't match it. *Removed* lists live titles with a `removed` row that the filters match.

**AC-4's equivalent** (the AC allows one): *Add* always upserts `added`, *Remove* always upserts `removed` (replacing `added`), *Put back* deletes the `removed` row. So a matching title added by hand carries no tag (derived), and removing it later hides it, with no filter match run inside a write (one copy of the filter SQL, in `watchList`).

1. Schema + `npm run db:generate` → `drizzle/0050_*.sql`; `export-tables.ts`. Verify: `test/export-tables.test.ts`, `test/watch-views.test.ts` AC-2.
2. Reads in `src/db/watch-queries.ts`: `watchList`'s statement gains an optional view (still one statement, no fragment, so `/watch`'s query budget holds); `watchViews()` (id, name, filters, by name); `watchViewList(id)` → `{ view, rows: (ListRow & { added })[], removed: ListRow[] }` or null (two statements: the view, then its list).
3. Writes in `src/db/watch-view-writes.ts` (new): `createWatchView`, `renameWatchView`, `deleteWatchView` (rows go with it; no title, status or event touched), `setWatchViewTitle(add | remove | put_back)`, each returning a change; `undoWatchView(change)` refusing (false) once anything moved since.
4. Routes: `POST /api/watch/views` `{ name, filters? }` (create) or `{ undo: change }` (every undo, a deleted view's included, since its id is gone); `PATCH /api/watch/views/[id]` `{ name }` | `{ titleId, add: true }` | `{ titleId, remove: true }` | `{ titleId, putBack: true }`; `DELETE /api/watch/views/[id]`. 400 malformed, 404 no view or no live title, 409 name taken or undo stale; nothing written on any refusal.

**Files**: `src/db/schema.ts`, `drizzle/0050_*.sql` + `drizzle/meta/*` (generated), `src/db/export-tables.ts`, `src/db/watch-queries.ts`, `src/db/watch-view-writes.ts` (new; not in the list: watch writes live beside `watch-writes.ts`, not in `writes.ts`), `src/app/api/watch/views/route.ts`, `src/app/api/watch/views/[id]/route.ts`, `test/watch-views.test.ts`. `src/db/queries.ts` and `src/db/writes.ts` are not changed (watch reads are `watch-queries.ts`'s).

**Tests** (`test/watch-views.test.ts`, TEST database, routes called with `apiUserId` mocked):

- AC-1: "a view saved as studio + film reopens with both filters set and takes a matching film added later"; "deleting a view changes no title"; "a film added by hand is a member, tagged added, though no filter matches it"; "a removed matching film is absent there, still on the unfiltered list, and Put back restores it"; "a view with no filters holds exactly its additions".
- AC-2: no `user_id` column on either table (information_schema); both in `CATALOG_TABLES` (and `test/export-tables.test.ts`); a hand-added title soft-deleted afterwards is in no view.
- AC-3: renaming (and creating) with a name in use, case and spacing aside, answers 409 and writes nothing.
- AC-4: a matching title added then removed is hidden; while it matches it carries no *added* tag.
- Undo: each write's change undone puts the rows back; a stale undo is 409 and writes nothing.

*Revision 1 (Phase 3):* `test/comics-load.test.ts` pins every table as comics, books, mixed or a cache (task 1.29); the two tables join its watch list, as 8.9's did.

**Risks**: none in data. `watchViewList` is two sequential reads; TASK-190's page budget accounts for it (follow-up below).

**2.9 reuse**: the storage is watch's own (its hand rows are foreign keys to `titles`; a polymorphic member table is what data model 2.5e rules out). What 2.9 can reuse: the name rule, the slug id, the change/undo route shape, and the stored filters as the list's own parsed URL shape. The component is TASK-190's to shape.

## Review log

- Verify R1 FAIL (`test/comics-load.test.ts`: the two tables unclassified → plan revision 1) | Verify R2 PASS (`test/eslint-ignores.test.ts` timed out under load, passed alone) | PR #456 opened ready
- Spec R1 APPROVE | Schema R1 CHANGES (MAJOR: delete and create's undo took the row lock before the table lock, deadlock with a rename → fixed, a test reproduces the 40P01; two MINORs not changed, see Follow-ups) | CI R1: every job green but `e2e-budget` (main's suite is at the 6.0 min/shard ceiling; owner)
- Verify R3 PASS | Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (watch-views fails to load on base; export-tables discriminates; comics-load fails on base)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
