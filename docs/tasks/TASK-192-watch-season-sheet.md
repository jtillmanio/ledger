---
id: TASK-192
title: 8.4 Detail sheets — film, show, season (2 of 2) — the season sheet, opening in place with ‹ Show
status: Ready
depends_on: [TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-192 — 8.4 Detail sheets — film, show, season (2 of 2) — the season sheet, opening in place with ‹ Show

## Goal

From a show's sheet you can open one season in place, with its own status, date, rating and history, and go back to the show.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.4 Detail sheets — film, show, season (M23). Feature F-29. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; its merge ticks 8.4.
- **Route:** `/watch/[id]/season/[n]`, intercepted and as a page, like TASK-191's.
- **Frames B23–B24** (`design/MR-B2-Watch-screens-1.dc.html`): the season sheet opens in place of the show's with *‹ Show* (D-34), and shows the season's episode count, air year and overview, its status, date and rating (TASK-186), and its watch history.
- Decisions: D-34, D-177. Design: B23–B24; `docs/04-design.md` § 13. Detail sheets.
- *From TASK-191 (8.4, PR #451):* the film and show sheets live at `/watch/title/[id]` (D-223, D-157: an intercept at `/watch/[id]` would catch `/watch/add` and the screens to come), so the season route goes under it, `/watch/title/[id]/season/[n]`, intercepted as `src/app/@modal/(.)watch/title/[id]/season/[n]` and as a page; `/watch/[id]` is a redirect page (`src/app/watch/[id]/page.tsx`). The show sheet's season rows (`li.title-season` in `src/components/TitleDetail.tsx`) are drawn without B21's 44px tick column, since the status control on the sheet writes each season: adding it is the season rows' when they open the season sheet. `watchTitle` (`src/db/watch-queries.ts`) already reads each season's status, days, rating and the history with its `season_number`.
- *From TASK-191 (8.4, PR #451), open question for the plan:* AC-3 asks for a direct visit to `/watch/tv-1396/season/2`, which today's redirect (`/watch/[id]` only) leaves not found: add a `/watch/[id]/season/[n]` redirect beside it, or read the AC as `/watch/title/tv-1396/season/2`?
- *From TASK-191 (8.4, PR #451), open question for the plan:* frames B20–B22 draw the status as a segmented row (*To watch · Watching · Watched · Dropped*) under the hero, with *Your rating* and the note before the history; TASK-191 drew the list's `TitleStatus`, open, in *Your record* after Seasons, in the book sheet's order (ui-verifier, PR #451). Match the frames on the season sheet, and bring the show sheet with it, or keep the book sheet's order on both?
- *From TASK-196 (8.7, PR #457):* the watch dashboard's *Start S{n}* (Up next cards, and the thumb bar when nothing is under way) links to the show sheet's season row, `/watch/title/[id]#season-n`: `startHref` in `src/lib/watch-filters.ts`, with `src/components/SeasonAnchor.tsx` scrolling the row into view. Repoint `startHref` to `/watch/title/[id]/season/[n]` once the season sheet exists, drop `SeasonAnchor` if nothing else lands on a `#season-n`, and update `test/e2e/watch-dashboard.spec.ts`'s Start test (it asserts the `#season-3` URL and that the row is in view) and `test/thumb-bar.test.tsx`'s start link.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the season sheet's share of the Check: it renders from cached `seasons` with no TMDB call, and back from it returns to the show's sheet. TASK-191 proves the rest; this part's merge ticks 8.4):
test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/watch/tv-1396` renders the full page;
and that the sheet renders from cached `titles` and `seasons` with no TMDB call.
- [ ] AC-2: From a show's sheet, opening *Season 2* replaces the sheet's content with the season's, and *‹ Show* returns to the show's sheet.
- [ ] AC-3: A direct visit to `/watch/tv-1396/season/2` renders the full page; a season number the show doesn't have renders not-found.
- [ ] AC-4: Marking the season watched there appends one `watch_events` row, and the show's progress on its sheet moves on.
- [ ] AC-5: The season sheet meets the UX floor (`docs/04-design.md` § 10. The UX floor): loading and error states, *‹ Show* a real link with a name and ≥ 24px (44px on a phone), focus handled on open and back, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Episodes (data model 2.5c).

## Files likely touched

- `src/app/@modal/(.)watch/[id]/season/[n]/page.tsx` (new), `src/app/watch/[id]/season/[n]/page.tsx` (new) — the routes
- `src/components/SeasonDetail.tsx` (new) — the sheet
- `src/db/queries.ts` — the season's read
- `test/e2e/watch-detail.spec.ts` — the ACs

## Verification

- Automated: `test/e2e/watch-detail.spec.ts` (in place, back, the direct visit, a mark).
- Manual: `npm run dev`, a show's sheet at 390px → *Season 2* → *‹ Show* → expected: back on the show.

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
