---
id: TASK-228
title: 9.1 Schema and MusicBrainz client (1 of 2) — the music tables, the progress views and the export
status: Review
depends_on: [TASK-227]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 4f6190d0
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the export clause: the export test passes with the new tables. TASK-229 proves the fixture and pacing clauses and ticks 9.1):
a recorded release-group fixture parses into albums with their
types, and a release fixture into tracks in position order. The client never
sends two requests within a second, and the export test passes with the new
tables.
- [x] AC-2: Given an artist with two live albums, one `listened` and one `to_listen`, `artist_progress` reports 1 listened of 2; soft-deleting the `to_listen` album makes it 1 of 1; an album with two `listen_events` rows counts once (`npm test`).
- [x] AC-3: `album_status.status` outside the approved values, `artist_follows.state` outside `want | listening`, and a `listen_events` row for an album that doesn't exist are each refused by the database (CHECK or foreign key; `npm test`).
- [x] AC-4: No new table or column carries a `user_id`, and every new table except a cache is listed in `src/db/export-tables.ts` (`test/export-tables.test.ts` passes).
- [x] AC-5: `npm run test:db:reset` applies the migration and `etl/views.sql` to an empty test database, `test/migrations-check.test.ts` passes, and `docs/03-data-model.md` § 4.1's 9.1 row says *Built* with the migration number.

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

- The catalog writes update `album_tracks` in place by `(album_id, position)` (a delete and re-insert would cascade the track marks), never move `albums.artist_id`, store `first_release_date` as MusicBrainz's partial string, and fill `release_mbid`, `area` and `begin_year` → docs/tasks/TASK-229-musicbrainz-client.md § Context (approved at plan)
- *Not for me* is `album_status.status = 'not_for_me'`; release types are `artist_follows.release_types` → docs/tasks/TASK-230-music-follow-write.md § Context (approved at plan)
- Track marks are `album_track_status`; listen dates live only in `listen_events`; parking sets `parked_on` → docs/tasks/TASK-232-album-status-writes.md § Context (approved at plan)
- The mockup draws ratings as `8/10` (D-244 is 0.5 to 5 in half steps), and track counts and lengths are unknown until an album's tracks load → docs/tasks/TASK-233-artist-page-and-album-sheet.md § Context (approved at plan)
- No added date is stored: the rollup's *new artists* derives from `listen_events` → docs/tasks/TASK-240-music-dashboard-queries.md § Context (approved at plan)
- `albums.mbid` is NOT NULL, so an album MusicBrainz lacks, added from Spotify, needs 9.7's migration to relax it and add the Spotify ids → docs/tasks/TASK-245-spotify-follows-matching.md § Context (approved at plan)
- Schema review: `artist_follows.release_types` accepts an empty array (a meter of 0 of 0); the follow write should refuse one → docs/tasks/TASK-230-music-follow-write.md § Context
- Schema review: `album_tracks.recording_mbid` has no index, which 9.4's cross-album ranking joins on → docs/tasks/TASK-235-song-ranking-data.md § Context
- Schema review: `listen_events.relisten_of` has no index for its `SET NULL` → not tracked: an album's listens stay few, as `read_events.reread_of`, which has none either
- Spec review: `docs/DIAGRAMS.md` § 8c draws `album_status.rating` as `real` (it is `double precision`) → not tracked: § 8 draws watch's ratings the same way, the diagram's shorthand

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved 2026-12-17 in advance ("approve plan with recommendations").

