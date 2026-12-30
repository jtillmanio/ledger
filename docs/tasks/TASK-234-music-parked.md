---
id: TASK-234
title: 9.3 Albums: listened, rated, logged (3 of 3) — Park an album, and music's group in the parked review
status: Ready
depends_on: [TASK-233, TASK-200]
size: M
model: opus
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-234 — 9.3 Albums: listened, rated, logged (3 of 3) — Park an album, and music's group in the parked review

## Goal

You can park an album to put it away on purpose; it leaves To listen until the parked review, where you keep it, put it back on To listen, or let it go.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.3 Albums: listened, rated, logged (M25). Features F-55, F-66. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 9.3. The entry: *an album can be parked (5.15, D-105): off To listen until 5.15's review; its value is asked with `album_status` at 9.1's plan gate.* *Park* joins the one parked review (D-182).
- **Storage** is TASK-228's plan-gate answer (2); use what was approved. An album is parked, never a track or an artist.
- **Where it shows:** *Park* on the album sheet's status control (TASK-233) and on an artist-page row's ⋯, grey when chosen (MR-D24), with an Undo. A parked album is on no To listen list; 9.6's reads leave it out (TASK-240).
- **The review** (5.15, D-182): `/parked` (`src/app/parked/page.tsx`, `src/components/ParkedRow.tsx`) gains a *Music* group, in navigation order (after Watch), longest parked first, with its age and music's verbs (keep it, back to To listen, let it go: the words are the plan's, from frames F1–F4, `design/MR-E-Review-*.dc.html`), each one write with Undo. The one cadence, *Done reviewing*, and the Inbox's *Parked review* row and its count cover music too (`src/lib/inbox.ts`, `src/lib/parked.ts`). What *let it go* writes (*Not for me*, a status, or a soft delete) is the plan's question. The music dashboard's *Review N parked →* line lands with the dashboard (9.6, TASK-241).
- **Built on watch's group** (8.8, TASK-200), which makes `/parked` take a second medium; this part follows its pattern.
- New browser specs carry the `music` area.
- Decisions: D-105, D-182, MR-D24. Design: F1–F4; mockup `parked`.
- *From TASK-200 (8.8, PR #488):* frames F1–F4 are in `design/MR-F-Unbuilt-1.dc.html`, not `MR-E-Review-*`. Watch's group set the pattern (D-233): `ParkedTitleRow` beside `ParkedRow`, `parkedReview` counting each medium apart (`books`, `watch`; music adds its own), the Inbox row's badge per medium (`parkedMedia`), and `ParkedReviewLine` taking `count` and `href`. Settings' *Review parked items* becomes *Review parked items, every medium* (E17; `mockups-index.md` gives it to 8.8, 9.3 and 10.3); 8.8 left it, since `test/e2e/settings.spec.ts` pins the label: music, the third medium, is the natural place.
- *From TASK-232 (9.3, PR #514):* `saveAlbumStatus` (`src/db/music-writes.ts`) refuses `parked` until this task adds it to `ALBUM_STATUSES` with the day and the statuses it may be parked from. Leaving Parked is done: any status write clears `parked_on`, and `undoMusicStatus` puts the status and the day back (`test/music-status.test.ts`, *a parked album*).
- *From TASK-362 (6.74, PR #647):* `parkedMedia` (`src/lib/inbox.ts`) reads `PARKED_GROUP`, one entry per medium; TASK-231 gives music `null`. Set it to `"music"` when `ParkedMedia` (`src/lib/parked.ts`) gains music's count: the type check doesn't flag a `null` left there, and the Inbox row would lose music's badge and its place in *across three media*.
- *From TASK-387 (6.82, PR #734):* music's count of parked albums is a piece of `parkedReview`'s query, written in music's own module as `parkedTitleCount()` is in `src/db/watch-queries.ts`; `ACROSS_MEDIA` in `test/module-boundaries.test.ts` gains that one import.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-232 proves them all); it builds the entry's *parked* sentence, and its merge ticks 9.3):
marking an album listened twice appends two events and leaves one
status row, and `artist_progress` counts the album once.
- [ ] AC-2: Parking a to-listen album takes it off the artist's to-listen rows and shows it parked on the artist page; its Undo puts it back as it was.
- [ ] AC-3: Given an album parked four months ago and a book parked two weeks ago, `/parked` lists *Books* then *Music*, each with its age; the back-to-To-listen verb returns the album to To listen, with an Undo.
- [ ] AC-4: With the review due and only a parked album, the Inbox's *Parked review* row counts 1; after *Done reviewing* it is gone.
- [ ] AC-5: *Park* and the music group meet the UX floor (`docs/04-design.md` § 10. The UX floor): grey, never `--danger`, every verb a real button naming its album, ≥ 24px (44px on a phone row), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Parking a track or an artist (never).
- The music dashboard's *Review N parked →* line (9.6, TASK-241).
- Games' group (10.1).

## Files likely touched

- `src/db/music-writes.ts` — park, unpark, their undos
- `src/components/AlbumSheet.tsx`, `src/components/ArtistAlbums.tsx` — *Park*
- `src/db/shared-queries.ts`, `src/lib/parked.ts`, `src/lib/inbox.ts` — the music group and the counts
- `src/app/parked/page.tsx`, `src/components/ParkedRow.tsx` — the group and its verbs
- `test/music-parked.test.ts` (new), `test/e2e/parked-review.spec.ts`

## Verification

- Automated: `test/music-parked.test.ts` (park, undo, the review's verbs and their undos, the Inbox count); `test/e2e/parked-review.spec.ts` with a music group; `npm run test:no-e2e`.
- Manual: `npm run dev`, park an album → expected: off To listen; open `/parked` → expected: a *Music* group with the album and its age.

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
