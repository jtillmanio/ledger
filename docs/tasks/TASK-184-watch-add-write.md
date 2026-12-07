---
id: TASK-184
title: 8.2 Search and add (1 of 2) — the search and add routes, Watched through, and the inbox note
status: Ready
depends_on: [TASK-183]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-184 — 8.2 Search and add (1 of 2) — the search and add routes, Watched through, and the inbox note

## Goal

Adding a film or a show from a TMDB result saves it with its seasons and the status you chose, in one write you can undo, and a Watch note in the inbox is resolved by the add that came from it.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.2 Search and add (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (a search route, an add route, a likely inbox column, and an add screen with five states are API, schema and UI). This part is the routes and the write; TASK-185 draws `/watch/add` and the first run, and its merge ticks 8.2.
- **Search**, `POST /api/watch/search`, calls TASK-183's client on submit and answers each result with its kind, year, poster and genres, and, when it is already tracked, its status and title id (so the screen shows *Open*, not *Add*).
- **The add**, `POST /api/watch/titles`: one `/movie/{id}` or `/tv/{id}` call through TASK-183's catalog write, then the status chosen at the add: a film's `title_status`; for a show, *Watched through* `S{n}` writes `season_status = watched` for seasons 1…n. Whether a season marked at the add also gets a `watch_events` row (8.3's log) is the plan's question. Undo removes what the add wrote, as books' adds undo (`src/db/writes.ts`).
- **The inbox note** (D-64, 1.4b): `?note=` resolves the note in the add's own transaction and the add's undo reopens it (`resolveNote`, `reopenNote` in `src/db/writes.ts`). `inbox` has no title column (`src/db/schema.ts`: `inbox_one_link_check`, `inbox_linked_resolved_check`), so linking the note to the `titles` row needs one: **stop and ask at plan time** (a column and two CHECKs; the entry names it a schema question for this task, from TASK-009, 1.4b, PR #80).
- *Save to inbox* already exists as `POST /api/inbox` with kind `watch` (`src/app/api/inbox/route.ts`, `src/lib/inbox.ts`); TASK-185 calls it.
- Decisions: D-28 (no freeform add), D-64. Data model 2.15, 2.20. Rules: `.claude/rules/schema.md`.
- *From TASK-183 (8.1, PR #425):* the client is `src/lib/tmdb.ts` (`searchTmdb`, `readTitle`; answers `ok | rate_limited(retryIn) | error(unconfigured | failed | not_found)`, D-215) and the write is `saveTitle` in `src/db/watch-catalog.ts`. (1) The search route's test asserts the key's name and value never appear in its JSON or headers: the route half of 8.1's key guard (`test/tmdb.test.ts` holds the client half). (2) `saveTitle` leaves `deleted_at` as it is, so re-adding a soft-deleted title must clear it in the add (soft delete; 0.4's restore, never a second row), with a test. (3) `/search/multi` gives `genre_ids`, not names: answering each result's genres needs TMDB's `/genre/movie/list` and `/genre/tv/list`, or the genres from the full read.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: adding a show with 2 seasons creates 1 `titles` row and 2 `seasons` rows from a single TMDB call, and re-adding updates rather than duplicating. TASK-185 proves *Save to inbox* in the browser, and its merge ticks 8.2):
test that adding a show with 2 seasons creates 1 `titles` row and 2
`seasons` rows from a single TMDB call, and that re-adding updates rather than
duplicating. With TMDB mocked to fail, *Save to inbox* writes one inbox row of
kind Watch whose text is the query, and no `titles` row.
- [ ] AC-2: Given a three-season show added with *Watched through S2*, `season_status = watched` is written for seasons 1 and 2 only, and its `show_progress` reads `watching` with `next_season = 3`; given a film added as `to_watch`, one `title_status` row says `to_watch`.
- [ ] AC-3: Given an open Watch note, an add sent with its id stamps `resolved_at` and links the title in the same transaction; the add's Undo removes the title's status rows and reopens the note; a note already resolved is left alone.
- [ ] AC-4: Searching a title already tracked answers it with its status and id; TMDB failing answers an error status with no row written; TMDB rate-limited answers 429 with the retry seconds (route tests with the client stubbed).

## Out of scope

- The add screen, its states and the first-run search (TASK-185).
- A franchise offer for a film in a TMDB collection (8.5, TASK-193).
- Changing a status after the add (8.3, TASK-186).

## Files likely touched

- `src/app/api/watch/search/route.ts` (new), `src/app/api/watch/titles/route.ts` (new) — the routes
- `src/db/writes.ts` — the add, its undo, a note resolved by a title
- `src/db/schema.ts`, `drizzle/0041_*` — the inbox's title link, if approved
- `src/lib/inbox.ts` — a Watch note's resolve
- `test/watch-add.test.ts` (new) — the Check and the ACs

## Verification

- Automated: `test/watch-add.test.ts` (one TMDB call per add, the re-add, Watched through, the note and its undo, the error answers); `test/inbox.test.ts` still green.
- Manual: With a real key and `npm run dev`, add *Andor* through the route with the passcode cookie → expected: one title, its seasons, and an undo payload.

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
