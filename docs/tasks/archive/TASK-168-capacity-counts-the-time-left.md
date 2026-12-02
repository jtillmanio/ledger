---
id: TASK-168
title: 5.21 The quarter and year you're in count only the time left
status: Done
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 6b45fcad
---

# TASK-168 — 5.21 The quarter and year you're in count only the time left

## Goal

When you plan the quarter or year you're in, the room it offers is what the days left can hold, not a whole quarter's or year's worth, so a quarter planned with a month to go shows a month of room.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.21 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061). Not a cutover gate.
- Today: `plan_capacity` (`etl/views.sql`, task 2.1, D-37, D-115) gives a year minutes × words a minute × the year's days and a quarter a quarter of that, whatever the date. Its readers: `planCapacity`, `capacityRows`, `emptyYear` and `planYears` (`src/db/queries.ts`; `emptyYear` computes the same figure in TypeScript through `wordsPerYear` for a year nothing is planned in), `planSuggestions`' room for *Fits the room left*, `plan_overage` (its rule, 2.7) and the plan page's `roomAhead` and `decisionState` (`src/lib/plan-rail.ts`).
- **Open question for the plan:** whether the view reads today itself or the caller passes it, as `planSuggestions` takes `today`. The entry says decide at plan time. Today is the Eastern day (`today()`, `src/lib/finish-date.ts`; 1.16, D-67).
- **Open question for the plan:** what else follows the smaller capacity, and whether each should. `plan_overage` and `decisionState` read the same capacity, so in December the year's amber card (2.7) and *Move the overage* would fire against the days left, and a stretch year accepted at an earlier total (`plan_acceptance.accepted_total`) compares against a smaller figure. The plan names each reader and what it does; anything the owner wants kept at the whole period's figure is a question, not a guess.
- The change amends D-37's capacity, so it ships a decisions row (`docs/review/decisions.md`, `workflow.decisions` is `propose`).
- 5.27 (TASK-174) builds its warning on this figure.
- Rules: `.claude/rules/schema.md` (capacity lives in `etl/views.sql`, never stored; hard rule 2).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01, 2026-Q4 with nothing planned has 31 × 45 × 185 = 258,075 words of room, and 2026 the same; 2027-Q1 has 759,656, as before; a book read on 2026-11-15 and planned in 2026-Q4 takes nothing from that room, and a to-read one of 100,000 words leaves 158,075.
- [x] AC-2: Given today is 2026-12-01 and the same settings, when `planCapacity` reads 2026 with nothing planned (the `emptyYear` path) and with one book planned in another 2026 quarter (the view's path), then both answer 2026-Q4's capacity as 258,075 and Q1–Q3's as they did before the change (expected: the two paths agree).
- [x] AC-3: Given today is 2026-12-31, then 2026-Q4's capacity is 1 × 45 × 185 = 8,325 (today included); given today is 2027-01-01, 2026-Q4 is a past period and its capacity is as before the change.
- [x] AC-4: Given today is 2026-12-01, the same settings, 200,000 to-read words planned in 2026-Q4 and two unplanned to-read books of 50,000 and 100,000 words, when `planSuggestions(…, '2026-Q4', '2026-12-01')` runs, then *Fits the room left* may list the 50,000-word book and never the 100,000-word one (expected: its room is 58,075; before the change it was 559,656 and both fit).
- [x] AC-5: `docs/review/decisions.md` has a new row amending D-37's capacity, naming the periods that count from today and the answer to the today question above.

## Out of scope

- The warning when the quarter you're in won't fit the time left: 5.27 (TASK-174).
- Reordering the plan page's quarters: 5.22 (TASK-169).
- Changing the reading pace's settings or how a book's words are counted (`plan_book_words`).
- Any change to how past or future periods count.

## Files likely touched

- `etl/views.sql`: `plan_capacity` (and `plan_overage` if the plan keeps it on the whole period)
- `src/db/queries.ts`: `planCapacity`, `capacityRows`, `emptyYear`, `planYears`, `planSuggestions` (today passed or read)
- `src/lib/plan-rail.ts`: `wordsPerYear`, if `emptyYear`'s figure moves with the view
- `test/capacity.test.ts`: AC-1 to AC-4
- `docs/review/decisions.md`: AC-5

## Verification

- Automated: `test/capacity.test.ts` gains AC-1 to AC-4 against `TEST_DATABASE_URL`, with today fixed; `test/plan-suggestions.test.ts` still passes.
- Manual: on the dev database in December, open `/books/plan` → expected: Q4's room reads against the days left, Q1–Q3 and next year's quarters as before.

## Follow-ups

- 5.27 builds on this figure, and the dashboard strip still labels this quarter's capacity *Xk a quarter* (`src/components/QuarterStrip.tsx`), which now means what's read plus what the days left hold; the line 5.27 adds to that strip is where to settle the wording → docs/tasks/TASK-174-quarter-wont-fit-time-left.md § Context
- `docs/03-data-model.md`'s `plan_capacity` row describes only the whole-period rule; a planning-doc edit, so queued for the owner's yes → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- D-37 and D-115 marked "Amended by D-203" → docs/review/decisions.md § D-37, D-115
- A SQL function's body records no `pg_depend` (schema review R1, MINOR): a migration that drops views by `pg_depend` won't find `plan_capacity_on`/`plan_overage_on`; accepted, and said where the next migration author reads it → docs/review/decisions.md § D-203 (and the comment above `plan_capacity` in `etl/views.sql`)

## Plan

Approved by the owner with the recommendations below (2026-12-02: "approve plan with recommendations").

**Answers to the two open questions**

- *Today:* the caller passes it. `plan_capacity`'s body becomes `plan_capacity_on(p_today date)`, an inlinable SQL function, and `plan_capacity` is `SELECT * FROM plan_capacity_on(<the Eastern day>)`, same columns, for every reader that passes none (`plan_overage`, `planDecision`, the move preview, the e2e specs). `capacityRows`, `planCapacity` and `planYears` take `today` (default `today()`), and `planSuggestions` passes its own.
- *What follows:* everything that reads the capacity, with no code change: the rail's rule, `plan_overage` (*Move the overage*), the amber card (`decisionState`), `roomAhead`, *Fits the room left*. `planned_words` keeps its meaning (read books included), and in the period you're in the capacity is **the days left × minutes × words a minute plus the words already read there**, so room (capacity − planned) is the days left less what is still unread, and a read book takes nothing from it (the Check). `plan_acceptance.accepted_total` compares against `planned_words` as before, so a settled stretch year stays settled; a year that fit can turn amber in December when its unread words pass the days left, which is the point (and 5.27's warning).

**Steps**

1. `etl/views.sql`: `plan_capacity_on(p_today)`, the view's aggregate plus `read_words` (internal); a period is current when its year is `p_today`'s and its quarter is `p_today`'s or null; its capacity is `rate × (period end − p_today)` days + `read_words`. Past and later periods as before. `plan_capacity` wraps it at `(now() AT TIME ZONE 'America/New_York')::date`.
2. `src/lib/settings.ts`: `periodCapacity(settings, year, quarter, today)`, the same rule for a year nothing counts in (no read words).
3. `src/db/queries.ts`: `capacityRows` reads `plan_capacity_on(${today})`; `planCapacity`, `planYears` take `today`; `emptyYear` uses `periodCapacity`; `planDecision`'s fallback too; `planSuggestions` passes `today` to `planCapacity`.
4. `src/db/writes.ts`: the move preview's fallback (no row for the year) uses `periodCapacity` at `today()`.
5. Tests, then `docs/review/decisions.md` D-203.

**Files**

- `etl/views.sql`: the function and the view
- `src/lib/settings.ts`: `periodCapacity` (*listed `plan-rail.ts`; `wordsPerYear` lives here*)
- `src/db/queries.ts`: the readers
- `src/db/writes.ts`: the preview's fallback (*not in the list*: it computes the same figure for a year nothing counts in)
- `test/capacity.test.ts`: AC-1 to AC-4, and the view equals the function at `today()`
- `docs/review/decisions.md`: D-203 (AC-5)
- *Revision 1 (Verify R1):* `test/plan-page.test.tsx`: its *Suggest* test fixes today at 2027-05-10, so Q2 is the quarter you're in and now holds 52 days; *Suggest* opens at Q3, the first whole empty quarter (the new rule, asserted).

- *Revision 2 (schema review R1, MAJOR: fixtures in 2027 break once 2027 comes):* every app reader passes `today()` (`planDecision`, `planOverage`, the move preview, `acceptStretch`, `moveOverage` too); `etl/views.sql` adds `plan_overage_on(p_today)`, `plan_overage` its wrapper; `test/capacity.test.ts`, `test/plan-acceptance.test.ts`, `test/plan-rail.test.ts` fix `today()` at 2026-06-15 and `etl/test_views.sql` reads the functions at it (plus one check of the time-left rule on 2027-08-15); a run with the clock moved to 2027-02-15 passes. *CI R1:* `test/e2e/books-dashboard.spec.ts`'s stack fixture (three 30k books) folded only at a whole quarter's scale; 20k books fold at any scale this quarter can have.

**Test strategy**

- AC-1: `capacity.test.ts` "the period you're in counts from today" › nothing planned, a read book, a 100k to-read book (2026-12-01).
- AC-2: same file › the empty-year path and the view's path agree.
- AC-3: same file › 2026-12-31 and 2027-01-01.
- AC-4: same file › `planSuggestions('2026-Q4', '2026-12-01')` lists the 50k book in *Fits the room left*, never the 100k.
- AC-5: manual read of the decisions row (spec-reviewer).

**Risks:** the EXPLAIN test (a year's read filters before it aggregates) needs the function inlined; e2e specs that plan in the current year read `plan_capacity`, so they follow, and CI's full run is the check.

## Review log

- Verify R1 FAIL(1: plan-page.test.tsx's Suggest target, the new rule) → fixed (plan revision 1) | Verify R2 PASS | PR #395 opened
- Spec R1 APPROVE (2 notes, both done) | Schema R1 CHANGES (MAJOR: 2027 fixtures on the real clock; MINOR: pg_depend) | CI R1 FAIL (books-dashboard.spec.ts:541, :582, the stack fixture, every project) → fixed (plan revision 2)
- Verify R3 FAIL(1: owner-checklist.test.ts, the new item's *after the switch:*) → fixed, that file PASS | clock moved to 2027-02-15: every capacity suite and test_views.sql PASS
- Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (AC-1–AC-4 discriminating) | CI R2 PASS (every project) | Close-out check APPROVE
- Drift R1 update first (main took 5.22, #396: a conflict in docs/06-tasklist.md, the two rows' Done cells, both kept; both changed test/plan-page.test.tsx and test/plan-rail.test.ts, merged clean) → rebased | the shared tests, test_views.sql and plan-quarters.spec.ts PASS | Verify R4 PASS | CI R3 watched by the owner

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2 (spec, schema); audit 1; CI 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
