---
id: TASK-359
title: 6.69 A word count reads the same everywhere
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: cb0b652b
---

# TASK-359 — 6.69 A word count reads the same everywhere

## Goal

The same number of words looks the same on every screen: a million is `1M`, never `1.0M` or `1000k`.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.69 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Finding: `docs/review/tech-debt.md` § TD-22. Decision: D-281 (4).
- **Today:** `kWords` (`src/lib/plan-rail.ts`) prints `1M`; `formatWords` (`src/lib/settings.ts`) `1.0M`, in the plan picker and the Settings card; `wordsK` (`src/lib/format.ts`) `1000k`, in the lists; another `kWords` in `src/app/books/status/page.tsx` the same; and three written inline.
- `wordsK` answers null for no count, and its callers rely on that.
- `kWords` rounds 999,600 up to `1000k`. AC-1 asks for `1M`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: 1,000,000 words prints `1M`, 1,240,000 `1.2M`, 999,600 `1M`
and 387,400 `387k` in the plan rail, the plan picker, a list row and a
status tab's heading; the Settings card still prints `3.0M`; and a test
fails when a second formatter is written in `src/`.
- [x] AC-2: Given a book with no word count, each screen shows what it shows today, never `0k`.

## Out of scope

- Which screens show a count, and the `~` before an estimate.
- Counts that aren't words.

## Files likely touched

- `src/lib/format.ts`: the one formatter
- `src/lib/plan-rail.ts`, `src/lib/settings.ts`, `src/app/books/status/page.tsx`: the copies
- `src/components/PlanPicker.tsx`, `src/components/PaceSettings.tsx`
- `test/format.test.ts`

## Verification

- Automated: the new cases in `test/format.test.ts` fail on today's code.
- Manual: open the plan picker for a quarter over a million words → expected: `1.2M`, as on the rail; Settings still says `3.0M`.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The Rebalance sheet keeps `3,585k`, an exception to D-281 (4) → `docs/review/decisions.md` § D-283, `docs/05-roadmap.md` § 6.69 (approved at close-out)
- The design blueprint quoted the picker preview as `1,010k` → `docs/04-design.md` § 12 (Over-commitment is a decision, not an error) (fixed in this PR, approved at close-out)
- The plan picker's roadmap entry still quotes `1,010k` → not tracked: body text of a finished item, a record of what it built

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved 2026-12-26 (Rebalance sheet: option A, the recommended one).

1. Tests first: `test/format.test.ts` (the Check's four values, `3.0M`, no count, a scan failing on a second words formatter in `src/`); a rendered case each for a list row, a status tab heading and the plan picker.
2. One formatter in `src/lib/format.ts`: whole thousands of 1,000 or more print as millions (`1M`, `1.2M`), below as `387k`. Options: the Settings card's `3.0M`, the Rebalance sheet's grouped thousands (`3,585k`).
3. Delete the other copies: `plan-rail.ts`, `settings.ts`, `books/status/page.tsx`, `books/list/page.tsx`, `BookSearch`, `PlanFilters`, `PlanPicker`, `RebalanceSheet`.
4. No count shows as today.

Files also: `PaceSettings.tsx`, `test/e2e/plan-picker.spec.ts`, `test/e2e/settings.spec.ts`.
Kept whole past 8 files: the scan passes only once every copy is gone.
Revision: `design/mockups.html` draws the picker preview as `1,010k`; redrawn as `1M` (with `design/mockups-index.md`).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | Spec R1 CHANGES (Settings card untested) → test added | Audit R1 PASS | CI PASS on 53d936f | Screens checked at 390 and 1280 with a temporary spec (ui-verifier can't sign in from a worktree) | Owner accepted 2026-12-26

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0 (one UNTESTED)
- Plan revisions after approval: 1
