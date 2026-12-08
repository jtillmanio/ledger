---
id: TASK-184
title: 8.2 Search and add (1 of 2) — the search and add routes, Watched through, and the inbox note
status: Done
depends_on: [TASK-183]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: c1aa80e1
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: adding a show with 2 seasons creates 1 `titles` row and 2 `seasons` rows from a single TMDB call, and re-adding updates rather than duplicating. TASK-185 proves *Save to inbox* in the browser, and its merge ticks 8.2):
test that adding a show with 2 seasons creates 1 `titles` row and 2
`seasons` rows from a single TMDB call, and that re-adding updates rather than
duplicating. With TMDB mocked to fail, *Save to inbox* writes one inbox row of
kind Watch whose text is the query, and no `titles` row.
- [x] AC-2: Given a three-season show added with *Watched through S2*, `season_status = watched` is written for seasons 1 and 2 only, and its `show_progress` reads `watching` with `next_season = 3`; given a film added as `to_watch`, one `title_status` row says `to_watch`.
- [x] AC-3: Given an open Watch note, an add sent with its id stamps `resolved_at` and links the title in the same transaction; the add's Undo removes the title's status rows and reopens the note; a note already resolved is left alone.
- [x] AC-4: Searching a title already tracked answers it with its status and id; TMDB failing answers an error status with no row written; TMDB rate-limited answers 429 with the retry seconds (route tests with the client stubbed).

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

- Data model § 2.15's inbox paragraph ("A Watch note … links nothing yet") gains `title_id` (approved at plan) → docs/03-data-model.md § 2.15 Adding starts from a search or a line of text
- The comments saying a Watch note links nothing are corrected (approved at plan): `src/db/schema.ts` inbox in the main commit, `src/lib/inbox.ts` `resolveHref` at close-out → not tracked: done in this PR
- A decision recording plan decisions 1–4 (approved at plan); D-216 was taken by 8.7's open PR #426, so it is D-217 → docs/review/decisions.md § D-217
- The search and add routes' shapes (poster as a TMDB path plus `imageBase`; TASK-185 picks the size) (approved at plan) → docs/tasks/TASK-185-watch-add-screen.md § Context
- A write that removes a title (none planned yet) must take the add's per-title lock, or an add could read it live and restore nothing (schema-reviewer R1, MINOR) → not tracked: no task removes a title; the rule is on `lockAdd` in `src/db/watch-writes.ts`
- The undo trusts its token's shape, not that the add happened (schema-reviewer R1, MINOR) → not tracked: accepted as is, single user behind the passcode, the books undos' pattern

## Plan

Approved 2026-12-07 ("approve"): kept whole (about 12 files with tests and the generated meta; the task is already 1 of 2, no UI), all four recommendations taken.

