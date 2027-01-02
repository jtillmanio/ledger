---
id: TASK-270
title: 9.8 Artist lists by genre, Someday, and genres you approve (5 of 6) — the genre suggestion on screen, and Settings' mapping
status: Ready
depends_on: [TASK-268, TASK-231, TASK-233]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-270 — 9.8 Artist lists by genre, Someday, and genres you approve (5 of 6) — the genre suggestion on screen, and Settings' mapping

## Goal

After adding an artist, and on their page, you see the genres MusicBrainz suggests and accept them or pick your own; in Settings you map each new MusicBrainz genre to one of yours once, or ignore it.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 5 of 6.** TASK-268 built the suggestion, the accept and the mapping writes and routes; this part draws them. TASK-271 changes the dashboard and ticks 9.8.
- **The frames** are TASK-266's (the genre suggestion beside C17–C18's add and on the artist page, C9 and C12; Settings' mapping), which win on layout and copy. The add screen is TASK-231's (`src/app/music/add/page.tsx`, `src/components/MusicSearch.tsx`), the artist page TASK-233's (`src/app/music/artist/[id]/page.tsx`, `src/components/ArtistAlbums.tsx`), Settings is `src/app/settings/page.tsx`.
- **The rule** (D-243): nothing is stored on the artist until you accept a suggestion or pick a genre by hand; accepting writes no mapping, which only Settings writes. A suggestion reads as one (*Suggested: Metal*), never as a stored genre. Every write has an Undo (`.claude/rules/ui.md`).
- Decisions: D-243. Design: `docs/04-design.md` § 10. The UX floor; `.claude/rules/ui.md`. Hard rule 6.
- *From TASK-266 (9.8, PR #505):* the frames (`musicgenre`, `musicgenremap`) put the suggestion card under the add's confirmation on `/music/add` and under the follow control on the artist page (in the rail on the desktop), and the mapping at `/settings/music-genres`, a Settings page reached from a *Music genres* row under *Data*, with *‹ Settings* above the title as Calibre's page has.
- *From TASK-413 (6.101, PR #766):* Settings' groups are now flat children of `.settings-2up`, one `div` each. A new row goes in an existing group; a new group needs its place in both the tablet's grid and the desktop's columns (`globals.css` § *Settings*, class `set-right` for the right column). In the app, Calibre's *‹ Settings* is above the title on a tablet only (`.cal-tablet`); on the phone and desktop its link is in the line under the title.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-267, TASK-268 and TASK-269 prove them); it puts the genre clause's suggestion and accept on screen, and TASK-271's merge ticks 9.8):
with the test database: three artists followed at `want`, two put on
*Metal* in the order B, A. The backlog shows *Metal* with B then A, B marked
*next*; Someday holds C alone. Starting B takes it off *Metal* (A is first,
ordinal 1), and its Undo puts B first again. An artist whose MusicBrainz genre
is *progressive metal*, with the mapping *progressive metal → Metal*, is
suggested *Metal* and has no genre until it is accepted; once accepted,
*Metal*'s *Add from Someday* lists it before an artist with no genre. Moving an
artist on a list keeps the ordinals contiguous, the export test passes with the
new tables, and at 360px the list screen's controls are 44px in both themes
with no axe violation.
- [ ] AC-2: Adding an artist MusicBrainz tags *progressive metal*, with the mapping to *Metal* (MusicBrainz stubbed at the route), shows *Suggested: Metal* with *Accept*; before *Accept* the artist page shows no genre, after it shows *Metal*, and the toast's Undo removes it.
- [ ] AC-3: On the artist page, picking *Hip hop* by hand adds it beside *Metal*; removing a genre has an Undo.
- [ ] AC-4: Settings lists the unmapped MusicBrainz genres with their artist counts; mapping *djent* to *Metal* removes its row, and *Ignore* removes it too; each has an Undo.
- [ ] AC-5: The suggestion and Settings' mapping meet the UX floor (`docs/04-design.md` § 10. The UX floor): the no-suggestion and MusicBrainz-failed states drawn, an empty mapping list drawn, contrast in light and dark, controls at least 44px with names, screenshots at each `ui.viewports` width.

## Out of scope

- The list screens and *Add from Someday* (TASK-269).
- Suggestion logic (TASK-268): this part only shows what the route answers.
- Editing a list's name from Settings (TASK-269's list screen).

## Files likely touched

- `src/components/GenreSuggestion.tsx` (new) — the suggestion, *Accept* and the hand pick
- `src/components/MusicSearch.tsx`, `src/components/ArtistAlbums.tsx` — where it shows
- `src/app/settings/page.tsx`, `src/components/GenreMapping.tsx` (new) — the mapping
- `test/e2e/music-genres.spec.ts` (new) — the ACs, MusicBrainz stubbed at the route

## Verification

- Automated: `test/e2e/music-genres.spec.ts` (core projects); `npm run test:no-e2e`.
- Manual: `npm run dev`, add an artist with a mapped genre → expected: *Suggested* with *Accept*, no genre until accepted; open Settings → expected: the unmapped genres with counts.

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
