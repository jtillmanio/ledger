---
id: TASK-200
title: 8.8 Watch status: In flight · Up next · Done (3 of 3) — Parked for films and shows, and the review
status: Ready
depends_on: [TASK-198, TASK-191]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-200 — 8.8 Watch status: In flight · Up next · Done (3 of 3) — Parked for films and shows, and the review

## Goal

You can park a film or a show to put it away on purpose; it leaves every watch tab and slot, and comes back in the one parked review, where you keep it, put it back on To watch, or take it off the watchlist.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.8 Watch status: In flight · Up next · Done (M24). Feature F-12, F-66 and F-69. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 8.8. F-66; D-105, D-182.
- **Storage** was asked at TASK-182's plan gate (the entry: *a `title_status` value or a row of its own*); use what was approved. A film or a show is parked, never a season.
- **Where it shows:** *Park* on the status control of a title's sheet (TASK-191) and row (TASK-187), grey when chosen (MR-D24), with an Undo. A parked title is on none of the three tabs (TASK-198), never under the dashboard's derived *Paused*, and in neither Now nor Up next (TASK-195's reads gain the filter).
- **The review** (5.15, D-182): `/parked` (`src/app/parked/page.tsx`, `src/components/ParkedRow.tsx`) gains a *Watch* group, in navigation order, longest parked first, with its age and watch's verbs **Keep parked · To watch · Off the watchlist**, each one write with Undo. The one cadence, *Done reviewing*, the Inbox's *Parked review* row and its count cover watch too (`src/lib/inbox.ts`, `src/lib/parked.ts`); the watch dashboard's rollup shows *Review N parked →* while the review is due (frames F1–F4, `design/MR-E-Review-*.dc.html`). What *Off the watchlist* writes (a soft delete, or a status) is the plan's question.
- Decisions: D-105, D-182, MR-D24. Design: F1–F4; mockup `parked`.
- *From TASK-182 (8.1, PR #421):* parked is stored as `title_status.status = 'parked'` with `title_status.parked_on` (the Eastern day), set exactly while parked (`title_status_parked_on_check`), for a film or a show, never a season (D-213 (1)). `show_progress.state` is `parked` for a parked show, read before the seasons.
- *From TASK-195 (8.7, PR #426):* the dashboard's reads (`src/db/watch-queries.ts`) already leave parked titles out. Now, Up next and *Paused* take a show by its `show_progress.state` (`watching`, or `to_watch` for Up next), so `parked` is never one of them. Now takes a film whose status is `watching`, and Up next one whose status is `to_watch` or has no status row. So *TASK-195's reads gain the filter* needs no new code: prove it here (AC-2's dashboard half), with a parked film and a parked show in `test/watch-dashboard.test.ts`.
- *From TASK-192 (8.4, PR #480):* frames B20–B22 draw the status as one segmented row under the hero (*To watch · Watching · Watched · Dropped · Park*), which the film and show sheets don't yet follow: they keep TASK-191's `TitleStatus`, open, in *Your record* (the season sheet, new in 8.4, has the segmented row, three statuses). *Park* is this task's to add to the sheets; match the frames' row there, or keep `TitleStatus`'s order, in its plan.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-198 proves them all); it builds the entry's *Parked* paragraph, and its merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [ ] AC-2: Parking a `to_watch` film takes it off Up next on `/watch/status` and the dashboard, and its Undo puts it back in the same place.
- [ ] AC-3: Given a film parked four months ago and a book parked two weeks ago, `/parked` lists *Books* then *Watch*, each with its age; *To watch* returns the film to Up next, with an Undo.
- [ ] AC-4: With the review due and only a parked show, the Inbox's *Parked review* row counts 1 and the watch dashboard's rollup shows *Review 1 parked →*; after *Done reviewing* both are gone.
- [ ] AC-5: *Park* and the watch group meet the UX floor (`docs/04-design.md` § 10. The UX floor): grey, never `--danger`, every verb a real button naming its title, ≥ 24px (44px on a phone row), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Parking a season (never).
- Music and games' groups (9.3, 10.1).

## Files likely touched

- `src/db/writes.ts` — park, unpark, their undos
- `src/components/TitleStatus.tsx` — *Park*
- `src/db/queries.ts`, `src/lib/parked.ts`, `src/lib/inbox.ts` — the watch group, the filters, the counts
- `src/app/parked/page.tsx`, `src/components/ParkedRow.tsx` — the group and its verbs
- `src/app/watch/page.tsx` — the rollup line
- `test/watch-parked.test.ts` (new), `test/e2e/parked-review.spec.ts`

## Verification

- Automated: `test/watch-parked.test.ts` (park, the tabs and slots, the review's verbs, the counts), `test/e2e/parked-review.spec.ts`.
- Manual: `npm run dev`, park a show → expected: gone from the tabs, listed under *Watch* on `/parked`.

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
