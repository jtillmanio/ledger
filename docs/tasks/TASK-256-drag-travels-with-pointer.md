---
id: TASK-256
title: 6.42 A lifted row travels with the pointer
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 7a11472a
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: The same lift and move on the comics Up next queue and a books quarter on Status → *Up next* moves the row with the pointer (the engine is shared; one spec per list is enough to show it).
- [x] AC-3: Dropping outside the list's box drops the row at the place it last showed, and Esc during a drag puts every row back with no write.
- [x] AC-4: The lists meet the UX floor (`docs/04-design.md` § 10): under reduced motion no transition runs (computed `transition-duration` 0s on the rows), the handle keeps its accessible name and 44px target on the phone, nothing resolves to `--danger`.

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

- Keyboard arrow moves during a lift now slide the other rows too: plan step 4 slides on any reorder during a lift. Keys and announcements are unchanged, but it is a visible change the owner may want to see (spec review) → not tracked: deliberate (plan step 4); listed in PR #472's manual steps
- The edge scroll under reduced motion has no test (the Context asks for it; no AC or Check line does) (test audit) → not tracked: the same code runs with and without reduced motion (`carry`'s loop doesn't read `reduced`), and the ui-verifier saw it scroll under emulated reduced motion; the browser suite is over its time budget
- Scrolling a scrolling ancestor (`scroller()`), and the list-end stop inside one, have no test; no reorderable list sits in a scrolling box today (spec review) → not tracked: the Check names the page only
- A release in the same frame as the lift leaves the live region saying *… grabbed*, and that test asserts no scroll and no lifted row but no write count (spec review round 2) → not tracked: only a same-frame release reaches it, the next lift or move rewrites the region, and the path calls no write
- Once the scroll stops, the edge-scroll loop idles until the drop instead of stopping (spec review) → not tracked: it reads one rect a frame, only while a row is carried
- Top books' Undo sends a DELETE to `/api/progress/book/rank` after the drop's POST (ui-verifier) → not tracked: existing Top books behaviour (3.4b), not this task's

## Plan

Approved 2026-12-12 (owner, attended; implemented in the Opus session at the owner's word).

**Steps**

1. Spec first: `test/e2e/reorder-drag.spec.ts` (`// @area: shared`, seeds its own shelves, runs and a quarter under `e2e-rd-*` ids); confirm each test fails on today's whole-step engine.
2. Layout measure independent of transforms: a row's layout top is the `ol`'s top + `li.offsetTop` (`.queue{position:relative}`), so the place test and the drag offset stay right during slides and scrolls.
3. Follow the pointer: at pointerdown record the grab offset (pointer y − row's layout top); while a pointer drag is lifted, set the row's `style.transform = translateY(pointerY − grab − layoutTop)` imperatively (no re-render per move). Vertical only, clamped inside the list's box (so the page never grows under it: that is what stops the scroll at the page's end). The place test is today's (the pointer passing a row's middle), read from layout boxes.
4. The others slide (FLIP): before each reorder during a lift, snapshot every row's visual top; a layout effect inverts each row (transform, no transition) and lets the CSS transition play it to its place. The same runs on drop (the row settles into its slot) and on Esc (every row slides back).
5. Edge scroll: a rAF loop while a pointer drag is lifted. With the pointer inside a 48px band at the nearest scrolling ancestor's (else the viewport's) top or bottom, scroll that way, faster nearer the edge; re-run step 3 after each step and on any scroll event. It stops when nothing scrolls, on drop or Esc. Reduced motion still scrolls.
6. Reduced motion (`matchMedia` at lift): no translate and no slide, so whole steps as today (the tokens are 0ms anyway).
7. Esc mid-drag also clears `press`, so a later mouse move can't lift the row again. Keyboard lifting, the live region, the `⋯` moves and Undo are unchanged.
8. `globals.css`: `.qrow` transitions `transform var(--dur-3) var(--ease-out)` beside its box-shadow (no-preference block); the lifted row keeps `--sh-2`, the style guide's drag-ghost elevation. No literal colours.

**Files**

- `src/components/ReorderList.tsx`: pointer offset, FLIP slide, edge scroll, reduced motion, the Esc fix
- `src/app/globals.css`: the transform transition, `.queue{position:relative}`
- `test/e2e/reorder-drag.spec.ts` (new)

