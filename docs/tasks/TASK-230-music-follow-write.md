---
id: TASK-230
title: 9.2 Search and add an artist (1 of 2) — the search and follow routes, the discography write, Not for me, tracks on first open, and the inbox's Music kind
status: Ready
depends_on: [TASK-229]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-230 — 9.2 Search and add an artist (1 of 2) — the search and follow routes, the discography write, Not for me, tracks on first open, and the inbox's Music kind

## Goal

Following an artist from a MusicBrainz result saves them with their whole discography as a to-listen list you can trim, in one write you can undo, without fetching a single track until an album is opened; and a Music note in the inbox is resolved by the follow that came from it.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.2 Search and add an artist, with the discography (M25). Feature F-55. Depends on 9.1 (TASK-228, TASK-229). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (two routes, a likely inbox schema change, and an add screen with five states are API, schema and UI, as 8.2 split into TASK-184 and TASK-185). This part is the routes and the writes; TASK-231 draws `/music/add`, the first run and music's place in the shell, and its merge ticks 9.2.
- **Search**, `POST /api/music/search` `{ q }`, calls TASK-229's client on submit and answers each artist with name, disambiguation (*Genesis (UK rock band)*) and, when already followed, its follow state and id (so the screen shows *Open*, not *Add*).
- **The follow**, `POST /api/music/artists`: one artist read through TASK-229's catalog write (release groups only, **no recording request**), then a `want` follow and a to-listen status for each album of the kept types. Studio albums are on by default; *EPs · Singles · Live · Compilations* are toggles (where the choice is stored is TASK-228's plan-gate answer (5)). Re-following updates the catalog and never duplicates. Undo removes what the follow wrote, as `src/db/watch-writes.ts`'s add does.
- ***Not for me*** hides one album from the to-listen list (frame C18 trims on follow; C9's ⋯ menu later), with an Undo; its storage is TASK-228's answer (4). 9.7 never re-adds a hidden album (TASK-246).
- **Tracks on first open**: a server helper (and the route 9.3's album sheet and 9.4's ranker call) loads one album's tracks through TASK-229's tracks write the first time they are needed, and never for the whole discography at once, to stay inside the request budget.
- **Failure**: loading, rate-limited and error answers are 1.3b's and 8.2's (D-217): 429 `{ status: "rate_limited", retryIn }` with `Retry-After`, 502 `failed`, 404 `not_found`. There is no freeform path, as with watch (D-28): the screen offers *Save to inbox*.
- **The inbox has no Music kind** (`src/db/schema.ts`: `inbox_kind_check` allows `books | comics | watch`; `inbox_one_link_check` counts `book_id`, `run_id`, `title_id`). The entry makes it a schema question for this task: **stop and ask at plan time** for a `music` kind, an `artist_id` link column and the two CHECKs' new terms (the precedent is TASK-184's `title_id`, D-217). `?note=` then resolves the note in the follow's transaction and the follow's undo reopens it (`resolveNote`, `reopenNote` in `src/db/writes.ts`, D-64).
- Decisions: D-28, D-43, D-64, D-75, D-217; data model 2.15, 2.21. Rules: `.claude/rules/schema.md`. Design (for the shapes the screen needs): C17–C19, `design/MR-C-Music-2.dc.html`.
- *From TASK-228 and TASK-229:* the plan-gate answers on *Not for me*, release types and the cache land in their Follow-ups; read them before planning.
- *From TASK-228 (9.1, PR #500):* *Not for me* is `album_status.status = 'not_for_me'`, left out of the artist's count (`artist_progress`); the release types are `artist_follows.release_types text[]`, default `{studio}`, a subset of `studio, ep, single, live, compilation` (`artist_follows_release_types_check`). That CHECK accepts an empty array, which reads as 0 of 0 on the meter: the follow write should refuse one (schema review).
- *From the second 2026-12-17 intake (roadmap 9.9; D-246, D-247):* this task keeps *no freeform path* and *Save to inbox*. 9.9 adds *From Spotify* and *By hand* beside them later, along with your own type on an album, adding one release without its type, bringing back a *Not for me* album, and an order per artist. Keep the follow write's album rows easy to extend; build none of it here.
- *From TASK-229 (9.1, PR #502):* the client and the writes this add calls are `searchArtists`, `readArtist` and `readAlbumTracks` (`src/lib/musicbrainz.ts`; answers `ok | rate_limited(retryIn) | error(unconfigured | failed | not_found)`) and `writeArtist(tx, artist, albums)` / `writeAlbumTracks(tx, albumId, releaseMbid, tracks)` (`src/db/music-catalog.ts`). `writeArtist` takes a transaction advisory lock while it picks ids, so the add's transaction should take no row lock before calling it; its `albumIds` are only the artist's own albums (a release group already under another artist stays there). Tracks on first open read `readAlbumTracks(album.mbid, album.release_mbid)`, so a stored pick is reused. The roadmap's manual check, a search for *Genesis* showing artists with their disambiguation and requests in the server log at least a second apart, needs `MUSICBRAINZ_CONTACT` set and runs through this task's search route.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: adding an artist with 12 release groups creates 12 albums and makes no recording requests, and adding them again updates without duplicating. TASK-231 proves *Save to inbox* in the browser, and its merge ticks 9.2):
adding an artist with 12 release groups creates 12 albums and makes
no recording requests; adding them again updates without duplicating; a
mocked failure offers *Save to inbox*.
- [ ] AC-2: Given an artist whose fixture holds 8 studio albums, 2 EPs and 2 live albums, following with the defaults writes one `want` follow and 8 to-listen albums; following with *EPs* on as well writes 10; the follow's Undo removes the follow and every status row it wrote, and leaves the catalog rows.
- [ ] AC-3: *Not for me* on a to-listen album takes it off the artist's to-listen list and its Undo puts it back; re-following the artist does not bring a hidden album back.
- [ ] AC-4: The first request for an album's tracks makes one release read and writes its `tracks`; a second request makes no call.
- [ ] AC-5: Given an open Music note, a follow sent with its id stamps `resolved_at` and links the artist in the same transaction, and the follow's Undo reopens it; MusicBrainz failing answers an error status with no row written, and rate-limited answers 429 with the retry seconds (route tests with the client stubbed).

## Out of scope

- The add screen, its states, the first-run search and the navigation entries (TASK-231).
- Album status writes, the listen log and track marks (9.3, TASK-232).
- Spotify follows (9.7).

## Files likely touched

- `src/app/api/music/search/route.ts` (new), `src/app/api/music/artists/route.ts` (new), a tracks route (new) — the routes
- `src/db/music-writes.ts` (new) — the follow, its undo, *Not for me*, tracks on first open
- `src/db/schema.ts`, `drizzle/0051_*` — the inbox's `music` kind and artist link, if approved
- `src/lib/inbox.ts` — a Music note's resolve
- `test/music-add.test.ts` (new) — the Check and the ACs

## Verification

- Automated: `test/music-add.test.ts` (12 release groups, no recording request, the re-follow, the type toggles, *Not for me*, tracks once, the note and its undo, the error answers); `test/inbox.test.ts` still green; `npm run test:no-e2e`.
- Manual: `npm run dev`, follow *Genesis* through the route with the passcode cookie → expected: one follow, its studio albums to listen, an undo payload, and no recording request in the server log.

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
