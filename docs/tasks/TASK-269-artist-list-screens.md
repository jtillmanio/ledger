---
id: TASK-269
title: 9.8 Artist lists by genre, Someday, and genres you approve (4 of 6) — the backlog, a list, Someday and Add from Someday on screen
status: Ready
depends_on: [TASK-267, TASK-268, TASK-233]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-269 — 9.8 Artist lists by genre, Someday, and genres you approve (4 of 6) — the backlog, a list, Someday and Add from Someday on screen

## Goal

You can see your genre lists together as the backlog, reorder one list, start its next artist, browse Someday by genre, and refill a list from Someday.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 4 of 6.** TASK-267 built the writes and reads, TASK-268 *Add from Someday*'s order; this part is their routes and screens. TASK-270 draws the genre screens; TASK-271 changes the dashboard and ticks 9.8.
- **The frames** are TASK-266's in `design/mockups.html` (the backlog, one list, Someday, *Add from Someday*; `design/mockups-index.md` names their `data-id`s), which win on layout and copy. The routes are the ones those frames name (presumably `/music/lists`, `/music/lists/[id]` and `/music/someday`).
- **Reorder is the one that exists:** `src/components/ReorderList.tsx` (handles with a fine pointer, *Move to…* on touch and keyboard, `REORDER_HELP`), as books' queues and shelves use it, and as 9.4's ranking does. *Start* is TASK-230's follow write to `listening`, which TASK-267 made take the artist off the list, with an Undo. Every write has an Undo (`.claude/rules/ui.md`).
- Artist rows link to `/music/artist/[id]` (TASK-233) and show the artist's approved genres as text.
- Routes inside the passcode gate (`src/proxy.ts`), as TASK-230's are; a page renders without calling MusicBrainz (product § Constraints).
- Decisions: D-242, D-245. Design: `docs/04-design.md` § 10. The UX floor; `.claude/rules/ui.md`. Hard rule 6.
- *From TASK-266 (9.8, PR #505):* the routes the frames name: D-178's *Artists* tab opens the backlog at `/music/lists`, with a *Lists · Someday* tab row; one list is `/music/lists/[id]`; Someday is `/music/someday`; *Add from Someday* is a sheet over the list. The ids are `musicbacklog`, `musiclist`, `musicsomeday` and `musicaddsomeday`. The ⋯ menu leaves out the moves a row can't make, as `ReorderList` does.
- *From TASK-272 (9.9, PR #515):* the mockup's own side list has no button for 9.8's seven screens (`musicbacklog`, `musiclist`, `musicsomeday`, `musicaddsomeday`, `musicgenre`, `musicgenremap`, `musicupnext`), so they print with `scripts/screen.ps1` but can't be opened in `design/mockups.html`. Add them under *Music* beside 9.9's five in this task's PR.
- *From TASK-231 (9.2, PR #663):* D-178's *Artists* tab isn't in `NAV_ITEMS` (`src/components/nav/items.ts`), because no screen was behind it; add it with `/music/lists`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the 360px clause: the list screen's controls are 44px in both themes with no axe violation, in `test/e2e/music-lists.spec.ts`. TASK-267 and TASK-268 prove the rest; TASK-271's merge ticks 9.8):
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
- [ ] AC-2: Given the Check's three artists, the backlog page shows *Metal* with B then A and B marked *next*, and the Someday page shows C alone; *Start* on B removes it from *Metal* on screen, and the toast's Undo puts B back first.
- [ ] AC-3: On a list, *Move to…* with the keyboard moves A above B and the page then reads A, B; reloading keeps that order.
- [ ] AC-4: *Add from Someday* on *Metal* lists Someday artists carrying *Metal* before those with no genre, and adding two puts them at the list's end in the order picked; Someday no longer lists them.
- [ ] AC-5: The backlog, a list and Someday meet the UX floor (`docs/04-design.md` § 10. The UX floor): empty states drawn (no lists yet; an empty list; Someday empty), loading at its loaded size, contrast in light and dark, controls at least 44px with names, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The genre suggestion and Settings' mapping screens (TASK-270).
- Up next's *Start next* and the Situation slot (TASK-271).
- Creating lists from MusicBrainz's genres (D-243, *not chosen*).

## Files likely touched

- `src/app/api/music/lists/route.ts` (new) — create, rename, add, move, remove, and their undos, over TASK-267's helpers
- `src/app/music/lists/page.tsx`, `src/app/music/lists/[id]/page.tsx`, `src/app/music/someday/page.tsx` (new), with `loading.tsx` — the screens
- `src/components/AddFromSomeday.tsx` (new) — the sheet
- `src/components/ReorderList.tsx` — reused, changed only if an artist row needs it
- `test/e2e/music-lists.spec.ts` (new) — the ACs and the Check's 360px clause

## Verification

- Automated: `test/e2e/music-lists.spec.ts` (core projects), `test/loading-states.test.tsx` with the new routes; `npm run test:no-e2e`.
- Manual: `npm run dev`, make *Metal*, put two followed artists on it, reorder, *Start* the first, Undo → expected: as AC-2 and AC-3 say, at 360px and 1280px.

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
