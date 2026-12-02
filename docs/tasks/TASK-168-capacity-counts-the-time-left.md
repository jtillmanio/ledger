---
id: TASK-168
title: 5.21 The quarter and year you're in count only the time left
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01, 2026-Q4 with nothing planned has 31 × 45 × 185 = 258,075 words of room, and 2026 the same; 2027-Q1 has 759,656, as before; a book read on 2026-11-15 and planned in 2026-Q4 takes nothing from that room, and a to-read one of 100,000 words leaves 158,075.
- [ ] AC-2: Given today is 2026-12-01 and the same settings, when `planCapacity` reads 2026 with nothing planned (the `emptyYear` path) and with one book planned in another 2026 quarter (the view's path), then both answer 2026-Q4's capacity as 258,075 and Q1–Q3's as they did before the change (expected: the two paths agree).
- [ ] AC-3: Given today is 2026-12-31, then 2026-Q4's capacity is 1 × 45 × 185 = 8,325 (today included); given today is 2027-01-01, 2026-Q4 is a past period and its capacity is as before the change.
- [ ] AC-4: Given today is 2026-12-01, the same settings, 200,000 to-read words planned in 2026-Q4 and two unplanned to-read books of 50,000 and 100,000 words, when `planSuggestions(…, '2026-Q4', '2026-12-01')` runs, then *Fits the room left* may list the 50,000-word book and never the 100,000-word one (expected: its room is 58,075; before the change it was 559,656 and both fit).
- [ ] AC-5: `docs/review/decisions.md` has a new row amending D-37's capacity, naming the periods that count from today and the answer to the today question above.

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
