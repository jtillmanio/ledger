---
id: TASK-191
title: 8.4 Detail sheets — film, show, season (1 of 2) — film and show sheets, over the list or as a page
status: Ready
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-191 — 8.4 Detail sheets — film, show, season (1 of 2) — film and show sheets, over the list or as a page

## Goal

Opening a film or a show from the list shows its detail as a sheet over the list, or as a full page on a direct visit, with its seasons, your record and its rewatch history, all read from what is stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.4 Detail sheets — film, show, season (M23). Feature F-29. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (two intercepted routes, each with a page twin and loading and error files, and two sheet components are more than eight files). This part is the film and show sheets; TASK-192 the season sheet.
- **Routes:** `/watch/[id]` intercepted as `src/app/@modal/(.)watch/[id]` over the list, and `src/app/watch/[id]` on a direct load or refresh, as the book sheet is (`src/app/@modal/(.)book/[id]`, `src/app/book/[id]`, `src/components/RouteSheet.tsx`, `src/components/Sheet.tsx`). Next.js 16: `params` is async (CLAUDE.md).
- **What it shows** (frames B20–B22, `design/MR-B2-Watch-screens-1.dc.html`, superseding `titledetail`, *Show detail — seasons*): poster or still; facts (year, network or studio, length, genres, director or creator, top cast); your record with TASK-186's status control (*Dropped* fills grey when chosen, MR-D24; *Park* joins it with 8.8, TASK-200); a show's season list with each season's status; and the rewatch history from `watch_events`. Where to watch (B22) is 8.9's (TASK-205).
- **No TMDB call** on render (`.claude/rules/ui.md`): a test fails if the client is called while a sheet renders.
- Decisions: D-34 (a sheet opens another in place), D-177, MR-D24. Design: B20–B22; `docs/04-design.md` § 13. Detail sheets.
- *From TASK-186 (8.3, PR #424):* the status write (`POST /api/watch/status`, `src/db/watch-writes.ts`) sets a watch's day only when it marks it watched; **re-dating a watch, the first or a rewatch, is this sheet's** (D-214 (2)), on its `watch_events` row. A rewatch leaves `title_status` / `season_status` as the first watch left them, so the status row's `watched_on` is the first watch's while the log holds every one. Open question for the plan: a row already `watched` with no `watch_events` row (a seed or an import) gives its first rewatch `rewatch_of = NULL`, and the history would show one watch: backfill an event for it, or read the status row's day as the first watch.
- *From TASK-185 (8.2, PR #437):* Search's **Open** on a tracked title is drawn today as an `aria-disabled` button with the title "A title's page arrives with 8.4" (`src/components/WatchSearch.tsx`, the `Open` button beside the status badge). This task makes it a link to `/watch/[id]` for the result's `tracked.titleId`, drops the reason, and updates `test/e2e/watch-add.spec.ts` ("Dune lists two films and a show…", which asserts `aria-disabled`).
- *From TASK-187 (8.3, PR #444):* the watch list's row (`src/components/TitleRow.tsx`) draws its title as plain text: this task makes it the link that opens the sheet (over the list, a page on a direct load), as the books status rows' `bookHref` does.
- *From TASK-187 (8.3, PR #444):* the list's control (`src/components/TitleStatus.tsx`) shows a watched film's stored day as text (*Watched 1 Dec 2026*), and its *Watched on* input is the day the next Watched mark sends (today by default), not the stored one; ui-verifier read that as the saved day not showing. Showing and re-dating each watch's day is this sheet's (D-214 (2)); once it exists, the list's control could drop the input or name it for the mark it serves.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the back button dismisses the sheet and restores list scroll position; a direct visit to `/watch/tv-1396` renders the full page; the sheet renders from cached `titles` and `seasons` with no TMDB call. TASK-192 adds the season sheet and ticks 8.4):
test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/watch/tv-1396` renders the full page;
and that the sheet renders from cached `titles` and `seasons` with no TMDB call.
- [ ] AC-2: Given a film watched twice, its sheet lists both watches with their dates, the second marked as a rewatch.
- [ ] AC-3: Given a show with three seasons, its sheet lists them with their statuses, and changing one there shows on the list row once the sheet closes.
- [ ] AC-4: A missing or soft-deleted id renders the not-found state, as a missing book does.
- [ ] AC-5: The sheets meet the UX floor (`docs/04-design.md` § 10. The UX floor): loading and error states drawn, focus moves into the sheet and back on close, Escape closes it, every control has a name and is ≥ 24px, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The season sheet (TASK-192).
- Where to watch (8.9, TASK-205), franchises on the sheet (8.5, TASK-194) and person links (8.10, TASK-206).
- Parking (8.8, TASK-200).

## Files likely touched

- `src/app/@modal/(.)watch/[id]/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx` (new) — the intercepted sheet
- `src/app/watch/[id]/page.tsx`, `loading.tsx`, `error.tsx` (new) — the page
- `src/components/TitleDetail.tsx` (new) — film and show
- `src/db/queries.ts` — the detail read and history
- `design/mockups.html` § `titledetail`, `design/mockups-index.md` — redrawn to B20–B21 or pointed at them
- `test/e2e/watch-detail.spec.ts` (new) — the Check's clauses and the ACs

## Verification

- Automated: `test/e2e/watch-detail.spec.ts` (back restores scroll, the direct visit, no TMDB call with the client stubbed to fail the test).
- Manual: `npm run dev`, open a show from the list at 390px and press back → expected: the list where it was.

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
