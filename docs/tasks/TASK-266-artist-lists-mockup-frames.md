---
id: TASK-266
title: 9.8 Artist lists by genre, Someday, and genres you approve (1 of 6) — the mockup's frames
status: Draft
depends_on: [TASK-227]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-266 — 9.8 Artist lists by genre, Someday, and genres you approve (1 of 6) — the mockup's frames

## Goal

The mockup draws the genre lists, the backlog, Someday, *Add from Someday*, the genre suggestion and the genre mapping at phone, tablet and desktop widths, so the parts that build them each have a frame to match first.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 Artist lists by genre, Someday, and genres you approve (M25 in `docs/06-tasklist.md`, after 9.6). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 6** (`workflow.splitPolicy: split`: design, tables and writes, genre suggestions, two sets of screens and a dashboard change are more than one sitting, as 9.0–9.6 split). This part is the design (standing rule 6: design first, the entry's *Design first* bullet). TASK-267 builds the tables and the list writes, TASK-268 the genre suggestions, TASK-269 the list screens, TASK-270 the genre screens, and TASK-271 Up next's *Start next* and the Situation slot; TASK-271's merge ticks 9.8.
- **Nothing is drawn yet.** The mediums review's music frames (C1–C20, `design/MR-C-Music-1.dc.html` and `-2`, D-177) predate D-242 and draw no lists, no Someday and no genres. TASK-227 draws C1–C20 into `design/mockups.html`; this part draws beside its frames in their style: square covers (MR-D12), `--m-music` as the accent, D-178's navigation.
- **What the frames show** (D-242, D-243, D-245):
  - the backlog: every genre list in its order, its first artist marked *next*, each list a link to its own screen;
  - one list: its artists in order, a handle with a fine pointer and *Move to…* on touch and keyboard (as 9.4's ranker draws them, C15–C16), *Add from Someday*, and *Start* on an artist;
  - Someday: followed artists on no list, filterable by genre, with *Put on a list*;
  - *Add from Someday*: the Someday artists carrying the list's genre, then those with no approved genre, picked into the list's end;
  - the genre suggestion: on adding an artist (beside C17–C18) and on the artist page (C9, C12), MusicBrainz's suggestion with *Accept* and a hand pick, and nothing stored until then;
  - Settings' mapping: the MusicBrainz genres on your artists that have no mapping, each mapped to one of your genres once or ignored;
  - the `/music` dashboard's Up next with *Continue*, *New* and *Start next* (D-245), and Situation's *Artists to get into* as each list's next artist.
- **Where to draw first** is a plan question: straight into `design/mockups.html`, or first in the design canvas (the Claude artifact the earlier reviews used), as 6.23 drew C1–C20.
- **How the mockup is laid out.** `design/mockups.html` is in `largeFiles`: print one screen with `powershell -NoProfile -File scripts/screen.ps1 <data-id>`. A new screen gets a `data-id` and a row in `design/mockups-index.md` with its line range and the roadmap entry that builds it.
- `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` are protected (`protectedPaths`): read, never edited.
- Decisions: D-40, D-177, D-178, D-242, D-243, D-245. Design: `docs/04-design.md` § 10. The UX floor, § 12. The dashboards; `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses, which TASK-267 to TASK-271 prove; it draws what they build):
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
- [ ] AC-2: `design/mockups.html` has a frame at a phone width (360–412px), at 768px and at 1280px for each of: the backlog, one list, Someday, *Add from Someday*, the genre suggestion and Settings' genre mapping; `scripts/screen.ps1 <data-id>` prints each.
- [ ] AC-3: The music dashboard's frames show Up next as *Continue*, *New*, *Start next* (D-245) and Situation as each list's next artist, either redrawn in place or as a variant frame named in the index.
- [ ] AC-4: Each frame draws its empty state (no lists yet; Someday empty; no suggestion because MusicBrainz has no genre or failed) and every control at least 44px on the phone frames.
- [ ] AC-5: `design/mockups-index.md` has one row per new `data-id` with its line range and the part that builds it (TASK-269, TASK-270, TASK-271); no file under `protectedPaths` changes, and the frames use only tokens `src/app/globals.css` defines (no literal hex).

## Out of scope

- Any code (TASK-267 to TASK-271).
- Redrawing C1–C20 beyond Up next and Situation (TASK-227's).
- Song ranking frames (9.4) and the Spotify review (9.7).

## Files likely touched

- `design/mockups.html` — the new frames
- `design/mockups-index.md` — their rows

## Verification

- Automated: `npm run verify:docs`.
- Manual: `powershell -NoProfile -File scripts/screen.ps1 <each new data-id>` → expected: a frame at each width; open `design/mockups.html` at 360px, 768px and 1280px → expected: the screens drawn, light and dark.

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
