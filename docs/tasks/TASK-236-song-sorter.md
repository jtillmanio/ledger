---
id: TASK-236
title: 9.4 Rank an artist's songs (2 of 3) — This or that for songs, and resuming a half-ranked album
status: Ready
depends_on: [TASK-235, TASK-233]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-236 — 9.4 Rank an artist's songs (2 of 3) — This or that for songs, and resuming a half-ranked album

## Goal

You can rank an album's songs by picking the one you like more of two, a few picks per song, stop whenever you like, and come back later to carry on where you left off.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.4 Rank an artist's songs (M25). Feature F-56. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 3.** TASK-235 built the ranking and its writes; TASK-237 draws the ranked list and ticks 9.4.
- **The sorter** is frames C13 (*Which do you like more?*) and C14 (resuming a half-finished album) in `design/MR-C-Music-2.dc.html`, drawn as the mockup's `thisorthat`: two button cards, *Pick 3 of at most 8*, a grey *Skip*. It reuses books' sheet (`src/components/ThisOrThat.tsx`, `src/components/RankSorter.tsx`, 3.4b) and its binary insertion (`src/lib/rank-insert.ts`): each new song is placed in about log₂ n picks, so 150 songs is roughly 1,100 picks over many sittings. **Each placed song is written at once** (TASK-235's place), so stopping loses only the song in progress.
- **Where it starts**: *Rank songs* on the album sheet (TASK-233) and on the artist page, ranking that album's unranked songs (or the artist's, as the plan says) into the ranking TASK-235's plan gate chose. Opening it loads the album's tracks if they aren't yet (TASK-230's helper), with the loading, rate-limited and error states drawn.
- **Resuming** (C14): reopening a half-ranked album shows how many are placed and goes on with the next unranked song; nothing placed is asked again.
- New browser specs carry the `music` area.
- Decisions: D-101, D-177 (MR-Q12). Design: C13, C14; mockup `thisorthat`; `design/STYLE_GUIDE.md` § 17.4 Music.
- *From TASK-416 (6.104, PR #746):* `ThisOrThat` keeps the last pair on screen, unavailable, while a place saves and after it fails, and *Try again* sends the same place without asking again. Songs need nothing of their own for it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser on the test database: stopping and reopening resumes with the placed songs kept. TASK-235 proves the picks and contiguity; TASK-237's merge ticks 9.4):
ranking five songs through the sorter, with scripted answers, gives
the expected order in at most 8 picks. Stopping and reopening resumes with the
placed songs kept. Ordinals stay contiguous after a song is unranked.
- [ ] AC-2: Given an album of five unranked songs, ranking it in the sheet by always picking the left card ends after at most 8 picks with all five ranked, and the pick counter reads *Pick n of at most 8* throughout.
- [ ] AC-3: Given an album with two of five songs placed, closing the sheet mid-pick and reopening it shows *2 of 5 ranked*, asks about a third song, and the two placed songs keep their ranks.
- [ ] AC-4: *Skip* leaves the song in progress unranked and moves to the next; nothing is written for it.
- [ ] AC-5: The sorter meets the UX floor (`docs/04-design.md` § 10. The UX floor): both cards are real buttons naming their songs, ≥ 44px on a phone, keyboard-operable, *Skip* grey, loading and error states drawn for the track load, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The ranked list, its handles and *Move to…* (TASK-237).
- Album favourites (9.5).
- Changing books' Top or its sorter beyond what sharing the sheet needs.

## Files likely touched

- `src/components/SongSorter.tsx` (new; or `RankSorter.tsx` generalised, as the plan says) — the sheet for songs
- `src/components/AlbumSheet.tsx`, `src/components/ArtistAlbums.tsx` — *Rank songs*
- `test/e2e/music-rank.spec.ts` (new) — the ACs

## Verification

- Automated: `test/e2e/music-rank.spec.ts` (five songs in at most 8 picks, resume with two placed, *Skip*); `test/e2e/top-books.spec.ts` still green if the sheet is shared; `npm run test:no-e2e`.
- Manual: `npm run dev`, open an album, *Rank songs*, answer three picks, close → expected: the placed songs kept; reopen → expected: it resumes.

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