**Test strategy** (each test runs in one project)

- AC-1 mouse (`@at-w1280-light`, a shelf of 3): 30px down → the row's box moves 30±2, the other two don't; past row 2's middle → a `transitionrun` on row 2's transform, and it ends in slot 1; the drop → exactly one PATCH and the stored order; Undo restores it; axe while lifted.
- AC-1 reduced motion (same project, `emulateMedia`): 30px → the box moves 0; past the middle → one whole step, no `transitionrun`; every row's computed `transition-duration` is `0s` (also AC-4).
- AC-1 scroll (w1280, a shelf of 20): holding at the bottom edge → `scrollY` climbs and the pointer stays inside the row's box; the drop → one PATCH, stored at the place shown.
- AC-1 touch (`@at-w390-touch`): the long press lifts it, +30 follows (±2), holding at the bottom edge scrolls.
- AC-2 (w1280): the comics queue and a 2027-Q3 books quarter on Status → Up next, 30px → ±2 each.
- AC-3 (w1280): the drop with the pointer right of the list, past row 2's middle → stored at place 2; Esc mid-drag → the order is back, no PATCH, and a further move doesn't lift.
- AC-4 (`@at-w390-light`): the handle's name and its 44px or more; nothing resolves to `--danger` while lifted.
- Regression: the queue, status and top-books specs (w390-light and w360-light locally, all in CI), then `verify.full`.

**Risks:** rows of different heights can flip near a middle (as today); no hysteresis unless the tests show it. The touch tests use synthetic PointerEvents, as `queue.spec` does.

**Size:** 3 files, UI only, S. **Follow-ups:** none found at plan.

**Revisions after approval**

- R1 (Phase 2): `layoutTop` measures against the list's own `offsetTop` when the list isn't the row's offset parent, so `.queue{position:relative}` isn't needed and `globals.css` changes only the transition (nothing positioned inside a row, like the `⋯` menu, changes its anchor).
- R2 (Phase 3): `test/e2e/shard-times.json` gets the new spec's estimated time in each project it runs in (w1280-light, w390-light, w390-touch), as #463 and #465 did for theirs; without it `test/e2e-shards.test.ts`'s 8-shard balance check read 1.0303 against its 1.03.
- R3 (Phase 5, review round 1): two fixes in `ReorderList.tsx`, each with a test in `reorder-drag.spec.ts`.
  - **Release before the lift renders.** Claude's PR review on #472 found that a pointer let go before the lift rendered left the carry running, and its edge scroll could scroll the page with nothing pressed. Now `carry` starts once per press, and `onPointerUp` ends a carry whose lift hasn't rendered yet. Test: *a mouse let go before its lift reaches the screen…*.
  - **Scrolling past the list's end.** The ui-verifier found the edge scroll kept going to the page's end after the row stopped at the list's end, leaving the row off-screen. It now stops once the list's end in that direction is on screen. The edge-scroll test holds until the scroll stops, then asserts the page stopped short of its end, the row is still under the pointer, and the drop lands it last.

## Review log

- Red first: `reorder-drag.spec.ts` 5 of 8 FAIL on the old engine, as planned (the reduced-motion and phone-floor tests are guards and pass on both)
- Verify R1 FAIL (`e2e-shards.test.ts` 8-shard balance 1.0303 against 1.03, the new spec unpriced) → shard-times estimates (R2) → the 3 tests that read the file PASS; touched specs PASS (98 + 77) | CI R1 PASS (e2e full 10/10, e2e-budget, Vercel)
- Spec R1 APPROVE | Audit R1 PASS (5 discriminating, 2 guards accepted) | UI R1 PASS (no shelves in the dev data; On deck, Top books, the comics queue, a 59-row list, reduced motion, touch, dark) | Claude PR review R1: 1 finding (an early release leaves the carry running) → fixed (R3)
- UI R1 observation (the scroll ran past the list's end) → fixed (R3) | Verify R2 PASS (tsc, lint, 183 vitest files, 445 ETL tests; touched specs 98 + 78) | CI R2 PASS (e2e full 10/10, e2e-budget, Vercel) | Spec R2 APPROVE | UI R2 PASS (the scroll stops once the list's end is on screen, at the bottom and top edges, with the row under the pointer; a quick drag and a plain click unchanged; 0 console errors) | Close-out check APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 3
