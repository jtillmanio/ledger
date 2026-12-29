---
id: TASK-400
title: 6.90 The navigation shows where you are, and a loading sheet holds the keyboard
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-400 — 6.90 The navigation shows where you are, and a loading sheet holds the keyboard

## Goal

You can always see which screen you are on and that the rail holds more, and a sheet that is still loading behaves like one that has loaded.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.90 (M21; screen audit, batch H). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Every books screen* and *Every screen*, checked on `main` at `ef0dad9f`:
  - SA-25: `.rail-mid` scrolls with its scrollbar hidden, and `NavRail.tsx` never brings the current item into view. `TabRow.tsx` does, by setting `scrollLeft` in a layout effect: do the same with `scrollTop`, never `scrollIntoView`, so the page can't move.
  - SA-52: `MediaBar.tsx`, `NavRail.tsx` and `Sidebar.tsx` compare the whole address, so `/settings/calibre` marks nothing. One shared test for *this page or one under it* belongs beside `itemPath` in `items.ts`.
  - SA-27: `Sheet.tsx`'s Tab handler returns early when the sheet has no control to move to, so focus leaves it, and Esc is only heard inside. Fix it in `Sheet.tsx`, for every sheet, not in `FinishSeries.tsx`.
- **The hint that there is more** isn't drawn anywhere. A fade or a thin scrollbar at the cut edge is proposed; **the plan names one for the owner to agree.** It is grey: it says nothing about state.
- `/` and each dashboard's path begin every other path of their medium, so *under it* applies to the foot's items alone.
- TASK-373 also changes `FinishSeries.tsx`; this task needs no edit there.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `calibre` (marks *Settings*); D-33, D-120.
- *Settled in the lanes PR, so don't ask again:* a short fade at the cut edge, not a scrollbar.
- *From TASK-438 (6.47, PR #693):* the desktop icon rail now does both in a short window, in `src/components/nav/SideMid.tsx`;
  match it in `.rail-mid`. The fade is a 20px mask on each edge that `data-more` names (`up`, `down`), measured on scroll and
  by a `ResizeObserver`. The current item is brought in with `scrollTop`, 24px clear of the edge, so the fade never covers it.
  A mask clips whatever is inside it, so a tooltip has to be drawn outside the box. A full-page `screenshot()` grows the
  window and shows the tall rail: `shootWindow` in `shell.spec.ts` captures the window alone.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11): at 768 × 1024, `/books/collection` and `/books/add` load
with their own item in view and marked in the rail, and on `/books` the rail
shows that there are more screens below; on `/settings/calibre`, *Settings* is
marked at 390, 768 and 1280px; with *Finish this series* still loading, Tab and
Shift+Tab stay in the sheet, Esc closes it, and focus returns to the control
that opened it; axe passes.
- [ ] AC-2: At 768 × 1024 on each of the ten books screens, the rail's current item is wholly inside `.rail-mid`'s visible part, and the page itself hasn't scrolled.
- [ ] AC-3: At 768 × 1400, where all ten fit, the hint isn't drawn.
- [ ] AC-4: Given a path under `/settings`, exactly one item has `aria-current`; on `/books/list` the dashboard's item isn't marked as well.
- [ ] AC-5: Given a sheet with no control in it, Tab and Shift+Tab leave focus on its heading and Esc calls `onClose` once; once a control appears, Tab reaches it.
- [ ] AC-6: The rail and the sheet meet the UX floor (`docs/04-design.md` § 10): targets, contrast, reduced motion, names; screenshots at each `ui.viewports` width.

## Out of scope

- Fewer screens in the rail, or a new order for them.
- What a sheet says when it can't load (roadmap 6.107).
- Focus under the bars (roadmap 6.96).

## Files likely touched

- `src/components/nav/items.ts`, `src/components/nav/NavRail.tsx`, `src/components/nav/MediaBar.tsx`, `src/components/nav/Sidebar.tsx`
- `src/components/Sheet.tsx`, `src/app/globals.css`

## Verification

- Automated: `test/nav-items.test.tsx`, `test/e2e/shell.spec.ts`, and a browser test that holds the finish read open, in `test/e2e/series.spec.ts`.
- Manual: on a tablet held upright, open Books → Collection → expected: *Collection* is marked in the rail and in view.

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
