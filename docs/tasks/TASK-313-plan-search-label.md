---
id: TASK-313
title: 5.31 The plan sheet's search label names what it searches
status: Ready
depends_on: [TASK-170]
size: S
model: sonnet
autonomy: unattended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-313 — 5.31 The plan sheet's search label names what it searches

## Goal

The planning sheet's search box says that it finds a book by its series or universe too.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.31 (M17; from TASK-170, PR #400). Feature F-65. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The label** is in `PlanBody` (`src/components/PlanSheet.tsx`), `<label className="ps-search-label">`; the component's doc comment says *by title or author* too.
- **Add books has the same words** (`src/components/BookSearch.tsx`) and keeps them: its search finds a title or an author. Specs that look for *Title or author* there stay as they are.
- **The mockup:** the frames of the whole sheet (TASK-294) already draw the new label. The older frames above them in `design/mockups.html` § `plan`, and the reminder's frames, still read *Title or author*. `test/mockup-plan-sheet.test.ts` reads this section.
- `test/e2e/plan-sheet.spec.ts` finds the box through one helper (`field`) and asserts its name once; `test/e2e/plan-reread.spec.ts` and `test/e2e/plan-picker.spec.ts` look for the old name: change the ones that are on the planning sheet.
- TASK-303 and TASK-306 also edit `PlanSheet.tsx`. Whichever is built later rebases.
- Decisions: D-253. Rules: `.claude/rules/ui.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: on `/books/plan`, *Plan this
quarter…* shows its search box labelled *Title, author, series or
universe*; typing a series' name there lists its books under *Matches*;
axe passes.
- [ ] AC-2: No frame of the planning sheet in `design/mockups.html` § `plan` labels its search *Title or author*.
- [ ] AC-3: Add books' Search is still labelled *Title or author*.
- [ ] AC-4: The label meets the UX floor (`docs/04-design.md` § 10): at 360px it is not cut off, and it stays the box's accessible name; screenshots at each `ui.viewports` width.

## Out of scope

- What the search finds or how it orders it.
- Add books' label.

## Files likely touched

- `src/components/PlanSheet.tsx`
- `design/mockups.html`
- `test/e2e/plan-sheet.spec.ts`, `test/e2e/plan-reread.spec.ts`, `test/e2e/plan-picker.spec.ts`

## Verification

- Automated: `test/e2e/plan-sheet.spec.ts` (the name, a series typed, axe), `test/mockup-plan-sheet.test.ts` (no frame with the old label).
- Manual: in `npm run dev`, open *Plan this quarter…* and type a series' name → expected: its books under *Matches*.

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
