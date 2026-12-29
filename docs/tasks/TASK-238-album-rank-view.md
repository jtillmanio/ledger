---
id: TASK-238
title: 9.5 Which albums you favour (1 of 2) — the album_rank view
status: Ready
depends_on: [TASK-235]
size: S
model: opus
autonomy: attended
ui: false
lane: music
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-238 — 9.5 Which albums you favour (1 of 2) — the album_rank view

## Goal

For every album, the ledger works out from your song ranking how much you favour it (its ranked songs' median rank, how many are in your top 10 and top 25, and how many are ranked), without storing any of it.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.5 Which albums you favour (M25). Feature F-56. Depends on 9.4 (TASK-235). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (a view and a screen's sort are data and UI). This part is the view; TASK-239 sorts the artist page by it, and its merge ticks 9.5.
- **Derived, never stored** (hard rule 2, data model 2.21): an `album_rank` view in `etl/views.sql`, per album: its ranked songs' median rank, how many of them are in your top 10 and top 25, how many of its songs are ranked, and how many it has (for *4 of 11 ranked*). Only ranked songs count toward the median. An album with no ranked song has a NULL median and sorts last.
- **Which ranks**: if TASK-235's plan gate chose one ranking across every artist (MR-Q12), *top 10* is your top 10 across artists, and an album's median is over global ranks; if per artist, both are within the artist. The view follows that answer.
- **A recording on several albums** counts on each album that carries it (it is one song with one rank, TASK-235), so a live album that repeats a studio album's songs shares their ranks; the plan says whether a compilation or live album is excluded from the order.
- Soft delete: albums and tracks with `deleted_at` are left out (hard rule 4). Views that depend on others are dropped by `pg_depend`, and `etl/views.sql` is tested against the oldest live one (production lags).
- Decisions: D-75, D-177 (MR-Q12); data model 2.21. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the order and the counts with `npm test`. TASK-239 shows *4 of 11 ranked* on the artist page and ticks 9.5):
a fixture ranking in which album A holds ranks 1–3 and album B
ranks 4–8 orders A first. An album with unranked songs counts only its ranked
ones, and says *4 of 11 ranked*.
- [ ] AC-2: Given album A holding ranks 1–3 and album B ranks 4–8, `album_rank` gives A a median of 2 with 3 in the top 10, and B a median of 6 with 5 in the top 10; ordering by the view's sort puts A first.
- [ ] AC-3: Given an 11-track album with 4 songs ranked, the view reports 4 ranked of 11 and its median over those 4 alone; an album with no ranked song has a NULL median and sorts after every ranked album.
- [ ] AC-4: `npm run test:db:reset` applies `etl/views.sql` cleanly, and the view is listed in `docs/03-data-model.md` § 3. Views.

## Out of scope

- The artist page's *Favourites* sort (TASK-239).
- Storing a favourite or a score (never: hard rule 2).

## Files likely touched

- `etl/views.sql` — `album_rank`
- `test/album-rank.test.ts` (new) — the Check's fixture and the ACs
- `docs/03-data-model.md` § 3. Views — the row

## Verification

- Automated: `test/album-rank.test.ts` (A before B, the counts, 4 of 11, NULL median last); `npm run test:no-e2e`.
- Manual: `npm run test:db:reset`, then `select * from album_rank` over the fixture → expected: A's median 2, B's 6.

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
