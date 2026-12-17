---
id: TASK-227
title: 9.0 Music in the shell, designed — the mockup's music frames and their index rows
status: Review
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: a50e99d9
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
- **AC-2 and AC-5 amended by the owner at plan approval (2026-12-17).** The mockup's own frames replace 768px and 1280px (every tablet frame is 834px, the desktop frame 1120px with the sidebar; new frame types would break what the mockup's tests assume). AC-5 names the three files the copy-pass check, the tablet spec and the new test need. C6–C8 and C15–C20 are indexed, not drawn: their own tasks cite them and redraw the mockup.
- Decisions: D-40, D-75, D-177, D-178. Design: `docs/04-design.md` § 9. The feel pass, § 12. The dashboards; `.claude/rules/ui.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
the mockup gains each screen at phone, tablet and desktop widths,
`design/mockups-index.md` lists them, and the media-bar decision is in the
decisions log.
- [x] AC-2: `design/mockups.html` has a frame at a phone width (390 or 360px), at the mockup's 834px tablet and at its desktop frame (1120px, with the sidebar) for each of the five screens the entry names (the `/music` dashboard, the artist page, the album sheet, the song ranker, the empty first screen), each matching its C frame's slots and copy (C1–C5, C9–C14), with square album covers and `--m-music` as the accent; `scripts/screen.ps1 <data-id>` prints each.
- [x] AC-3: `design/mockups-index.md` has one row per new `data-id` with its line range, its C frames and the roadmap entry that builds it (9.2–9.7), and the `— (new) music` row in *Nov 2026, mediums review (D-177)* points at those ids; every C frame from C1 to C20 is named in some row.
- [x] AC-4: The music rows cite D-178 for the four-media navigation, and the frames draw the phone bar as D-178 does (*Ledger* and the current medium as a button), not as a four-tab media bar.
- [x] AC-5: No file under `protectedPaths` changes, and the mockup's frames use only tokens that `src/app/globals.css` defines (no literal hex): `git diff --stat main` names only `design/mockups.html`, `design/mockups-index.md`, `docs/review/copy-pass.md`, `test/e2e/mockup-tablet.spec.ts`, `test/mockup-music.test.ts` and this task's file.

## Out of scope

- Any code: music joins the navigation with its first route (9.2, TASK-231), and `/music` becomes the dashboard in 9.6 (TASK-241).
- Changing the MR boards, `design/tokens.css` or `design/STYLE_GUIDE.md` (protected; changes come from the design tool).
- Games' frames (10.0).

## Files likely touched

- `design/mockups.html` — the music frames (new `data-id`s)
- `design/mockups-index.md` — their rows, replacing `— (new) music`
- `docs/review/copy-pass.md` — the five ids under *Not built*
- `test/e2e/mockup-tablet.spec.ts` — music frames may list four media
- `test/mockup-music.test.ts` — new

## Verification

- Automated: `npm run verify:docs` (a design-and-docs branch; no test reads `design/mockups.html` today, so the plan says whether a check that each index row's range prints a frame is worth adding).
- Manual: `powershell -NoProfile -File scripts/screen.ps1 <each new data-id>` → expected: a frame at each width; open `design/mockups.html` in a browser at 360px, 834px and desktop → expected: the five screens drawn, light and dark.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- When music joins the navigation (9.2), the other frames' bars, wells and sidebars gain Music, and `test/e2e/mockup-tablet.spec.ts`'s media list becomes four for every frame, not only music's (approved at plan). No decisions row: the frames follow D-178 → `docs/tasks/TASK-231-music-add-screen.md` § Context
- C17–C19 (add) are not drawn in the mockup → `docs/tasks/TASK-231-music-add-screen.md` § Context
- No board frame or 9.0–9.7 task was found that builds the *Artists* screen D-178 puts in music's navigation; 9.8 is the likely home → `docs/tasks/TASK-231-music-add-screen.md` § Context
- C15–C16 (the song list) are not drawn in the mockup → `docs/tasks/TASK-237-ranked-songs-list.md` § Context
- C6–C8 (music status) are not drawn in the mockup → `docs/tasks/TASK-243-music-status-tabs.md` § Context
- C20 (the Spotify review) is not drawn in the mockup → `docs/tasks/TASK-247-spotify-review-screen.md` § Context
- `scripts/screen.ps1 bdash` stops at that screen's first inner `</section>` and prints 22 lines of it (on `main` before this task; no other screen does) → not tracked: only that one screen, readable directly from `design/mockups.html`; a `fix/` branch if the owner wants it

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved by the owner 2026-12-17, with AC-2 and AC-5 amended (see Context). Worktree `.claude/worktrees/music-mockup-frames`, branch `task/9.0-music-mockup-frames`.

1. **Test first.** New `test/mockup-music.test.ts` (vitest, reads the files as text). For each of the five screens: a phone, tablet and desktop frame exist, each marked as music; each frame carries its C frame's key copy, square covers and no literal hex; the phone bar reads *Ledger* · Music button · search · gear (D-178, not a four-tab media bar). The index rows give a line range, C frames, a 9.x entry and D-178, and C1–C20 each appear in some row. It fails before the change.
2. **Mockup CSS.** Music joins the two medium-accent rules (`--m-music`). Add a square cover (MR-D12) and the album lens's dashed "skipped" cell. Tokens only.
3. **The five screens**, drawn light (the mockup's theme toggle gives dark):
   - `musicdash`: phone (C1, C1s), 360 (C2), tablet (C4), desktop (C5)
   - `musicempty`: phone (C3); tablet and desktop from the review's rule for empty first screens (STYLE_GUIDE § 17.6)
   - `musicartist`: phone by year (C9), phone by *Favourites* (C10), tablet (the list rule from E14), desktop (C12)
   - `musicalbum`: phone (C11); tablet as a 640px sheet over the artist page (E12); desktop as `bookdetail` draws it
   - `musicrank`: phone (C13), phone resuming (C14); tablet and desktop as `thisorthat` draws them
   On music frames the navigation lists Comics · Books · Watch · Music, as D-178 lays out four media; Games stays out until 10.0.
4. **`design/mockups-index.md`.** Five rows in the main table; the `— (new) music` row points at those ids. C6–C8 and C15–C20 are named against the tasks that build them (TASK-243, TASK-237, TASK-230/231, TASK-247).
5. **`docs/review/copy-pass.md`.** Five lines under *Not built* (`copy-pass.test.ts` fails on any index id not listed there).
6. **`test/e2e/mockup-tablet.spec.ts`.** It fails today on any bar, rail or sidebar naming a fourth medium; let music frames list four media. No new browser tests.
7. **Verify.** `npm run verify:docs`, the two specs, `scripts/screen.ps1` for each id, and the mockup in a browser at 360, 834 and desktop, light and dark.

Six files: the task file and the two design files AC-5 always named, plus `docs/review/copy-pass.md`, the spec and the new test. No code, no schema, nothing under `protectedPaths`.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (a first run from a lowercase `c:\` drive failed every file: the shell, not the code)
- Spec R1 CHANGES (one Follow-ups bullet without a destination; every AC PASS)
- Audit R1 CHANGES (AC-1, AC-2, AC-5 UNPROVEN: blank frames passed) → R2 PASS (27 of 27 mutations fail)
- Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
