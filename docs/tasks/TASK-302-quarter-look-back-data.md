---
id: TASK-302
title: 5.62 Look back before you plan (1 of 2) — what was planned, what was read, and your real pace
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-302 — 5.62 Look back before you plan (1 of 2) — what was planned, what was read, and your real pace

## Goal

The app can say how last quarter went against its plan, and at what pace you really read.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.62 Look back before you plan (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`). TASK-303 is the card and ticks 5.62.
- **Why something is stored:** 5.35 carries books in hand out of a quarter that ended and the review moves the rest, so the old plan can't be counted afterwards. **Stop and ask at plan time** (schema). Proposed: `quarter_planned.books` and `.words`, both NULL, written by `markQuarterPlanned` with the quarter's total as the sheet's budget counts it. Quarters marked before it stay NULL; the migration fills nothing in.
- **Read in the quarter** is `book_reads` by finish day: each read counts (D-65), a listen too, words by `plan_book_words`' rule; an undated or approximate date counts in neither the figures nor the pace (data model 2.17), and is named if any.
- **Carried** is proposed as the books now in the next quarter that had left this one, which nothing records; the plan says how it is known (a third figure written by `carryEndedQuarter`, or planned less read).
- **The pace** is words read ÷ the quarter's days ÷ words a minute (`reading_settings`), rounded to a minute. The capacity engine is `plan_capacity_on`; nothing there changes.
- *Plan at 31 minutes a day* is `PATCH /api/settings` `{ minutesPerDay }`, bounded by `SETTING_BOUNDS`.
- Decisions: D-253, D-65, D-67, D-85, D-210, D-212. Rules: `.claude/rules/schema.md`. Hard rule 2 (the figures are a fact of the day they were recorded, as `plan_acceptance.accepted_total` is).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with 6 books and 600k words recorded at *Done planning* for
2027-Q1, 4 of them (400k) finished in the quarter and 2 carried, the look
back for 2027-Q2 says 6 planned, 4 read, 400k of 600k and 2 carried, and
the minutes a day 400k words come to over 90 days at your words a minute.
Moving the carried books afterwards changes no figure. A quarter with no
record answers its reads and no planned figure. Choosing the pace saves it
and the target's capacity follows; Undo restores it. In the browser (0.11)
at 390 and 1280px: the card shows first, folds, and stays folded after a
reload; nothing resolves to `--danger`; axe passes.
- [ ] AC-2: Given *Done planning* undone and tapped again after two more books, the figures are the later ones; undone, they are gone with the row.
- [ ] AC-3: Given a reread finished in the quarter, it counts as a read and its words count.
- [ ] AC-4: Given a quarter with no reads, the answer says so and offers no pace.
- [ ] AC-5: Given a read with an `approximate` date in the quarter, it is left out and counted in *1 with no exact day*.
- [ ] AC-6: Given a pace outside the setting's bounds, the answer offers the nearest one allowed.

## Out of scope

- The card (TASK-303).
- A pace per genre or format.
- Stats over many quarters (6.2).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`
- `src/db/writes.ts`: `markQuarterPlanned`
- `src/db/queries.ts` or `etl/views.sql`: the look back
- `test/quarter-look-back.test.ts` (new), `test/plan-reminder.test.ts`
- `docs/03-data-model.md`: the 5.62 row says *Built*

## Verification

- Automated: `test/quarter-look-back.test.ts`, `test/plan-reminder.test.ts`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly.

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
