---
id: TASK-302
title: 5.62 Look back before you plan (1 of 2) — what was planned, what was read, and your real pace
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: c528b993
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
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
- [x] AC-2: Given *Done planning* undone and tapped again after two more books, the figures are the later ones; undone, they are gone with the row.
- [x] AC-3: Given a reread finished in the quarter, it counts as a read and its words count.
- [x] AC-4: Given a quarter with no reads, the answer says so and offers no pace.
- [x] AC-5: Given a read with an `approximate` date in the quarter, it is left out and counted in *1 with no exact day*.
- [x] AC-6: Given a pace outside the setting's bounds, the answer offers the nearest one allowed.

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

- Decision D-256: what *Done planning* records, what counts as carried, and that listens stay out of the pace → docs/review/decisions.md § D-256 (approved at plan)
- What the card reads, and where its frame and the figures differ → docs/tasks/TASK-303-quarter-look-back-card.md § Context (approved at plan)
- The 5.62 row says what was built → docs/03-data-model.md § 4. Proposed additions (approved at plan)
- The entity coverage row says which migration built it → docs/06-tasklist.md § Entities → tasks

## Plan

_Approved by the owner 2026-12-18 ("approve plan with recommendations"), the schema included._

**Steps**

1. `quarter_planned` gains `books` (integer), `words` (bigint) and `carried` (integer), all NULL or all set (a CHECK). Migration 0058 adds them and fills nothing in, so a quarter recorded before it stays NULL. No down file: it only adds columns.
2. `markQuarterPlanned` writes the quarter's `books` and `planned_words` from `plan_capacity_on` (the sheet's budget), under the plan lock, with `carried` 0. A second press still changes nothing; the Undo deletes the row. *Revised after the schema review, not at the owner's gate:* a quarter already over keeps NULL figures, since its close has moved books out and the plan as made can't be read; the owner agrees it by merging.
3. **Carried is a third recorded figure**: `carryEndedQuarter` adds the books it moves and `decideLeftover`'s *Next quarter* adds one, in the same transaction, only on a row that has figures. Their Undo (`DELETE /api/plan/close`, through a new `undoClose`) takes the count back. Not planned less read: every read counts, so a book you read without planning it would hide one that was carried.
4. `src/lib/look-back.ts` (pure): the quarter's days, and the pace with the nearest pace the setting allows (`SETTING_BOUNDS`).
5. `quarterLookBack(userId, period, day)` in `src/db/queries.ts`, for the quarter before `period`: planned, read, carried, genres, the books with no word count by title, reads with no exact day, and the pace. No route: TASK-303 chooses it.
6. Docs: the data-model row, D-256, a note for TASK-303.

**Settled by the recommendation**

- **Listens**: each is a read and its words count as read, but the pace is the text reads' words. The budget the pace sets leaves listens out (D-112), so counting them would plan more than you read.
- **A quarter still running** (the next one opens two weeks early): the pace is over its days so far, today included, as 5.21 counts the days left; *carried* isn't known until it ends, so it is null.
- **An undated read** is in no quarter, so it can't be named for one; an approximate one is counted in *no exact day*.

**Files**: `src/db/schema.ts`, `drizzle/0058_*.sql` (and `drizzle/meta`), `src/db/writes.ts`, `src/db/queries.ts`, `src/lib/look-back.ts` (new; not in *Files likely touched*), `src/app/api/plan/close/route.ts` (its Undo; not in the list), `test/quarter-look-back.test.ts` (new), `test/plan-reminder.test.ts`, docs.

**Test strategy**: `test/quarter-look-back.test.ts` has one describe per criterion, AC-1 to AC-6, with the migration's NULLs; `test/plan-reminder.test.ts` pins the table's columns. AC-1's browser half is TASK-303's.

**Size**: one layer (schema, writes, reads), no UI. Not split further.

## Review log

Verify R1 FAIL (genre guard matched a sort variable → fixed; `hardcover-series.test.ts` fails on `main` too, #511; two environmental, passed alone) → R2 PASS (rebased on `main` with #511) | Spec R1 APPROVE | Schema R1 APPROVE (a quarter already over kept figures → fixed) | Audit R1 PASS | Close-out check CHANGES (D-256 held a rule the owner hadn't settled → taken out, recorded as a plan revision) | CI R1 PASS (every project, run 50531054613)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1, and a close-out check
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
