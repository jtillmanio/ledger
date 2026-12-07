---
id: TASK-183
title: 8.1 Schema and TMDB client (2 of 2) — the TMDB client, the catalog rows from its answers, and the attribution
status: Ready
depends_on: [TASK-182]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the TMDB clauses: a `/search/multi` response parses into `titles` rows for a film and a show, `/tv/{id}` populates the full `seasons` array in one call, no code path returns the API key to a client component, and a `/tv/{id}` fixture fills `networks`, `studios` and `tmdb_status` plus `title_credits` rows for its creator and cast. TASK-182 proves the rest; this part's merge ticks 8.1):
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
- [ ] AC-2: Given the recorded `/tv/{id}` fixture for a show with two seasons, the catalog write produces one `titles` row with its `runtime`, `genres`, `networks`, `studios` and `tmdb_status`, two `seasons` rows with `episode_count`, and `title_credits` rows for the creator (`creator`) and at most ten cast in billing order; writing the same fixture again leaves the same row counts.
- [ ] AC-3: With `TMDB_API_KEY` unset, the client answers `error` with reason `unconfigured` and makes no request; a 429 answers `rate_limited` with the retry seconds; a timeout answers `error` (unit tests with `fetch` stubbed).
- [ ] AC-4: `/watch` at 360px and 1280px shows the TMDB attribution line at its foot.
- [ ] AC-5: `/watch` meets the UX floor (`docs/04-design.md` § 10. The UX floor): the attribution is real text, grey with contrast in light and dark; screenshots at each `ui.viewports` width.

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
