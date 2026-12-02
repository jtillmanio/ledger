---
id: TASK-174
title: 5.27 Say when the quarter you're in won't fit the time left
status: Ready
depends_on: [TASK-168]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-174 — 5.27 Say when the quarter you're in won't fit the time left

## Goal

When the quarter you're in holds more unread words than your pace can read in its days left, the dashboard and the plan say so in one amber line, and you clear it by choosing: move the rest, or keep it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.27 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Warning when falling behind in plan.* Not a cutover gate.
- Depends on 5.21 (TASK-168): the days-left capacity of the quarter you're in is the figure this compares against.
- Today: the dashboard's *This quarter* strip (`src/components/QuarterStrip.tsx`, 2.2, drawn by `src/app/books/page.tsx`) reads *n of m read · planned · a quarter* whatever the date; 2.7's amber card (`src/components/YearDecision.tsx`) is for a year planned past its capacity, and its rebalance sheet (`src/components/RebalanceSheet.tsx`, `POST /api/plan/rebalance`) moves the overage, the quarter's last-ranked books (`plan_overage`, D-37). The plan page's quarters are `src/components/PlanQuarterRows.tsx`.
- **When:** the quarter you're in has more words still to read (its books not Read, Stopped or Parked) than fit its days left, as 5.21 counts them.
- **Copy:** what is left against what fits (*172k left to read, about 98k fits by 31 Dec*; the figures are the entry's sample, not a fixture), amber (`--blocked`), never `--danger` (hard rule 6); the word *behind* stays off both screens as 2.2 and 2.10b say, unless the owner lifts that at plan time.
- **Stop and ask at plan time:** where *Keep it* is kept. 2.7's `plan_acceptance` (`src/db/schema.ts`) is keyed by year alone, so a quarter's is a new row shape or a new column: a schema change, asked before it is made (CLAUDE.md). A new table goes in `src/db/export-tables.ts` (hard rule 7) and carries no `user_id` (D-91). The answer makes a decisions row.
- Schema and UI together: under `workflow.splitPolicy` `split`, the plan may split this into the stored *Keep it* with its derived warning, and the two screens' line.
- Amber clears when you decide, keeping included (`.claude/rules/ui.md` § Style).
- Screens: `bdash` (the *This quarter* strip; the feel pass, D-40, draws the dashboard: `design/Ledger Feel Review.dc.html`, `design/STYLE_GUIDE.md` §14) and `plan` in `design/mockups.html`; both are redrawn with the line (`ui.redrawFiles`).
- Rules: `.claude/rules/ui.md`, `.claude/rules/schema.md`; the UX floor (`docs/04-design.md` § 10).
- *From TASK-168 (5.21, PR #395):* the figure is `plan_capacity_on(p_today)`'s `capacity` (D-203): for the quarter you're in, the days left × your pace **plus the words already read there**, so *what fits* is `capacity − read words` and the room is `capacity − planned_words`; every reader passes `today()`, so a test fixes the day with one mock (`test/capacity.test.ts`). The dashboard strip (`src/components/QuarterStrip.tsx`) still labels that figure *Xk a quarter*, which for this quarter now means read plus what the days left hold; the line this task adds to that strip is the place to settle its wording.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01, 2026-Q4 holding 300,000 words to read raises the warning with 258,075 fitting, and holding 200,000 does not; a Read book in the quarter adds nothing to what is left. In the browser (0.11) at 390 and 1280px: the line is under the strip and on the plan page's Q4, resolves to `--blocked` and never `--danger`, contains no *behind*; *Keep it* turns it grey and a reload keeps it grey; *Move the rest…* opens the rebalance sheet on 2026-Q4; axe passes.
- [ ] AC-2: Given the warning, the line names both figures, what is left to read and what fits by the quarter's last day, as derived (expected: the same two numbers the test computes for the fixture).
- [ ] AC-3: Given *Keep it* was chosen in 2026-Q4, when today is 2027-01-01, no line is drawn for 2026-Q4 and 2027-Q1's line, if any, is amber again (expected: *Keep it* lasts the rest of its quarter only).
- [ ] AC-4: A quarter that isn't the one you're in never draws the line, on either screen.
- [ ] AC-5: The dashboard and the plan page meet the UX floor (`docs/04-design.md` § 10) for the line: glyph and text, never colour alone; *Move the rest…* and *Keep it* real buttons with names, 44px on the phone; nothing red on the dashboard; screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The year's over-capacity card and its acceptance (2.7): unchanged.
- Counting capacity from today: 5.21 (TASK-168).
- Reordering the plan page's quarters: 5.22 (TASK-169).
- Notifications or anything outside the two screens.

## Files likely touched

- `src/db/schema.ts` and a `drizzle/` migration, only after the owner's yes on where *Keep it* lives; `src/db/export-tables.ts` if a table is added
- `etl/views.sql`: the quarter's words left, derived
- `src/db/queries.ts`: read the warning and its *Keep it*
- `src/components/QuarterStrip.tsx`, `src/components/PlanQuarterRows.tsx`: the line
- an API route for *Keep it* (beside `src/app/api/plan/rebalance/`)
- `test/…`: AC-1's data half and AC-3 (vitest); a browser spec for AC-1's browser half, AC-4, AC-5
- `design/mockups.html`, `design/mockups-index.md` (`ui.redrawFiles`)

## Verification

- Automated: a vitest against `TEST_DATABASE_URL` for AC-1's figures and AC-3; a browser spec at 390 and 1280px, light and dark, with axe; `test/plan-acceptance.test.ts` still passes.
- Manual: on the dev database in December with Q4 over-planned → expected: the amber line on the dashboard and the plan; *Keep it* → grey, still grey after a reload.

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
