---
id: TASK-274
title: 9.9 Albums from Spotify or by hand, and in your order (3 of 6) — adding from Spotify and by hand: the Spotify calls, the writes and the routes
status: Ready
depends_on: [TASK-273, TASK-230]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-274 — 9.9 Albums from Spotify or by hand, and in your order (3 of 6) — adding from Spotify and by hand: the Spotify calls, the writes and the routes

## Goal

When MusicBrainz has no artist or lacks an album, you can add the artist and their albums from what Spotify has, with tracks, cover and a link back to Spotify, or type an album in by hand. A short single that Spotify's app would call an EP is offered as one.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25). Feature F-55. Depends on 9.2 (TASK-230's follow write and routes), 9.7's Spotify client (TASK-245, `src/lib/spotify.ts`) and TASK-273's columns. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 6.** This part is the Spotify calls, the add writes and their routes. TASK-275 draws the add screen; TASK-276 the artist page and album sheet; TASK-277 the refresh and the tick.
- **MusicBrainz stays first** (D-246). The add screen offers these paths only when MusicBrainz's search finds no artist, or from an artist's page when an album is missing. TASK-230's MusicBrainz follow is unchanged, and *Save to inbox* stays.
- **From Spotify** (D-246), through TASK-245's server-only client, with the same token. **Read Spotify's current endpoint list at plan time** (it changed twice in 2026). As of 2026-12-17 these were still open: `GET /search` (`type=artist`, at most 10 results since February 2026), `GET /artists/{id}`, `GET /artists/{id}/albums` and `GET /albums/{id}` with `GET /albums/{id}/tracks`. The batch calls (`GET /albums?ids=`, `GET /artists?ids=`) are gone.
  - An artist MusicBrainz lacks is created from Spotify, with its Spotify id and no MBID, and followed at `want` through TASK-230's follow (the follow's Undo removes what it wrote).
  - One tap adds an album with its title, type, release date (Spotify's `release_date` with its precision), cover, tracks (title, position, length, ISRC) and Spotify id, and *Spotify* as its source; it joins the end of the artist's order (TASK-273).
  - An album already in the catalog with that Spotify id, or one matched on title and date to a MusicBrainz album, is not added twice.
- **A single can be an EP** (D-247). Spotify's API types are only `album`, `single` and `compilation`. Proposed, to confirm at plan time against Spotify's published labelling rule: a `single` of 4 to 6 tracks totalling under 30 minutes is offered as `ep`. The add takes the type the request sends, so the screen can change it first.
- **By hand** (D-246): title, type and release year required, tracks optional; *by hand* as the source, no MBID and no Spotify id. The bulk-entry parser rule is for comics labels and does not apply.
- **The add-flow rules** name music in this PR: `.claude/rules/ui.md` (*Every add surface opens on a segmented control with Search selected…*) and `.claude/rules/schema.md` (*Every add flow offers search or freeform…*). Music is search first, then *From Spotify* and *By hand* when MusicBrainz has nothing, with *Save to inbox* beside them.
- **Answers** follow TASK-230's routes (D-217): 429 `{ status: "rate_limited", retryIn }` with `Retry-After`, 502 `failed`, 404 `not_found`. **No Spotify token reaches a client component** (TASK-245's guard test covers new modules).
- **Fixtures** are invented, in Spotify's answer shape (D-246: the repo is public; never captured from the live API).
- Decisions: D-28, D-64, D-75, D-103, D-217, D-246, D-247. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`.
- *From TASK-272 (9.9, PR #515), open question for the plan:* the *By hand* frame (`musicbyhand`) has an **Artist** field, filled from the search or from the artist whose page you came from, because a new album needs one. Does the by-hand route take an existing `artistId` or a new artist's name, creating and following that artist with the album? And the *From Spotify* frames (`musicfromspotify`) draw no separate follow step: the first *Add* also creates and follows the artist at `want`, and its Undo takes back both. Spotify's album list has no lengths, so the frames show one only on a single of 4 to 6 tracks, the only kind whose tracks are read before adding.
- *From TASK-345 and TASK-346 (6.57, PR #619):* `src/lib/outside.ts` reads a `Retry-After` and turns a client's failure into the route's answer. Use it for Spotify: a test fails when a client reads the header itself.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, against invented Spotify fixtures: an artist MusicBrainz lacks, added from Spotify, has its albums with their Spotify ids and Spotify as their source, and a 5-track single of 22 minutes is offered as an EP. TASK-273 proves the type, edition and order clauses, TASK-276 the 360px clause, TASK-277 the weekly run's; TASK-277's merge ticks 9.9):
with the test database and invented Spotify fixtures: an artist
MusicBrainz lacks, added from Spotify, has its albums with their Spotify ids
and Spotify as their source, and a 5-track single of 22 minutes is offered as
an EP. A MusicBrainz album whose type is changed to EP keeps it through a
catalog refresh, and so does a chosen edition, whose tracks replace the
album's. Reordering an artist's three to-listen albums to C, A, B makes Up
next's *Continue* read C, A, B, with ordinals 1 to 3. A weekly run whose
fixture renames an album you haven't edited updates it and reports it; one you
renamed keeps your title; an album gone from Spotify is reported and kept; a
refused token exits non-zero, writing nothing. At 360px the reorder's controls
are 44px in both themes, with no axe violation.
- [ ] AC-2: Given the fixture, a 3-track single of 9 minutes is offered as `single`, a 7-track single as `single`, and a 5-track single of 34 minutes as `single`; adding the 5-track 22-minute single with type `single` sent stores `single`.
- [ ] AC-3: Adding the same Spotify album twice leaves one album row; a Spotify album whose title and date match an existing MusicBrainz album of the artist adds only its Spotify id to that album.
- [ ] AC-4: Adding an album by hand with a title, type `ep` and year 2019 creates one album with *by hand* as its source, no MBID and no Spotify id, on To listen at the end of the artist's order; a missing title returns 400 and writes nothing.
- [ ] AC-5: A mocked Spotify 429 answers `rate_limited` with `retryIn` and a `Retry-After` header, a 5xx answers `failed`, and neither writes a row; no `"use client"` module imports `src/lib/spotify.ts`.

## Out of scope

- The add screen (TASK-275) and the artist page and album sheet (TASK-276).
- Editing an album after it is added, and its type, edition and order writes (TASK-273).
- Re-reading Spotify albums (TASK-277); 9.7's follows sync (TASK-245, TASK-246).
- Spotify as the main source (D-246: revisited only once 9.2 is in use).

## Files likely touched

- `src/lib/spotify.ts` — artist search, an artist's albums, one album with its tracks
- `src/lib/spotify-types.ts` or the plan's place — the EP rule, pure
- `src/db/music-writes.ts` — the artist from Spotify, the album from Spotify, the album by hand, their undos
- `src/app/api/music/spotify-albums/route.ts` (new) and `src/app/api/music/albums/route.ts` (new), or the plan's names — the routes
- `.claude/rules/ui.md`, `.claude/rules/schema.md` — music's add flow
- `test/music-add-spotify.test.ts` (new), `test/fixtures/spotify-album-*.json` (new, invented) — the Check's clauses and the ACs

## Verification

- Automated: `test/music-add-spotify.test.ts` (the artist and albums from Spotify with ids and source, the EP rule and its edges, twice is once, the title-and-date match, by hand, the error answers, the client guard); `test/music-add.test.ts` still green; `npm run test:no-e2e`.
- Manual: with real Spotify keys in `.env`, search an artist MusicBrainz lacks, call the Spotify albums route against the development database → expected: the artist's albums with Spotify ids; nothing about the token in the JSON.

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
