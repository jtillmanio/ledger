---
id: TASK-256
title: 6.42 A lifted row travels with the pointer
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-256 — 6.42 A lifted row travels with the pointer

## Goal

Dragging a row in any reorderable list (On deck, a quarter, a shelf, Top books, the comics queue) carries the row under the pointer or finger while the others slide aside, like reordering a playlist.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.42 A lifted row travels with the pointer (M21; owner intake 2026-12-10: *the row should travel with the mouse, like reordering a playlist*). D-224 (6). Depends on 1.10 (done). Feature F-12. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `ReorderList` (`src/components/ReorderList.tsx`, the one engine behind `QueueList`, `PlanQuarter`, `ShelfBooks`, `TopBooks`, `ListenNext`) lifts a row on a mouse move of 4px or a 500ms long press, and `onPointerMove` reorders the local list (`moveLocal`) only when the pointer passes another row's middle, so the lifted row jumps a whole place at a time and nothing follows the pointer between steps. The lifted `<li>` carries `data-lifted`.
- **The change:** while lifted, the row is translated by the pointer's offset from where it was lifted (a transform, no layout change), raised with the style guide's elevation token; the others animate into their new places (FLIP: measure, invert, play with the motion tokens) as the order changes; the drop settles the row into its slot and writes once, as now. Touch after its long press does the same. Under `prefers-reduced-motion: reduce`, nothing slides: rows swap in whole steps, as today. Keyboard lifting, the live region's announcements, the `⋯` moves and the undo are unchanged.
- **The page scrolls under a lifted row** (widened 2026-12-12, D-227: *if moving a row, scroll the page*): while a row is lifted, the pointer within an edge band at the viewport's top or bottom (or a scrolling ancestor's) scrolls that way each frame, faster the nearer the edge, and the row's offset and the reorder test account for the scroll, so the row stays under the pointer and its place follows. Reduced motion still scrolls (the scroll is the move, not decoration). Stopping at the page's end, Esc, or a drop ends it.
- The plan rail's own drag (`RailDrag`, 2.2b) is a different engine and out of scope.
- Design: `design/STYLE_GUIDE.md` §4 (tokens: elevation and `--dur-*`/easing) and §9 (component polish); `docs/04-design.md` § 10 (reduced motion). Screens: `design/mockups.html` § `queue`, § `status` (the quarter rows' handle), § `shelves` (a shelf's books); no frame change (motion only).
- Decisions: D-224, D-227 (the page scrolls). Hard rule 6 (no literal colours; tokens only).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 1280px with a mouse: lifting the first of a
shelf's three rows and moving the pointer 30px down moves that row's box
30px (±2) while the others stay put, and moving on past the second row's
middle slides the second row up into the first place; dropping writes
one move and Undo puts it back; with reduced motion the row moves only
in whole steps; with a list taller than the screen, holding the lifted
row at the screen's bottom edge scrolls the page down with the row still
under the pointer, and dropping it there writes one move to that place;
at 390px with touch, the long press lifts the row and it follows the
finger, and holding it at the bottom edge scrolls the page; axe passes.
- [ ] AC-2: The same lift and move on the comics Up next queue and a books quarter on Status → *Up next* moves the row with the pointer (the engine is shared; one spec per list is enough to show it).
- [ ] AC-3: Dropping outside the list's box drops the row at the place it last showed, and Esc during a drag puts every row back with no write.
- [ ] AC-4: The lists meet the UX floor (`docs/04-design.md` § 10): under reduced motion no transition runs (computed `transition-duration` 0s on the rows), the handle keeps its accessible name and 44px target on the phone, nothing resolves to `--danger`.

## Out of scope

- The plan rail's drag (`RailDrag`).
- Dragging a row between lists (a quarter to another quarter stays the `⋯` *Plan for…*).

## Files likely touched

- `src/components/ReorderList.tsx`: the pointer offset, the FLIP slide, reduced motion
- `src/app/globals.css`: the lifted row's elevation and the rows' transition, both on tokens
- `test/e2e/reorder-drag.spec.ts` (new): AC-1 to AC-4 on a shelf, the comics queue and a quarter

## Verification

- Automated: `test/e2e/reorder-drag.spec.ts` at w1280-light and w390-light; `test/e2e/queue.spec.ts`, `test/e2e/status.spec.ts` and `test/e2e/top-books.spec.ts` still pass.
- Manual: in `npm run dev`, drag a book in On deck with the mouse → it stays under the pointer and the others slide; with Windows' animation effects off (reduced motion) → it steps as before.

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
