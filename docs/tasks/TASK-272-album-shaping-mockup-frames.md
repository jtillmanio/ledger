---
id: TASK-272
title: 9.9 Albums from Spotify or by hand, and in your order (1 of 6) — the mockup's frames
status: Review
depends_on: [TASK-227]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 06ba63aa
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses, which TASK-273 to TASK-277 prove; it draws what they build):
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
- [x] AC-2: `design/mockups.html` has a frame at a phone width (360–412px), at 768px and at 1280px for each of: *From Spotify*, *By hand*, the artist page with the left-out releases, *Bring back* and the reorder, and the album sheet with *Type*, *Edition* and *Edit*; `scripts/screen.ps1 <data-id>` prints each.
- [x] AC-3: *From Spotify* draws a single of 4 to 6 tracks offered as *EP* with its type control, and the album sheet draws the source line for an album from Spotify and one added by hand.
- [x] AC-4: Each frame draws its empty and error states (Spotify finds no artist; Spotify fails; an artist with no left-out releases; an album with one edition) and every control at least 44px on the phone frames.
- [x] AC-5: `design/mockups-index.md` has one row per new `data-id` with its line range and the part that builds it (TASK-275, TASK-276); no file under `protectedPaths` changes, and the frames use only tokens `src/app/globals.css` defines (no literal hex).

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

- *By hand* needs an artist: the frame has an *Artist* field filled from the search, and TASK-274's by-hand route names only title, type, year and tracks; the first *Add* from Spotify also follows the artist, its Undo taking back both (approved at plan) → docs/tasks/TASK-274-album-add-from-spotify-or-hand.md § Context
- The add frames' ids, places and which button is primary in each state (approved at plan) → docs/tasks/TASK-275-music-add-spotify-and-by-hand-screen.md § Context
- The artist page's and sheet's ids and places; *Everything else*, where skipped and parked albums go; *Move to…* is the ⋯ menu, as `ReorderList` and 9.8 draw it; *Missing an album?* on the artist page (approved at plan) → docs/tasks/TASK-276-artist-albums-shaping-screens.md § Context
- *Edit*'s cover is drawn as a pasted link, and *Your marks follow each song* waits on TASK-273's question 2: questions for the plan that builds them → docs/tasks/TASK-276-artist-albums-shaping-screens.md § Context
- 9.8's seven screens have no button in the mockup's own side list, so they can't be opened there (approved at plan) → docs/tasks/TASK-269-artist-list-screens.md § Context
- `musicartist`'s *2 / 7* counts the *Not for me* album, which `artist_progress` leaves out → docs/tasks/TASK-233-artist-page-and-album-sheet.md § Context
- 50 rows of `design/mockups-index.md` had line ranges that were already off before this task; only the 17 exact ones were refreshed → not tracked: `scripts/screen.ps1` finds a screen by its id, and the tests hold the music, copies and planning rows
- The 44px, overflow and axe pass over the frames was a one-off script, not committed → not tracked: growing the browser suite is the owner's call, as TASK-266 left it

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved by the owner 2026-12-19 ("approve plan with recommendations"). Worktree `.claude/worktrees/task-272`, branch `task/9.9-album-shaping-mockup-frames`.

**Recommendations taken at approval**

1. **AC-2's 768px and 1280px are the mockup's 834px tablet and 1120px desktop frames** (`data-w="tab"`, `data-w="desk"`), as the owner amended TASK-227's AC-2 and TASK-266 followed. Phones are 390px (`phone`), and the artist page is also drawn at 360px (`p360`), the width the Check measures.
2. **Draw straight into `design/mockups.html`** (the Context's plan question), as TASK-266 did.
3. **New variant screens, not redraws**: `musicartist` and `musicalbum` are what 9.3 (TASK-233) builds first, so 9.9's additions are their own screens, and the two rows and notes point at them. `musicadd` stays free for TASK-231's C17–C18.
4. **Spotify frames use an invented artist and albums** (D-246: the repo is public and Spotify's data is never published).
5. ***Move to…* is the ⋯ menu** (*Move to top · Move up · Move down*), as `ReorderList` builds it and 9.8's frames draw it, not C15's number sheet: an artist has a handful of to-listen albums, not 212 songs.

**Steps**

1. **Test first.** `test/mockup-album-shaping.test.ts` (vitest, the files as text, modelled on `test/mockup-artist-lists.test.ts`): each screen's phone, tablet and desktop frames, key copy, empty and error states, the 44px rule, tokens only, square covers, the phone bar, the index rows and their line ranges.
2. **Mockup CSS**: a `/* ══ Task 9.9 — albums your way` block after 9.8's, tokens only. Phone controls take 9.8's `.al` 44px rule; the block adds inputs to it.
3. **The screens**, after `musicupnext`, light (the theme toggle gives dark), each with notes and a button in the mockup's side list:
   - `musicaddmissing`: `/music/add` when MusicBrainz has nothing and when it fails (C19), with *From Spotify*, *By hand*, *Save to inbox*.
   - `musicfromspotify`: pick the artist; their albums with type, year and track count, a 5-track 22-minute single offered as *EP*, the type control, *Add*, the toast with Undo; loading, none found, busy, failed.
   - `musicbyhand`: artist, title, type, release year, tracks optional; the blank form, its field error.
   - `musicorder`: the artist page's *To listen* in your order (handle on the desktop, ⋯ everywhere), the releases the toggles leave out with *Add to To listen*, *Not for me* with *Bring back*; nothing left out; nothing to listen to.
   - `musicalbumedit`: the album sheet: *Type* and its menu, *Edition* and its releases, *Edit* on an album from Spotify or by hand, the source line; one edition, editions loading, busy, failed.
4. **`design/mockups-index.md`**: a row per id; the two C-frame rows and the review table's music row name the new ids; the ranges that were exact are refreshed.
5. **`docs/review/copy-pass.md`**: the five ids under *Not built* (`test/copy-pass.test.ts`).
6. **Verify**: the new test, the other mockup tests, `test/e2e/mockup-tablet.spec.ts`, `verify.full`, `scripts/screen.ps1` on each id, and a one-off browser pass over every new frame (44px, overflow, axe, light and dark), not committed.

**Files**: `design/mockups.html`, `design/mockups-index.md` (listed); `docs/review/copy-pass.md`, `test/mockup-album-shaping.test.ts` (not listed: the copy-pass test needs the first, the merge rule the second); follow-up notes in TASK-269, TASK-274, TASK-275, TASK-276; this file. Nothing under `protectedPaths`, no app code.

**Test strategy**: AC-1 none (TASK-273 to TASK-277). AC-2 to AC-5: `test/mockup-album-shaping.test.ts`, with the 44px also measured once in a browser.

**Risks**: another branch adding to the mockup takes a plain append conflict and refreshed ranges.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(1: `mockup-tablet.spec.ts`, `--danger` after the tablet CSS) → R2 PASS → R3 PASS (after the spec review's fixes) → R4 PASS (rebased on main after #512 and #514)
- Spec R1 CHANGES REQUIRED (9 findings: ratings out of 10, skipped and parked albums with no place, a clashing album name, and six smaller) → R2 APPROVE
- Audit R1 PASS (51 of 51 fail on the base, pass on the branch)
- Schema, UI: n/a (no data layer, `ui: false`); 74 frame renders measured once in a browser, no findings

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
