---
id: TASK-253
title: 5.44 Progress says it's for every medium, and opens on yours
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-253 — 5.44 Progress says it's for every medium, and opens on yours

## Goal

On every width the nav says in words that Inbox and Progress cover every medium, and the nav's Progress opens on the medium you came from.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.44 Progress says it's for every medium, and opens on yours (M17; owner intake 2026-12-10). D-224 (4), **amends D-109**'s *All* as the nav's default. Depends on 5.12 and 6.25 (done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** the nav item `progress` (`src/components/nav/items.ts`, group `global`) links `/progress`, which opens on *All* (`parseMedium`, `src/lib/progress.ts`). The books dashboard's own link already opens `/progress?medium=books`. The desktop sidebar (from 1280px, `src/components/nav/Sidebar.tsx`) heads the global items *Across media*; the icon rail (1024px, same component) and the tablet rail (`NavRail.tsx`) draw a bare rule; the phone's tab row (`TabRow.tsx`) draws an `aria-hidden` `.tabdiv` before them.
- **Set apart in words:** the phone's tab row and the tablet's rail name *Across media* in visible text at their rule (the sidebar's own words), as the mockup draws it. On the icon rail, the plan decides between a visible label and the rail's tooltip pattern; the Check names the phone, the tablet and the sidebar.
- **Opens on your medium:** the nav's Progress href carries the medium the shell already knows (`mediumOf(pathname)`, else the last medium, `ShellFrame`'s `visited ?? cookieMedium`), as `progressHref(tab, medium)` spells it; *All* when it knows none, and for a medium with no chip yet (watch: its rows are 8.8's). `currentItem` matches on the pathname, so Progress stays current with a query. `src/app/progress/page.tsx`'s heading names the medium chosen (proposed *Progress · Books*; *Progress* on *All*). The chips stay.
- Design: `design/mockups.html` § `progress` (834px: *Progress* current on the rail, after Inbox) and the shell frames; STYLE_GUIDE §17.1 (navigation for five media), §17.7. The mockup draws the phone's and the tablet's label at 390 and 768px before it is built (`ui.redrawFiles`). Hue never identifies navigation: the label is neutral grey.
- Decisions: D-224, D-109, D-178, D-120. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390, 768 and 1280px: from `/books` the nav's
*Progress* opens `/progress?medium=books` with *Books* chosen, from
`/comics` *Comics*, from `/inbox` after a books page *Books*; the
phone's tab row and the tablet's rail name *Across media* in visible
text before Inbox and Progress, and the sidebar keeps its heading; the
page's heading names the chosen medium; axe passes.
- [ ] AC-2: `npm test` (`test/nav-items.test.tsx`): the Progress href is `/progress?medium=books` for medium `books`, `/progress?medium=comics` for `comics`, and `/progress` for no medium and for `watch`.
- [ ] AC-3: On `/progress?medium=books` the Progress item still carries `aria-current="page"` in the tab row, the rail and the sidebar.
- [ ] AC-4: The nav meets the UX floor (`docs/04-design.md` § 10): the *Across media* label is text, not an image, and is not announced as a link; the tab row still scrolls sideways without a scrollbar at 360px; contrast of the label meets the floor in light and dark; screenshots at 390, 768 and 1280px.

## Out of scope

- A per-medium Progress page (D-109 ruled it out).
- Watch, music and game rows on Progress (8.8, 9.6, 10.3).
- Moving Inbox or Progress out of the global group or reordering the nav.

## Files likely touched

- `src/components/nav/items.ts`: a Progress href for a medium (as `addHref` swaps comics Add's)
- `src/components/nav/TabRow.tsx`, `src/components/nav/NavRail.tsx`, `src/components/nav/Sidebar.tsx`: the label and the href
- `src/app/globals.css`: the label's rule beside `.tabdiv` and the rail's
- `src/app/progress/page.tsx`: the heading names the medium
- `design/mockups.html`, `design/mockups-index.md`: the phone and tablet frames
- `test/nav-items.test.tsx`: AC-2, AC-3
- `test/e2e/progress.spec.ts`: AC-1, AC-4

## Verification

- Automated: the tests above; `test/progress-page.test.ts` still passes.
- Manual: at 390px on `/books`, the tab row shows *Across media* before Inbox and Progress; tapping Progress opens it on *Books*.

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
