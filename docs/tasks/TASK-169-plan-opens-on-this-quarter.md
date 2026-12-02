---
id: TASK-169
title: 5.22 The plan opens on the quarter you're in
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-169 — 5.22 The plan opens on the quarter you're in

## Goal

On this year's plan, the quarter you're in comes first and the quarters already over fold away under *Earlier this year*, so in December you don't scroll past three finished quarters to reach the one you're planning.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.22 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *Reorder quarters based on current date.* Not a cutover gate.
- Today: `src/app/books/plan/page.tsx` passes `capacity.quarters` (Q1–Q4) and `focus` (the quarter you're in, this year only) to `PlanQuarterRows` (`src/components/PlanQuarterRows.tsx`), which draws the focused quarter open and the others as one summary row each, in Q1–Q4 order.
- Screen: `plan` in `design/mockups.html` (`powershell -NoProfile -File scripts/screen.ps1 plan`), task 2.10 / 2.10b's frames; the feel pass doesn't draw this page. *Earlier this year* is new copy: `ui.redrawFiles` means the `plan` frame is redrawn in the same PR.
- A disclosure is a real button with `aria-expanded` (`.claude/rules/ui.md`; the pattern in `src/components/BookStatus.tsx` and `src/components/Capture.tsx`).
- **For the plan:** the plan rail (`PlanRail`) is a time axis drawn Q1 to Q4; the entry names the quarter rows only, so the rail is out of scope unless the owner says otherwise at the plan gate.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px, with today 2026-12-01: the 2026 plan shows Q4 first and Q1–Q3 behind a closed *Earlier this year* button that opens them in order, with `aria-expanded` following; the 2027 plan shows Q1–Q4 in order; axe passes.
- [ ] AC-2: Given today is in Q2 of this year, then the plan shows Q2, Q3, Q4 in that order and *Earlier this year* holds Q1 alone; given today is in Q1, no *Earlier this year* button is drawn.
- [ ] AC-3: Opening a quarter inside *Earlier this year* works as a quarter row does today (its rows, *Plan this quarter…*), and the quarter you're in is still the one drawn open on load.
- [ ] AC-4: The plan page meets the UX floor (`docs/04-design.md` § 10): the *Earlier this year* button is a real button with a name, at least 44px tall on the phone, focus stays on it when it opens and closes, and screenshots at each `ui.viewports` width.

## Out of scope

- The plan rail's column order (a time axis; see Context).
- The quarter's room or capacity figures: 5.21 (TASK-168).
- The warning line on the quarter you're in: 5.27 (TASK-174).
- Any other year than the one you're in.

## Files likely touched

- `src/components/PlanQuarterRows.tsx`: the order and the *Earlier this year* group
- `src/app/books/plan/page.tsx`: what it passes (the quarters, `focus`)
- `src/app/globals.css`: the group's styling, with tokens only
- `test/e2e/plan-rail.spec.ts` or a new `test/e2e/plan-quarters.spec.ts`: AC-1, AC-2
- `design/mockups.html`, `design/mockups-index.md`: the `plan` frame redrawn (`ui.redrawFiles`)

## Verification

- Automated: a browser spec for AC-1 and AC-2 with today fixed, at 390 and 1280px, with axe; `test/plan-page.test.tsx` still passes.
- Manual: open `/books/plan` in December → expected: Q4 first, *Earlier this year* closed; open it → Q1, Q2, Q3 in order.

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
