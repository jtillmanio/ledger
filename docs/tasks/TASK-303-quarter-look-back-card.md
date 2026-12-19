---
id: TASK-303
title: 5.62 Look back before you plan (2 of 2) — the card, and planning at your real pace
status: Ready
depends_on: [TASK-294, TASK-302]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-303 — 5.62 Look back before you plan (2 of 2) — the card, and planning at your real pace

## Goal

Planning the next quarter opens with how the last one went, and offers a budget you will really read.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.62 Look back before you plan (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2** (`workflow.splitPolicy: split`). Its merge ticks 5.62.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **When:** on the quarter *Plan the next quarter* is due for (5.34's `due`), or the one you're in during its first weeks; the plan settles the end. *Left from Q4* (5.35) stays the first thing to do, under the card.
- **The words:** plain and kind. *6 planned, 4 read. You read about 31 minutes a day; your setting is 45.* Reading more than planned says so the same way.
- **Folding** is remembered for that quarter: a cookie, as *Show covers* is (D-156), or a column; ask at plan time.
- **Choosing the pace** changes every budget in the app, so the line says that. Its Undo puts the old setting back (`PaceSettings.tsx` has the write), and the sheet's budget follows at once (2.0c).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-156, D-204, D-210. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rule 6.
- *From TASK-302 (5.62, PR #512):* the data is `quarterLookBack(userId, period, day)` in `src/db/queries.ts` (`period` is the quarter being planned; the answer is about the one before it). No route reads it yet. *Plan at N* saves `pace.offer`, which can differ from `pace.minutes`; `pace.setting` is what Undo puts back.
- *From TASK-302 (5.62, PR #512):* the pace counts text reads only (D-256), though a listen is in *4 read* and in the words; `listened` says how many, so the card can say why the pace looks low. The roadmap's "the words finished in the quarter" reads as if listens counted.
- *From TASK-302 (5.62, PR #512):* the next quarter opens two weeks before this one ends, so the card often shows a quarter still running: `ended` is false, `carried` is null and the pace is over `days` so far. Once it has ended, `carried` is what has been carried *so far*: it grows as *Left from Q4* is decided.
- *From TASK-302 (5.62, PR #512), open question for the plan:* the frame names the books carried and still to decide, but the record keeps only how many were carried. Names can come from `quarterClose` (`carried`, `decide`), which follows the plan as it is now; does the card show the count, or the names?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [ ] AC-2: Given a quarter with no recorded plan, the card shows what was read and no planned figure, and doesn't mention the lack as a fault.
- [ ] AC-3: Given no reads last quarter, there is no card.
- [ ] AC-4: Given *Plan at 31 minutes a day*, the budget line changes without a reload and the toast's Undo changes it back.
- [ ] AC-5: Given a pace equal to the setting, the card says you read at your pace and offers nothing.
- [ ] AC-6: The card: the UX floor (`docs/04-design.md` § 10) is met: a heading and a disclosure button that says its state, figures in text and not colour alone, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- A look back on the dashboard or by email.
- Planning a year from last year.

## Files likely touched

- `src/components/` (new): the card
- `src/components/PlanSheet.tsx`: where it sits
- `src/app/api/plan/suggestions/route.ts`, or a route of its own
- `src/app/globals.css`: styles, tokens only
- a new component test, `test/e2e/plan-reminder.spec.ts`

## Verification

- Automated: a component test (each state), one flow in `test/e2e/plan-reminder.spec.ts` with axe.
- Manual: in `npm run dev`, with the next quarter due, *Plan Q1 2027* → expected: last quarter's figures match what you know you read.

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
