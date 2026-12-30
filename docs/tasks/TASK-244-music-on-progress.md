---
id: TASK-244
title: 9.6 Music dashboard and status (5 of 5) — artists on /progress
status: Ready
depends_on: [TASK-243, TASK-199]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-244 — 9.6 Music dashboard and status (5 of 5) — artists on /progress

## Goal

The one page of everything you're in the middle of and everything you've completed includes music: the artists you follow that you're partway through, and those whose albums you've all listened to.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.6 Music dashboard and status (M25). Features F-57, F-12. Its **Check:** is AC-1, verbatim.
- **Split, 5 of 5**; its merge ticks 9.6.
- *From the second 2026-11-02 intake (D-109)*, the entry: *it also adds music's rows to 5.12's `/progress` (followed artists in the middle of and completed), named at its plan gate.* Progress grows by kind, and its chips run to five media (MR-D23, frame E9).
- **The rows, named here for the plan gate to confirm:** *In the middle of*: a followed artist with at least one album of the chosen types listened and at least one not (`artist_progress`, TASK-228); *Completed*: a followed artist with every album of the chosen types listened, a fact derived without a follow state (D-109: two albums or more, as a standalone book isn't a series). Each row is the artist with `listened / listed` as text and a meter filled with `--ready`, linking to `/music/artist/[id]`.
- **Built on watch's rows** (8.8, TASK-199): the *Music* chip joins `src/lib/progress.ts`'s chips (its comment names 9.6), and `src/components/ProgressRows.tsx`'s `MEDIUM_NAME` gains music.
- New browser specs carry the `music` area (or `shared` if `/progress`'s spec is).
- Decisions: D-108, D-109, D-177 (MR-D23). Design: E9; mockup `progress`.
- *From the architecture review (D-282):* best after 6.82, which gives each medium its own piece of `progressRows`; music's rows are then a piece in music's module. It doesn't have to wait: if this comes first, add to the statement as it is.
- *From TASK-362 (6.74, PR #647):* music's chip is its `ON_PROGRESS` entry (`src/lib/progress.ts`), which TASK-231 sets to `false`; the nav's Progress link reads the same record. Turn it on together with music's `WAITING` and `EMPTY` entries in `src/components/ProgressRows.tsx`: `test/media-lookups.test.ts` fails while either is still `null`. The type check doesn't cover the SQL in `progressRows`, so music's rows there need their own test. When adding music's waiting words, also pin the books' line for exactly one missing book (`waitingLabel(1, "books")`), which no test does.
- *From TASK-387 (6.82, PR #734):* the pattern for music's rows is there: a `src/db/music-progress-queries.ts` whose function returns a `ProgressPiece` (its comment in `src/db/progress-queries.ts` gives the 15 columns in order), as `watchProgress()` does in `src/db/watch-progress-queries.ts`. `progressRows` then only puts it in, and `ACROSS_MEDIA` in `test/module-boundaries.test.ts` gains that one import.
- *From TASK-388 (6.82, PR #735):* books' and comics' rows are pieces too, so music's goes in after them. The books piece stays first in the union: its `SELECT` names the columns and settles their types. A test now fails if `src/db/progress-queries.ts` names any table or view.
- *Settled in the lanes PR, so don't ask again:* the rows are the two named above: *In the middle of* and *Completed*, as described.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-240 and TASK-243 prove them); it builds the entry's *From the second 2026-11-02 intake* paragraph, and its merge ticks 9.6):
an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.
- [ ] AC-2: Given a followed artist with 1 of 3 studio albums listened, `/progress` lists them under *In the middle of* with `1 / 3`; given one with 3 of 3, under *Completed*; an artist with a single album listened is in neither.
- [ ] AC-3: The *Music* chip shows only music rows, and *All* shows them with books', comics' and watch's.
- [ ] AC-4: The music rows meet the UX floor (`docs/04-design.md` § 10. The UX floor): each row a real link naming its artist, ≥ 44px on a phone, the count as text beside the meter, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- The status tabs (TASK-243).
- Albums as rows of their own on `/progress` (the entry names artists).

## Files likely touched

- `src/db/progress-queries.ts` — music's progress rows
- `src/lib/progress.ts` — the *Music* chip and hrefs
- `src/components/ProgressRows.tsx` — artist rows
- `test/progress-lib.test.ts`, `test/progress-page.test.ts`, `test/e2e/progress.spec.ts` — the ACs

## Verification

- Automated: `test/progress-lib.test.ts`, `test/progress-page.test.ts`, `test/e2e/progress.spec.ts` (an artist in the middle, one completed, one with a single album in neither, the chip); `npm run test:no-e2e`.
- Manual: `npm run dev`, open `/progress`, choose *Music* → expected: followed artists with their counts.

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
