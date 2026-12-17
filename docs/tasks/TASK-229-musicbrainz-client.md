---
id: TASK-229
title: 9.1 Schema and MusicBrainz client (2 of 2) — the paced MusicBrainz client, Cover Art, and the catalog rows from its answers
status: Ready
depends_on: [TASK-228]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-229 — 9.1 Schema and MusicBrainz client (2 of 2) — the paced MusicBrainz client, Cover Art, and the catalog rows from its answers

## Goal

The server can search MusicBrainz for artists and read an artist's release groups and an album's tracks, at no more than one request a second, turning each answer into artists, albums and tracks.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.1 Schema and MusicBrainz client (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2.** TASK-228 built the tables and views. This part is the client and the catalog writes it feeds, and its merge ticks 9.1.
- **The client** is server-only (`import "server-only"`), modelled on `src/lib/metron.ts` and `src/lib/tmdb.ts`: a timeout, a typed answer (`ok | rate_limited(retryIn) | error(reason)`, D-215's shape), a real User-Agent naming the app and a contact (MusicBrainz requires one; D-75), and the cache table TASK-228's plan gate approved, read before any call. **One request a second** (D-75): enforced across serverless instances through the cache table, as `metron_cache` paces Metron's 20 a minute (D-53, `PACE` in `src/lib/metron.ts`); MusicBrainz's 503 stays the real guard, answered as `rate_limited`. Routes call it on a user's submit (9.2), never a page render (`.claude/rules/ui.md`; data model 2.15).
- **What it reads:** `/ws/2/artist?query=` (name, sort name, disambiguation), `/ws/2/release-group?artist=<mbid>` paged (title, primary type, secondary types, first-release date), and, for one album, its release group's releases to pick the canonical one (the earliest official release) and that release's media and tracks with recording MBIDs (`inc=recordings`). Covers come from the Cover Art Archive's release-group front image (`cover_url`); no call is made to fetch the image itself.
- **The catalog writes**: one upserts `artists` and `albums` from an artist read, keyed on `mbid`, so a second add updates and never duplicates (9.2's Check relies on this) and makes **no recording request** (9.2: tracks load when an album is first opened or ranked); another upserts one album's `tracks` from its canonical release, in position order across media. Neither writes a follow or status row: those are the add's (TASK-230). Whether the pick of the canonical release is stored is TASK-228's plan-gate answer.
- **Fixtures** are recorded MusicBrainz answers in `test/fixtures/` (a release-group browse for an artist with studio albums, EPs, a live album and a compilation; a release with two discs), as `test/fixtures/metron-thor-337-340.json` is. The pacing test stubs `fetch` and a clock.
- **The new service**: `docs/SERVICES.md`'s MusicBrainz rows move from *Later* to in use, naming the User-Agent's contact setting if the plan adds one to `.env.example` (CLAUDE.md: names only, never values).
- Decisions: D-53, D-75, D-215; data model 2.15, 2.21.
- *From TASK-228 (9.1, PR #500):* the catalog writes update `album_tracks` in place by `(album_id, position)` (a delete and re-insert would cascade the track marks in `album_track_status`), never move `albums.artist_id`, store `albums.first_release_date` as MusicBrainz's partial string (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`; a CHECK refuses anything else), and fill `albums.release_mbid` (the canonical release), `artists.area` and `artists.begin_year`. The cache is `musicbrainz_cache(key, body, fetched_at)`, `metron_cache`'s shape (migration 0055).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the parse and pacing clauses: a recorded release-group fixture parses into albums with their types, a release fixture into tracks in position order, and the client never sends two requests within a second. TASK-228 proves the export clause; this part's merge ticks 9.1):
a recorded release-group fixture parses into albums with their
types, and a release fixture into tracks in position order. The client never
sends two requests within a second, and the export test passes with the new
tables.
- [ ] AC-2: Given the recorded release-group fixture, the catalog write produces one `artists` row and one `albums` row per release group with its `primary_type` and `secondary_types` (a live album's `Live`, a compilation's `Compilation`), and writing the same fixture again leaves the same row counts and makes no recording request.
- [ ] AC-3: Given the recorded two-disc release fixture, the album's `tracks` rows run 1…n across both discs in order, each with its `recording_mbid` and `length_ms`; the same recording on a second album's release is a second `tracks` row with the same `recording_mbid`.
- [ ] AC-4: With `fetch` stubbed and a fake clock, three calls issued at once are sent at least 1,000 ms apart; a cached answer younger than the plan's expiry is served with no call; a 503 answers `rate_limited` and a timeout answers `error` (`npm test`).
- [ ] AC-5: Every request carries the User-Agent header naming the app, and no `"use client"` module imports the client (a test fails if one does).

## Out of scope

- Search and follow routes, the add and its screens (9.2, TASK-230 and TASK-231).
- Status writes and track marks (9.3, TASK-232).
- Spotify and MusicBrainz's URL relations (9.7, TASK-245).

## Files likely touched

- `src/lib/musicbrainz.ts` (new) — the client, the pacing, the parse
- `src/db/music-catalog.ts` (new) — the artist-and-albums upsert and the tracks upsert
- `test/musicbrainz.test.ts` (new), `test/fixtures/musicbrainz-*.json` (new) — parse, write twice, pacing, errors, the client guard
- `docs/SERVICES.md`, `.env.example` — MusicBrainz in use, the contact setting if one is added

## Verification

- Automated: `test/musicbrainz.test.ts` (each fixture's parse, the upsert twice, the 1-second pace, the cache, the error answers, no client module imports the client); `npm run test:no-e2e`.
- Manual: `npm run dev`, then a search through the client for *Genesis* from a route or a script → expected: artists with their disambiguation, and requests in the server log at least a second apart.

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
