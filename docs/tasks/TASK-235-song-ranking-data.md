---
id: TASK-235
title: 9.4 Rank an artist's songs (1 of 3) — the stored ranking, placing, moving and unranking a song
status: Ready
depends_on: [TASK-230]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-235 — 9.4 Rank an artist's songs (1 of 3) — the stored ranking, placing, moving and unranking a song

## Goal

Your song ranking is kept as an order you authored: a song can be placed at a rank, moved, or taken out, and the ranks always run 1, 2, 3 with no gaps; a song on several albums is one song.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.4 Rank an artist's songs (M25; owner: *for specific artists, rank each song*). Feature F-56. Depends on 9.2 (TASK-230: tracks load when an album is first opened or ranked). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 3** (a new table with its writes, the sorter sheet, and the ranked list with two reorder routes are schema, and two screens). This part is the table, the writes and the routes; TASK-236 builds *This or that* for songs; TASK-237 the ranked list, and its merge ticks 9.4.
- **A ranking is authored, so it is stored** (2.21): the entry's `song_rankings(user_id, artist_id, track_id, ordinal)`, contiguous from 1, like 1.10's queue (`run_queue`) and 5.14's `listen_queue` (`UNIQUE (position) DEFERRABLE INITIALLY DEFERRED`, hand-edited in the migration). It goes in the export (hard rule 7). Songs can stay unranked. No `user_id` (D-91).
- **Stop and ask at plan time** (a new table; CLAUDE.md *Stop and ask*):
  1. **One ranking or one per artist.** The entry keys the ordinal per artist; the mediums review answered MR-Q12 *one ranking across every artist, viewed by artist or year* (D-177, roadmap note *From 6.23*). One global ordinal makes *by artist* and *by year* views of one list, and 9.5's *songs in your top 10* global; a per-artist ordinal makes them per artist. Ask which.
  2. **What a row keys on.** *A recording on several albums is one song, ranked once (dedupe by recording MBID)*: a row per `recording_mbid` (with the artist), or per `track_id` with a uniqueness rule over recordings.
  3. **What *by year* means**: the year of the song's earliest album, presumably; confirm.
- **The writes** reuse 3.4b's pattern (`src/lib/rank-insert.ts`, D-101, its comment names 9.4): *place* a song at rank r shifts the ranks at and below r down by one; *move* reorders; *unrank* removes the row and closes the gap. Each is one transaction, written at once, so stopping the sorter loses only the song in progress; each has an Undo.
- **Routes**: `POST /api/music/rankings` (place, move, unrank) and a read of the ranked and unranked songs for an artist (or an album, for the sorter), loading the album's tracks first through TASK-230's helper when it has none.
- Decisions: D-91, D-101, D-177 (MR-Q12); data model 2.16, 2.21. Rules: `.claude/rules/schema.md`. Hard rules 2, 3 and 7.
- *From TASK-228 (9.1, PR #500):* `album_tracks.recording_mbid` has no index. The ranking joins songs across albums on it, so this task's migration adds one (schema review).
- *From TASK-230 (9.2, PR #504):* an album's tracks are stored only once it has been opened or ranked (D-75's request budget); `loadAlbumTracks` (`src/db/music-writes.ts`, and `POST /api/music/tracks { albumId }`) loads one album's the first time and answers from the database after, so the ranker calls it for an album with no `album_tracks` rows rather than reading MusicBrainz itself.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: placing five songs with `src/lib/rank-insert.ts` and scripted answers gives the expected order in at most 8 picks, and ordinals stay contiguous after a song is unranked. TASK-236 proves *stopping and reopening* in the browser; TASK-237's merge ticks 9.4):
ranking five songs through the sorter, with scripted answers, gives
the expected order in at most 8 picks. Stopping and reopening resumes with the
placed songs kept. Ordinals stay contiguous after a song is unranked.
- [ ] AC-2: Given ranks 1–5, unranking rank 2 leaves ranks 1–4 with the old 3–5 moved up one; its Undo puts the song back at 2 and the others where they were.
- [ ] AC-3: Given the same recording on a studio album and a live album, placing it from either album writes one ranking row, and the other album's read shows it ranked at the same place.
- [ ] AC-4: Moving rank 5 to rank 1 leaves ranks 1–5 contiguous with the old 1–4 moved down one; a place or move whose rank is outside 1 to n+1 answers 400 and writes nothing (route tests).
- [ ] AC-5: The new table carries no `user_id`, is listed in `src/db/export-tables.ts` (`test/export-tables.test.ts` passes), and `npm run test:db:reset` applies the migration cleanly.

## Out of scope

- The sorter sheet (TASK-236) and the ranked list with handles and *Move to…* (TASK-237).
- Which albums you favour (9.5, TASK-238).

## Files likely touched

- `src/db/schema.ts`, `drizzle/0052_*` (hand-edited for the deferrable unique), `drizzle/meta/*` — the table
- `src/db/export-tables.ts` — the table
- `src/db/music-writes.ts` — place, move, unrank, their undos
- `src/app/api/music/rankings/route.ts` (new) — the routes
- `src/db/music-queries.ts` — ranked and unranked songs for an artist or an album
- `test/song-ranking.test.ts` (new) — the Check's clauses and the ACs

## Verification

- Automated: `test/song-ranking.test.ts` (five songs in at most 8 scripted picks, contiguity after unrank, move, the recording dedupe, the undos), `test/export-tables.test.ts`, `test/migrations-check.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly; place three songs through the route → expected: ranks 1–3.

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
