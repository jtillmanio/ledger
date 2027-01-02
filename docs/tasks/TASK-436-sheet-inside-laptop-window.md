---
id: TASK-436
title: 6.45 A sheet ends inside the window on a laptop
status: Ready
depends_on: [TASK-287]
size: S
model: sonnet
autonomy: unattended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-436 — 6.45 A sheet ends inside the window on a laptop

## Goal

On a laptop, a long sheet's last buttons are always whole.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.45 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The rules**, in `src/app/globals.css`: `.sheet` has `max-height:90vh`; from 1024px `.sheet-host` starts it 6.5rem down. The one sheet already capped is `.sheet:has(.addb, .addb-sk){max-height:min(90vh, calc(100vh - 7.5rem))}`: move that cap to the shared rule and drop this one.
- The route sheet (`.rsheet`) has its own start (4rem) and its own cap. It must win over the shared rule still, whatever the order in the file.
- Below 1024px nothing changes: the undo toast's room there is D-144's.
- Rules: `.claude/rules/ui.md`; `design/STYLE_GUIDE.md` § 7.
- *From TASK-408 (6.96, PR #681), open question for the plan:* a detail sheet hides focus inside itself too: at 390px,
  Shift+Tab up a 14-season show's sheet puts its status buttons and rating under the sheet's sticky top
  (`.rsheet-top`), by up to 44px. The page's cure is at the thumb bar in `globals.css`: a `scroll-padding` on the box
  that scrolls, dropped with `:focus-within` while focus is in the sticky part. Does this task take it, or another?
- *From TASK-412 (6.100, PR #764), open question for the plan:* pressing the mouse on a sheet's plain text leaves focus
  on `body`, so Esc isn't heard until Tab brings focus back, and never on a sheet still loading; seen by TASK-400 (6.90,
  PR #759). `useSheetFocus` in `Sheet.tsx` is shared with `RouteSheet.tsx`; a focusable dialog element is a likely fix,
  not tried. Does this task take it?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first) in
the browser (0.11) at 1280×800, a sheet whose content is taller than the
window ends above the window's bottom edge with its last button whole, for
Add books and one other sheet; at 390px the sheets are as they were.
- [ ] AC-2: At 1024 × 560 the same two sheets end inside the window, and their content scrolls inside the sheet to its last button.
- [ ] AC-3: At 1280 × 1200 a sheet is no taller than 90% of the window, as before.
- [ ] AC-4: A book's sheet at 1280 × 800 has the same top and height as before the change.
- [ ] AC-5: `src/app/globals.css` names `.addb` in no `max-height` rule.
- [ ] AC-6: Both sheets meet the UX floor (`docs/04-design.md` § 10): focus stays inside, targets, no page scroll behind; screenshots at each `ui.viewports` width.

## Out of scope

- Where a sheet starts from 1024px.
- The route sheet's own size.

## Files likely touched

- `src/app/globals.css`
- a browser test beside the Add books sheet's

## Verification

- Automated: a browser test at 1280 × 800 and 1024 × 560 for Add books and the planning sheet, reading each sheet's box and its last button's.
- Manual: at 1280 × 800 open the planning sheet and scroll it to its end → expected: the last button is whole.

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
