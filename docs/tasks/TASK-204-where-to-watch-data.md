---
id: TASK-204
title: 8.9 Refresh shows (2 of 3) — where to watch: the providers snapshot and its refresh
status: Ready
depends_on: [TASK-183]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-204 — 8.9 Refresh shows (2 of 3) — where to watch: the providers snapshot and its refresh

## Goal

Where each film or show streams, rents or sells in the US is kept as a dated snapshot, refreshed per title or in bulk only when you ask.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.9 Refresh shows: new seasons and where to watch (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- D-74 (reverses *Out: where-to-stream availability*). **Split, 2 of 3.**
- **Stop and ask at plan time** for the table: `title_providers(title_id, region, provider, kind IN ('flatrate', 'free', 'ads', 'rent', 'buy'), fetched_at)`, region US, primary key `(title_id, region, provider, kind)` (`docs/03-data-model.md` § 4.2). It goes in `src/db/export-tables.ts` (the entry; hard rule 7). No `user_id` (D-91).
- **From** `/{movie|tv}/{id}/watch/providers` (a call added to `src/lib/tmdb.ts`; JustWatch's data). A refresh replaces the title's rows for the region in one transaction and stamps `fetched_at`. Per title (*Check where to watch*) or in bulk (*Refresh where to watch · 40 titles*), within TMDB's rate; a bulk refresh reports how many it did and stops cleanly at the rate.
- Decisions: D-74, D-91; data model 2.20. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: a provider refresh replaces that title's rows and stamps `fetched_at`. TASK-203 proves new seasons, TASK-205 the filter and the attribution; TASK-205's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [ ] AC-2: Given a title with a stored Netflix row from 40 days ago and a fixture now listing Max (`flatrate`) and Apple TV (`rent`), a refresh leaves exactly those two rows with today's `fetched_at`.
- [ ] AC-3: Given a fixture with no US providers, the refresh leaves the title no provider rows and a record that it was checked (how an empty answer is recorded is the plan's).
- [ ] AC-4: `title_providers` carries no `user_id` and is in `src/db/export-tables.ts`.

## Out of scope

- Showing providers, the *Where to watch* filter and JustWatch's attribution (TASK-205).
- Regions other than the US.

## Files likely touched

- `src/db/schema.ts`, `drizzle/0043_*` — the table, if approved
- `src/db/export-tables.ts`
- `src/lib/tmdb.ts` — `/watch/providers`
- `src/db/writes.ts`, `src/app/api/watch/providers/route.ts` (new) — per title and bulk
- `test/where-to-watch.test.ts` (new), `test/fixtures/tmdb-providers-*.json` (new)

## Verification

- Automated: `test/where-to-watch.test.ts`, `test/export-tables.test.ts`.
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
