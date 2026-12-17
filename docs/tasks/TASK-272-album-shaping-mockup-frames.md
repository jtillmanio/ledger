---
id: TASK-272
title: 9.9 Albums from Spotify or by hand, and in your order (1 of 6) — the mockup's frames
status: Ready
depends_on: [TASK-227]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-272 — 9.9 Albums from Spotify or by hand, and in your order (1 of 6) — the mockup's frames

## Goal

The mockup draws adding albums from Spotify and by hand, changing an album's type, adding one release, bringing back a hidden album, editing an album you added, picking an edition and reordering an artist's albums, at phone, tablet and desktop widths, so the parts that build them each have a frame to match first.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25 in `docs/06-tasklist.md`, after 9.7's TASK-245). Feature F-55. Its **Check:** is AC-1, verbatim (proposed by the 2026-12-17 intake; agreed when PR #501 merged).
- **Split, 1 of 6** (`workflow.splitPolicy: split`: design, columns and writes, a Spotify add path, two sets of screens and a scheduled refresh are more than one sitting, as 9.8 split). This part is the design (standing rule 6; the entry's *Design first* bullet). TASK-273 adds the columns and the shaping writes, TASK-274 the Spotify and by-hand adds, TASK-275 the add screen, TASK-276 the artist page and album sheet, and TASK-277 the weekly refresh; TASK-277's merge ticks 9.9.
- **Nothing is drawn yet.** The mediums review's music frames (C1–C20, `design/MR-C-Music-1.dc.html` and `-2`, D-177) predate D-246 and D-247. TASK-227 drew C1–C20 into `design/mockups.html` (`musicempty`, `musicdash`, `musicartist`, `musicalbum`, `musicrank`); this part draws beside them in their style: square covers (MR-D12), `--m-music` as the accent, D-178's navigation.
- **What the frames show** (D-246, D-247):
  - the add screen's error and empty-result states (C19) with *From Spotify* and *By hand* beside *Save to inbox*;
  - *From Spotify*: the artist's albums from Spotify, each with its type, year and track count, a single of 4 to 6 tracks under 30 minutes offered as *EP*, a type control before adding, and one tap to add;
  - *By hand*: title, type, release year, tracks optional;
  - the artist page (C9): the releases the type toggles leave out, each addable on its own; a *Not for me* album with *Bring back*; the to-listen albums in your order with a handle under a fine pointer and *Move to…* on touch and keyboard (as 9.4's ranker draws them, C15–C16);
  - the album sheet (C11): *Type* on any album; *Edition* on a MusicBrainz album, listing its releases; *Edit* on an album from Spotify or by hand; a source line (*From Spotify*, *Added by hand*).
- **Where to draw first** is a plan question: straight into `design/mockups.html`, or first in the design canvas (the Claude artifact the earlier reviews used), as 6.23 drew C1–C20.
- **How the mockup is laid out.** `design/mockups.html` is in `largeFiles`: print one screen with `powershell -NoProfile -File scripts/screen.ps1 <data-id>`. A new screen gets a `data-id` and a row in `design/mockups-index.md` with its line range and the part that builds it.
- `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` are protected (`protectedPaths`): read, never edited.
- Decisions: D-40, D-177, D-178, D-245, D-246, D-247. Design: `docs/04-design.md` § 10. The UX floor; `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses, which TASK-273 to TASK-277 prove; it draws what they build):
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
- [ ] AC-2: `design/mockups.html` has a frame at a phone width (360–412px), at 768px and at 1280px for each of: *From Spotify*, *By hand*, the artist page with the left-out releases, *Bring back* and the reorder, and the album sheet with *Type*, *Edition* and *Edit*; `scripts/screen.ps1 <data-id>` prints each.
- [ ] AC-3: *From Spotify* draws a single of 4 to 6 tracks offered as *EP* with its type control, and the album sheet draws the source line for an album from Spotify and one added by hand.
- [ ] AC-4: Each frame draws its empty and error states (Spotify finds no artist; Spotify fails; an artist with no left-out releases; an album with one edition) and every control at least 44px on the phone frames.
- [ ] AC-5: `design/mockups-index.md` has one row per new `data-id` with its line range and the part that builds it (TASK-275, TASK-276); no file under `protectedPaths` changes, and the frames use only tokens `src/app/globals.css` defines (no literal hex).

## Out of scope

- Any code (TASK-273 to TASK-277).
- Redrawing C1–C20 beyond the add screen's states, the artist page and the album sheet.
- The Spotify review list (9.7, TASK-247) and 9.8's lists (TASK-266).

## Files likely touched

- `design/mockups.html` — the new frames
- `design/mockups-index.md` — their rows

## Verification

- Automated: `test/e2e/mockup-tablet.spec.ts` and the mockup's own checks still pass with the new frames (`npm run verify:docs` names them); `npm run test:no-e2e`.
- Manual: `powershell -NoProfile -File scripts/screen.ps1 <data-id>` for each new frame → expected: the frame prints; open `design/mockups.html` at 360, 768 and 1280px → expected: each new frame drawn at each width.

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
