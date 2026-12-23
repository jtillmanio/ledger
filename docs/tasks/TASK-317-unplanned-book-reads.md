---
id: TASK-317
title: 5.45b The book in hand you didn't plan is drawn where it takes room (1 of 2) — the reads and Even out
status: Ready
depends_on: [TASK-254, TASK-315]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-317 — 5.45b The book in hand you didn't plan is drawn where it takes room (1 of 2) — the reads and Even out

## Goal

The app can say which unplanned book is taking room in the quarter you're in, and *Even out*'s figures count it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.45b (M17; from TASK-254, PR #470). Feature F-21. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`; the whole is over eight files). TASK-318 draws it and ticks 5.45b.
- **The source** is `plan_hand_on(p_today)` (`etl/views.sql`), which `plan_capacity` and `plan_overage_on` already use: each book in hand with no plan row, its words left, in the quarter you're in. Read it; don't work the rule out again.
- **The reads that miss it:** `quarterBlocks`, `planRail` and `planRows` (`src/db/queries.ts`), all from `plan_book_words`. The new rows must be told apart from planned ones (they have no ordinal and can't be moved), or come from a read of their own: other callers of these three expect planned books only.
- **Even out:** `GET /api/plan/rebalance` previews with `evenQuarters` (`src/lib/plan-rail.ts`), and `evenOutQuarters` (`src/db/writes.ts`) writes by the same function. They must keep agreeing. The unplanned book's words stay in the quarter you're in; it is never moved and never written.
- **Stop and ask at plan time:** whether a book finished unplanned in the quarter joins that quarter's *read* count. Today it leaves the count when it is finished.
- TASK-315 settles what *Even out* does with a closed quarter, so it goes first.
- Decisions: D-224 (5.45), D-37, D-210. Rules: `.claude/rules/schema.md`. Hard rule 2: nothing derived is stored.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves *Even out*'s line and that nothing writes a plan row, TASK-318 the drawing):
(proposed; the owner agrees it by merging or edits it first)
`npm run test:e2e`: with this quarter holding One (92k), Two (read, 30k)
and Three (100k), and the hero Reading with no plan row (146k), the
dashboard strip draws four blocks, the hero's first, grey and not a
button, and *1 of 4 read*; the plan rail's column for the quarter lists
the hero first and it can't be dragged; the planning page's quarter
lists four rows; *Even out*'s delta line counts the hero's 146k in the
quarter; nothing writes a `reading_plan` row.
- [ ] AC-2: Given two books in hand with no plan row, both are answered, each with its words left, in the order `plan_overage_on` runs them.
- [ ] AC-3: Given the quarter's rows and the unplanned books, their words add up to `plan_capacity`'s `planned_words` for that quarter.
- [ ] AC-4: Given an unplanned book in hand, *Even out*'s preview and the layout it then writes give the same words in every quarter.
- [ ] AC-5: Given a book in hand that is planned, or a quarter you're not in, no unplanned book is answered.
- [ ] AC-6: Given an unplanned book with no word count and no page count, it is answered with no words and adds nothing to any total.

## Out of scope

- Drawing it (TASK-318).
- Changing what `plan_capacity` counts.

## Files likely touched

- `src/db/queries.ts`: the read
- `src/lib/plan-rail.ts`: `evenQuarters`
- `src/app/api/plan/rebalance/route.ts`
- `src/db/writes.ts`: `evenOutQuarters`
- `test/plan-rail.test.ts`, `test/plan-acceptance.test.ts`, `test/capacity.test.ts`

## Verification

- Automated: `test/plan-rail.test.ts` (the read, the totals), `test/plan-acceptance.test.ts` (preview against write).
- Manual: none beyond the tests: the drawing is TASK-318's.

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
