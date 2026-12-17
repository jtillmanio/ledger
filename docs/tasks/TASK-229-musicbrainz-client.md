---
id: TASK-229
title: 9.1 Schema and MusicBrainz client (2 of 2) — the paced MusicBrainz client, Cover Art, and the catalog rows from its answers
status: Review
depends_on: [TASK-228]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 04643fa5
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the parse and pacing clauses: a recorded release-group fixture parses into albums with their types, a release fixture into tracks in position order, and the client never sends two requests within a second. TASK-228 proves the export clause; this part's merge ticks 9.1):
a recorded release-group fixture parses into albums with their
types, and a release fixture into tracks in position order. The client never
sends two requests within a second, and the export test passes with the new
tables.
- [x] AC-2: Given the recorded release-group fixture, the catalog write produces one `artists` row and one `albums` row per release group with its `primary_type` and `secondary_types` (a live album's `Live`, a compilation's `Compilation`), and writing the same fixture again leaves the same row counts and makes no recording request.
- [x] AC-3: Given the recorded two-disc release fixture, the album's `tracks` rows run 1…n across both discs in order, each with its `recording_mbid` and `length_ms`; the same recording on a second album's release is a second `tracks` row with the same `recording_mbid`.
- [x] AC-4: With `fetch` stubbed and a fake clock, three calls issued at once are sent at least 1,000 ms apart; a cached answer younger than the plan's expiry is served with no call; a 503 answers `rate_limited` and a timeout answers `error` (`npm test`).
- [x] AC-5: Every request carries the User-Agent header naming the app, and no `"use client"` module imports the client (a test fails if one does).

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

- Set `MUSICBRAINZ_CONTACT` in `.env` and Vercel (approved at plan) → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- A release group without cover art makes `cover_url` answer 404: the screens need a fallback (approved at plan) → docs/tasks/TASK-231-music-add-screen.md § Context
- The manual *Genesis* search runs through 9.2's search route (approved at plan), with the client's entry points, the advisory lock (take no row lock before `writeArtist`; schema review R2) and `albumIds` being only the artist's own → docs/tasks/TASK-230-music-follow-write.md § Context
- Test audit: one surviving mutant is equivalent (an existing artist keeps its id however the new one is chosen) → not tracked: no behaviour to test
- Spec review: the client guard catches `@/` imports only, as `test/tmdb.test.ts`'s does; `import "server-only"` fails the build on any path → not tracked: accepted as the precedent

## Plan

Approved 2026-12-17 in advance ("approve plan with recommendations").

**Answers (the recommendations):**

1. **Contact:** `MUSICBRAINZ_CONTACT` (`.env`, Vercel); User-Agent `Ledger/1.0 ( <contact> )`. Unset answers `unconfigured` and asks nothing; no default, since the repo is public.
2. **Pacing:** a `pace` row in `musicbrainz_cache` holds the next send slot. Each request claims one in a single statement, `fetched_at = greatest(fetched_at + 1 s, $now)`, so instances never share a slot, then sleeps until it. A slot more than 10 s off answers `rate_limited`. A 503 moves the row on by its `Retry-After` (default 1 s) and answers `rate_limited`. The clock is swappable (`setClock`) for the test.
3. **Cache:** one row per request, served 7 days (D-53's window); a failure writes nothing.
4. **Ids:** artist `slug(name)`; album `slug(artist id, title)`, then with its year when taken, then `-x` as `bookId`. A row found by `mbid` keeps its id.
5. **Canonical release:** the earliest official release (partial date compared as text, undated last), else the earliest of any status; a stored `release_mbid` is reused on a re-read.
6. **Cover:** `https://coverartarchive.org/release-group/<mbid>/front-500`, never fetched.

**Steps**

1. Record fixtures from MusicBrainz, trimmed to the fields read: an artist search, a release-group browse (studio, EP, live, compilation), a release browse, a two-disc release, and a second album's release sharing a recording.
2. `test/musicbrainz.test.ts`, one block per AC; see it fail.
3. `src/lib/musicbrainz.ts`: `searchArtists`, `readArtist` (lookup + paged release-group browse), `readAlbumTracks` (release browse + `inc=recordings`), and the pure parsers `toArtist`, `toAlbums`, `pickRelease`, `toTracks`.
4. `src/db/music-catalog.ts`: `writeArtist` (artists + albums on `mbid`, `artist_id` never moved, no recording request) and `writeAlbumTracks` (in place by `(album_id, position)`, positions past the end removed, `release_mbid` set).
5. `docs/SERVICES.md` (MusicBrainz in use), `.env.example` (`MUSICBRAINZ_CONTACT=""`).

**Files:** `src/lib/musicbrainz.ts`, `src/db/music-catalog.ts`, `test/musicbrainz.test.ts`, `test/fixtures/musicbrainz-*.json`, `docs/SERVICES.md`, `.env.example`.

**Tests:** AC-1 parse (fixtures → albums with types; two-disc → tracks 1…n); AC-2 write twice (same counts, no `release` URL fetched); AC-3 tracks across discs and a shared recording; AC-4 fake clock (three at once ≥ 1,000 ms apart), cache fresh/stale, 503 and timeout; AC-5 User-Agent on every request and the `"use client"` guard.

*Revision 1 (review round 1, same files):* answer 5's tie rule is written down: releases out the same day go to the fewest tracks (the plain edition, not the one with a bonus disc), then the lowest mbid; the release browse reads every page (by `release-count`) before picking. Answer 4 gains a fallback: a name wholly in another script, which `slug` empties, takes its id from the mbid (`artist-<8>`, `<artist>-<8>`), the taken-id scan includes the bare artist id, and `writeArtist` takes a transaction advisory lock while it chooses ids. `albumIds` answers only the artist's own albums.

**Manual:** no route exists before 9.2, so the *Genesis* search runs through TASK-230's search route (a follow-up there).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 PASS | Spec R1 CHANGES (release browse read one page; tie rule untested) | Schema R1 CHANGES (MAJOR: non-Latin title slugs to the bare artist id, PK clash on a later add; 4 MINOR) → fixed (Plan revision 1) | Verify R2 PASS | CI R2 PASS | Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (35 of 38 mutants killed; 2 survivors covered by new tests, 1 equivalent) | Verify R3 PASS (close-out, with the two audit tests) | Follow-ups check APPROVE | Drift R1 update first (behind 1, #501; both appended to TASK-230 § Context) → rebased, both bullets kept | Verify R4 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0 (two spec gaps and one MAJOR outside the ACs)
- Plan revisions after approval: 1
