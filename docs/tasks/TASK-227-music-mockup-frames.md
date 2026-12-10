---
id: TASK-227
title: 9.0 Music in the shell, designed — the mockup's music frames and their index rows
status: Draft
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-227 — 9.0 Music in the shell, designed — the mockup's music frames and their index rows

## Goal

The mockup draws every music screen the later Phase 9 tasks build, at phone, tablet and desktop widths, so each of them has a frame to match before any code is written.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.0 Music in the shell, designed (M25 in `docs/06-tasklist.md`, first: a fourth medium changes the navigation every screen shares). Feature F-55. Depends on 6.25 (TASK-147, TASK-148, TASK-149, all Done). Its **Check:** is AC-1, verbatim. One task: one layer (the design files), so no split.
- **What is already settled.** The mediums review (6.23, TASK-126, D-177) drew music in `design/MR-C-Music-1.dc.html` and `design/MR-C-Music-2.dc.html`, frames C1–C20, listed in `docs/design-briefs/2026-11-mediums-handoff.md` and `design/STYLE_GUIDE.md` § 17.4 Music. Navigation for four and five media is D-178, which 6.25 built (the phone's medium button and *Switch medium* sheet, the tablet rail's well, the icon rail's menu, the sidebar's *Media* list). The media-bar decision the Check names is D-178's row in `docs/review/decisions.md`: this task cites it, and adds a decisions row only if the plan departs from it.
- **The screens the entry names**, each at phone, tablet and desktop: the `/music` dashboard in the five slots (C1 phone, C2 at 360px, C4 tablet, C5 desktop: Now with the album lens, MR-D13; Up next with *All · New*, MR-Q10; Position, the discography over the album's tracks, grey, MR-Q11; Situation *Artists to get into*; the rollup); `/music/artist/[id]` (C9 by year, C10 by *Favourites*, C12 desktop); the album sheet (C11); the song ranker (C13, C14, drawn as `thisorthat`); and the empty first screen, a search (C3, as watch's `watchempty` is). Album covers are square (MR-D12); the accent is `--m-music` (D-177, MR-D6).
- **The other C frames** (status C6–C8, the song list C15–C16, add C17–C19, the Spotify review C20) are what 9.2–9.7 build. Whether this task draws them into `design/mockups.html` as well, or indexes them against the boards for their own tasks to redraw (`ui.redrawFiles`), is a plan question; the Check needs the entry's screens only.
- **How the mockup is laid out.** `design/mockups.html` is in `largeFiles`: print one screen with `powershell -NoProfile -File scripts/screen.ps1 <data-id>`. A new screen gets a `data-id` and a row in `design/mockups-index.md` with its line range, the frames it comes from and the roadmap entry that builds it, as the *Nov 2026, mediums review (D-177)* section's rows do (its `— (new) music` row is replaced by the real ids).
- `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` are protected (`protectedPaths`): this task reads them and edits neither. `design/mockups.html` and `design/mockups-index.md` are not protected.
- Decisions: D-40, D-75, D-177, D-178. Design: `docs/04-design.md` § 9. The feel pass, § 12. The dashboards; `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
the mockup gains each screen at phone, tablet and desktop widths,
`design/mockups-index.md` lists them, and the media-bar decision is in the
decisions log.
- [ ] AC-2: `design/mockups.html` has a frame at a phone width (360–412px), at 768px and at 1280px for each of the five screens the entry names (the `/music` dashboard, the artist page, the album sheet, the song ranker, the empty first screen), each matching its C frame's slots and copy (C1–C5, C9–C14), with square album covers and `--m-music` as the accent; `scripts/screen.ps1 <data-id>` prints each.
- [ ] AC-3: `design/mockups-index.md` has one row per new `data-id` with its line range, its C frames and the roadmap entry that builds it (9.2–9.7), and the `— (new) music` row in *Nov 2026, mediums review (D-177)* points at those ids; every C frame from C1 to C20 is named in some row.
- [ ] AC-4: The music rows cite D-178 for the four-media navigation, and the frames draw the phone bar as D-178 does (*Ledger* and the current medium as a button), not as a four-tab media bar.
- [ ] AC-5: No file under `protectedPaths` changes, and the mockup's frames use only tokens that `src/app/globals.css` defines (no literal hex): `git diff --stat main` names only `design/mockups.html`, `design/mockups-index.md` and this task's file.

## Out of scope

- Any code: music joins the navigation with its first route (9.2, TASK-231), and `/music` becomes the dashboard in 9.6 (TASK-241).
- Changing the MR boards, `design/tokens.css` or `design/STYLE_GUIDE.md` (protected; changes come from the design tool).
- Games' frames (10.0).

## Files likely touched

- `design/mockups.html` — the music frames (new `data-id`s)
- `design/mockups-index.md` — their rows, replacing `— (new) music`

## Verification

- Automated: `npm run verify:docs` (a design-and-docs branch; no test reads `design/mockups.html` today, so the plan says whether a check that each index row's range prints a frame is worth adding).
- Manual: `powershell -NoProfile -File scripts/screen.ps1 <each new data-id>` → expected: a frame at each width; open `design/mockups.html` in a browser at 360px, 768px and 1280px → expected: the five screens drawn, light and dark.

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
