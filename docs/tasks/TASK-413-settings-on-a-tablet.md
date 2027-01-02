---
id: TASK-413
title: 6.101 Settings and Calibre on a tablet, as drawn
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-413 — 6.101 Settings and Calibre on a tablet, as drawn

## Goal

On a tablet, Settings fits in fewer screens and the Calibre page has its way back where you'd look for it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.101 (M21; screen audit, batch S). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-53 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`: `.settings-2up` becomes two columns from 1024px only.
- Design: `design/mockups.html` § `settings` and `calibre`, the 834px frames. They win on layout and copy.
- Below 1024px the page's groups aren't the desktop's two halves: the frame pairs two groups, not two columns of everything. The plan says how the present markup gives both without repeating a control.
- A choice row stacks by its own width (`.frow-choice`, a container query), so a narrower column is already catered for.
- `src/app/settings/loading.tsx` draws the same layout and changes with it (TASK-330 compares them).
- TASK-263 and TASK-265 change the Calibre page, TASK-270 Settings.
- *From TASK-412 (6.100, PR #764):* a Settings row's button or stepper sits at the row's right edge, its words at least
  12px short of it (`.settings .frow .btn{margin-left:auto}`, `.settings .stepper-wrap{flex:0 0 auto}` in
  `globals.css`). The *6.100* test in `test/e2e/settings.spec.ts` holds that for every row at each `ui.viewports`
  width, so two columns at 768px must keep it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 768 and 834px, `/settings` has *Reading pace* and
*Appearance* side by side with no sideways scroll, and `/settings/calibre` has
*‹ Settings* above its title, which opens Settings; at 390 and 1280px both are
as today; axe passes.
- [ ] AC-2: At 768px every Settings label is whole and no stepper or segmented control is cut.
- [ ] AC-3: Tab order on Settings follows what you see, column by column, at 768 and 1280px.
- [ ] AC-4: On Calibre at 768px the phrase *every sync run, newest first* is still there, and *Settings* is linked once above the title, not twice.
- [ ] AC-5: Both screens meet the UX floor (`docs/04-design.md` § 10): targets, names, contrast; screenshots at each `ui.viewports` width.

## Out of scope

- New settings, or a new order on the phone.
- Marking *Settings* in the navigation on Calibre (roadmap 6.90).

## Files likely touched

- `src/app/settings/page.tsx`, `src/app/settings/loading.tsx`, `src/app/settings/calibre/page.tsx`, `src/app/globals.css`

## Verification

- Automated: `test/e2e/settings.spec.ts`, `test/e2e/calibre-page.spec.ts`, `test/e2e/mockup-tablet.spec.ts`.
- Manual: open Settings on a tablet held upright → expected: *Reading pace* and *Appearance* side by side.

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
