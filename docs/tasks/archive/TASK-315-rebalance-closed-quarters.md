---
id: TASK-315
title: 5.34b The rebalance sheet draws the quarters that aren't open yet
status: Done
depends_on: [TASK-209, TASK-211]
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: f2808b55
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

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with N = 2 and today 2026-12-01, the rebalance sheet's
*Into the next quarter* is `aria-disabled` and reads *Opens 18 Dec*, and
pressing it sends no request; on 2026-12-18 it is enabled. No request the
sheet sends names a quarter that is closed on its day. In the browser
(0.11) at 390 and 1280px: the disabled option shows its day; nothing
resolves to `--danger`; axe passes.
- [x] AC-2: Given a year with a closed quarter, *Even out the quarters* does what the owner chose at the plan, and pressing it never gets a 409 for a closed quarter.
- [x] AC-3: Given the opening weeks changed in Settings so the next quarter is open today, the option is enabled the next time the sheet opens.
- [x] AC-4: Given a sheet left open past an answer that has changed, a 409 shows its reason in the sheet and moves nothing.
- [x] AC-5: The sheet meets the UX floor (`docs/04-design.md` § 10): the reason is visible text tied to its button, the button stays focusable, 44px on the phone; contrast holds in light and dark; screenshots at each `ui.viewports` width.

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

- Candidate decision: *Even out the quarters* is off while any quarter of the year is closed; evening out over the open quarters only was rejected → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- `test/e2e-guard.test.ts` failed once in the first full run (`playwright test --list` exited with an error and no message), then passed alone and in the full rerun → not tracked: it did not repeat, and the cause wasn't found

## Plan

_Approved by the owner on 2026-12-24 ("approve plan with recommendations"). The open question is settled as proposed: *Even out the quarters* is off, and says why, while any quarter of the year is closed._

**Steps**

1. `GET /api/plan/rebalance` answers `opensOn` (`closedUntil`, today, the owner's weeks): on `next` with `?period`, on each of `quarters` with `?year`.
2. `QuarterRebalanceBody`: while `next.opensOn` is set, *Move the rest into Q1 2027* is `aria-disabled` and its line reads *Opens 18 Dec. Q1 2027 takes no books until then.* When nothing can move anyway, the line keeps saying so. A 409 for a closed quarter shows the server's reason (`refusal`).
3. `RebalanceBody`: while any quarter is closed, *Even out the quarters* is `aria-disabled` and reads *Not until every quarter is open: Q4 opens 17 Sep.* (the last to open).
4. The closed look is the picker's (`.pp-closed`): dashed, grey, not faded. It hangs on the option (`data-closed`), so the buttons keep one class.
5. Redraw `design/mockups.html` § `rebalance` and re-index.

**Files**

- `src/app/api/plan/rebalance/route.ts`: `opensOn` in both answers
- `src/components/RebalanceSheet.tsx`: the two options and the stale 409
- `src/app/globals.css`: the closed look (not in *Files likely touched*; the picker's rule is there)
- `design/mockups.html`, `design/mockups-index.md`: a closed frame and its note
- `test/plan-opens-payload.test.ts`, `test/rebalance-closed.test.tsx` (new), `test/e2e/rebalance.spec.ts`
- `test/quarter-pace.test.ts` (added while building): it pins the exact answer, so `next` gained `opensOn: null`

**Test strategy**

- AC-1: `test/plan-opens-payload.test.ts` (1 and 18 December), `test/rebalance-closed.test.tsx` (disabled, its day, no request; enabled when open), `test/e2e/rebalance.spec.ts` (390 and 1280px, axe, `--danger`)
- AC-2: `test/rebalance-closed.test.tsx` and the *Even out* test in `test/e2e/rebalance.spec.ts`; the payload's days in `test/plan-opens-payload.test.ts`
- AC-3: `test/plan-opens-payload.test.ts` (weeks changed), `test/rebalance-closed.test.tsx` (the sheet opened again)
- AC-4: `test/rebalance-closed.test.tsx` (both sheets, a 409 after it opened)
- AC-5: `test/e2e/rebalance.spec.ts`, screenshots at every width, light and dark

**Risks:** the browser runs on the real day, so the closed next quarter is made with 0 opening weeks: closed on every day of the year.

**Follow-ups:** none found while planning.

## Review log

Verify R1 FAIL (`e2e-guard.test.ts`, `playwright test --list` exited with no message; passed alone) → R2 PASS | Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS | PR review R1 no issues, but its job failed for opening no file → rerun | UI: ui-verifier NOT RUN (a deny rule blocks `.env` in a worktree); checked by the implementing session instead, not independently: the screenshots at 360, 390, 412, 768, 1024 and 1280px | CI R1 PASS (run 51547108844) | PR review rerun: no issues, same job failure | Close-out check APPROVE | Drift R1 merge as-is | CI R2 PASS (close-out, docs only) | PR review R2 no issues, same job failure

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (one more test file)
