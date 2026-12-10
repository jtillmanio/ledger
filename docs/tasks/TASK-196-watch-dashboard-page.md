---
id: TASK-196
title: 8.7 Watch dashboard (2 of 3) — /watch becomes the dashboard, the list moves to /watch/list
status: Ready
depends_on: [TASK-195, TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-196 — 8.7 Watch dashboard (2 of 3) — /watch becomes the dashboard, the list moves to /watch/list

## Goal

Watch opens on a dashboard like comics and books: what you're watching now with the next season to mark, a shelf of what's next, what you've left for weeks, and this year's counts; the list moves to its own page.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.7 Watch dashboard (M24). Feature F-53. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 3.**
- **The move:** `/watch` becomes the dashboard and the list moves to `/watch/list` (the entry); every link to the list, and TASK-185's first run, follow.
- **The slots** (D-40, STYLE_GUIDE § 14.1, Feel Review § 5; frames B1–B6 and B27, `design/MR-B1-Watch-dashboard-1.dc.html`, superseding `watchlist` and `watchempty`): Now is the only large thing (`--r-hero`), led by a 16:9 still, its verb **Mark S4 watched** (D-179, D-180); Up next a shelf of posters (`src/components/QueueShelf.tsx`) with *All · Film · TV* and genre chips, no Reorder, each button **Start S{next_season}**, or **Start** for a film, which navigate and never write (1.10, R1-08); *Paused* grey rows, *Still here when you want them.*, no nudge; What's reachable; *2026 so far* as three counts. A show in Now and the same show's sheet agree on its state.
- **The thumb bar** (`src/components/ThumbBar.tsx`, from 1.8b, TASK-015): slot 1 *Mark S{n} watched*, slot 2 *+ Add*. The entry names search as slot 3, but 6.25 moved search to the phone's top bar (D-178, MR-D2): the plan reconciles the two.
- **Nothing red** on a dashboard (hard rule 6); Paused is grey because it has no colour meaning.
- Decisions: D-40, D-178, D-179, D-180, FP-D12, R1-08. Design: B1–B6, B27; `docs/04-design.md` § 12. The dashboards; mockup `watchlist`.
- *From TASK-195 (8.7, PR #426):* the reads are `src/db/watch-queries.ts`, one statement each, every one taking the Eastern day: `watchNow(day)` (one row per show, its lowest season under way, then films with status `watching`), `watchUpNext({ kind, genre }, limit, day)` (`rows`, `total` for *All 61*, and `genres` chips counted before the genre narrows the queue), `watchPaused(day)` (each row's `season_id` is the season its *Mark S{n} watched* marks, with `last_touched`) and `watchYearSoFar(year)` (`films`, `seasons`, `shows`). There is no *What's reachable* read or slot (D-216 (1), MR-Q7). A *Paused* show is in neither Now nor Up next (D-216 (2)). Add the route's query budget in `test/query-budget.test.ts`: four reads in one wave, plus whatever else the page needs.
- *From TASK-187 (8.3, PR #444):* `/watch` is the watch list today (`src/app/watch/page.tsx`: `watchList()`, one query, whose empty answer is the first run, with its `loading.tsx` and `error.tsx`). Moving it to `/watch/list` moves those three, `test/e2e/watch-list.spec.ts`'s `page.goto("/watch")` and the `/watch` rows in `test/loading-states.test.tsx` and `test/query-budget.test.ts`. `watchTracksAny()` was kept, unused by the app, for this page: the dashboard's first-run check is exactly it.
- *From TASK-191 (8.4, PR #451):* the list's title links open the film and show sheet at `/watch/title/[id]` (D-223); `test/e2e/watch-detail.spec.ts` opens it from `page.goto("/watch")` and checks Back returns there with the scroll kept, so the move to `/watch/list` moves those too. The sheet and the page are listed unmeasured in `test/perf.test.ts` because live holds no titles yet: once it does, measure `/watch/title/[id]` in `scripts/perf/routes.mjs`, tapped from the list, with its budget, and take it out of `UNMEASURED`.
- *From TASK-188 (8.3, PR #453):* the list's path is one constant, `WATCH_LIST_PATH` in `src/lib/watch-filters.ts` (`"/watch"` today); change it to `"/watch/list"` and every filter link, the empty state's *Clear filters* and `watchFilterHref` follow. `src/app/watch/page.tsx` now reads `searchParams` (`parseWatchFilter`), runs `watchList(filter)` and `watchFacets` in one wave (2 queries in `test/query-budget.test.ts`), and `loading.tsx` draws the filter column, so they move together; `test/e2e/watch-list.spec.ts` has `goto("/watch?…")` calls for the filters too. `WatchFilters`, `TitleRow`, `TitleStatus` and `src/app/api/watch/` are the watch area in `scripts/lib/ci-scope.mjs`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the Now and Up next slots for the seeded shows, *Paused* in grey, and the feel-pass screenshots. TASK-195 proves the reads, TASK-197 the franchise rail; TASK-197's merge ticks 8.7):
test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.
- [ ] AC-2: Given a show with season 2 watching, Now shows it once with **Mark S2 watched**, and pressing it marks season 2 watched with an Undo toast.
- [ ] AC-3: **Start S3** on an Up next show navigates to its season 3 and writes nothing; **Start** on a film opens its sheet.
- [ ] AC-4: `/watch/list` shows the list with its filters and views, and no link in the app still sends the list to `/watch`.
- [ ] AC-5: The dashboard meets the UX floor (`docs/04-design.md` § 10. The UX floor): the empty dashboard (B27), loading skeleton and error drawn, no computed colour equal to `--danger`, every verb a real button with a name (≥ 44px in the thumb bar), contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The Position card and the season-rows skeleton re-measure (TASK-197).
- *Check for new seasons* (8.9, TASK-203); the parked review line (8.8, TASK-200).

## Files likely touched

- `src/app/watch/page.tsx`, `src/app/watch/loading.tsx` — the dashboard
- `src/app/watch/list/page.tsx` (new; moved) — the list
- `src/components/WatchNow.tsx` (new), `src/components/QueueShelf.tsx` — Now and Up next
- `src/components/ThumbBar.tsx` — watch's configuration
- `design/mockups.html` § `watchlist`, `design/mockups-index.md` — redrawn to B1–B6 or pointed at them
- `test/e2e/watch-dashboard.spec.ts` (new)

## Verification

- Automated: `test/e2e/watch-dashboard.spec.ts` (Now, Up next, *Start* navigates, Paused grey, the list's new route, the screenshots).
- Manual: `npm run dev` at 360px, 834px and 1280px → expected: B1–B6.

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
