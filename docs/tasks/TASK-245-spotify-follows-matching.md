---
id: TASK-245
title: 9.7 Follow from Spotify (1 of 3) — the Spotify client, matching follows by MusicBrainz's Spotify link, and the review list
status: Ready
depends_on: [TASK-230, TASK-232]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-245 — 9.7 Follow from Spotify (1 of 3) — the Spotify client, matching follows by MusicBrainz's Spotify link, and the review list

## Goal

The artists you follow on Spotify can be read and matched to MusicBrainz only where MusicBrainz itself links the two, so each matched artist is followed here at *want* and every other one waits for you in a review list, never guessed.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.7 Follow from Spotify: new albums into To listen (M25; owner intake 2026-11-01). Feature F-61. Depends on 9.2 and 9.3 (TASK-230, TASK-232). Its **Check:** is AC-1, verbatim (agreed by the owner 2026-12-10, when this task was written).
- **Split, 1 of 3** (a Spotify client, matching and its table; a weekly job that writes production (D-246); and two screens are a client with schema, a scheduled job, and UI). This part is the client, the matching and the review list's storage; TASK-246 is the weekly sync and its job; TASK-247 the screens, and its merge ticks 9.7.
- **Spotify says who you follow; MusicBrainz says what is coming** (D-103, amending D-75). **Read Spotify's current endpoint list and terms at plan time**: they changed twice in 2026; its February 2026 changes took `browse/new-releases` away from Development Mode apps, while `GET /me/following?type=artist` and `GET /artists/{id}/albums` were not on the removed list. **A Development Mode app works only while its owner has Spotify Premium: confirm that with the owner before the plan** (the entry).
- **The client** is server-only, modelled on `src/lib/tmdb.ts` and TASK-229's `src/lib/musicbrainz.ts`: one Spotify app with a refresh token from a single sign-in, exchanged for an access token per run; typed answers (`ok | rate_limited | error`); paging through every followed artist. **No Spotify token reaches a client component** (the Check): a test fails if any `"use client"` module imports it, as 8.1's key guard does.
- **Matching** (D-103): each followed Spotify artist is matched to MusicBrainz **by the artist's Spotify link in MusicBrainz's URL relations** (a lookup of the `open.spotify.com/artist/<id>` URL with its artist relations, through TASK-229's paced client), never by name. Exactly one MusicBrainz artist → followed at `want` through TASK-230's follow (or left as it is if already followed). None, or more than one → the **review list**, with no follow. **Unfollowing on Spotify is reported, never applied**: a follow in the Ledger is yours.
- **Stop and ask at plan time** (new tables and columns; CLAUDE.md *Stop and ask*): where an artist's Spotify id lives (`artists.spotify_id`, unless TASK-228's plan gate added it, answer (7)); the review list's table (the Spotify id and name, why it waits: no link or several, and when it was seen) and what *Choose* or *Search* (frame C20) writes when you settle one; where a reported unfollow is kept. Every new table joins `src/db/export-tables.ts` (hard rule 7); no `user_id` (D-91).
- **Fixtures** are recorded Spotify and MusicBrainz answers in `test/fixtures/` (followed artists over two pages; a MusicBrainz URL lookup with one artist, one with none, one with two). *From the second 2026-12-17 intake (D-246):* the repo is public, so the Spotify fixtures are written in Spotify's answer shape with invented artists, never captured from the live API; MusicBrainz's (CC0) can be captured.
- Decisions: D-28, D-43, D-75, D-91, D-103. Rules: `.claude/rules/schema.md`. Design (for the review list's shape): C20, `design/MR-C-Music-2.dc.html`.
- *From TASK-228 (9.1, PR #500):* `albums.mbid` (and `artists.mbid`) is NOT NULL, so an album MusicBrainz lacks, added from Spotify, needs this task's migration to relax it, beside the Spotify ids.
- *From the second 2026-12-17 intake (roadmap 9.9; D-246, D-247):* albums and artists sourced from Spotify are stored (D-246 settles that they are), and 9.9 adds artists MusicBrainz lacks from Spotify. Ask at this plan gate whether the migration also takes an album's source and `album_tracks.recording_mbid` nullable now, or leaves both to 9.9's migration. The client gains 9.9's calls later (an artist search, an artist's albums, one album by id); keep it open to them.
- *From TASK-345 and TASK-346 (6.57, PR #619):* `src/lib/outside.ts` reads a `Retry-After` and turns a client's failure into the route's answer. Use it for Spotify: a test fails when a client reads the header itself.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, against recorded fixtures: a followed Spotify artist whose MusicBrainz record links to it becomes one `want` follow, one with no link lands in the review list with no follow, and no Spotify token reaches a client component. TASK-246 proves the release, hidden-album and missing-secret clauses; TASK-247's merge ticks 9.7):
against recorded fixtures: a followed Spotify artist
whose MusicBrainz record links to it becomes one `want` follow, and one with
no link lands in the review list with no follow. A release group dated after
today is added once as to-listen with its date, and a second run adds
nothing. An album hidden with *Not for me* is not re-added. The job exits
non-zero, writing nothing, when a secret is missing, and no Spotify token
reaches a client component.
- [ ] AC-2: Given followed artists over two pages of Spotify's answer, every one is read; matching twice leaves one follow per matched artist and one review row per unmatched one.
- [ ] AC-3: A Spotify artist whose URL lookup returns two MusicBrainz artists lands in the review list with both candidates and no follow; one already followed here as `listening` keeps `listening`.
- [ ] AC-4: An artist followed here and no longer followed on Spotify is reported (the plan's place) and keeps its follow.
- [ ] AC-5: The new tables carry no `user_id` and are listed in `src/db/export-tables.ts`; `npm run test:db:reset` applies the migration cleanly.

## Out of scope

- Release groups, the Spotify album list, and the weekly job (TASK-246).
- The review list's screen and *Added from your Spotify follows* (TASK-247).
- Playback, scrobbling or listening history from Spotify (D-75, D-103: never).

## Files likely touched

- `src/lib/spotify.ts` (new) — the client, the token, paging
- `src/lib/musicbrainz.ts` — the URL-relation lookup
- `src/db/spotify-sync.ts` (new) — matching, the follow, the review rows
- `src/db/schema.ts`, `drizzle/0053_*`, `drizzle/meta/*`, `src/db/export-tables.ts` — the Spotify id and the review list, if approved
- `test/spotify-follows.test.ts` (new), `test/fixtures/spotify-*.json` (new) — the Check's clauses and the ACs

## Verification

- Automated: `test/spotify-follows.test.ts` (one link → one `want` follow, none → review, two → review with both, twice is idempotent, unfollow reported, no client module imports the client); `test/export-tables.test.ts`; `npm run test:no-e2e`.
- Manual: with real keys in `.env`, run the matching against the development database from a script → expected: matched artists followed, the rest in the review list, nothing about the token in any route's JSON.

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
