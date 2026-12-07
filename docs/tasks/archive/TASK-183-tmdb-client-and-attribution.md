---
id: TASK-183
title: 8.1 Schema and TMDB client (2 of 2) — the TMDB client, the catalog rows from its answers, and the attribution
status: Done
depends_on: [TASK-182]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 5650fe85
---

# TASK-183 — 8.1 Schema and TMDB client (2 of 2) — the TMDB client, the catalog rows from its answers, and the attribution

## Goal

The server can search TMDB and read a film or a show in full, turning each answer into titles, seasons and credits, without the key ever reaching the browser; every watch screen credits TMDB.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.1 Schema and TMDB client (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2.** TASK-182 built the tables and views. This part is the client and the catalog writes it feeds, and its merge ticks 8.1.
- **The client** is server-only (`import "server-only"`), modelled on `src/lib/metron.ts` and `src/lib/hardcover.ts`: a timeout, a typed answer (`ok | rate_limited | error`), and, if TASK-182 added one, a cache table read before any call. `TMDB_API_KEY` from the environment; `/configuration` fetched once and cached for the image base URLs. Routes call it on a user's submit (8.2, 8.5, 8.9, 8.10), never a page render (`.claude/rules/ui.md`; data model 2.15).
- **What it reads:** `/search/multi` (films and shows; people results dropped), and `/movie/{id}` and `/tv/{id}` with credits appended (`append_to_response`), so a show's seasons, `networks`, `production_companies`, `status`, `episode_run_time` and credits come from one call. Cast capped at the top ten billed; a show's creators from `created_by`, a film's directors from its crew (data model 2.20). `titles.runtime` is a film's length, or a show's `episode_run_time`, else its last episode's runtime.
- **The catalog write** upserts `titles`, `seasons`, `people` and `title_credits` from one answer, keyed on `(tmdb_id, kind)`, so re-reading a title updates it rather than duplicating it (8.2's Check relies on this), and it never resets a season's status rows (8.9's refresh relies on that). It writes no status row: that is the add's (TASK-184).
- **The key never reaches the browser:** a test fails if any `"use client"` module imports the client, or if the key's name or value appears in a client chunk or a route's JSON.
- **Attribution** (a condition of TMDB's free tier): *This product uses the TMDB API but is not endorsed or certified by TMDB.*, as frames B20 and B25–B27 draw it (`design/MR-B2-Watch-screens-1.dc.html`, `design/MR-B2-Watch-screens-2.dc.html`), at the foot of every `/watch` page. 8.9 adds JustWatch's beside it (TASK-205).
- **The new key:** `TMDB_API_KEY` goes in `.env.example`, and its rows in `docs/SERVICES.md` move from *Later* to in use (CLAUDE.md: a change that adds a key updates it in the same PR; names only, never values). Vercel and CI need it set before 8.2's search works; that is the owner's, as an Owner checklist item the plan proposes.
- Fixtures are recorded TMDB answers in `test/fixtures/` (a film, a show with two seasons and a creator, a `/search/multi` mixing both), as `test/fixtures/metron-thor-337-340.json` is.
- New browser specs carry the `watch` area (TASK-134; `test/e2e-guard.test.ts` fails a spec with none).
- Decisions: D-28, D-74; data model 2.12, 2.15, 2.20. Design: B20, B25–B27.
- *From TASK-182 (8.1, PR #421):* 8.1 added no `tmdb_cache` (D-213 (4)): add one in this task's migration if the plan wants one, in `metron_cache`'s shape, in `NOT_EXPORTED`. Image columns are TMDB paths, `titles.poster_path`, `titles.backdrop_path`, `seasons.poster_path`, `franchises.poster_path`, the base URL from `/configuration`. Season 0 (Specials) may be stored; `show_progress` counts seasons 1 and up. A cast credit needs `ordinal` 1–10 (`title_credits_ordinal_check`).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the TMDB clauses: a `/search/multi` response parses into `titles` rows for a film and a show, `/tv/{id}` populates the full `seasons` array in one call, no code path returns the API key to a client component, and a `/tv/{id}` fixture fills `networks`, `studios` and `tmdb_status` plus `title_credits` rows for its creator and cast. TASK-182 proves the rest; this part's merge ticks 8.1):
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
- [x] AC-2: Given the recorded `/tv/{id}` fixture for a show with two seasons, the catalog write produces one `titles` row with its `runtime`, `genres`, `networks`, `studios` and `tmdb_status`, two `seasons` rows with `episode_count`, and `title_credits` rows for the creator (`creator`) and at most ten cast in billing order; writing the same fixture again leaves the same row counts.
- [x] AC-3: With `TMDB_API_KEY` unset, the client answers `error` with reason `unconfigured` and makes no request; a 429 answers `rate_limited` with the retry seconds; a timeout answers `error` (unit tests with `fetch` stubbed).
- [x] AC-4: `/watch` at 360px and 1280px shows the TMDB attribution line at its foot.
- [x] AC-5: `/watch` meets the UX floor (`docs/04-design.md` § 10. The UX floor): the attribution is real text, grey with contrast in light and dark; screenshots at each `ui.viewports` width.

## Out of scope

- Search, add and the add screen (8.2, TASK-184 and TASK-185).
- `/collection/{id}` (8.5, TASK-193), `/watch/providers` (8.9, TASK-204) and `/person/{id}/combined_credits` (8.10, TASK-206): each adds its own call.
- Setting the key in Vercel or CI (the owner's).

## Files likely touched

- `src/lib/tmdb.ts` (new) — the client, `/configuration`, the parse
- `src/db/watch-catalog.ts` (new; or `src/db/writes.ts`, the plan says) — the catalog upsert
- `src/components/TmdbCredit.tsx` (new), `src/app/watch/page.tsx` — the attribution
- `test/tmdb.test.ts` (new), `test/fixtures/tmdb-*.json` (new) — parse, write, errors, the key guard
- `.env.example`, `docs/SERVICES.md` — the key

## Verification

- Automated: `test/tmdb.test.ts` (each fixture's parse, the upsert twice, the error answers, no client module imports the client, no client chunk names the key); a browser spec in the `watch` area for the attribution.
- Manual: With a real key in `.env`, `npm run dev` and a search through a route for *Dune* → expected: films and shows, and nothing about the key in the browser's network panel.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Owner: create the TMDB account and set `TMDB_API_KEY` in `.env` and in Vercel (Production and Preview) before 8.2's search can answer (approved at plan) → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- TASK-184's search route test asserts the key's name and value never appear in its JSON, the route half of this task's key guard (approved at plan) → docs/tasks/TASK-184-watch-add-write.md § Context
- Candidate decision: the TMDB client's shape: no `tmdb_cache` table (D-213 (4)), `/configuration` kept in memory per server instance with TMDB's documented base as the fallback, `TMDB_API_KEY` taken as a v3 key or a v4 read token, and Next's built-in `server-only` with no new dependency (approved at plan) → docs/review/decisions.md § D-215
- `saveTitle` leaves `deleted_at` as it is, so re-adding a soft-deleted title must clear it in the add, with a test (schema-reviewer R1) → docs/tasks/TASK-184-watch-add-write.md § Context
- `/search/multi` gives `genre_ids`, not names, and 8.2's search answers each result's genres: TMDB's genre lists or the full read → docs/tasks/TASK-184-watch-add-write.md § Context

## Plan

*Approved 2026-12-07 ("approve plan with recommendations").*

1. **Fixtures.** `test/fixtures/tmdb-search-dune.json` (`/search/multi`: a film, a show, a person), `test/fixtures/tmdb-tv-two-seasons.json` (`/tv/{id}?append_to_response=credits`: two seasons and Specials, a creator, twelve cast, networks, production companies, status, `episode_run_time`), `test/fixtures/tmdb-movie.json` (`/movie/{id}?append_to_response=credits`: crew with two directors, a collection). Written in TMDB's documented shape and trimmed (no key in `.env` to record with); the manual check with a real key covers the live shape.
2. **`src/lib/tmdb.ts`** (new): `import "server-only"` (Next's built-in; vitest aliases it to an empty stub, no new dependency). `TmdbAnswer<T>` = `ok | rate_limited(retryIn) | error(reason: unconfigured | failed | not_found)`; 10 s timeout; the key sent as a Bearer header when it is a v4 read token, else as `api_key`. `searchTmdb(q)` (`/search/multi`, people dropped), `readTitle(kind, tmdbId)` (`/movie|tv/{id}?append_to_response=credits`), pure parsers `toSearchRows(body)` and `toTitle(kind, body)` → `{ title, seasons, credits }` (cast top ten by `order`; a film's directors from crew `job = 'Director'`; a show's creators from `created_by`; `runtime` = film runtime, else `episode_run_time[0]`, else `last_episode_to_air.runtime`). `imageBase()` reads `/configuration` once per server instance, in memory, falling back to `https://image.tmdb.org/t/p/`. No `tmdb_cache` table (D-213 (4)): no schema change.
3. **`src/db/watch-catalog.ts`** (new): `saveTitle(parsed)` in one transaction: upsert `titles` on `(tmdb_id, kind)`, `seasons` on `(title_id, season_number)`, `people` on `tmdb_id`, and replace the title's `title_credits`. Never deletes a season, never writes or resets a status row; returns the title id.
4. **Attribution.** `src/components/TmdbCredit.tsx` (new): the sentence as a `<p className="tmdb-credit">`; `.tmdb-credit` in `src/app/globals.css` (caption 12/16, `--muted`, a `--line` rule above, as MR-B1/B2 draw it); rendered at the foot of `src/app/watch/page.tsx`. `design/mockups.html` `watchempty` already draws the line: no redraw.
5. **The key's docs.** `.env.example` comment (the client, 8.1) and `docs/SERVICES.md`'s TMDB rows from *Later* to in use.
6. `vitest.config.ts`: alias `server-only` to `test/stubs/server-only.ts` (new, empty). *(Files not in "Files likely touched": this, the stub, `globals.css`, the e2e spec.)*

**Test strategy.**

- AC-1, AC-2 → `test/tmdb.test.ts` (TEST database): the search parse gives a `movie` and a `tv` row and drops the person; `/tv` with one stubbed call gives both seasons; `saveTitle` fills `networks`, `studios`, `tmdb_status`, `runtime`, `genres`, two numbered seasons with `episode_count`, the creator and ten cast in billing order; a second write keeps the counts and a `season_status` row; the key guard (no `"use client"` module value-imports `@/lib/tmdb`, no `NEXT_PUBLIC_*TMDB`, no answer, ok, error or 429, contains the key). The views' clauses of AC-1 are TASK-182's `test/watch-schema.test.ts`.
- AC-3 → `test/tmdb.test.ts`: key unset → `error`/`unconfigured`, zero fetches; 429 with `Retry-After: 7` → `rate_limited`, 7; an aborted fetch → `error`.
- AC-4, AC-5 → `test/e2e/watch-credit.spec.ts` (`watch` area): the credit is the last text in `main` at 360 and 1280px, real text, axe contrast in light and dark; no JS chunk the page loads contains `TMDB_API_KEY` or `api.themoviedb.org`. ui-verifier screenshots at each `ui.viewports` width.

**Size.** About seven code and test files, three fixtures, three docs; no schema. Already the second half of a split: kept whole.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (every area, 10 shards) | Spec R1 APPROVE | Schema R1 APPROVE (3 minor: people upserted in credit order → tmdb_id order; recast re-read untested → test added; a soft-deleted re-add → TASK-184) | Claude PR review: no issues
- Verify R2 PASS | CI R2 PASS | Audit R1 PASS | UI R1 PASS, one deviation (the credit's rule capped at p's 66ch on desktop → `max-width:none`, spec asserts the column width) | Verify R3 PASS (and watch-credit.spec.ts at w360, w390, w1280) | Spec and Schema not re-run: the R3 fix touched only the credit's CSS and its spec
- Close-out check (follow-ups, roadmap tick, task list cell) APPROVE
- CI R3 PASS (every area) | Accepted | Drift R1 update first (1 behind: #424, TASK-186; conflict in decisions.md, both took D-214) → rebased, this task's decision renumbered D-215 | Verify R4 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (spec, schema, audit, UI), plus the close-out check
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
