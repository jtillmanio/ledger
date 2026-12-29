---
id: TASK-409
title: 6.97 Room on Watch's rows, and a status said once
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: watch
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-409 — 6.97 Room on Watch's rows, and a status said once

## Goal

Titles on Watch's rows read whole on a phone, and a film's or show's record says where you are once.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.97 (M21; screen audit, batch O). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Dashboard (`/watch`)*, *Status* and *Film, show and season sheets*, checked on `main` at `ef0dad9f`:
  - SA-44: `WatchStatusPanel.tsx` draws *added Dec 2026* to the right of the title. Frame B9 draws it on its own line under the grey one.
  - SA-86: `.watch-also-row` gives *Also*, the poster and the button a column each. Below 768px the button goes under the title. The kicker may lose its column instead: **the plan names one.**
  - SA-45: `TitleDetail.tsx` draws a status badge above `TitleStatus.tsx`'s buttons, where the same status is already pressed. A film's frame (B20) has only the buttons; a show's (B21, B24) has a count of seasons. On a show at 390px the *Status* label also takes a column of its own.
- The count is derived in the read (`watchTitle`), never stored (hard rule 2); the sheet already has the seasons.
- The status must still reach a screen reader once: the pressed button carries `aria-pressed`.
- SA-22 (TASK-398) is the same repeat on a book's record: use the same shape if that task is Done.
- Goes well with TASK-401 (6.91). TASK-355 mentions `TitleStatus.tsx`; TASK-332 compares Watch's skeletons.
- *Settled in the lanes PR, so don't ask again:* SA-86: below 768px the button goes under the title; the kicker keeps its column.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360 and 390px: on Status's *Up next* the date added is
under the grey line, and on the dashboard an *Also* row's button is under its
title, so a 26-letter title breaks inside no word and has at least 170px; a
film's *Your record* says its status only on the pressed button, and a show's
as *1 / 2 seasons*; at 1280px the rows are as today; axe passes.
- [ ] AC-2: Given an *Also* row at 360px, the button is at least 44px tall and the row's reading order is kicker, title, line, button.
- [ ] AC-3: Given a show with 1 of 2 seasons watched, *Your record* says *1 / 2 seasons*; marking the second watched changes it to *2 / 2 seasons* with no reload.
- [ ] AC-4: Given a film marked *watched*, the word shows once in *Your record* outside *Watch history*.
- [ ] AC-5: The changed parts meet the UX floor (`docs/04-design.md` § 10): targets, names, no sideways scroll at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- The badge on list rows, which opens the control (roadmap 6.98).
- A book's record (TASK-398).
- A watch shelf's titles (TASK-401).

## Files likely touched

- `src/components/WatchStatusPanel.tsx`, `src/components/WatchNow.tsx`, `src/components/TitleDetail.tsx`, `src/components/TitleStatus.tsx`
- `src/app/globals.css`; `src/app/watch/status/loading.tsx` if a row gains a line

## Verification

- Automated: `test/watch-detail.test.tsx`, `test/e2e/watch-status.spec.ts`, `test/e2e/watch-dashboard.spec.ts`, `test/e2e/watch-detail.spec.ts`.
- Manual: open a film you've watched on a phone → expected: *watched* is said once, on the pressed button.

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
