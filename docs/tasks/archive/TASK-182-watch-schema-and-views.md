---
id: TASK-182
title: 8.1 Schema and TMDB client (1 of 2) — the watch tables, the progress views and the export
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 8180759f
---

# TASK-182 — 8.1 Schema and TMDB client (1 of 2) — the watch tables, the progress views and the export

## Goal

The database can hold films, shows, seasons, franchises, credits and what you've watched, and a show's progress and state are worked out from its seasons, never stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.1 Schema and TMDB client (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: ten tables, two views, a server client with fixtures, and the attribution on screen are schema, a client and UI). This part is the schema, the views and the export. TASK-183 builds the TMDB client, writes the catalog rows from its answers and puts the attribution on screen, and its merge ticks 8.1.
- **The draft:** `docs/03-data-model.md` § 4.2 The watch schema draft, amended by § 2. Decisions 2.20 (D-74) and 2.5b–2.5e. Tables: `titles` (with `networks`, `studios`, `tmdb_status`, `runtime`; no `season_count`), `seasons` (`episode_count`), `franchises` (with `hue`, nullable, else a deterministic hash to `--t1..t8`, so a franchise keeps one colour on the dashboard, its page and the sheet), `franchise_titles`, `title_status`, `season_status`, `watch_events`, `people`, `title_credits` (role `director | creator | cast`, cast capped at ten), and `shelf_titles` (the entry lists it; `shelves.kind` already allows `titles`: `src/db/schema.ts`, `shelves_kind_check`). Views in `etl/views.sql`: `show_progress` (`unknown | to_watch | watching | caught_up | watched | dropped`, reading a `dropped` `title_status` row first, with season and episode totals and `next_season`) and `franchise_progress`.
- **A show's own row** (2.20): `title_status.status` is NULL or `dropped` for a show, which may carry `rating` and `notes`; a film's status is required. This replaces *accepts `kind = 'tv'` only with `status = 'dropped'`*.
- **No `user_id`** (D-91, hard rule 3): the draft's `title_status`, `season_status` and `watch_events` carry one and its views `CROSS JOIN users`; neither survives. Each key becomes its entity id.
- **Stop and ask at plan time** for every table and column (the entry; CLAUDE.md *Stop and ask*). Questions later Phase 8 tasks send here, so one migration answers them: (1) **Parked** (8.8, D-105, D-182): a `title_status` value with a `parked_on` date, as books' `book_status.parked_on`, or a row of its own (the entry names this plan gate); a season is never parked. (2) **When a title was added** (8.7 and 8.8 order Up next *oldest added first*, D-179): a `titles.added_at` like 2.10b's `books.added_at`, or a status-row timestamp. (3) **When a show was last touched** (8.7's *Paused*: untouched for more than four weeks): derived from `watch_events` and the status dates, or stored. (4) A `tmdb_cache` table in `metron_cache`'s shape for TASK-183's client, if its plan wants one (not exported: rebuildable). (5) How `watched_on` is written: the Eastern day, as books' dates (`.claude/rules/schema.md`); a date rule, so asked. The inbox's link to a title is 8.2's question (TASK-184), `title_providers` 8.9's (TASK-204), saved views' tables 8.3's (TASK-189).
- Every new table joins `src/db/export-tables.ts` in the same PR (hard rule 7); a cache table does not. Nothing derived is stored (hard rule 2): no season count, episode total or state column. Soft delete: `titles.deleted_at`, and every view filters it (hard rule 4).
- `docs/DIAGRAMS.md` § 8b still draws the arrays and `season_count`: redrawn in the same PR (the entry). `docs/03-data-model.md` § 4.1's 8.1 row says *Built* with the migration number.
- The next migration is `drizzle/0040_*`; it only adds tables, so no down file (`.claude/rules/schema.md`). Production is only as new as the last Release: views that depend on others are dropped by `pg_depend`, and the migration is tested against the oldest live `etl/views.sql`.
- Decisions: D-74, D-91, D-105, D-179, D-182; data model 2.5b, 2.5c, 2.5d, 2.5e, 2.12, 2.20. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 4 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the schema and view clauses: a show with a `dropped` row reports `dropped` even with seasons watched, a `watching` `title_status` row for a show is rejected, `show_progress` counts the show's seasons and sums their episodes, a returning show with every season watched is `caught_up` and an ended one `watched`, and a show's row with a rating and a NULL status is accepted. TASK-183 proves the TMDB clauses and ticks 8.1):
test that a `/search/multi` response parses into `titles` rows for
both a film and a show; that `/tv/{id}` populates the full `seasons` array in
one call; and that no code path returns the API key to a client component. A
show with a `dropped` row reports `dropped` even with seasons watched, and a
`watching` `title_status` row for a show is rejected. A `/tv/{id}` fixture
fills `networks`, `studios` and `tmdb_status`, plus `title_credits` rows for
its creator and cast. `show_progress` counts the show's seasons and sums their
episodes. A returning show with every season watched is `caught_up`, and an
ended one is `watched`. A show's `title_status` row with a rating and a NULL
status is accepted.
- [x] AC-2: Given a film's `title_status` row with a NULL `status`, the insert is refused by a CHECK; with `to_watch`, `watching`, `watched` or `dropped` it is accepted; a show's row with any status but NULL or `dropped` is refused (`npm test`).
- [x] AC-3: No new table or column carries a `user_id`, and every new table except a cache is listed in `src/db/export-tables.ts` (`test/export-tables.test.ts` passes).
- [x] AC-4: Given a franchise with a NULL `hue`, its colour resolves to the same one of `--t1`…`--t8` on every call for the same id; a set `hue` wins (a unit test on the helper).
- [x] AC-5: `npm run test:db:reset` applies the migration and `etl/views.sql` to an empty test database, `test/migrations-check.test.ts` passes, and `docs/DIAGRAMS.md` § 8b draws `people`, `title_credits`, `networks`, `studios` and `tmdb_status`, and no `season_count` or credit arrays.

