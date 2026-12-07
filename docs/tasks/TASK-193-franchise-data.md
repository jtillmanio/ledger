---
id: TASK-193
title: 8.5 Franchises (1 of 2) — the writes, the TMDB collection offer, and combined progress
status: Ready
depends_on: [TASK-184]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-193 — 8.5 Franchises (1 of 2) — the writes, the TMDB collection offer, and combined progress

## Goal

Franchises can be made by hand or from a film's TMDB collection, nest one level, hold films and shows together, and count a fully watched show as watched.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.5 Franchises (M23). Feature F-52. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (writes, a new TMDB call, an offer in the add flow, and a page with a toggle and a tree are API and UI). This part is the data side; TASK-194 draws it.
- **From TMDB:** a film's `belongs_to_collection` (stored as `titles.tmdb_collection_id` by TASK-183) and `/collection/{id}` (a call added to `src/lib/tmdb.ts`) give the collection's films in release order; the add's answer (TASK-184) carries an offer to *Create* or *Join* that franchise. **Cross-media franchises are hand-curated**: TMDB has no TV equivalent, and nothing links films to shows.
- **Writes:** create, rename, nest under one parent (one level only: a parent that has a parent is refused), add and remove titles, set `release_ordinal` and `chronology_ordinal` (nullable: *unplaced in chronology*). Each with an Undo payload.
- `franchise_progress` (TASK-182) counts a show by `show_progress.state` (`watched`, and `caught_up` as the plan confirms) and a film by `title_status`.
- Decisions: data model 2.5d (a franchise is a fact, a shelf an opinion). Rules: `.claude/rules/schema.md`.
- *From TASK-182 (8.1, PR #421), open question for the plan:* the schema review left the reverse foreign keys unindexed (`franchise_titles.title_id`, `shelf_titles.title_id`, `watch_events.title_id` / `season_id` / `rewatch_of`, `franchises.parent_id`); add the ones this task's reads (a title's franchises, combined progress) use.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: adding a film in a TMDB collection offers to create or join that franchise (the add's answer carries the offer); a hand-made franchise accepts both a film and a show; `franchise_progress` counts a fully-watched show as watched via `show_progress`. TASK-194 proves the screen and ticks 8.5):
test that adding a film in a TMDB collection offers to create or join
that franchise; that a hand-made franchise accepts both a film and a show; and
that `franchise_progress` counts a fully-watched show as watched via
`show_progress`.
- [ ] AC-2: Nesting a franchise under one that already has a parent answers 400 and writes nothing.
- [ ] AC-3: Joining a collection's franchise with a film already in it records no second row; accepting the offer for a new collection creates the franchise with its films in release order.
- [ ] AC-4: Given a franchise of two films and a show, with one film watched and every season of the show watched, `franchise_progress` reads 2 of 3.

## Out of scope

- The franchise page, the toggle and the offer on screen (TASK-194).
- The dashboard's Position rail (8.7, TASK-197).

## Files likely touched

- `src/lib/tmdb.ts` — `/collection/{id}`
- `src/db/writes.ts` — franchise writes and the offer's accept
- `src/app/api/watch/franchises/route.ts` (new), `src/app/api/watch/franchises/[id]/route.ts` (new)
- `src/app/api/watch/titles/route.ts` — the offer in the add's answer
- `test/franchises.test.ts` (new), `test/fixtures/tmdb-collection-*.json` (new)

## Verification

- Automated: `test/franchises.test.ts`.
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
