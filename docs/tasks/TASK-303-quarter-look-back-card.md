---
id: TASK-303
title: 5.62 Look back before you plan (2 of 2) — the card, and planning at your real pace
status: Review
depends_on: [TASK-294, TASK-302]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 4311cd7f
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [x] AC-2: Given a quarter with no recorded plan, the card shows what was read and no planned figure, and doesn't mention the lack as a fault.
- [x] AC-3: Given no reads last quarter, there is no card.
- [x] AC-4: Given *Plan at 31 minutes a day*, the budget line changes without a reload and the toast's Undo changes it back.
- [x] AC-5: Given a pace equal to the setting, the card says you read at your pace and offers nothing.
- [x] AC-6: The card: the UX floor (`docs/04-design.md` § 10) is met: a heading and a disclosure button that says its state, figures in text and not colour alone, 44px on the phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- The choices this card settles: when it shows, the fold cookie, carried as a count, and what each pace button does (approved at plan); the decision carries the data model's 5.62 row (§ 4.1), which still asked whether the fold is a cookie → docs/review/decisions.md § D-271
- The UI walk ran on the test database, because a worktree has no `.env` and no passcode for development → not tracked: already tracked in docs/OWNER-CHECKLIST.md § Actions from follow-ups (from TASK-299, PR #527)
- The sheet's search label reads *Title, author, series or universe*, which the look-back frame draws differently → not tracked: 5.31 built that label on purpose, and this card doesn't touch it
- Two optional tightenings from the test audit (draw the target quarter first in the "only on the quarters the page names" test; an undecided book two quarters back in the route test) → not tracked: the audit passed without them and no criterion depends on them

## Plan

_Approved by the owner in session, 2026-12-23 ("approve plan with recommendations", sent before the plan was drafted, with "no input needed from me"). Built in an Opus session though the task says `sonnet`, for the same reason._

**Steps**

1. `src/lib/look-back.ts`: which sheets show the card (`lookBackPeriods(due, day)`), the fold cookie (`foldedIn`, `writeFolded`) and the words (`paceLine`, `listed`). Pure but for the cookie write.
2. `GET /api/plan/look-back?period=2027-Q1`: `quarterLookBack`, plus `decide` (the titles *Left from Q4* still lists, once the quarter is over) and `holds` (the planned quarter's capacity at the setting and at the offer). Read only, never cached.
3. `src/components/LookBack.tsx`: a heading holding the disclosure button, then the figures, the pace and its two buttons. A skeleton, a neutral error with *Try again*, and nothing at all when nothing was read.
4. `PlanSheet` draws it after the lede and before the search, on the periods the page names (`figures.lookBack`).
5. Styles from the mockup's `.pq-fold` and `.pq-back`, tokens only; the mockup's two frames and its note redrawn where the build differs.

**Recommendations taken**

- **When:** the quarter *Plan the next quarter* is due for, and the quarter you're in for its first 14 days, so a plan made before the last quarter ended still gets its finished figures.
- **Folding** is a cookie, `ledger_look_back`, as D-156: a device's choice, no column. The card is open until you fold it (the Check: *shows first, folds, and stays folded*); the mockup's other frames draw it folded.
- **Carried is a count**, the recorded one, so moving a book afterwards changes nothing (the Check). *Still to decide* names its books, from the same review as *Left from Q4*.
- *Keep 45* writes nothing and folds the card. *Plan at N* saves `pace.offer`; its Undo puts `pace.setting` back.
- The line names the quarter (*Q1 holds 523k words, not 760k*), since the quarter you're in holds only its days left.
- After a change of pace the suggestions are read again, as *Fits the room left* follows the budget.

**Files**: `src/components/LookBack.tsx`, `src/app/api/plan/look-back/route.ts` (new); `src/lib/look-back.ts`, `src/components/PlanSheet.tsx`, `src/app/books/plan/page.tsx`, `src/app/globals.css`; `design/mockups.html` (and `design/mockups-index.md` if its line ranges move); `test/look-back-card.test.tsx` (new), `test/quarter-look-back.test.ts`, `test/mockup-plan-sheet.test.ts`, `test/e2e/plan-reminder.spec.ts`.

**Test strategy**

- AC-1: `test/quarter-look-back.test.ts` (TASK-302's data half; the route here); `test/e2e/plan-reminder.spec.ts`, *5.62 Check*, at 390 and 1280px.
- AC-2, AC-3, AC-5: `test/look-back-card.test.tsx`.
- AC-4: the same file (the save, the refresh, Undo) and the *5.62 Check* spec (the budget line changes with no reload).
- AC-6: `test/look-back-card.test.tsx` (heading, button state) and the spec's existing floor test, which now has the card open in its sheet at 360, 834 and 1280px, light and dark.

**Risks**: a spec that opens the current quarter's sheet in a quarter's first 14 days could meet the card; none seeds a read in the quarter before.

**Size**: over 8 files counting tests, no schema. It is already the second half of a split.

**Follow-ups**: a decision for the choices above (approved at plan).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL (2: a border-radius with a literal 0) → R2 PASS | Audit R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | UI R1 PASS (test database) | PR review: no issues

Both reviewers also reported a race, not blocking: an Undo pressed before the first refresh landed left the card on the new setting. Fixed with a test before verify R2.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
