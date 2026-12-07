---
id: TASK-195
title: 8.7 Watch dashboard (1 of 3) — the reads: Now, Up next, What's reachable, Paused and the year
status: Review
depends_on: [TASK-186]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 2bbb80a8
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a show with season 1 watched and season 2 watching appears once in Now and not in Up next; a show with every season watched appears in neither; the genre filter narrows the queue without changing its order; a show untouched for 29 days is *Paused* and one touched yesterday is not. TASK-196 and TASK-197 prove the screen, and TASK-197's merge ticks 8.7):
test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.
- [x] AC-2: Given films added on three different days, Up next lists them oldest added first, and the TV toggle hides the films without reordering the shows.
- [x] AC-3: Given a dropped show, it is in none of Now, Up next and Paused.
- [x] AC-4: Given two films and three seasons watched this year and one film watched last year, *2026 so far* reads 2 films and 3 seasons.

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

- TASK-196: the reads' names and shapes; no *What's reachable* slot; a Paused show is in neither Now nor Up next; the route's query budget (approved at plan) → docs/tasks/TASK-196-watch-dashboard-page.md § Context
- TASK-197: wire `seedStarWars` (`test/watch-fixtures.ts`) into the browser seed; the Position read is TASK-197's (approved at plan) → docs/tasks/TASK-197-watch-position-telescope.md § Context
- TASK-200: the reads already leave parked titles out (show state, film `to_watch`); TASK-200 proves it rather than adding a filter (approved at plan) → docs/tasks/TASK-200-watch-parked.md § Context
- Decisions row: no *What's reachable* read (MR-Q7); *2026 so far* counts each watch, rewatches included (D-65's rule); Paused wins over Now and Up next; Now holds watching seasons and watching films (approved at plan) → docs/review/decisions.md § D-216
- New roadmap item: a franchise (and, after 8.6, a titles shelf) followed as *watching*, its next film in Now, books' follow pattern (D-108), a `franchise_follows` table (owner at plan, 2026-12-07); its **Check:** is a proposal (approved at plan) → docs/05-roadmap.md § 8.11 (new), with its row in docs/06-tasklist.md § M24
- Roadmap 8.7's *What's reachable* bullet is stale against MR-Q7 → not tracked: a task branch never edits roadmap text; D-216 (1) records the answer (approved at plan)
- `watch_events.season_id` and `title_id` have no index, so the last-touch join and the year counts scan the log (schema-reviewer, MINOR) → not tracked: harmless at a single user's log size; an index is a schema change the owner asks for when it matters
- `test/eslint-ignores.test.ts` timed out at 5 s once under the full local suite's load, and passed alone in 1.5 s → not tracked: one local occurrence in a test this task doesn't touch; CI passed it

## Plan

Approved 2026-12-07 (owner: "approve"; question 3 answered *films now, series later*).

**Steps**
1. Tests first in `test/watch-dashboard.test.ts`, each failing before the reads exist.
2. `src/db/watch-queries.ts` (new), raw SQL over `show_progress`, `titles`, `season_status`, `title_status`, `watch_events`; each read takes `day = today()`, no `user_id` (D-91), soft-deleted titles out:
   - `watchNow(day)`: one row per show with a season `watching` (its lowest such season), show state `watching`, not Paused; plus films with status `watching` (owner, question 3). Fields per frame B2: season number, network, episodes, air year, watched of total seasons, `started_on`, still. Order `started_on DESC NULLS LAST`, then `added_at`, id.
   - `watchUpNext({ kind, genre }, limit = 5, day)`: shows in state `to_watch` or `watching` with a `next_season`, no season `watching`, not Paused; films `to_watch` or with no status row (`watch-writes`' blank). Order `added_at`, id. Answers `rows`, `total` and genre chips with counts (computed before the genre filter).
   - `watchPaused(day)`: shows in state `watching` last touched more than 28 days before `day`; last touch = the latest of `season_status.watched_on`, `season_status.started_on` and the seasons' `watch_events.watched_on` (D-213 (3)); no known touch is not Paused; `caught_up` never (its state). Each row: the season to mark (the watching one, else `next_season`) and the last touch.
   - `watchYearSoFar(year)`: films and seasons (1 and up) from `watch_events` dated in the year, each watch counted, rewatches included (D-65's rule); shows finished = state `watched` or `caught_up` whose latest season `watched_on` falls in the year.
3. `test/watch-fixtures.ts` (new): `film`, `show`, `season` helpers and `seedStarWars` (14 titles, 7 watched, Andor S1 watched and S2 watching), shared with TASK-197's browser seed. Not added to `test/e2e/global-setup.ts` now: it would break the first-run watch spec.

**Files**
- `src/db/watch-queries.ts` (new). Flagged: instead of `src/db/queries.ts` (3,400 lines), beside `watch-writes.ts`.
- `test/watch-fixtures.ts` (new), `test/watch-dashboard.test.ts` (new).
- Not `src/lib/watch-dashboard.ts`: every rule fits in SQL. No schema or `views.sql` change.

**Test strategy** (`test/watch-dashboard.test.ts`)
- AC-1: "a show with S1 watched and S2 watching is once in Now and not in Up next"; "a show with every season watched is in neither"; "a genre narrows Up next without reordering it"; "a show untouched 29 days is Paused, one touched yesterday is not"; and the fixture: `franchise_progress` reads 7 of 14 for `seedStarWars`.
- AC-2: "films added on three days list oldest first; TV hides the films and keeps the shows' order".
- AC-3: "a dropped show is in none of Now, Up next and Paused".
- AC-4: "two films and three seasons this year and a film last year read 2 films and 3 seasons".
- Extra: a watching film is in Now; a Paused show is in neither Now nor Up next.

**Decided at the gate:** no *What's reachable* (MR-Q7, D-179); rewatches count in the year; Paused wins; films `watching` join Now, a followed franchise or titles shelf later (new roadmap item).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (`test/eslint-ignores.test.ts` timed out once under load, passed alone; `test:views`, `test:etl` run after) | CI R1 PASS (every area, 10 shards; Claude PR review: no issues)
- Spec R1 APPROVE | Schema R1 APPROVE (4 MINOR: chip count made distinct, a test renamed; the index and the text sort left, see Follow-ups)
- Audit R1 PASS (4 advisory gaps closed: Now held to the 28-day edge, a recent start, chips by kind, a season rewatch) | Verify R2 PASS
- Rebased on main (#425, before the close-out: it changed the decisions log, roadmap and tasklist the close-out writes; no conflict) | Verify R3 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3 (R3 after the rebase)
- Review rounds: 1 (spec, schema; both APPROVE first time) + audit 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (the owner's question-3 answer was folded into the plan before it was recorded)
