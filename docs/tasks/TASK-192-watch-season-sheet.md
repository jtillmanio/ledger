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
