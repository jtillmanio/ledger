---
id: TASK-445
title: 8.13 A season isn't out until it airs (1 of 2) — TMDB's answer, and the day a season airs
status: Ready
depends_on: [TASK-203]
size: M
model: opus
autonomy: attended
ui: false
lane: watch
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-445 — 8.13 A season isn't out until it airs (1 of 2) — TMDB's answer, and the day a season airs

## Goal

The Ledger knows the day each season airs, if TMDB lists seasons early at all.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.13 (M24). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- VIEW-1 (also WAT-2) in `docs/review/code-audit.md`.
- **First, at plan time: ask TMDB for one renewed show** whose next season hasn't aired, and write in the Plan what it sends: is the season listed, and with what `air_date`? **If seasons are never listed early, stop:** record the answer, and the owner closes this and TASK-446. Use the app's own client (`src/lib/tmdb.ts`) or ask the owner; the key is never printed.
- **Then stop and ask** for the column. Proposed: `seasons.air_date date`, NULL when TMDB gives none. `air_year` is what is stored today, from the same field.
- **Seasons already stored have no day.** The check for new seasons skips shows that have ended (`stillRunning`, `src/lib/watch-seasons.ts`), so theirs would stay NULL for good. TASK-446 therefore needs an answer for *no day, but a year*: settle it in this plan, since it may decide what is filled here.
- The day is TMDB's own date, stored as given: it isn't a moment, so no time zone applies to storing it. `writeTitle` (`src/db/watch-catalog.ts`) serves both an add and a check.
- A new column only, so no `drizzle/down` file is due. TASK-443 and TASK-394 add migrations as well: whichever comes second regenerates its own. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of its clauses, only stores the day they need; TASK-446 proves them all, and AC-2 to AC-6 decide this one):
(proposed) test that a caught-up show whose refresh adds a season
airing next month stays caught up, has no *Mark S3 watched* and shows no *is
out* toast; that a season with no air date is the same; that on the Eastern day
it airs the show is back in *Watching* without another refresh; and that a
season you have already marked watched still counts, whatever its date.
- [ ] AC-2: The Plan holds TMDB's answer for the named show: the season's number, whether it is listed, and its `air_date`.
- [ ] AC-3: Given a made-up TMDB answer with a season dated next month, one with no date and one with an empty date, an add stores the day, NULL and NULL.
- [ ] AC-4: Given a stored season whose date moved, a check stores the new day; given one TMDB no longer dates, NULL. Its status, rating and notes stay.
- [ ] AC-5: Given a malformed date, NULL is stored and the add still works; `air_year` is as it was in every case.
- [ ] AC-6: Nothing reads the column yet: every watch screen's tests pass unchanged.

## Out of scope

- What counts as out (TASK-446).
- The days of single episodes.
- A film's release day.

## Files likely touched

- `src/db/schema.ts`, `drizzle/` (one migration)
- `src/lib/tmdb.ts`, `src/db/watch-catalog.ts`
- `docs/03-data-model.md`, `docs/DIAGRAMS.md`

## Verification

- Automated: `test/tmdb.test.ts`, and the check for new seasons' own tests.
- Manual: none: nothing is drawn yet.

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
