---
id: TASK-182
title: 8.1 Schema and TMDB client (1 of 2) — the watch tables, the progress views and the export
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the schema and view clauses: a show with a `dropped` row reports `dropped` even with seasons watched, a `watching` `title_status` row for a show is rejected, `show_progress` counts the show's seasons and sums their episodes, a returning show with every season watched is `caught_up` and an ended one `watched`, and a show's row with a rating and a NULL status is accepted. TASK-183 proves the TMDB clauses and ticks 8.1):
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
- [ ] AC-2: Given a film's `title_status` row with a NULL `status`, the insert is refused by a CHECK; with `to_watch`, `watching`, `watched` or `dropped` it is accepted; a show's row with any status but NULL or `dropped` is refused (`npm test`).
- [ ] AC-3: No new table or column carries a `user_id`, and every new table except a cache is listed in `src/db/export-tables.ts` (`test/export-tables.test.ts` passes).
- [ ] AC-4: Given a franchise with a NULL `hue`, its colour resolves to the same one of `--t1`…`--t8` on every call for the same id; a set `hue` wins (a unit test on the helper).
- [ ] AC-5: `npm run test:db:reset` applies the migration and `etl/views.sql` to an empty test database, `test/migrations-check.test.ts` passes, and `docs/DIAGRAMS.md` § 8b draws `people`, `title_credits`, `networks`, `studios` and `tmdb_status`, and no `season_count` or credit arrays.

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

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
