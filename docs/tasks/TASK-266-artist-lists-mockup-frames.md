---
id: TASK-266
title: 9.8 Artist lists by genre, Someday, and genres you approve (1 of 6) — the mockup's frames
status: Review
depends_on: [TASK-227]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 4ee90cca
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses, which TASK-267 to TASK-271 prove; it draws what they build):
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
- [x] AC-2: `design/mockups.html` has a frame at a phone width (360–412px), at 768px and at 1280px for each of: the backlog, one list, Someday, *Add from Someday*, the genre suggestion and Settings' genre mapping; `scripts/screen.ps1 <data-id>` prints each.
- [x] AC-3: The music dashboard's frames show Up next as *Continue*, *New*, *Start next* (D-245) and Situation as each list's next artist, either redrawn in place or as a variant frame named in the index.
- [x] AC-4: Each frame draws its empty state (no lists yet; Someday empty; no suggestion because MusicBrainz has no genre or failed) and every control at least 44px on the phone frames.
- [x] AC-5: `design/mockups-index.md` has one row per new `data-id` with its line range and the part that builds it (TASK-269, TASK-270, TASK-271); no file under `protectedPaths` changes, and the frames use only tokens `src/app/globals.css` defines (no literal hex).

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

- The frames draw *+ New list* (a list is a new genre of yours), but no 9.8 part names the write that creates, renames or deletes a list (approved at plan) → docs/tasks/TASK-267-artist-lists-schema-and-writes.md § Context
- The routes the frames name: the *Artists* tab opens the backlog at `/music/lists` (*Lists · Someday*), `/music/lists/[id]`, `/music/someday`, *Add from Someday* a sheet; the ⋯ menu leaves out impossible moves as `ReorderList` does (approved at plan) → docs/tasks/TASK-269-artist-list-screens.md § Context
- The mapping's route the frames name, `/settings/music-genres`, and the suggestion's place on the add screen and the artist page (approved at plan) → docs/tasks/TASK-270-artist-genre-screens.md § Context
- `musicdash` keeps 9.0's Up next and Situation; the variant `musicupnext` draws D-245's, and the part that builds it redraws `musicdash` from it (approved at plan) → docs/tasks/TASK-271-music-start-next.md § Context
- The 44px check is static (the `.al` rule and class); the computed sizes were measured once by a script not committed, since growing the browser suite is the owner's call → not tracked: accepted as is (test audit R1, non-blocking)
- The dashboard variant's new slots sit below the fold of its phone frames, as 9.0's dashboard frames do → not tracked: the frames scroll, as every dashboard frame in the mockup does

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved by the owner 2026-12-18 ("approve plan with recommendations"), with AC-2's widths read as the mockup's own frames (recommendation 1). Worktree `.claude/worktrees/task-266`, branch `task/9.8-artist-lists-mockup-frames`.

**Recommendations taken at approval**

