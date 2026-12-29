---
id: TASK-241
title: 9.6 Music dashboard and status (2 of 5) — /music becomes the dashboard: Now with the album lens, Up next, artists to get into, the year
status: Ready
depends_on: [TASK-240, TASK-231, TASK-196]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-241 — 9.6 Music dashboard and status (2 of 5) — /music becomes the dashboard: Now with the album lens, Up next, artists to get into, the year

## Goal

Opening Music shows the album you're on, with a cell per track and one tap to mark it listened, the albums to listen to next, the artists you mean to get into, and the year's listening, in the same five slots as every other dashboard.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.6 Music dashboard and status (M25). Feature F-57. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 5.** TASK-240 built the reads; TASK-242 draws Position, which this part leaves a placeholder for.
- **The slots** (D-40, `.claude/rules/ui.md`: now → next with a control → position → situation → rollup → thumb bar; frames C1, C2 at 360px, C4 tablet, C5 desktop in `design/MR-C-Music-1.dc.html`, and TASK-227's mockup frames): **Now** is the only large thing (`--r-hero`), led by the square cover (MR-D12), *Up now*, the album in Newsreader, the artist (a link to `/music/artist/[id]`) and year, length in mono, and the **album lens**: one cell per track, listened `--ready`, the next ringed `--brand` with `--halo`, skipped the dashed inset (grey, never red; MR-D13), with *6 of 11 listened · 1 skipped · next: …*. **Up next** a shelf of square covers in D-245's order (*Continue*, then *New*; it replaced *oldest added first* on 2026-12-17, and wins over a frame drawn before it), *All · New* (MR-Q10), no Reorder; each opens the album sheet and writes nothing. **Situation** *Artists to get into*. **Rollup** albums · new artists · relistens, and *Review N parked →* while the parked review is due (D-182, TASK-234). The design for `--art` (a cover's ambient tone) applies, switchable.
- **The thumb bar** (`src/components/ThumbBar.tsx`): slot 1 *Mark <album> listened* (the album named, never a position; TASK-232's write, which marks the unmarked tracks, MR-Q9), slot 2 *+ Add*; on the desktop the same verbs sit in the page header, primary last (ui.md). Watch's reconciliation of the search slot with D-178 (TASK-196) applies here.
- **The first run** (TASK-231's search, frame C3) stays: with nothing followed, `/music` shows it instead of the slots. *Status* in the navigation stays disabled until TASK-243.
- **Nothing red** on a dashboard (hard rule 6); every meter fills with `--ready`.
- New browser specs carry the `music` area.
- Decisions: D-40, D-177 (MR-D12, MR-D13, MR-Q10), D-178, D-182. Design: C1–C5; `docs/04-design.md` § 12. The dashboards; `design/STYLE_GUIDE.md` § 14 and § 17.4 Music.
- *From TASK-231 (9.2, PR #663):* `/music` is the first run's search whether or not an artist is followed; only its examples go once one is (`musicFollowsAny` in `src/db/music-queries.ts`). The slots replace it for a followed artist. `test/e2e/shell.spec.ts` lets `/music` have no thumb bar: take that exemption out when the bar is there. `/music`'s ceilings in `scripts/perf/budget.json` are `/watch/add`'s, as a placeholder: measure them.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the feel-pass screenshots of `/music`. TASK-240 proves the reads, TASK-243 the tabs; TASK-244's merge ticks 9.6):
an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.
- [ ] AC-2: Given an 11-track album with tracks 1–6 listened and track 7 skipped, Now shows 11 lens cells (6 filled, 1 dashed, track 8 ringed) and *6 of 11 listened · 1 skipped*, and the thumb bar reads *Mark <album> listened*; pressing it fills cells 8–11, keeps 7 dashed, and shows a toast with Undo.
- [ ] AC-3: Up next lists to-listen albums in D-245's order (TASK-240's AC-2); *New* keeps only those released in the last 90 days; tapping an album opens its sheet and writes nothing.
- [ ] AC-4: With nothing followed, `/music` shows the first-run search, not the slots; with an artist followed and nothing started, Now offers the first Up next album, as the plan words it, never an empty card.
- [ ] AC-5: The dashboard meets the UX floor (`docs/04-design.md` § 10. The UX floor): empty, loading skeleton at the loaded size and error drawn, no computed colour equal to `--danger`, every verb a real button with a name (≥ 44px in the thumb bar), each lens cell's state given in text for assistive tech, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The Position card (TASK-242), the status tabs (TASK-243) and `/progress` (TASK-244).
- A stored Up next order (MR-Q10).

## Files likely touched

- `src/app/music/page.tsx`, `src/app/music/loading.tsx` — the dashboard and its skeleton
- `src/components/MusicNow.tsx` (new), `src/components/AlbumLens.tsx` (new) — Now and the lens
- `src/components/QueueShelf.tsx` — square covers, if the shelf needs it
- `src/components/ThumbBar.tsx` — music's verbs
- `test/e2e/music-dashboard.spec.ts` (new) — the ACs and screenshots

## Verification

- Automated: `test/e2e/music-dashboard.spec.ts` (the lens, the mark and Undo, Up next's order and *New*, the first run); `test/loading-states.test.tsx` with `/music`; `npm run test:no-e2e`.
- Manual: `npm run dev`, follow an artist, listen to half an album → expected: Now shows the lens; press the thumb bar → expected: the album listened, a toast with Undo.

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
