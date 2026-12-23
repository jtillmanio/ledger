---
id: TASK-315
title: 5.34b The rebalance sheet draws the quarters that aren't open yet
status: Ready
depends_on: [TASK-209, TASK-211]
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-315 — 5.34b The rebalance sheet draws the quarters that aren't open yet

## Goal

The rebalance sheet never offers a move into a quarter that isn't open yet, and says the day it opens.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.34b (M17; from TASK-212, PR #418). Feature F-23. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Stop and ask at plan time:** what *Even out the quarters* does in a year with a closed quarter. Either it spreads the books over the open quarters only, or it is off and says why. Proposed: off with the reason, since moving books out of closed quarters would undo a plan already made.
- **The sheet** is `src/components/RebalanceSheet.tsx`: `QuarterRebalanceBody` for the quarter you're in (its `next` moves into the next quarter) and `RebalanceBody` for a year (its `next` is the next year's own lane, always open; its `even` can touch closed quarters). Each option already takes a `reason` that makes its button `aria-disabled`.
- **The payload** is `GET /api/plan/rebalance`. It carries no `opensOn` yet: add it with `closedUntil` (`src/lib/plan-open.ts`) and the owner's weeks, as `GET /api/plan` does. `opensLabel` has the words.
- **The rule isn't moving:** the server still refuses a closed quarter (`ClosedQuarter`, 409; D-211).
- Decisions: D-210, D-211, D-204, D-37. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `rebalance`; the picker's closed quarter (`src/components/PlanPicker.tsx`) is the look to match.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with N = 2 and today 2026-12-01, the rebalance sheet's
*Into the next quarter* is `aria-disabled` and reads *Opens 18 Dec*, and
pressing it sends no request; on 2026-12-18 it is enabled. No request the
sheet sends names a quarter that is closed on its day. In the browser
(0.11) at 390 and 1280px: the disabled option shows its day; nothing
resolves to `--danger`; axe passes.
- [ ] AC-2: Given a year with a closed quarter, *Even out the quarters* does what the owner chose at the plan, and pressing it never gets a 409 for a closed quarter.
- [ ] AC-3: Given the opening weeks changed in Settings so the next quarter is open today, the option is enabled the next time the sheet opens.
- [ ] AC-4: Given a sheet left open past an answer that has changed, a 409 shows its reason in the sheet and moves nothing.
- [ ] AC-5: The sheet meets the UX floor (`docs/04-design.md` § 10): the reason is visible text tied to its button, the button stays focusable, 44px on the phone; contrast holds in light and dark; screenshots at each `ui.viewports` width.

## Out of scope

- When a quarter opens, or the server's refusal.
- The unplanned book in *Even out*'s line (TASK-317).

## Files likely touched

- `src/app/api/plan/rebalance/route.ts`: `opensOn` in both answers
- `src/components/RebalanceSheet.tsx`
- `design/mockups.html` § `rebalance`
- `test/plan-opens-payload.test.ts`, a component test, `test/e2e/rebalance.spec.ts`

## Verification

- Automated: `test/plan-opens-payload.test.ts` (both days in the Check), a component test (disabled, no request sent), `test/e2e/rebalance.spec.ts` at 390 and 1280px with axe.
- Manual: in `npm run dev`, with the next quarter closed, open the sheet on this quarter → expected: *Into the next quarter* is grey and names its day.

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