**Plan-gate answers** (Context's numbered questions; each recommendation is the answer):

1. Track marks: `album_track_status(track_id PK, status IN ('listened', 'skipped'))`; no row is unmarked, and *next* is derived.
2. Parked: `album_status.status = 'parked'` with `parked_on`, set exactly while parked (CHECK), as books and watch.
3. Added date: none. D-245's orders use release dates and listens; *new artists* derives from `listen_events`.
4. *Not for me*: an `album_status.status` value, `not_for_me`; out of the count. `skipped` stays in it.
5. Release types: `artist_follows.release_types text[]`, default `{studio}`, a subset of `studio, ep, single, live, compilation`.
6. First release: `albums.first_release_date text`, MusicBrainz's `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; replaces the draft's `first_release_year`, which the view derives.
7. Spotify ids: 9.7's own migration.
8. Cache: `musicbrainz_cache(key, body, fetched_at)`, not exported.
9. `listen_events.listened_on`: the Eastern day, `date`, NULL when unknown, no precision column; `album_status` carries no date.
10. Also asked: the draft's `tracks` is already the comics table, so music's is `album_tracks`; `albums.release_mbid` keeps the canonical release picked; `artists.area` and `artists.begin_year` for the mockup's artist lede.

**Schema** (`drizzle/0055_*`, adds tables only, no down file)

- `artists(id text PK, mbid UNIQUE NOT NULL, name NOT NULL, sort_name NOT NULL, disambiguation, area, begin_year, deleted_at)`
- `albums(id text PK, mbid UNIQUE NOT NULL, artist_id NOT NULL → artists, title NOT NULL, primary_type, secondary_types text[] NOT NULL '{}', first_release_date, release_mbid, cover_url, deleted_at)`
- `album_tracks(id serial PK, album_id → albums, position ≥ 1, recording_mbid NOT NULL, title NOT NULL, length_ms)`, UNIQUE `(album_id, position)`
- `artist_follows(artist_id PK → artists, state IN ('want', 'listening'), release_types)`
- `album_status(album_id PK → albums, status NOT NULL 'to_listen' IN ('to_listen', 'listened', 'skipped', 'parked', 'not_for_me'), rating 0.5–5 half steps (D-244), notes, parked_on)`
- `album_track_status(track_id PK → album_tracks, status)`
- `listen_events(id serial PK, album_id NOT NULL → albums, listened_on, relisten_of → listen_events SET NULL, note)`
- `musicbrainz_cache(key PK, body jsonb, fetched_at)`

**Views** (live albums of live artists)

- `album_progress(album_id, artist_id, release_type, release_year, status, total_tracks, listened_tracks, skipped_tracks)`; `release_type` is `compilation`, else `live`, else `other` for any other secondary type, else `studio` / `ep` / `single` by primary type, else `other`.
- `artist_progress(artist_id, listed_albums, listened_albums)`: the follow's release types (`{studio}` with no follow), `not_for_me` left out; `listened` is the status, so two listen events count once.

**Steps**

1. Write the tests; run them and see them fail.
2. `src/db/schema.ts`, then `npm run db:generate`.
3. `etl/views.sql`: the two views.
4. `src/db/export-tables.ts`.
5. `npm run test:db:reset`; run the tests.
6. `docs/03-data-model.md` § 2.21 and § 4.1, `docs/DIAGRAMS.md`.

**Files:** `src/db/schema.ts`, `drizzle/0055_*` + `drizzle/meta/*` (generated), `etl/views.sql`, `src/db/export-tables.ts`, `test/music-schema.test.ts` (new), `test/export-tables.test.ts`, `test/db.ts` (not in the likely list: `truncateAll` needs the new roots), `docs/03-data-model.md`, `docs/DIAGRAMS.md` (a new § 8c beside watch's: § 1 is the comics model only).

*Revision 1 (Phase 2):* `test/comics-load.test.ts` too. It pins every table in the database (the load leaves the non-comics tables as they were, and a table it doesn't know fails), so the music tables join `BOOK_TABLES` and `musicbrainz_cache` joins `CACHES`. The test changes only its lists.

**Tests**

- AC-1 (export clause): `test/export-tables.test.ts`, the table list and a new "exports the music tables" case.
- AC-2: `test/music-schema.test.ts`, `artist_progress` / `album_progress`.
- AC-3: `test/music-schema.test.ts`, the refusals by CHECK and foreign key.
- AC-4: `test/music-schema.test.ts`, no `user_id` column; `test/export-tables.test.ts`.
- AC-5: `npm run test:db:reset`, `test/migrations-check.test.ts`; the § 4.1 row read by hand.

**Risks:** the migration number moves if another branch lands one first (regenerate, don't renumber by hand). A release group credited to two artists has one `artist_id`. Size: one schema concern, already split from 9.1; kept whole.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (198 vitest files, 4088 tests; 445 Python) | Spec R1 APPROVE | Schema R1 APPROVE (3 MINOR, placed as follow-ups) | Audit R1 PASS (export test DISCRIMINATING; music-schema FAILS-TO-LOAD at base, accepted for new tables) | UI not run (ui: false, no UI files)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`test/comics-load.test.ts`'s table lists)
