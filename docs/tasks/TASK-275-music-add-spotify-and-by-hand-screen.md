---
id: TASK-275
title: 9.9 Albums from Spotify or by hand, and in your order (4 of 6) — the add screen's From Spotify and By hand
status: Ready
depends_on: [TASK-274, TASK-231]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-275 — 9.9 Albums from Spotify or by hand, and in your order (4 of 6) — the add screen's From Spotify and By hand

## Goal

When a MusicBrainz search finds nothing, the add screen offers *From Spotify*, where you pick an artist and add their albums with one tap each, changing a type first if you want, and *By hand*, where you type an album in, beside *Save to inbox*.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25). Feature F-55. Depends on 9.2's add screen (TASK-231, `src/app/music/add/page.tsx`, `src/components/MusicSearch.tsx`) and TASK-274's routes. Its **Check:** is AC-1, verbatim.
- **Split, 4 of 6.** This part is the add screen. TASK-276 draws the artist page and album sheet; TASK-277 the refresh and the tick.
- **The screen** is TASK-272's frames: the error and empty-result states (C19) gain *From Spotify* and *By hand* beside *Save to inbox* (D-246). *From Spotify* searches Spotify's artists (at most 10 results), and picking one lists its albums with type, year and track count. A single TASK-274 offers as *EP* shows *EP*, and a type control changes it before *Add*. Each *Add* is one tap with an Undo toast. *By hand* is a form: title, type, release year, tracks optional, with the field errors TASK-274 answers under each field.
- **States** match TASK-231's and 8.2's (`src/components/WatchSearch.tsx`, `src/lib/use-search.ts`): loading, rate-limited with its countdown, and error, a grey `×` (UX floor), not `⚠`. Spotify failing still offers *By hand* and *Save to inbox*.
- **Redraw** (`ui.redrawFiles`): if the built screen departs from TASK-272's frames, redraw them in the same PR.
- New browser specs carry the `music` area (`// @area: music`; `test/e2e-guard.test.ts` fails a spec with none). Spotify is stubbed at the route, with invented answers (D-246).
- Decisions: D-28, D-84, D-177, D-178, D-246, D-247. Design: TASK-272's frames, C17–C19; `docs/04-design.md` § 10. The UX floor, § 11. Interface; `.claude/rules/ui.md`.
- *From TASK-272 (9.9, PR #515):* the frames are `musicaddmissing` (C19's two states with the two new paths), `musicfromspotify` and `musicbyhand`, all inside `/music/add`. *From Spotify* is the primary when nothing matches; when MusicBrainz fails, *Save to inbox* stays the primary (C19) after *Try again*. An added release keeps its row, reads *to listen* and offers *Open*. The frames' artist and albums are invented (D-246): keep them so in a redraw.
- *From TASK-231 (9.2, PR #663):* `/music/add` is built. `musicadd` in `design/mockups.html` draws its results and trim. Its error and empty states are `keepSlate` in `src/components/MusicSearch.tsx`, where *From Spotify* and *By hand* go beside *Save to inbox*. Its ceilings in `scripts/perf/budget.json` are `/watch/add`'s, as a placeholder: measure them.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses alone, which TASK-273, TASK-274, TASK-276 and TASK-277 prove; it draws TASK-274's add path. TASK-277's merge ticks 9.9):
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
- [ ] AC-2: Given a MusicBrainz search with no results, the screen shows *From Spotify*, *By hand* and *Save to inbox*; with results, it shows none of them.
- [ ] AC-3: In *From Spotify*, picking a stubbed artist lists its albums; the 5-track 22-minute single reads *EP*; changing it to *Single* and tapping *Add* sends `single`, shows a toast naming the album with Undo, and Undo removes it.
- [ ] AC-4: *By hand* with an empty title shows *Title is required* under the field and adds nothing; with a title, type and year it adds the album and the toast names it.
- [ ] AC-5: The add screen's new states meet the UX floor (`docs/04-design.md` § 10): loading, rate-limited and error drawn (a grey `×`), every control at least 44px at 360px in both themes, real controls with names, reduced motion honoured, and no axe violation; screenshots at each `ui.viewports` width.

## Out of scope

- The Spotify and by-hand writes and routes (TASK-274).
- The artist page, the album sheet and editing an album (TASK-276).
- 9.7's Spotify review list (TASK-247).

## Files likely touched

- `src/components/MusicSearch.tsx` — the two new paths in the empty and error states
- `src/components/MusicFromSpotify.tsx` (new), `src/components/MusicByHand.tsx` (new) — the pick list and the form
- `src/app/music/add/page.tsx` — the states, if the page holds them
- `design/mockups.html`, `design/mockups-index.md` — a redraw, if the screen departs from TASK-272's frames
- `test/e2e/music-add.spec.ts` — the ACs, Spotify stubbed at the route

## Verification

- Automated: `test/e2e/music-add.spec.ts` (the paths shown only on no results, the EP offer and its change, add and Undo, the form's error, axe at 360px light and dark); `npm run test:no-e2e`.
- Manual: `npm run dev`, search an artist MusicBrainz lacks → expected: *From Spotify*, *By hand* and *Save to inbox*; add one album from Spotify → expected: a toast with Undo, the album on the artist's page.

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
