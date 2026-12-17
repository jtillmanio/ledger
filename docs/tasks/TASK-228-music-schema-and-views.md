---
id: TASK-228
title: 9.1 Schema and MusicBrainz client (1 of 2) — the music tables, the progress views and the export
status: Ready
depends_on: [TASK-227]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-228 — 9.1 Schema and MusicBrainz client (1 of 2) — the music tables, the progress views and the export

## Goal

The database can hold artists, their albums and tracks, which artists you follow and what you've listened to, and an artist's and an album's progress are worked out from those rows, never stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.1 Schema and MusicBrainz client (M25). Feature F-55. Depends on 9.0 (TASK-227). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: six tables, two views, and a paced server client with fixtures are schema and a client, as 8.1 split into TASK-182 and TASK-183). This part is the tables, the views and the export. TASK-229 builds the MusicBrainz client and the catalog writes, and its merge ticks 9.1.
- **The draft** is the entry's and data model 2.21 (D-75): catalog `artists(id, mbid UNIQUE, name, sort_name, disambiguation)`, `albums(id, mbid UNIQUE, artist_id, title, primary_type, secondary_types text[], first_release_year, cover_url)`, `tracks(id, recording_mbid, album_id, position, title, length_ms)`; your state `artist_follows` (`want | listening`, D-43's pattern), `album_status` (`to_listen | listened | skipped`, `rating`, `notes`) and `listen_events`, the log, as `read_events` and `watch_events` are. Views in `etl/views.sql`: `artist_progress` and `album_progress`. An album's tracks come from one canonical release of its release group, the earliest official one, chosen at add; a song is a recording, so a recording on several albums is one song for ranking (9.4).
- **No `user_id`** (D-91, hard rule 3): the entry's `artist_follows(user_id, …)` and `album_status(user_id, …)` predate D-91. Each key becomes its entity id, as TASK-182 did for watch (D-213).
- **Stop and ask at plan time** for every table and column (the entry; CLAUDE.md *Stop and ask*). Questions later Phase 9 entries send here, so one migration answers them:
  1. **Track marks** (9.3, MR-Q9, MR-D13, frame C11): marking an album listened marks every unmarked track listened and a skipped track stays skipped, and Now's lens draws one cell per track (listened, next, skipped). That needs a per-track state the draft lacks: a `track_status(track_id, status IN ('listened', 'skipped'))` table, or another shape.
  2. **Parked** (9.3, D-105, D-182): an `album_status.status` value `parked` with a `parked_on` date, as books' and watch's are (D-213 (1)), or a row of its own. 9.3's entry names this plan gate.
  3. **When an album was added** (*New* is released in the last 90 days, MR-Q10): `albums.added_at` as `titles.added_at` (D-213 (2)), or a status-row timestamp. *From the 2026-12-17 intake (D-245):* Up next is no longer *oldest added first*. It orders by release date and by each artist's latest listen, so ask whether anything still needs an added date.
  4. ***Not for me*** (9.2; 9.7 never re-adds a hidden album): a status value, or a column on `album_status`.
  5. **The release types you chose per artist** (9.2: studio albums on by default, *EPs · Singles · Live · Compilations* as toggles; the artist page's meter counts against them): a column on `artist_follows`, or derived.
  6. **A full first-release date** (9.7's *Coming Mar 14*): MusicBrainz's `first-release-date` is a year, a month or a day, so `first_release_year` alone can't say *Mar 14*; a date with its precision, as `book_status.started_on` has one (2.18), or the year plus text.
  7. **Spotify's ids** (9.7): `artists.spotify_id` and an album's Spotify link now, or in 9.7's own migration (TASK-245).
  8. **A `musicbrainz_cache` table** in `metron_cache`'s shape for TASK-229's client (D-53; not exported: rebuildable), which also paces the one-request-a-second limit across serverless instances.
  9. **How `listened_on` is written**: the Eastern day, as books' and watch's dates (D-67, `.claude/rules/schema.md`); a date rule, so asked.
  10. **The inbox's Music kind and link** are 9.2's question (TASK-230); the song ranking's table is 9.4's (TASK-235).
  11. **The rating's range is decided** (D-244, 2026-12-17): `album_status.rating` is 0.5 to 5 in half steps, NULL for none, as watch's is. Its CHECK is part of this migration, and needs no question.
- *From the 2026-12-17 intake (D-242, D-243):* the genre lists, an artist's approved genres and the MusicBrainz genre mapping are 9.8's tables, in 9.8's own migration, not this one. Nothing here changes for them: `artist_follows` stays `want | listening`, and Someday is derived from it.
- Every new table joins `src/db/export-tables.ts` in the same PR (hard rule 7); a cache table goes in `NOT_EXPORTED`. Nothing derived is stored (hard rule 2): no album count, track count, listened total or state column. Soft delete: `artists.deleted_at` and `albums.deleted_at`, and every view filters it (hard rule 4).
- `docs/DIAGRAMS.md` § 1 and `docs/03-data-model.md` § 4.1's *9.1, 9.4* row are updated in the same PR (the row says *Built* with the migration number; 2.21 is amended where the plan-gate answers change it).
- The next migration is `drizzle/0050_*` unless another lands first; it only adds tables, so no down file (`.claude/rules/schema.md`). Production is only as new as the last Release: views that depend on others are dropped by `pg_depend`, and the migration is tested against the oldest live `etl/views.sql`.
- Decisions: D-43, D-53, D-67, D-75, D-91, D-105, D-182, D-213; data model 2.5e, 2.12, 2.18, 2.21. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 4 and 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the export clause: the export test passes with the new tables. TASK-229 proves the fixture and pacing clauses and ticks 9.1):
a recorded release-group fixture parses into albums with their
types, and a release fixture into tracks in position order. The client never
sends two requests within a second, and the export test passes with the new
tables.
- [ ] AC-2: Given an artist with two live albums, one `listened` and one `to_listen`, `artist_progress` reports 1 listened of 2; soft-deleting the `to_listen` album makes it 1 of 1; an album with two `listen_events` rows counts once (`npm test`).
- [ ] AC-3: `album_status.status` outside the approved values, `artist_follows.state` outside `want | listening`, and a `listen_events` row for an album that doesn't exist are each refused by the database (CHECK or foreign key; `npm test`).
- [ ] AC-4: No new table or column carries a `user_id`, and every new table except a cache is listed in `src/db/export-tables.ts` (`test/export-tables.test.ts` passes).
- [ ] AC-5: `npm run test:db:reset` applies the migration and `etl/views.sql` to an empty test database, `test/migrations-check.test.ts` passes, and `docs/03-data-model.md` § 4.1's 9.1 row says *Built* with the migration number.

## Out of scope

- The MusicBrainz client, parsing its answers, and the catalog writes (TASK-229).
- Any route, screen or status write: the add is 9.2's (TASK-230), status writes 9.3's (TASK-232).
- The song ranking's table (9.4, TASK-235) and the `album_rank` view (9.5, TASK-238).
- Dropping the older tables' `user_id` columns (6.18).

## Files likely touched

- `src/db/schema.ts` — the tables, CHECKs and indexes
- `drizzle/0050_*.sql`, `drizzle/meta/*` — the migration (`npm run db:generate`)
- `etl/views.sql` — `artist_progress`, `album_progress`
- `src/db/export-tables.ts` — the new tables (a cache table in `NOT_EXPORTED`)
- `test/music-schema.test.ts` (new) — the CHECKs, the views' counts, soft delete
- `docs/03-data-model.md` § 2.21 and § 4.1, `docs/DIAGRAMS.md` § 1 — marked built, redrawn

## Verification

- Automated: `test/music-schema.test.ts`, `test/export-tables.test.ts`, `test/migrations-check.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly; `select * from artist_progress` over a fixture artist returns its listened and total counts.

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