**Decisions**
1. `inbox.title_id text` FK `titles(id)` ON DELETE SET NULL; `inbox_one_link_check` becomes `num_nonnulls(book_id, run_id, title_id) <= 1` and `inbox_linked_resolved_check` covers `title_id`. A column added, nothing dropped or retyped: no down file.
2. A season (or a film) marked watched at the add gets a `watch_events` row, `watched_on` NULL, as 8.3's watched mark with `watchedOn: null` does, so a later rewatch chains to it.
3. A re-add fills only what is empty: it writes a status row only where the film or season has none, never overwriting (status changes are 8.3's).
4. A watched mark at the add has an unknown day (NULL); re-dating is 8.4's sheet.

**Steps**
1. Migration 0044 (`npm run db:generate`): `inbox.title_id` and the two CHECKs. `NoteLink` gains `{ titleId }`; `resolveNote` and `reopenNote` set and match it (`src/db/writes.ts`).
2. `src/db/watch-catalog.ts`: `writeTitle(tx, t)` runs inside a caller's transaction; `saveTitle` wraps it.
3. `src/db/watch-writes.ts`: `addTitle` makes one `readTitle` call, then one transaction: `writeTitle`, restore a soft-deleted title (clear `deleted_at`), the status (film `to_watch | watching | watched`, default `to_watch`; a show's `watchedThrough` n writes `season_status = watched` and an event for each season 1…n that has no row; n past the last numbered season is a 400, nothing written), and `resolveNote(..., { titleId })`. `undoAddTitle` deletes the events and rows the add wrote, soft-deletes the title when the add created or restored it, and reopens the note; it refuses (409), changing nothing, when a row is no longer as the add left it, another event has been logged on an item since, or a created title has gained a status row or event the add didn't write.
4. `POST/DELETE /api/watch/titles`: `{ kind, tmdbId, status?, watchedThrough?, note? }`. 400 malformed, 404 `not_found`, 429 `{ status: "rate_limited", retryIn }` with `Retry-After`, 502 `failed`, 503 `unconfigured`.
5. `src/lib/tmdb.ts`: `/genre/movie/list` and `/genre/tv/list` read once per server instance and kept in memory (as `imageBase`, D-215 (2)); search rows carry genre names, `[]` while the lists can't be read (a failure isn't kept). *Revision 1 (during Phase 2, said in the session):* `searchTmdb` stays one call (TASK-183's test pins it); its rows carry `genreIds`, and the search route names them through a separate `genreNames()`. Same behaviour.
6. `POST /api/watch/search`: `{ q }` → `{ query, status: "ok", imageBase, results: [{ id, tmdbId, kind, name, year, posterPath, genres, tracked: { titleId, status } | null }] }`. Tracked = a live `titles` row: a film's `title_status.status`, a show's `show_progress.state` (`trackedTitles` in `src/db/queries.ts`). Same error statuses as the add; the answer never carries the key.

**Files**
- `drizzle/0044_*.sql`, `drizzle/meta/*` (generated) and `src/db/schema.ts`: the inbox's title link
- `src/db/writes.ts`: `NoteLink`, `resolveNote`, `reopenNote`
- `src/db/watch-catalog.ts`: `writeTitle(tx, …)`
- `src/db/watch-writes.ts`: `addTitle`, `undoAddTitle` (the task file named `writes.ts`; 8.3 put the watch writes here)
- `src/db/queries.ts`: `trackedTitles` (not in Files likely touched)
- `src/lib/tmdb.ts`: genre names for search rows (not in Files likely touched)
- `src/app/api/watch/titles/route.ts`, `src/app/api/watch/search/route.ts` (new)
- `test/watch-add.test.ts` (new), `test/inbox.test.ts`, `test/tmdb.test.ts`

**Test strategy** (TMDB's `fetch` stubbed and counted)
- AC-1: `test/watch-add.test.ts` — a 2-season show makes 1 `titles` and 2 `seasons` rows from one call; a re-add updates, not duplicates. The *Save to inbox* half is TASK-185's browser test.
- AC-2: the same file — *Watched through S2* on a 3-season show; a film added `to_watch`.
- AC-3: the same file — the note resolved and linked in the add, reopened by the undo; a resolved note left alone. `test/inbox.test.ts`: the CHECKs with `title_id`.
- AC-4: the same file — a tracked result's status and id; TMDB failing → error status, no row; 429 with `retryIn`; the key's name and value in no answer body or header.
- Also: the restore of a soft-deleted title, the undo's refusals; `test/tmdb.test.ts`: the genre lists read once, a failure not kept.

**Risks**: production lags main until Release; no view reads `inbox`, so adding the column is safe there.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (tsc, lint, `test:no-e2e`: 164 vitest files, 3296 tests; Python 429) | PR #427 opened ready for review
- Schema R1 APPROVE (2 MINOR: a future title remove takes `lockAdd` → comment on it; the undo token's shape-only check → accepted as is) | Spec R1 APPROVE
- Audit R1 PASS (every AC proven; 28 of 30 mutations killed) → the two survivors given tests (Specials never marked; a re-add's undo refuses after a rewatch), each confirmed to fail under its mutation; not re-audited (the audit had passed, and only tests were added)
- Close-out: D-216 taken by PR #426 → D-217 | Follow-ups check APPROVE | Verify R2 PASS
- CI R1 (e8e3298a): queued behind GitHub's Actions outage (2026-12-07, from 19:13 UTC), never ran | CI R2 PASS on the close-out head 0b314480 (run 47904431694: `tests`, all ten `e2e full` shards, every area) | Vercel preview PASS | Drift merge as-is (0 behind) | Accepted by the owner 2026-12-07

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1 (spec, schema), plus the close-out follow-ups check
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (step 5: genre names through `genreNames()`, `searchTmdb` left at one call)
