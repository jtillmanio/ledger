---
id: TASK-273
title: 9.9 Albums from Spotify or by hand, and in your order (2 of 6) — the columns, the shaping writes, and Continue in your order
status: Ready
depends_on: [TASK-272, TASK-245, TASK-232, TASK-240]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-273 — 9.9 Albums from Spotify or by hand, and in your order (2 of 6) — the columns, the shaping writes, and Continue in your order

## Goal

The database holds your type on an album, the edition you chose, the order you'll listen to each artist's albums in, where an album came from and which of its fields you edited. A MusicBrainz refresh keeps all of them, and Up next's *Continue* follows your order.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25). Feature F-55. Depends on 9.3 (TASK-232's album status), 9.6 (TASK-240's *Continue*) and 9.7's migration (TASK-245, which makes `artists.mbid` and `albums.mbid` nullable and adds the Spotify ids). Its **Check:** is AC-1, verbatim.
- **Split, 2 of 6.** This part is the columns, the writes that shape an artist's albums, and *Continue*'s order. TASK-274 adds from Spotify and by hand, TASK-275 and TASK-276 draw the screens, TASK-277 is the weekly refresh and ticks 9.9.
- **The rules** (D-247):
  - **Your type** on any album wins over the source's, and a refresh never overwrites it. `album_progress.release_type` and the artist's release-type toggles (`artist_follows.release_types`, `artist_progress`) read it first.
  - **One release added alone:** an album whose type the artist's toggles leave out can be put on To listen by itself, without turning its type on, and `artist_progress` counts it.
  - **Bring back:** a `not_for_me` album returns to `to_listen`, with an Undo.
  - **Edit what you added:** an album from Spotify or by hand can have its title, type, date, cover and tracks edited, and each edited field is recorded so TASK-277's refresh keeps it. A MusicBrainz album's details stay MusicBrainz's, except its type and its edition.
  - **The edition:** choosing another MusicBrainz release of the album loads its tracks and cover through TASK-229's paced client and tracks write, and `albums.release_mbid` (the earliest official release today, migration 0055) then holds your choice. A refresh keeps it.
  - **Your order:** each artist's to-listen albums are in an authored order, contiguous from 1, written only through helpers, as `listen_queue` is (`queueListen`, `moveListen`, `removeListen`, `restoreListen` in `src/db/listen-writes.ts`, with the deferred UNIQUE on the order; `.claude/rules/schema.md` § the listen queue). It starts in release order; an album added later joins the end; an album leaving To listen (listened, skipped, parked, *Not for me*) closes the gap, and its Undo restores its place.
- ***Continue*** (D-245, amended by D-247): TASK-240 built it in release order in one place; this part swaps that for your order. *New* and *Start next* are unchanged.
- **Stop and ask at plan time** for every column and table (CLAUDE.md *Stop and ask*; the entry). Questions:
  1. **Your type:** a nullable `albums.your_type` beside `primary_type`, or on `album_status`; and the values (`studio`, `ep`, `single`, `live`, `compilation`, as `release_types` uses).
  2. **The edition:** whether `albums.release_mbid` holds the choice with a flag saying it was chosen, or a separate `chosen_release_mbid`; and what happens to `album_track_status` marks and 9.4's ranked songs when the tracks change (proposed: they follow the `recording_mbid`, and a mark on a recording the new edition lacks is dropped with the old track row).
  3. **The order:** an `ordinal` on `album_status` (to-listen rows only), or an `artist_album_order(artist_id, album_id, ordinal)` table.
  4. **The source:** `albums.source IN ('musicbrainz', 'spotify', 'hand')`, unless TASK-245 or TASK-246 already added it; and **which fields you edited** (`edited_fields text[]`, or one flag per field).
  5. **A song with no recording MBID** (Spotify's tracks, hand-typed ones): `album_tracks.recording_mbid` made nullable with an `isrc` column, Spotify's tracks carrying one, or a key of their own. Ask whether TASK-245's migration already did this.
  6. **One release added alone:** a status row is enough (`artist_progress` counts every live `to_listen` row whatever its type), or a flag that says it was added by hand.
- No `user_id` (D-91, hard rule 3). Every new table joins `src/db/export-tables.ts` (hard rule 7). A migration that drops or retypes a column ships `drizzle/down/<tag>.sql` and an up → down → up test (`.claude/rules/schema.md`). Production is only as new as the last Release: views that depend on others are dropped by `pg_depend`, and the migration is tested against the oldest live `etl/views.sql`.
- `docs/03-data-model.md` § 4.1's 9.9 row says *Built* with the migration number, and § 2.21 gains the columns (D-246, D-247); `docs/DIAGRAMS.md` § 1 is redrawn.
- Decisions: D-91, D-245, D-246, D-247. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 4 and 7.
- *From TASK-232 (9.3, PR #514):* `saveAlbumStatus` (`src/db/music-writes.ts`) refuses any status on an album *Not for me* (D-257), so *Bring back* is this task's own write. The to-listen order hooks into every write that moves an album on or off To listen: `saveAlbumStatus` and `undoMusicStatus`, `hideAlbums` and `undoHide`, and `writeFollow` and `undoFollow` (9.2). `undoMusicStatus` compares the album's whole state (row, newest listen, track marks), so the album's place in the order has to join what it puts back.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test` over the writes and reads: a MusicBrainz album changed to EP keeps it through a catalog refresh, a chosen edition replaces the tracks and survives a refresh, and reordering three to-listen albums to C, A, B makes *Continue* read C, A, B with ordinals 1 to 3. TASK-274 proves the Spotify and EP clauses, TASK-276 the 360px clause, TASK-277 the weekly run's; TASK-277's merge ticks 9.9):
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
- [ ] AC-2: Given an artist with three studio albums and a live album, with the default `{studio}` release types, adding the live album alone puts it on To listen at the end of the artist's order, and the artist's listed count goes from 3 to 4; its Undo restores 3.
- [ ] AC-3: Given albums A, B, C in order 1, 2, 3, marking B listened leaves A, C as 1, 2, and its Undo puts B back at 2; a *Not for me* album brought back joins the end of the order, and its Undo hides it again.
- [ ] AC-4: Given an album added by hand, editing its title records the title as edited and leaves its other fields unedited; editing a MusicBrainz album's title is refused (400).
- [ ] AC-5: No new table or column carries a `user_id`; every new table is in `src/db/export-tables.ts` (`test/export-tables.test.ts`); `npm run test:db:reset` and `test/migrations-check.test.ts` pass; a retyped or dropped column has its down file and an up → down → up test; `docs/03-data-model.md` § 4.1's 9.9 row says *Built* with the migration number.

## Out of scope

- Adding from Spotify or by hand, and the EP rule (TASK-274).
- Routes and screens (TASK-275, TASK-276).
- Re-reading albums from Spotify (TASK-277).
- Overriding a MusicBrainz album's title, date, cover or tracks (D-247: only its type and its edition).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*` (hand-edited for the deferrable unique), `drizzle/meta/*`, `drizzle/down/<tag>.sql` if a column is retyped — the columns
- `etl/views.sql` — `album_progress` and `artist_progress` read your type and a release added alone
- `src/db/export-tables.ts` — a new table, if any
- `src/db/music-catalog.ts` — a refresh keeps your type and your edition
- `src/db/music-writes.ts` — your type, one release alone, bring back, edit, the edition, the order helpers and their undos
- `src/db/music-queries.ts` — *Continue* in your order
- `test/music-albums.test.ts` (new) — the Check's data clauses and the ACs
- `docs/03-data-model.md` § 2.21 and § 4.1, `docs/DIAGRAMS.md` § 1 — marked built, redrawn

## Verification

- Automated: `test/music-albums.test.ts` (the type through a refresh, the edition through a refresh, the order and *Continue*, one release alone, bring back, edits recorded, a MusicBrainz title edit refused); `test/music-dashboard.test.ts` still green with *Continue* reading the order; `test/export-tables.test.ts`; `test/migrations-check.test.ts`; `npm run test:no-e2e`.
- Manual: on the development database (asked first), follow an artist, move its third album first, open `/music` → expected: *Continue* lists that album first.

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
