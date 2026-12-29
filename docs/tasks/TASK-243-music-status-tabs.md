---
id: TASK-243
title: 9.6 Music dashboard and status (4 of 5) — /music/status: In flight · Up next · Done
status: Ready
depends_on: [TASK-240, TASK-241, TASK-198]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-243 — 9.6 Music dashboard and status (4 of 5) — /music/status: In flight · Up next · Done

## Goal

Music has the same status screen as every other medium: what you're in the middle of (albums started and artists you're listening to), what's up next, and what you've listened to, by year.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.6 Music dashboard and status (M25). Feature F-57. Its **Check:** is AC-1, verbatim.
- **Split, 4 of 5.** TASK-240 built the tabs' reads.
- **Every medium has a status screen with the same three tabs** (`.claude/rules/ui.md`): `/music/status`, *In flight · Up next · Done*, in that order and under those names, each tab's count equal to its rows; nothing about them is stored. Built on the shared tabs (`src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts`) as watch's (8.8, TASK-198) is.
- **The frames** (`design/MR-C-Music-1.dc.html`): C6 In flight (albums started, then *Artists · listening*, MR-D15); C7 Up next (*Continue* then *New*, D-245, which replaced the frame's *oldest added first* on 2026-12-17; *All · New*, *Added from your Spotify follows* under a synced album once 9.7 lands: not drawn here); C8 Done by year with *Stopped* (skipped albums) collapsed. Rows have square covers (MR-D12), status as glyph plus text, the artist linked; each opens the album sheet (TASK-233).
- **Navigation**: the *Status* item TASK-231 left disabled is enabled (`src/components/nav/items.ts`).
- **Empty slates**: each tab's empty state has one action (*Follow an artist*, *Open Up next*, …); if the mockup lacks music's, draw them (`ui.redrawFiles`), as TASK-198 did watch's.
- New browser specs carry the `music` area.
- Decisions: D-109, D-177 (MR-D12, MR-D15, MR-Q10). Design: C6–C8; mockup `status`.
- *From TASK-227 (9.0, PR #499):* C6–C8 (music status) are not in the mockup; redraw them from the boards.
- *Settled in the lanes PR, so don't ask again:* C6 to C8: the boards are the approved drawing. Copy these frames into the mockup in this PR; there is no drawing to wait for.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser on the test database: an album with one listen is in Done, not Up next; an artist followed as `listening` with two albums to listen shows in In flight and both albums in Up next; tab counts equal row counts; and the feel-pass screenshots. TASK-244's merge ticks 9.6):
an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.
- [ ] AC-2: Each tab's count in its label equals the rows it lists, for a fixture with albums in all three tabs and one skipped.
- [ ] AC-3: Done groups listened albums by the year of their listen, newest first; a skipped album is only under *Stopped*, collapsed, and opening it shows it.
- [ ] AC-4: *Status* in the navigation goes to `/music/status` at 360px (tab row) and 1280px (sidebar).
- [ ] AC-5: `/music/status` meets the UX floor (`docs/04-design.md` § 10. The UX floor): each tab's empty state with one action, loading skeleton and error drawn, tabs a real tablist with names, rows ≥ 44px on a phone, status as glyph plus text, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- `/progress`'s music rows (TASK-244).
- *Added from your Spotify follows* and *Coming* rows (9.7, TASK-247).

## Files likely touched

- `src/app/music/status/page.tsx` (new), `src/app/music/status/loading.tsx` (new) — the tabs
- `src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts` — album and artist rows
- `src/components/nav/items.ts` — *Status* enabled
- `design/mockups.html` § `status`, `design/mockups-index.md` — music's empty slates, if missing
- `test/e2e/music-status.spec.ts` (new) — the Check's browser clauses and the ACs

## Verification

- Automated: `test/e2e/music-status.spec.ts` (the Check's fixture, counts equal rows, *Stopped*, the nav item); `npm run test:no-e2e`.
- Manual: `npm run dev`, open `/music/status` → expected: three tabs with counts, each row opening its album.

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
