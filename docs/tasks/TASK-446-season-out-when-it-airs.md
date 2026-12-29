---
id: TASK-446
title: 8.13 A season isn't out until it airs (2 of 2) — what counts as out
status: Ready
depends_on: [TASK-445]
size: M
model: opus
autonomy: attended
ui: true
lane: watch
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-446 — 8.13 A season isn't out until it airs (2 of 2) — what counts as out

## Goal

A show you are caught up with stays caught up until its next season really airs, and then comes back by itself.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.13 (M24). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- VIEW-1 (also WAT-2) in `docs/review/code-audit.md`. Dropped if TASK-445 finds that TMDB never lists a season early.
- **Where a season is counted:** `show_progress` in `etl/views.sql` counts every season numbered 1 and up, and `next_season` is the first not watched. The dashboard, Status, franchises, people, `/progress` and saved views all read it.
- **The trap: seasons with no day stored.** Every season saved before TASK-445 has none, and an ended show's is never asked for again. Read plainly, *no date means not out* would empty those shows. Proposed: with no day, a past `air_year` counts as out; with neither, it isn't. **The plan settles it, and an AC below holds it.**
- A season you have watched, or are watching, counts whatever its date.
- **The day** is today, Eastern (D-67). `show_progress` is a view and takes no day, so either it works out the Eastern day itself or it becomes a function: say which in the plan. Nothing is stored about it (hard rule 2).
- **The words:** `foundWords` (`src/lib/watch-seasons.ts`) says a season *is out* for every one a check adds. **For the plan gate:** what a season still ahead looks like in the show's sheet, which lists them all. Proposed: listed in grey with its date and no *Mark watched*.
- `src/lib/watch-badge.ts` and TASK-409 are near. Design: B8 and B15 in `design/MR-B1-Watch-dashboard-2.dc.html`. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed) test that a caught-up show whose refresh adds a season
airing next month stays caught up, has no *Mark S3 watched* and shows no *is
out* toast; that a season with no air date is the same; that on the Eastern day
it airs the show is back in *Watching* without another refresh; and that a
season you have already marked watched still counts, whatever its date.
- [ ] AC-2: Given a show whose seasons have no day but an `air_year` in an earlier year, every count and state is as it was before this change, ended shows included.
- [ ] AC-3: Given a show with one season, unwatched and airing next month, it is *to watch* with no *Start S1*, and never *caught up*.
- [ ] AC-4: Given season 3 out and season 4 ahead, with 1 and 2 watched, the show's next is S3 and its total is 3.
- [ ] AC-5: Given a season marked watched before its day, taking the mark off leaves it not out, and the show is caught up again.
- [ ] AC-6: Given a check that adds one season out and one ahead, the toast names only the first.
- [ ] AC-7: The dashboard, Status and the show's sheet meet the UX floor (`docs/04-design.md` § 10): a season ahead says so in words, not by colour alone; screenshots at each `ui.viewports` width.

## Out of scope

- Telling you when a season airs.
- Episodes.
- Films not released yet.

## Files likely touched

- `etl/views.sql` (`show_progress`), `etl/test_views.sql`
- `src/db/watch-seasons.ts`, `src/lib/watch-seasons.ts`, `src/db/watch-queries.ts`
- `src/components/TitleDetail.tsx`, `src/components/SeasonDetail.tsx`

## Verification

- Automated: `npm run test:views`, `test/check-new-seasons.test.tsx`, `test/watch-status.test.ts`, `test/e2e/check-new-seasons.spec.ts`, with days worked out from today.
- Manual: on the development app, check for new seasons with a renewed show caught up → expected: it stays under *Waiting for a new season*.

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
