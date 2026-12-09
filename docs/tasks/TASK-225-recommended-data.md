---
id: TASK-225
title: 5.38c Recommended, or by reason (1 of 2) — On deck's date added, the view setting and the ranked order
status: Review
depends_on: [TASK-219, TASK-224]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 9fb2aec9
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
- [x] AC-2: A book next in followed series S (last read 2026-10-01) that is also On deck with `added_at` 2026-11-01 appears once in the ranked list, with the On deck reason. Two sources with the same date keep the headings' order. An On deck row with no `added_at` sorts after every dated source.
- [x] AC-3: `placeInPlan` on On deck stamps `added_at` with the time of the write; a reorder within On deck leaves it; moving a book from 2027-Q1 to On deck stamps it anew; the move's Undo restores the old value. A quarter row stamps it too.
- [x] AC-4: `reading_settings.plan_view` defaults to `recommended`; `PATCH /api/settings` with `by_reason` saves it and a read answers it; any other value answers 400 and saves nothing.
- [x] AC-5: The by-reason rows are unchanged: `test/plan-suggestions.test.ts` and the other suites that call `planSuggestions` pass with their assertions unchanged, and *Coming out*, *Recently added*, *Fits the room left* and *A change of genre* never appear in the ranked list.
- [x] AC-6: `npm run test:db:reset` applies the migration and loads `etl/views.sql` cleanly; if the function's columns change, `etl/views.sql` drops it first and `etl/test_views.sql`'s column assertion names the new column.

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

- TASK-226 reads `GET /api/plan/suggestions`'s new `recommended` and `view`, and writes `PATCH /api/settings` `{ planView }`: the shape, for its plan → docs/tasks/TASK-226-recommended-sheet.md § Context
- D-220 left "in *By reason*, an On deck book stays under *On deck* (proposed)" to the plan gates; *By reason* is unchanged here (AC-5), so such a book next in a followed series still lists under *Next in a series* there. An open question for TASK-226's plan → docs/tasks/TASK-226-recommended-sheet.md § Context
- `.claude/rules/schema.md` doesn't yet say when `reading_plan.added_at` is stamped, kept and restored (a planning-doc edit, needs the owner's yes) → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- Schema review: the bare `CASCADE` on `DROP FUNCTION plan_suggestions` would drop a view that ever called the function → not tracked: nothing depends on it (a function body records no pg_depend), and D-203 chose the pattern; a future dependant would be built by views.sql after the DROP anyway
- Undo tokens carry `added_at` to the millisecond (`toISOString`), the column holds microseconds → not tracked: the ranked list compares Eastern days, so a restored row ranks exactly as before
- Test audit: `etl/test_views.sql`'s rec_rank check (every group 1–5 book ranked once, 1…N) was never run against a wrong ranking, since the base run stops at the column assertion → not tracked: `test/plan-recommended.test.ts` asserts exact ranked orders across five fixtures and discriminates

## Plan

Approved by the owner 2026-12-09 ("approve plan with recommendations"): the three plan-gate questions take the
recommended answers below.

**Answers at the gate**

- **The columns** (approved): `reading_plan.added_at timestamptz`, nullable, no default (`\copy reading_plan(...)`
  names its columns, so a loaded row stays NULL); `reading_settings.plan_view text NOT NULL DEFAULT 'recommended'`,
  `CHECK (plan_view IN ('recommended', 'by_reason'))`. Migration 0048 adds columns only: no down file.