## Out of scope

- The TMDB client, parsing its answers, and the attribution (TASK-183).
- Any screen, route or write path: status writes are 8.3's (TASK-186), the add 8.2's (TASK-184).
- `title_providers` (8.9, TASK-204), saved views' tables (8.3, TASK-189), and the inbox's title link (8.2, TASK-184).
- Dropping the older tables' `user_id` columns (6.18).

## Files likely touched

- `src/db/schema.ts` — the tables, CHECKs and indexes (a GIN index each on `genres`, `networks`, `studios`)
- `drizzle/0040_*.sql`, `drizzle/meta/*` — the migration (`npm run db:generate`)
- `etl/views.sql` — `show_progress`, `franchise_progress`
- `src/db/export-tables.ts` — the new tables
- `src/lib/franchise-hue.ts` (new) — the hue fallback
- `test/watch-schema.test.ts` (new) — the Check's schema and view clauses, the ACs
- `docs/DIAGRAMS.md` § 8b, `docs/03-data-model.md` § 4.1 and § 4.2 — redrawn and marked built

## Verification

- Automated: `test/watch-schema.test.ts` (the CHECKs, the six `show_progress` states, the counts and sums, the hue), `test/export-tables.test.ts`, `test/migrations-check.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly; `select * from show_progress` over a fixture show returns its season count and episode sum.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The plan-gate answers (parked as a status value, `titles.added_at`, *Paused* derived with `season_status.started_on`, no cache table, Eastern-day `date` columns, the composite foreign key) as a decision (approved at plan) → docs/review/decisions.md § D-213
- TASK-183: no `tmdb_cache` from 8.1; images are `*_path` columns; season 0 is stored but not counted (approved at plan) → docs/tasks/TASK-183-tmdb-client-and-attribution.md § Context
- TASK-186: `season_status.started_on` is written on entering `watching`; `watched_on` and `started_on` are the Eastern day (approved at plan) → docs/tasks/TASK-186-watch-status-writes.md § Context
- TASK-200: parked is `title_status.status = 'parked'` with `parked_on` (approved at plan) → docs/tasks/TASK-200-watch-parked.md § Context
- 8.7's *Paused*: derived from `watch_events.watched_on`, `season_status.watched_on` and `season_status.started_on`; Up next reads `titles.added_at` (approved at plan) → docs/tasks/TASK-195-watch-dashboard-queries.md § Context
- Schema review R1 (MINOR): no index on the reverse foreign keys (`franchise_titles.title_id`, `shelf_titles.title_id`, `watch_events.title_id` / `season_id` / `rewatch_of`, `franchises.parent_id`); small single-user tables, added when a read uses them → docs/tasks/TASK-193-franchise-data.md § Context
- Schema review R1 (MINOR): cast, shelf and franchise ordinals carry no UNIQUE, as `shelf_books`; watch dates have no precision column → not tracked: accepted as planned (D-213 (5)); the write helpers keep the order
- AC-2 predates the plan gate: it names a show's statuses as NULL or `dropped`; the approved answer adds `parked` (D-213 (1)), which the CHECK accepts and `test/watch-schema.test.ts` covers → not tracked: the owner's plan-gate answer, reported in PR #421

## Plan

Approved by the owner 2026-12-07 ("approve plan with recommendations"): the plan-gate questions are answered as recommended below.

**Plan-gate answers (CLAUDE.md *Stop and ask*; the entry's five questions)**

1. **Parked** (8.8, D-105, D-182): a `title_status.status` value `parked` with `title_status.parked_on date` under `CHECK ((parked_on IS NOT NULL) = (status = 'parked'))`, books' shape (`book_status.parked_on`). A show's status is NULL, `dropped` or `parked`; a season is never parked. `show_progress.state` reads `dropped`, then `parked`, before the seasons: a seventh state beside the six.
2. **When a title was added** (8.7, 8.8, D-179): `titles.added_at timestamptz NOT NULL DEFAULT now()`. Unlike `books.added_at` no `\copy` loads titles, so the default is safe; a fact about the title in a single-user Ledger (D-91).
3. **When a show was last touched** (8.7's *Paused*): derived, never stored, from `watch_events.watched_on`, `season_status.watched_on` and `season_status.started_on date` (the Eastern day a season entered `watching`), so a season started yesterday is not *Paused*. 8.7 writes the derivation.
4. **No `tmdb_cache` here**: TASK-183's plan adds one in its own additive migration if it wants it.
5. **`watched_on` and `started_on`** are `date` columns holding the Eastern calendar day (D-67), NULL meaning no known day; no precision column (no year-only path exists; adding one later is additive).

**Other column choices**

- `titles`: `id` (`movie-27205`, `tv-1396`), `tmdb_id`, `kind IN ('movie','tv')`, `name`, `overview`, `release_year`, `runtime`, `tmdb_status` (TMDB's text, no CHECK), `genres`, `networks`, `studios` (`text[]`, a GIN index each), `poster_path`, `backdrop_path` (TMDB image paths; the base URL comes from `/configuration`, the entry), `imdb_id`, `tmdb_collection_id`, `fetched_at`, `added_at`, `deleted_at`; `UNIQUE (tmdb_id, kind)` and `UNIQUE (id, kind)` (the latter for `title_status`'s composite foreign key).
- `title_status`: keyed on `title_id`; carries `kind`, pinned to the title by `FOREIGN KEY (title_id, kind) REFERENCES titles (id, kind)`, so one CHECK enforces a film's `to_watch | watching | watched | dropped | parked` and a show's NULL `| dropped | parked` (a CHECK cannot read another table). `watched_on`, `rating double precision`, `notes`, `parked_on`.
- `season_status`: keyed on `season_id`; `status NOT NULL DEFAULT 'to_watch'` under `CHECK IN ('to_watch','watching','watched')`; `started_on`, `watched_on`, `rating`, `notes`.
- `seasons`: `id` (`tv-1396-s2`), `title_id`, `season_number`, `name`, `episode_count`, `air_year`, `overview`, `poster_path`; `UNIQUE (title_id, season_number)`. Season 0 (TMDB's Specials) may be stored and is not counted by `show_progress`.
- `franchises`: `id`, `name`, `parent_id` (one level, 2.5d; not enforced in SQL), `tmdb_collection_id`, `poster_path`, `note`, `hue smallint` under `CHECK (hue BETWEEN 1 AND 8)`. `franchise_titles(franchise_id, title_id, release_ordinal, chronology_ordinal)`.
- `people(id, tmdb_id UNIQUE, name)`; `title_credits(title_id, person_id, role, ordinal)`, PK `(title_id, person_id, role)`, `role IN ('director','creator','cast')`, a cast credit's `ordinal BETWEEN 1 AND 10`; an index on `person_id` for 8.10's person page.
- `watch_events(id, title_id, season_id, watched_on, rewatch_of, note)`, exactly one of title and season (`num_nonnulls`).
- `shelf_titles(shelf_id, title_id, ordinal NOT NULL, note)`, as `shelf_books`.
- No `user_id` anywhere, and no view `CROSS JOIN users` (D-91).

**Views** (`etl/views.sql`): `show_progress(title_id, total_seasons, total_episodes, watched_seasons, next_season, state)` over live shows, seasons numbered 1 and up: `dropped`, then `parked`, from `title_status`; else `unknown` (no season), `caught_up` (every season watched, `tmdb_status IN ('Returning Series','In Production')`), `watched` (every season watched), `watching` (a season watched or watching), `to_watch`. Counts cast to `int`. `franchise_progress(franchise_id, name, total_titles, watched_titles)` over live titles: a film `watched`, a show `watched` or `caught_up`.

**Steps**

1. `test/watch-schema.test.ts` first (the CHECKs, the seven states, counts and sums, `franchise_progress`, the hue helper); confirm it fails.
2. Ten tables in `src/db/schema.ts`; `npm run db:generate` writes `drizzle/0043_*` (the task said 0040; main has 0040–0042). Additive only: no down file.
3. `show_progress` and `franchise_progress` in `etl/views.sql`.
4. `src/lib/franchise-hue.ts`: a set `hue` wins, else an FNV-1a hash of the id picks one of `--t1`…`--t8`.
5. Register the tables: `src/db/export-tables.ts` (`CATALOG_TABLES`), `test/comics-load.test.ts` (a `WATCH_TABLES` list: its every-table test pins each table), `test/db.ts` (`truncateAll`).
6. Docs: `docs/DIAGRAMS.md` (the watch ERD in § 8, which the task and the entry call § 8b's, and § 8b's flowchart and state machine), `docs/03-data-model.md` § 4.1 row *Built* and § 4.2 amended, `.claude/rules/schema.md` (the watch line names `parked`).
7. `npm run test:db:reset`, then verify.full.

**Files**: `src/db/schema.ts`, `drizzle/0043_*.sql`, `drizzle/meta/*`, `etl/views.sql`, `src/db/export-tables.ts`, `src/lib/franchise-hue.ts` (new), `test/watch-schema.test.ts` (new), `test/comics-load.test.ts`, `test/db.ts` (not in the list: `truncateAll`), `docs/DIAGRAMS.md`, `docs/03-data-model.md`, `.claude/rules/schema.md` (not in the list: the watch rule now names `parked`), and, by revision after Verify R1, `test/schema-additions.test.ts` (R3-04 pinned *no `shelf_titles` until Phase 8*; it now refuses `shelf_items` and requires `shelf_titles`' two foreign keys). Over 8 files, all schema; the task is already the split's first half.

**Test strategy**

- AC-1 (this part's clauses), AC-2: `test/watch-schema.test.ts` › *title_status* and *show_progress* describes.
- AC-3: `test/export-tables.test.ts` (every table listed; `user_id` scoping), plus a no-`user_id` assertion in `test/watch-schema.test.ts`.
- AC-4: `test/watch-schema.test.ts` › *franchiseHue*.
- AC-5: `npm run test:db:reset`, `test/migrations-check.test.ts`; DIAGRAMS checked by spec-reviewer.

**Risks**: the composite foreign key's `kind` copy could read as stored-derived (hard rule 2): it is a constraint device the database keeps equal, recorded in the decision. Season 0 and `In Production` are choices TASK-183 and 8.9 may revisit.

## Review log

Verify R1 FAIL(2: schema-additions R3-04 pin, eslint-ignores timeout under load) → R2 PASS | Spec R1 APPROVE | Schema R1 APPROVE (3 MINOR, follow-ups) | Audit R1 PASS | UI not run (ui: false, no UI files) | Close-out check R1 CHANGES (decisions "next new decision" line; TASK-193 note heading) → fixed, re-checked by grep | CI R1 PASS (b33c2c2) | Drift R1 update first (behind 1; main changed globals.css, src/db/carry.ts) → rebased | Verify R3 PASS | CI R2 PASS (6d28154) | Drift R2 merge as-is | Accepted by the owner (session instruction: accept once the PR is green)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (test/schema-additions.test.ts, after Verify R1)
