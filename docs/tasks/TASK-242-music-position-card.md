---
id: TASK-242
title: 9.6 Music dashboard and status (3 of 5) — Position: the discography over the album's tracks
status: Ready
depends_on: [TASK-241, TASK-197]
size: M
model: opus
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-242 — 9.6 Music dashboard and status (3 of 5) — Position: the discography over the album's tracks

## Goal

The dashboard draws where the album you're on sits: the artist's discography in release order, each album sized by its tracks and filled by what you've listened to, over that album's own tracks.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.6 Music dashboard and status (M25). Feature F-57. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 5.** TASK-241 drew the other slots and left Position's place.
- **Position is drawn, not counted** (`.claude/rules/ui.md`; `docs/04-design.md` § 5. The telescope): two rails, *Discography · release order* (cells sized by track count, measured against the release types you chose, studio albums by default) over the album's tracks (one cell per track: listened, next, skipped as the lens draws them). The discography rail is **grey**, not a hue (MR-Q11: one artist's rail has nothing to tell apart); fills are `--ready` (hard rule 6). The unit badge reads *tracks* (or the plan's word from frames C1–C5). The cell floor (14px phone, 16px desktop) and the `+N` overflow stub apply, as the telescope's do.
- **Built on watch's card** (8.7, TASK-197: the franchise → seasons telescope, `src/components/WatchPosition.tsx` or a shared telescope component, as its plan chose), so the geometry is reused, not redrawn. An album whose tracks haven't loaded draws the discography rail alone (the 1-rail variant, § 2.7).
- The reads are TASK-240's (the discography with track counts, the album's tracks); no new query unless the plan finds one missing.
- New browser specs carry the `music` area.
- Decisions: D-29, D-31, D-177 (MR-Q11, MR-D13). Design: C1, C4, C5; `design/Telescope Spec.dc.html`; `docs/04-design.md` § 5. The telescope.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-240 and TASK-243 prove them); it draws the dashboard's Position slot, part of the feel-pass screenshots, and TASK-244's merge ticks 9.6):
an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.
- [ ] AC-2: Given an artist with three studio albums of 8, 10 and 12 tracks, the first listened and the second in Now with 4 of 10 tracks listened, the discography rail draws three cells in release order, widths in proportion 8 : 10 : 12, the first filled, the second marked as here; the track rail draws 10 cells with 4 filled.
- [ ] AC-3: With *EPs* on for that artist, the discography rail adds the EPs in release order; with it off, they are not drawn.
- [ ] AC-4: No cell is narrower than 14px at 360px or 16px at 1280px; an artist with more albums than fit folds the rest into a `+N` stub; the rails' fills compute to `--ready` and the discography rail carries no `--t*` hue.
- [ ] AC-5: The card meets the UX floor (`docs/04-design.md` § 10. The UX floor): the position given in text for assistive tech (*album 2 of 3 · track 5 of 10*), loading drawn at its loaded size, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The other slots (TASK-241) and the status tabs (TASK-243).
- A hue per artist (MR-Q11: none).

## Files likely touched

- `src/components/MusicPosition.tsx` (new; or the shared telescope component TASK-197 built, as the plan says) — the card
- `src/app/music/page.tsx` — the slot
- `src/components/Skeleton.tsx` — the card's skeleton at its size
- `test/e2e/music-dashboard.spec.ts` — the ACs

## Verification

- Automated: `test/e2e/music-dashboard.spec.ts` (proportional cells, the EP toggle, the floor and stub, no hue); a unit test on the layout if the plan reuses the telescope's; `npm run test:no-e2e`.
- Manual: `npm run dev`, an artist with several albums and one in progress → expected: two rails, the current album marked, its tracks below.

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
