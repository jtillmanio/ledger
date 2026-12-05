---
id: TASK-210
title: 5.34 Plan one quarter at a time (2 of 4) — Done planning, and when the reminder is due
status: Ready
depends_on: [TASK-209]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: with today 2026-12-18 and 2027-Q1 not planned the reminder is due, *Done planning* makes it not due, and its Undo makes it due again. TASK-209 proves the dates and the refusal; TASK-211 and TASK-212 the browser half): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: With N = 2 and 2026-Q4 recorded as planned, `planReminder` answers null on 2026-12-17 and `2027-Q1` on 2026-12-18. On 2027-01-05, with 2027-Q1 still unplanned, it answers `2027-Q1`. With 2027-Q1 recorded, it answers null until 2027-03-18.
- [ ] AC-3: `POST /api/plan/planned { period: "2027-Q1" }` on 2026-12-18 writes one row, and a second POST leaves one row. `DELETE` removes it. `{ period: "2027" }`, `{ period: "on_deck" }` and a closed `2027-Q2` each answer 400 and write nothing.
- [ ] AC-4: Right after the migration, with today in 2026-Q4, `planReminder` answers null (as the plan approves for the quarter it lands in).
- [ ] AC-5: `quarter_planned` is in `src/db/export-tables.ts`, `test/export-tables.test.ts` passes, and the table has no `user_id` column.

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