- **Which helpers stamp `added_at`** (approved): a row *entering a period* is stamped `now()`: `placeInPlan`
  (`insertPlan`: 2.3's move from Someday, 1.4c's add, 5.36's `deckNext`), `movePlan` into a period the book isn't in
  (`shiftPlan`'s update), and 5.35's carry into the quarter you're in. A move onto a period it is already in leaves
  that row's stamp. Within a period nothing restamps (`reorderQuarter`, `moveInQuarter`, `moveToTop`, `closeGap`),
  and *Even out* (`layOut`) is a redistribution of the same books, not a placement: it keeps each row's stamp, so
  its undo needs none. Every undo that puts a row back puts back the stamp it took: `PlanPrior` and 5.36's
  `Decked` carry `addedAt` (only when the row had one, as `reread`; a token answered before 5.38c restores NULL),
  `restoreToPlan` writes it, and the three parsers (`parseMove` in `src/app/api/plan/route.ts`, `parsePlanMove`,
  `validPlanRow`/`isDecked` in `src/app/api/progress/book/route.ts`) accept an ISO timestamp or nothing.
- **How the order reaches the sheet** (approved): `plan_suggestions` gains `rec_rank int`, `rec_reason text`,
  `rec_detail text`: NULL for a book in no ranked source (groups 6–9 only); for the others, the book's most recent
  source among its surviving group 1–5 candidates (after 2.10c's series hold, as `picked`), each source dated by
  its Eastern day (`follow_next.last_read_on`, `follow_queue.last_read_on` for a followed author, `read_author`'s
  latest read, an On deck row's `added_at AT TIME ZONE 'America/New_York'`), NULL last; ties in the groups' order
  (and 2.10c's narrowest follow), then each group's own order. The by-reason columns are unchanged. The returned
  columns change, so `etl/views.sql` runs `DROP FUNCTION IF EXISTS plan_suggestions(text, text, bigint, date)
  CASCADE` first (D-203; nothing depends on it, and it is idempotent on a lagging production), and
  `etl/test_views.sql`'s column assertion names the three. One SQL call answers both views:
  `planSuggestionViews()` in `src/db/queries.ts` → `{ byReason, recommended }`, `planSuggestions` its
  `byReason` (type and order unchanged). `GET /api/plan/suggestions` answers `{ suggestions, recommended, view }`,
  `view` your `plan_view`, so the sheet (TASK-226) opens on it after a reload.

**Steps**

1. Tests first (fail for the expected reason): `test/plan-recommended.test.ts` (AC-1's `npm test` half, AC-2,
   AC-5's ranked exclusions, AC-6's column check), `test/plan-added-at.test.ts` (AC-3, the undo tokens' parsers),
   `test/settings.test.tsx` (AC-4: default, PATCH `by_reason` saves and reads, any other value 400 and saves nothing).
2. `src/db/schema.ts` the two columns; `npm run db:generate` → `drizzle/0048_*.sql` + `drizzle/meta/*`.
3. `etl/views.sql`: the DROP, the `rec_*` columns and their CTE; header comment. `etl/test_views.sql`: the column
   assertion and one ranked-order assertion on its fixture.
4. `src/db/writes.ts`: stamping and restoring as above; `saveReadingSettings` answers `planView`.
5. `src/lib/settings.ts` (`PLAN_VIEWS`, `PlanView`, `parseSettingsPatch`), `src/db/queries.ts` (`readingSettings`
   answers `planView`; `planSuggestionViews`), `src/app/api/settings/route.ts` (doc),
   `src/app/api/plan/suggestions/route.ts`, `src/app/api/plan/route.ts`, `src/app/api/progress/book/route.ts`.
6. `npm run test:db:reset`, then the touched suites, then `verify.full`.

**Files** (14 incl. tests and generated meta; schema, no UI; flagged beyond "Files likely touched":
`src/app/api/plan/suggestions/route.ts` (named in Context), `src/app/api/plan/route.ts`,
`src/app/api/progress/book/route.ts` (the undo tokens' parsers), `docs/03-data-model.md` § 4.1's 5.38c row →
Built). Size check: over 8 files with schema, but already the data half of a split (`splitPolicy: split`); a
further split would separate `added_at` from its only reader, so kept whole.

**Test strategy**

- AC-1 (npm half), AC-2, AC-5 (ranked exclusions): `test/plan-recommended.test.ts`. AC-5's by-reason half: the
  existing suites, unchanged (`plan-suggestions`, `on-deck-rank`, `parked`, `plan-page`, `capacity`,
  `follow-started-migration`).
- AC-3: `test/plan-added-at.test.ts` (place stamps, reorder keeps, Q1 → On deck restamps, the move's Undo restores,
  a quarter row stamps, a raw-inserted "loaded" row is NULL).
- AC-4: `test/settings.test.tsx`.
- AC-6: `npm run test:db:reset`, `etl/test_views.sql` (run by the suite), and a `pg_get_function_result` check.

**Plan revision 1 (implementation, 2026-12-09)**: two files beyond the list. `src/app/api/plan/decked/route.ts`
rebuilds the `Decked` it was sent field by field, so it passes `addedAt` through too, or the take-back's undo
would lose the stamp the plan carries for it. `test/plan-acceptance.test.ts` pins `reading_plan`'s and
`reading_settings`' columns (nothing derived stored): it names `added_at` and `plan_view`, each with why it is
allowed.

**Risks**: an existing test asserting an undo token with `toEqual` on a row placed through a helper gains
`addedAt` (asserted as a timestamp, never dropped); a `toEqual` on a raw-inserted row is unchanged.

## Review log

- Verify R1 FAIL (lint: 3 unused names in `planSuggestionViews`) → fixed | Verify R2 FAIL(8: exact-object assertions on undo tokens and full settings rows now carrying `addedAt` / `planView`) → extended | Verify R3 PASS (176 files, 3,497 tests)
- Spec R1 APPROVE (3 non-blocking notes: a route test on the real day; carry, Even out and the status route's token untested) → fixed in 9d0db121 | Schema R1 APPROVE | UI n/a (`ui: false`, no UI file)
- Audit R1 PASS (every AC PROVEN; 42 vitest failures and the SQL check at base; writes.ts-only revert fails 11 of 16 stamping tests)
- CI R1 (02fb2ee4) superseded by the 9d0db121 push | Verify R4 PASS (176 files, 3,500 tests) | CI R2 PASS (9d0db121: check, tests, e2e full 1-10/10) | Vercel preview PASS (02fb2ee4 built and migrated its branch; 9d0db121 skipped, tests only) | Lighthouse skipped (LIGHTHOUSE_MODE unset, D-158) | Close-out follow-ups check APPROVE | Drift R1 merge as-is (0 behind)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4 (R1 lint, R2 8 extended assertions, R3 PASS, R4 on the reviewed head)
- Review rounds: 1 (spec, schema, audit each round 1; spec's notes taken as a test commit)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`src/app/api/plan/decked/route.ts`, `test/plan-acceptance.test.ts`)