1. **AC-2's 768px and 1280px are the mockup's 834px tablet and 1120px desktop frames** (`data-w="tab"`, `data-w="desk"` with the sidebar), as the owner amended TASK-227's AC-2 on 2026-12-17: new frame types would break what `test/e2e/mockup-tablet.spec.ts` and the music test assume. The phone frames are 390px (`phone`) and, for the list screen the Check measures, 360px (`p360`).
2. **Draw straight into `design/mockups.html`**, not the canvas first (the Context's plan question): C1–C20's style is already in the mockup since TASK-227, and the canvas copy would come back to the repo anyway (D-1).
3. **The dashboard change is a variant screen, `musicupnext`**, not `musicdash` redrawn in place (AC-3 allows either): `test/mockup-music.test.ts` pins `musicdash`'s 9.0 copy, and TASK-271 redraws `musicdash` when it builds the variant. `musicdash`'s notes and index row point at it.
4. **Routes the frames name**: the *Artists* tab (D-178) opens the backlog at `/music/lists`, with a *Lists · Someday* tab row; one list `/music/lists/[id]`; Someday `/music/someday`; *Add from Someday* a sheet over the list; the mapping `/settings/music-genres`, a Settings sub-page as `calibre` is. Every id starts `music` (the tablet spec keys on it) and is `[a-z]+` (the copy-pass test).

**Steps**

1. **Test first.** New `test/mockup-artist-lists.test.ts` (vitest, the files as text, modelled on `test/mockup-music.test.ts`). For each of the seven new screens: a phone (390 or 360), a tablet and a desktop frame, each `data-medium="music"`, the tablet's rail and the desktop's sidebar; the screen's key copy and its empty state's copy; square covers only; the phone bar as D-178 draws it; tokens only (every `var(--x)` defined in `src/app/globals.css`), no literal hex, no `--danger`; phone-frame controls are classes the 9.8 CSS block holds at 44px. Index rows: a line range, the task that builds it (TASK-269, TASK-270, TASK-271), its decision (D-242, D-243, D-245). `musicdash`'s row and notes name `musicupnext`. It fails before the change.
2. **Mockup CSS**, a `/* ══ Task 9.8 — artist lists` block after 9.0's: list rows with the *next* marker, the handle and ⋯, genre text, the suggestion card, the mapping row, the pick rows, and 44px controls on the phone frames. Tokens only.
3. **The seven screens**, inside the MUSIC markers after `musicempty`, drawn light (the theme toggle gives dark), each with notes:
   - `musicbacklog`: the lists together, each list's artists in order, the first marked *next*, each list a link; *+ New list*. Phone, 834, desktop; empty phone (*No lists yet*).
   - `musiclist`: *Metal* in order, handles (fine pointer) and ⋯ (*Move to top · Move up · Move down · Put on another list… · Take off Metal*, grey), *Start* on the next artist, *Add from Someday*. 360 (the Check's width), 360 with ⋯ open and the *Start* toast with Undo, 834, desktop; empty list at 360.
   - `musicsomeday`: followed artists on no list, genre chips (*All · Metal · Hip hop · No genre*), *Put on a list* on each row. Phone, 834, desktop; empty phone.
   - `musicaddsomeday`: the sheet over *Metal*: *Carrying Metal*, then *No genre yet*, picked rows, *Add 2 to Metal*. Phone sheet, 640px sheet at 834, dialog on the desktop; empty phone.
   - `musicgenre`: after an add (beside C17–C18) and on the artist page (C9, C12): *Suggested: Metal · from progressive metal* with *Accept* and *Pick a genre…*, nothing stored until then; an accepted state with its toast. Phone (add), phone (artist), 834, desktop; no-suggestion and MusicBrainz-failed phones.
   - `musicgenremap`: Settings → Music genres, each unmapped MusicBrainz genre with its artist count, *Map to* (a dropdown chip of your genres) and *Ignore* (grey). Phone, 834, desktop; empty phone.
   - `musicupnext`: the dashboard with Up next as *Continue*, *New*, *Start next* (D-245) and *Artists to get into* as each list's next artist. Phone, 360, 834, desktop; the no-lists Situation at 360.
4. **`design/mockups-index.md`**: one row per id with its line range, the task that builds it and its decisions; `musicdash`'s row names `musicupnext`; the review table's music row lists the ids.
5. **`docs/review/copy-pass.md`**: the seven ids under *Not built* (`test/copy-pass.test.ts` fails on an index id not listed).
6. **Verify**: the new test, `test/mockup-music.test.ts`, `test/copy-pass.test.ts` and `test/e2e/mockup-tablet.spec.ts`; `npm run verify:docs`; `scripts/screen.ps1` for each id; the mockup in a browser at 360, 834 and 1120, light and dark, the phone controls measured at 44px (a one-off Playwright measurement, not committed: the browser suite's budget is the owner's call).

**Files**: `design/mockups.html`, `design/mockups-index.md` (listed); `docs/review/copy-pass.md` and `test/mockup-artist-lists.test.ts` (not listed: the copy-pass test needs the first, the merge rule the second); this task file. Nothing under `protectedPaths`, no code.

**Test strategy**: AC-1 none (TASK-267–271 prove it). AC-2, AC-4, AC-5: `test/mockup-artist-lists.test.ts` (frames, copy, empty states, 44px classes, tokens, index rows), with the 44px also measured once in a browser. AC-3: the same test's `musicupnext` checks. `npm run verify:docs`.

**Risks**: the other open worktree (`docs/music-albums-spotify`, roadmap 9.9) will draw album frames into the same MUSIC block (TASK-272): whichever merges second takes a plain append conflict. The mockup's file grows by about 150 lines of long markup.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (200 files, 4174 tests; `mockup-tablet.spec.ts` 57 in w1280-light; the one-off 44px, overflow and axe pass at every width, light and dark: no findings) | CI R1 PASS (every area, 10 shards)
- Spec R1 CHANGES (4 contradictions between frames: list order, Someday counts, a missing chip, greyed moves `ReorderList` leaves out) → Verify R2 PASS (4176 tests; measurement clean) → Spec R2 CHANGES (the Someday index row's chips) → Spec R3 APPROVE
- Audit R1 PASS (60 of 60 fail at base, pass at HEAD)
- UI: not run (`ui: false`; no app screen changes, only `design/`), the browser measurement stands in for the mockup
- Schema: not applicable (no data-layer change)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 3 (spec)
- First-pass AC FAILs: 0 (4 consistency findings, no AC FAIL)
- Plan revisions after approval: 0
