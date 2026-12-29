---
id: TASK-233
title: 9.3 Albums: listened, rated, logged (2 of 3) — the artist page by year and the album sheet
status: Ready
depends_on: [TASK-232, TASK-231]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-233 — 9.3 Albums: listened, rated, logged (2 of 3) — the artist page by year and the album sheet

## Goal

An artist's page lists their discography by year with each album's status and how many you've listened to, and opening an album shows its tracks, where you mark it listened, rate it and see its listens.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.3 Albums: listened, rated, logged (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 3.** TASK-232 built the writes; this part draws them. TASK-234 adds *Park* and ticks 9.3.
- **The artist page**, `/music/artist/[id]`, is frames C9 (phone, by year) and C12 (desktop) in `design/MR-C-Music-2.dc.html`, and TASK-227's mockup frames: the count and meter against the chosen release types (`listened / listed`, derived from `artist_progress`; the meter fills with `--ready`, hard rule 6), the follow control *Listening · Following · Not following* (`artist_follows` `listening | want`, or none; the follow write is TASK-230's), the release-type chips, and rows by year, each with its square cover (MR-D12), status as glyph plus text, rating, and a ⋯ with *Not for me*; hidden albums collapse at the foot. Sorting by *Favourites* is 9.5's (TASK-239).
- **The album sheet** is frame C11: an intercepted route, a sheet over the artist page and a full page on direct load, the back button dismisses it (`.claude/rules/ui.md`), as `src/app/@modal/(.)watch/title/[id]` is (8.4, TASK-191). It shows the cover, title, year and length, the status control (*To listen · Listened · Skipped*), rating and notes, the tracks as tick rows (listened, skipped), and the listen history. Opening it the first time loads the album's tracks (TASK-230's helper), with the loading, rate-limited and error states drawn.
- **Marking**: *Mark <album> listened* marks the unmarked tracks (MR-Q9); a toast with Undo follows every write.
- Pages read through `src/db/music-queries.ts` (new), never call MusicBrainz on render (the track load is the user opening an album that has none yet, through the route).
- New browser specs carry the `music` area.
- Decisions: D-75, D-177; MR-D12, MR-Q9. Design: C9, C11, C12; `design/STYLE_GUIDE.md` § 17.4 Music; `docs/04-design.md` § 13. Detail sheets.
- *From TASK-228 (9.1, PR #500):* the mockup draws ratings as `8/10`, but an album's rating is 0.5 to 5 in half steps (D-244, `album_status_rating_check`); and an album's track count and length are unknown until its tracks load (`album_progress.total_tracks` is 0 until then).
- *From TASK-230 (9.2, PR #504):* the album sheet loads its tracks on open with `POST /api/music/tracks { albumId }` → `{ ok, albumId, releaseMbid, tracks: [{ id, position, title, lengthMs, recordingMbid }], loaded }` (`loadAlbumTracks` in `src/db/music-writes.ts`): the first open makes one MusicBrainz release read and writes the tracks, later ones answer from the database with no call. 404 for an album that isn't there; 429 with `Retry-After`, 502 or 503 when MusicBrainz fails, writing nothing, so the sheet needs those states.
- *From TASK-232 (9.3, PR #514):* every write is `/api/music/status`. POST `{ albumId, status?, listenedOn?, rating?, notes? }` (`to_listen | listened | skipped`; `listenedOn` a day, `null` for unknown, today when left out, only with `listened`) or `{ trackId, status }` (`listened | skipped | null`, `null` unmarks). Both answer `{ ok, change }`; the toast's Undo sends `{ change }` back to DELETE, a 409 once anything on that album has changed since, so only the last write's Undo works. *Log a relisten* is `listened` again. C11's *Listening* is no stored status: derive it from track marks on an album still to listen. An album *Not for me* takes no status (400), though its rating, notes and tracks do.
- *From TASK-232 (9.3, PR #514), open question for the plan:* an album marked listened before its tracks have loaded has none to mark, so they later load unmarked (listened, 0 of 11 tracks); the same happens when the mark lands while the first load is in flight. Should *Mark listened* wait for the tracks, or should the load mark the tracks of an album already listened? TASK-241's thumb bar, which marks an album without opening it, needs the same answer. The load (`writeAlbumTracks`) also takes no follow lock, so a reload that drops a track mid-mark would answer 500.
- *From TASK-272 (9.9, PR #515):* `musicartist` and `musicalbum` are this task's frames; 9.9's additions are drawn apart, in `musicorder` and `musicalbumedit`, for TASK-276. `musicartist` reads *2 / 7* over six albums and one *Not for me*, which `artist_progress` leaves out: the app will read *2 / 6*, as `musicorder` does.
- *From TASK-365 (6.75, PR #651):* the rating rule and its ten values are `isRating` and `RATINGS` in `src/lib/rating.ts`. The rating menu, `RatingSelect`, is in `src/components/WatchWrite.tsx`, and `test/module-boundaries.test.ts` fails when a music file imports from a watch module, so the album sheet needs the menu moved to a file of its own first (D-244: one control serves both).
- *From TASK-231 (9.2, PR #663):* on `/music/add` a followed artist's **Open** (`src/components/MusicSearch.tsx`, `reopen`) follows again with no types, only to bring the trim back; make it a link to `/music/artist/[id]` once that page exists. When covers show, the credit (`src/components/MusicCredit.tsx`, *Catalogue from MusicBrainz.* today) gains the Cover Art Archive's sentence, as `musicempty` draws it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-232 proves it with `npm test`, and this part shows its result: an album listened twice is one row on the artist page and its sheet lists two listens. TASK-234's merge ticks 9.3):
marking an album listened twice appends two events and leaves one
status row, and `artist_progress` counts the album once.
- [ ] AC-2: Given an artist with albums from 1985, 1991 and 2005, one listened, the page lists them by year with each status as glyph and text, and reads `1 / 3` with a meter one third filled.
- [ ] AC-3: Opening an album from the artist page shows its sheet over the page; the back button closes it; loading `/music/album/<id>` directly shows the same content as a page.
- [ ] AC-4: In the sheet, marking an 11-track album with one skipped track listened shows 10 tracks listened and the skipped one still skipped, a toast with Undo, and the artist page's count up by one.
- [ ] AC-5: The artist page and the album sheet meet the UX floor (`docs/04-design.md` § 10. The UX floor): empty (no albums of the chosen types), loading, rate-limited and error states drawn for the track load, every control a real button with a name and ≥ 24px (44px rows on a phone), status as glyph plus text, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- *Park* (TASK-234) and sorting by *Favourites* (9.5, TASK-239).
- Ranking songs from the sheet (9.4, TASK-236).
- The dashboard (9.6).

## Files likely touched

- `src/app/music/artist/[id]/page.tsx` (new), `src/components/ArtistAlbums.tsx` (new) — the artist page
- `src/app/music/album/[id]/page.tsx` (new), `src/app/@modal/(.)music/album/[id]/page.tsx` and its `layout.tsx` (new), `src/components/AlbumSheet.tsx` (new) — the sheet
- `src/db/music-queries.ts` (new) — the artist's albums and an album's tracks and listens
- `test/e2e/music-artist.spec.ts` (new) — the ACs

## Verification

- Automated: `test/e2e/music-artist.spec.ts` (by year, the count and meter, the sheet over the page and as a page, the mark with a skipped track, Undo); `npm run test:no-e2e`.
- Manual: `npm run dev`, follow an artist, open an album → expected: tracks load once, the sheet over the page, back closes it; mark it listened → expected: the count on the artist page goes up.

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
