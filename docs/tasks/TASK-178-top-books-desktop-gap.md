---
id: TASK-178
title: 6.36 Top Books has no gap above its list on desktop
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-178 — 6.36 Top Books has no gap above its list on desktop

## Goal

On a desktop-width screen, Top Books' list starts right under its heading, as it does on a tablet, with the year control still in the right column.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.36 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner, 2026-12-01, at the books cutover's walk (TASK-061): *Top Books page has weird spacing at the top before the list; anything past tablet size.*
- Today: from 1024px `.top-page` (`src/app/globals.css`, the Top books block, task 3.4b) is a grid of `minmax(0,1fr) var(--aside-w)` with areas `"head ctl" "list ctl"`, `.top-ctl` sticky in the second column. **Find the cause first**, as the entry says; a likely one is that `.top-ctl` spans both rows, so when it is taller than the heading the grid grows the `head` row to fit it, opening space under the heading. The plan names the cause it found, measured, before the fix.
- The page: `src/app/books/top/page.tsx` (`.top-head`, `.top-ctl`, `.top-list`); `loading.tsx` draws the same grid, so its skeleton should match.
- Screen: `top` in `design/mockups.html` (and its 834px frame, E14). The layout already is the mockup's; no redraw.
- Test pattern: `test/e2e/top-books.spec.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 1024 and 1280px, light and dark: the first list row's top is no more than 1.5rem below the heading's bottom, as at 834px; the controls stay in the right column and stick; axe passes.
- [ ] AC-2: The same holds for a year with ten or fewer reads, a year with more, *No year*, and the empty state (expected: no gap in any of them).
- [ ] AC-3: At 360, 390 and 834px the page is unchanged (expected: the same layout as before the fix, checked by the spec's measurements at those widths).
- [ ] AC-4: The loading skeleton (`src/app/books/top/loading.tsx`) at 1024px puts its list skeleton where the loaded list starts (expected: within 1.5rem of the heading, as AC-1).

## Out of scope

- The rank control, the divider or any row's content.
- Other pages with a rail column (Shelves, Series, the plan): if they show the same gap, that is a follow-up.

## Files likely touched

- `src/app/globals.css`: the `.top-page` grid
- `src/app/books/top/loading.tsx`: only if its skeleton keeps the gap
- `test/e2e/top-books.spec.ts`: AC-1 to AC-4

## Verification

- Automated: `test/e2e/top-books.spec.ts` gains AC-1 to AC-3's measurements at 1024 and 1280px, light and dark, with axe.
- Manual: open `/books/top` at 1280px → expected: the list right under *Best of …*, the year control sticky on the right.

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
