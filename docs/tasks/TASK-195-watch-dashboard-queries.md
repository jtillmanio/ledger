---
id: TASK-195
title: 8.7 Watch dashboard (1 of 3) — the reads: Now, Up next, What's reachable, Paused and the year
status: Ready
depends_on: [TASK-186]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-195 — 8.7 Watch dashboard (1 of 3) — the reads: Now, Up next, What's reachable, Paused and the year

## Goal

The data behind the watch dashboard is worked out: what you're watching now, what's up next, what's reachable, what's been untouched for weeks, and this year's counts.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.7 Watch dashboard (M24). Feature F-53. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 3** (a route move, five slots' reads, a telescope card, the thumb bar and a skeleton re-measure are data and UI across more than eight files). This part is the reads; TASK-196 draws the page; TASK-197 the Position card.
- **Now:** seasons with `season_status = 'watching'` (D-179: the season is the unit).
- **Up next:** five rows from `show_progress` and unwatched films, oldest added first with no stored order (D-179: no Reorder), a film/TV toggle and genre chips; no period control, by design (design § 11).
- **What's reachable:** seasons ready, shows never started, films waiting, franchise in progress, title waiting longest.
- **Paused** (FP-D12, MR-Q7): shows untouched for more than four weeks; a `caught_up` show is never *Paused*, having nothing to watch until 8.9 finds a new season. *Untouched* needs a last-touched date and Up next an added date: TASK-182's plan settled both (derived or stored); use what it approved.
- **2026 so far:** three this-year counts, films, seasons and shows finished, from `watch_events` (whether a rewatch counts is the plan's).
- **Fixture:** a seeded franchise of 14 titles with 7 watched for TASK-197's rail (the Check's *7 of 14*, its *Star Wars*), built in the test seed as a fixture, not copied from the mockup.
- Decisions: D-40, D-179, FP-D12, MR-Q7. Design: `docs/04-design.md` § 11. Interface, § 12. The dashboards.
- *From TASK-182 (8.1, PR #421):* *Paused*'s last touch is derived, never stored (D-213 (3)): the latest of `watch_events.watched_on`, `season_status.watched_on` and `season_status.started_on` over the show's seasons. Up next's *oldest added first* reads `titles.added_at` (D-213 (2)).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a show with season 1 watched and season 2 watching appears once in Now and not in Up next; a show with every season watched appears in neither; the genre filter narrows the queue without changing its order; a show untouched for 29 days is *Paused* and one touched yesterday is not. TASK-196 and TASK-197 prove the screen, and TASK-197's merge ticks 8.7):
test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.
- [ ] AC-2: Given films added on three different days, Up next lists them oldest added first, and the TV toggle hides the films without reordering the shows.
- [ ] AC-3: Given a dropped show, it is in none of Now, Up next and Paused.
- [ ] AC-4: Given two films and three seasons watched this year and one film watched last year, *2026 so far* reads 2 films and 3 seasons.

## Out of scope

- The page and its slots (TASK-196), the Position card (TASK-197).
- *Check for new seasons* (8.9, TASK-203) and leaving parked titles out (8.8, TASK-200 adds that filter).

## Files likely touched

- `src/db/queries.ts` — the five reads
- `src/lib/watch-dashboard.ts` (new) — Paused's rule and the year's counts, if not in SQL
- `test/watch-dashboard.test.ts` (new), the test seed — the fixtures

## Verification

- Automated: `test/watch-dashboard.test.ts`.
- Manual: None beyond the tests: no screen yet.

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
