---
id: TASK-225
title: 5.38c Recommended, or by reason (1 of 2) — On deck's date added, the view setting and the ranked order
status: Ready
depends_on: [TASK-219, TASK-224]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-225 — 5.38c Recommended, or by reason (1 of 2) — On deck's date added, the view setting and the ranked order

## Goal

The Ledger can answer the planning suggestions as one ranked *Recommended* list: what you follow, authors you've read lately and On deck, each book once, the thing you touched most recently first. It also remembers whether you want that list or today's headings.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38c Recommended, or by reason: the planning sheet's two views (M17; owner 2026-12-08, at TASK-219's plan gate). D-220, which **amends D-104**'s groups as the one view. Depends on 5.38 (TASK-219), 5.38b (TASK-224), 5.33 and 5.34 (done). Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: two new columns, the plan helpers and the ranked order, then the switch, the list and the frames). This part is the data and the API. TASK-226 draws it, and **its merge ticks 5.38c**.
- **The ranked list's sources:** every book `plan_suggestions` puts in `next_in_series`, `next_on_shelf`, `from_author`, `from_read_author` (TASK-219) and `on_deck`, each once. **The order:** the date you last touched its source, most recent first: a series', subseries', universe's or shelf's latest read (`follow_next.last_read_on`), an author's latest read, an On deck book's date added. A NULL date sorts last. Ties keep the headings' order (the reasons' order), then each group's own rank. A book from several sources carries the most recent source's reason and detail. Derived on every call, never stored (hard rule 2). `coming_out`, `recently_added`, `fits_room` and `genre_change` are never in the ranked list.
- **On deck gets a date added.** Proposed `reading_plan.added_at timestamptz`, nullable: when the row entered its period, written by the plan helpers in `src/db/writes.ts` (`placeInPlan`, `movePlan` into a new period, `restoreToPlan` and the undos putting back the value they took). Rows already there (and every loaded row) are NULL. **Stop and ask at plan time:** the column, and which helpers restamp it (proposed: entering a period stamps `now()`; a reorder within a period keeps it; an undo restores the old value).
- **The view setting.** Proposed `reading_settings.plan_view text NOT NULL DEFAULT 'recommended'`, `CHECK (plan_view IN ('recommended', 'by_reason'))`, set through `PATCH /api/settings` (`src/lib/settings.ts`, as 5.34's `planOpensWeeks`). **Stop and ask at plan time** (a new column). Both columns: `docs/03-data-model.md` § 4.1, 5.38c's row. Neither carries a `user_id` of its own (D-91); both add columns only, so no down file.
- **How the order reaches the sheet: asked at plan time.** Proposed: `plan_suggestions` answers each row's source date as a new column, which changes its returned columns, so `etl/views.sql` drops the function first (`DROP FUNCTION … CASCADE`, D-203; memory: migrations vs a lagging production) and `etl/test_views.sql`'s column assertion changes with it; `planSuggestions` (`src/db/queries.ts`) answers both orders, or a second helper answers the ranked one. The alternative is a second function beside it. Either way the rank is computed in SQL, not sorted in the component.
- `GET /api/plan/suggestions` (`src/app/api/plan/suggestions/route.ts`) answers the view setting with the suggestions, or the sheet reads it from the page, as the plan decides.
- Data model: `docs/03-data-model.md` § 3. Views, § 4. Proposed additions; `.claude/rules/schema.md` (the four levels and On deck's rank, write periods only through the plan helpers).
- Decisions: D-220, D-104, D-108, D-210, D-37, D-203, D-91. Hard rules 2 and 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the `npm test` half. TASK-226 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S followed `reading` and last read 2026-10-01,
unfollowed author A last read 2026-06-01 (X at 3), and To read book D put
On deck on 2026-11-01, *Recommended* lists D, then S's next book, then A's
book, each once with its reason, and *Coming out* stays its own heading
below; *By reason* lists them under today's headings; a book placed On deck
gets `added_at`, and a loaded On deck row has none; the view chosen is kept
in `reading_settings` and the sheet opens on it after a reload. In the
browser (0.11) at 390 and 1280px: the switch is a labelled group of two
that works by keyboard, nothing resolves to `--danger`, axe passes.
- [ ] AC-2: A book next in followed series S (last read 2026-10-01) that is also On deck with `added_at` 2026-11-01 appears once in the ranked list, with the On deck reason. Two sources with the same date keep the headings' order. An On deck row with no `added_at` sorts after every dated source.
- [ ] AC-3: `placeInPlan` on On deck stamps `added_at` with the time of the write; a reorder within On deck leaves it; moving a book from 2027-Q1 to On deck stamps it anew; the move's Undo restores the old value. A quarter row stamps it too.
- [ ] AC-4: `reading_settings.plan_view` defaults to `recommended`; `PATCH /api/settings` with `by_reason` saves it and a read answers it; any other value answers 400 and saves nothing.
- [ ] AC-5: The by-reason rows are unchanged: `test/plan-suggestions.test.ts` and the other suites that call `planSuggestions` pass with their assertions unchanged, and *Coming out*, *Recently added*, *Fits the room left* and *A change of genre* never appear in the ranked list.
- [ ] AC-6: `npm run test:db:reset` applies the migration and loads `etl/views.sql` cleanly; if the function's columns change, `etl/views.sql` drops it first and `etl/test_views.sql`'s column assertion names the new column.

## Out of scope

- The switch, the ranked list's rendering and the frames (TASK-226).
- Ranking from reading history and mood (L-14).
- Using `added_at` anywhere but the ranked list: *By reason*'s *On deck* keeps 5.33's rank; the dashboard, Status and the Library don't change.
- The backfill (TASK-224) and the authors group itself (TASK-219).

## Files likely touched

- `src/db/schema.ts`, `drizzle/<new migration>.sql`, `drizzle/meta/*`: `reading_plan.added_at`, `reading_settings.plan_view`
- `src/db/writes.ts`: the plan helpers stamp and restore `added_at`
- `etl/views.sql`: the source date (and, if the columns change, `DROP FUNCTION` first)
- `src/db/queries.ts`: `planSuggestions` (or a new helper) answers the ranked order
- `src/lib/settings.ts`, `src/app/api/settings/route.ts`: the view setting
- `test/plan-suggestions.test.ts` (or a new `test/plan-recommended.test.ts`): AC-1, AC-2, AC-5
- `test/plan-acceptance.test.ts` or the plan helpers' test: AC-3
- `etl/test_views.sql`: the column assertion, if it changes

## Verification

- Automated: the ranked-order test; the plan helpers' test; the settings route's test; `etl/test_views.sql`; `npm run test:db:reset`.
- Manual: in `npm run dev`, put a To read book On deck, then `GET /api/plan/suggestions?target=<the quarter you're in>` → the ranked order lists it first, with the On deck reason.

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
