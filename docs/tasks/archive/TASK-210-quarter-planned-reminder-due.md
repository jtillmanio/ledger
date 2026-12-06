---
id: TASK-210
title: 5.34 Plan one quarter at a time (2 of 4) — Done planning, and when the reminder is due
status: Done
depends_on: [TASK-209]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 22550240
---

# TASK-210 — 5.34 Plan one quarter at a time (2 of 4) — Done planning, and when the reminder is due

## Goal

The Ledger knows when a quarter's plan has been made. *Plan the next quarter* comes due when that quarter opens and stays due until you mark it done, with an Undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.34 (M17), *The reminder stays until the plan is made* bullet. D-210, D-105 (the in-app reminder's pattern). Feature F-23. Its **Check:** is the contract.
- **Split, 2 of 4.** TASK-209 built the open-quarter rule and the setting. This part stores *Done planning* and decides when the reminder is due. TASK-211 draws closed quarters; TASK-212 draws the reminder and the sheet's *Done planning* button, and its merge ticks 5.34.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **Where *Done planning* is kept.** **Stop and ask at plan time** (a new table). Proposed: `quarter_planned(period text PRIMARY KEY, planned_at timestamptz NOT NULL DEFAULT now())` with a CHECK that `period` is a quarter, like 5.27's `quarter_keep` (`src/db/schema.ts`, D-204). It has no `user_id` (D-91) and is added to `src/db/export-tables.ts`'s `CATALOG_TABLES` beside `quarter_keep` (hard rule 7). The owner's intent, so stored (hard rule 2). Its Undo deletes the row.
- **When it is due.** Due for a quarter that is open (TASK-209's rule) and has no `quarter_planned` row. If the quarter starts unplanned, it stays due. **Stop and ask at plan time:** the day this ships, the quarter you're in has no row either, so the reminder would fire at once. Proposed: the migration records the quarter it lands in as planned, so the first reminder is for the next one. Derived from today, the setting and the table, never stored (as 5.15's `reviewDue`, `src/lib/parked.ts`). Today is the caller's argument.
- **The write.** Proposed: `POST /api/plan/planned { period }` records it (a second call changes nothing), `DELETE` is its Undo. A bare year, On deck or a closed quarter answers 400.
- **What the screens read.** One query (proposed `planReminder(userId, today)` in `src/db/queries.ts`) answers the due quarter or null, for TASK-212's dashboard line and Inbox row (`src/lib/inbox.ts`, as `parkedReview` feeds the *Parked review* row).
- Data model: `docs/03-data-model.md` § 4. Proposed additions (the plan adds the table). Architecture: `docs/02-architecture.md` § 5 (the new route).
- Decisions: D-210, D-105, D-204, D-91, D-67. Hard rules 2, 4 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: with today 2026-12-18 and 2027-Q1 not planned the reminder is due, *Done planning* makes it not due, and its Undo makes it due again. TASK-209 proves the dates and the refusal; TASK-211 and TASK-212 the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with N = 2 and today 2026-12-01, 2026-Q4 is open and
2027-Q1 is closed, opening 2026-12-18; on 2026-12-18, 2027-Q1 is open
and 2027-Q2 is not; with N = 0, 2027-Q1 opens 2027-01-01. A write
placing a book in 2027-Q2 is refused with its reason and writes nothing,
while `2027` and On deck are accepted. With today 2026-12-18 and 2027-Q1
not planned, the reminder is due; *Done planning* makes it not due, and
its Undo makes it due again. In the browser (0.11) at 390 and 1280px:
the picker's 2027-Q2 chip is disabled and reads *Opens 18 Mar*; the
dashboard line opens the plan sheet on 2027-Q1 with *On deck* first;
nothing resolves to `--danger`; axe passes.
- [x] AC-2: With N = 2 and 2026-Q4 recorded as planned, `planReminder` answers null on 2026-12-17 and `2027-Q1` on 2026-12-18. On 2027-01-05, with 2027-Q1 still unplanned, it answers `2027-Q1`. With 2027-Q1 recorded, it answers null until 2027-03-18.
- [x] AC-3: `POST /api/plan/planned { period: "2027-Q1" }` on 2026-12-18 writes one row, and a second POST leaves one row. `DELETE` removes it. `{ period: "2027" }`, `{ period: "on_deck" }` and a closed `2027-Q2` each answer 400 and write nothing.
- [x] AC-4: Right after the migration, with today in 2026-Q4, `planReminder` answers null (as the plan approves for the quarter it lands in).
- [x] AC-5: `quarter_planned` is in `src/db/export-tables.ts`, `test/export-tables.test.ts` passes, and the table has no `user_id` column.

## Out of scope

- The dashboard line, the Inbox row and the *Done planning* button (TASK-212).
- An email or push notification (D-105: in the app first; the email is 7.6's).
- The close-of-quarter review (5.35).

## Files likely touched

- `src/db/schema.ts`, `drizzle/0042_<tag>.sql`, `drizzle/meta/` — `quarter_planned`
- `src/db/export-tables.ts` — the new table
- `src/db/writes.ts` — record and undo *Done planning*
- `src/db/queries.ts` — `planReminder`
- `src/app/api/plan/planned/route.ts` (new) — POST and DELETE
- `docs/02-architecture.md` § 5 — the route
- `test/plan-reminder.test.ts` (new) — AC-1's part, AC-2 to AC-4

## Verification

- Automated: `test/plan-reminder.test.ts`; `test/export-tables.test.ts`.
- Manual: on the dev database, `POST /api/plan/planned` for the next quarter while its window is open → one `quarter_planned` row; `DELETE` → none.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision D-212: *Done planning* is a `quarter_planned` row, a closed quarter answers 400 (no plan write, so not D-211's 409); the migration records the quarter it lands in; once the next quarter is open only it can be due → docs/review/decisions.md § D-212 (approved at plan)
- TASK-212: read `planReminder(userId, today)` for the dashboard line and Inbox row; *Done planning* POSTs `/api/plan/planned { period }`, its Undo DELETEs it (409 when there is no row); the dev database's seed row hides the line until the next quarter opens → docs/tasks/TASK-212-plan-reminder-screens.md § Context (approved at plan)
- Both reviewers: `quarterAfter` (new, `src/lib/plan-open.ts`) repeated `nextQuarter` in `src/db/writes.ts` → not tracked: done in this PR (`nextQuarter` delegates to it, commit 16d0f361)

## Plan

Approved 2026-12-05 by the owner ("approve plan", "use all recommendations"): the two plan-time questions take the proposals. *Done planning* is a new table, `quarter_planned(period text PRIMARY KEY, CHECK 'YYYY-Qn', planned_at timestamptz NOT NULL DEFAULT now())`, no `user_id` (D-91); the migration records the quarter it lands in (its Eastern day, D-67) as planned, so the first reminder is for the next quarter.

**Steps**
1. `src/db/schema.ts`: `quarterPlanned`, as `quarterKeep`. `npm run db:generate` writes `drizzle/0042_quarter_planned.sql` + `drizzle/meta/` (snapshot, journal); append by hand one statement inserting `to_char((now() AT TIME ZONE 'America/New_York')::date, 'YYYY"-Q"Q')`. No down file (no column dropped or retyped).
2. `src/db/export-tables.ts`: `quarter_planned` in `CATALOG_TABLES` beside `quarter_keep`; `test/comics-load.test.ts`'s `BOOK_TABLES` (it pins every books-side table).
3. `src/lib/plan-open.ts`: `quarterOf(day)`, `quarterAfter(period)` and `reminderQuarter(today, weeks, planned)`, pure: once the next quarter is open it alone can be due (due while unplanned); before that, the quarter you're in is due while unplanned. Never stored (hard rule 2).
4. `src/db/queries.ts`: `planReminder(userId, today)`: N from `reading_settings` (the default with no row) and the `quarter_planned` rows for those two quarters → the due quarter or null.
5. `src/db/writes.ts`: `markQuarterPlanned(userId, period)` runs `assertOpen` (TASK-209's one check) in a transaction, then inserts on conflict do nothing (true when it wrote); `undoQuarterPlanned(period)` deletes the row (false when there was none).
6. `src/app/api/plan/planned/route.ts` (new): POST `{ period }` records it; not a quarter (`2027`, `on_deck`) → 400; a closed quarter → 400 with `ClosedQuarter.answer()` (AC-3 says 400; D-211's 409 is for plan writes). DELETE `{ period }` is the Undo; 409 when there was no row.
7. Docs: `docs/02-architecture.md` § 5 (the route), `docs/03-data-model.md` § 4 (the table), `.claude/rules/schema.md` (one sentence beside the open-quarter rule).

**Files**: `src/db/schema.ts`, `drizzle/0042_quarter_planned.sql`, `drizzle/meta/*` (generated), `src/db/export-tables.ts`, `src/lib/plan-open.ts` (not in the likely list: the pure due rule), `src/db/queries.ts`, `src/db/writes.ts`, `src/app/api/plan/planned/route.ts`, `test/plan-reminder.test.ts`, `test/comics-load.test.ts` (not in the list: pins the tables), `docs/02-architecture.md`, `docs/03-data-model.md`, `.claude/rules/schema.md` (not in the list).

**Test strategy** (`test/plan-reminder.test.ts` unless named)
- AC-1 (this part): *the reminder is due on 2026-12-18 for 2027-Q1, Done planning settles it, its Undo brings it back* — through the route with today mocked.
- AC-2: `planReminder` at 2026-12-17, 2026-12-18, 2027-01-05, 2027-03-17 and 2027-03-18; plus `reminderQuarter` unit cases (N = 0, both unplanned).
- AC-3: POST twice → one row; DELETE → none, a second DELETE 409; `2027`, `on_deck`, a closed `2027-Q2` → 400 and no row.
- AC-4: in a rolled-back transaction, drop the table and run all of 0042: exactly one row, the current Eastern quarter. Committed, that row makes `planReminder` on the quarter's first day null; with no row it answers that quarter.
- AC-5: `test/export-tables.test.ts`; `information_schema.columns` shows no `user_id` on `quarter_planned`.

**Risks**: a Release on or after 18 Dec makes 2027-Q1's reminder due at once — the reminder doing its job. Size: 9 hand-written files plus generated meta; schema without UI and already a split, kept whole.

## Review log

- Verify R1 PASS (152 files, 3126 tests) | PR #416 opened ready (D-145) | CI R1 PASS (797d18c3: tests, scope, e2e full 1–10/10, Vercel)
- Spec R1 APPROVE (all ACs PASS; 400 over D-211's 409 judged right) | Schema R1 APPROVE (MINOR: `quarterAfter` repeats `nextQuarter`) → fixed in 16d0f361 (both reviewers noted it; not re-run: a two-line delegation, its callers' tests pass)
- Audit R1 PASS (AC-1 to AC-5 PROVEN; the new file fails to load against base, export-tables discriminating with the schema alone)
- Verify R2 PASS (152 files, 3126 tests; head with the dedupe and the close-out) | Close-out check APPROVE (3 follow-ups: 2 placed, 1 done in this PR)
- Drift R1 merge as-is (0 behind) | CI R2 PASS (194901dc: tests, scope, e2e full 1–10/10, e2e-budget, Vercel) | Drift R2 merge as-is | Lighthouse skipped (`LIGHTHOUSE_MODE` not set)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
