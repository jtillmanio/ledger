---
id: TASK-203
title: 8.9 Refresh shows (1 of 3) — Check for new seasons, on the dashboard and a show's sheet
status: Ready
depends_on: [TASK-196, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-203 — 8.9 Refresh shows (1 of 3) — Check for new seasons, on the dashboard and a show's sheet

## Goal

When you ask, the app re-reads every show that is still running, adds any new seasons without touching what you've marked, and tells you which shows have one.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.9 Refresh shows: new seasons and where to watch (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- Backlog intake, 2026-10-20; D-74. Depends on 8.1 and 8.3. **Split, 1 of 3** (new seasons, a providers table and its refresh, and providers on screen with a filter and attribution are API, schema and UI). This part is new seasons.
- **Check for new seasons**, on the watch dashboard and on a show's sheet, re-reads `/tv/{id}` through TASK-183's client for each show whose `tmdb_status` isn't *Ended* or *Canceled*, within TMDB's rate. It adds the new `seasons` rows and updates `tmdb_status`; existing season rows and every status row stay as they are. A new season turns a `caught_up` show back to `watching` (derived), and the toast names it: *Severance S3 is listed* (frame B8, `design/MR-B1-Watch-dashboard-2.dc.html`; MR-Q8).
- **The pattern** is 5.8's *Checked 3 days ago · Check now* (the entry): a grey line with its date, refreshed only on the press, never on a page render (MR-Q22; `.claude/rules/ui.md`).
- A daily cron for it is a later option, with 7.6.
- Decisions: D-74, MR-Q8, MR-Q22. Design: B8.
- *From TASK-198 (8.8, PR #465):* `/watch/status`'s In flight draws *Waiting for a new season* (caught-up returning shows, `WatchStatusPanel.tsx`) without its foot, *Checked 3 days ago · Check now* (frames B7, B8, B15). That foot is this task's check: it belongs under the Waiting group too, alongside the dashboard and the show's sheet.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: a show TMDB now lists with 3 seasons, where 2 were stored, gains one `seasons` row, keeps its season statuses, and goes from `caught_up` to `watching`; and that no page render calls TMDB. TASK-204 and TASK-205 prove where to watch; TASK-205's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [ ] AC-2: Given an *Ended* show and a *Returning Series* show, *Check for new seasons* requests only the returning one.
- [ ] AC-3: Given season 1 stored as watched with a rating, a refresh that rewrites season 1's overview keeps its `season_status` row and rating.
- [ ] AC-4: The dashboard's line says when it last checked, in grey; with TMDB failing, the press shows an error line and writes nothing.
- [ ] AC-5: *Check for new seasons* meets the UX floor (`docs/04-design.md` § 10. The UX floor): pending, done and error states drawn, the button real with a name and ≥ 24px, the toast announced (`aria-live`), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Where to watch (TASK-204, TASK-205).
- A scheduled refresh (7.6).

## Files likely touched

- `src/db/watch-catalog.ts` (or `src/db/writes.ts`) — the refresh, keeping statuses
- `src/app/api/watch/refresh/route.ts` (new) — the press
- `src/components/CheckNewSeasons.tsx` (new), `src/app/watch/page.tsx`, `src/components/TitleDetail.tsx` — the line, the button and the toast
- `test/watch-refresh.test.ts` (new), `test/fixtures/tmdb-*.json` — the fixtures

## Verification

- Automated: `test/watch-refresh.test.ts` (the Check's new-season clause, statuses kept, ended shows skipped); a browser spec that fails on any TMDB request during a render.
- Manual: `npm run dev` with a caught-up fixture show → *Check for new seasons* → expected: the toast, and the show back under *Watching*.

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
