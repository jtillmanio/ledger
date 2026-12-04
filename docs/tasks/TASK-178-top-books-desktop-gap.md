---
id: TASK-178
title: 6.36 Top Books has no gap above its list on desktop
status: Review
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
plan_status: approved
planned_at_commit: aa8844ff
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 1024 and 1280px, light and dark: the first list row's top is no more than 1.5rem below the heading's bottom, as at 834px; the controls stay in the right column and stick; axe passes.
- [x] AC-2: The same holds for a year with ten or fewer reads, a year with more, *No year*, and the empty state (expected: no gap in any of them).
- [x] AC-3: At 360, 390 and 834px the page is unchanged (expected: the same layout as before the fix, checked by the spec's measurements at those widths).
- [x] AC-4: The loading skeleton (`src/app/books/top/loading.tsx`) at 1024px puts its list skeleton where the loaded list starts (expected: within 1.5rem of the heading, as AC-1).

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

- Other rail pages (Out of scope): Shelves, a shelf and Series detail already set `grid-template-rows:auto 1fr` at 1024px+, so they don't open this gap; Top books was the only one without it (approved at plan) → not tracked: nothing to do
- The Check's "as at 834px": at 834px the controls sit between the heading and the list (92px apart on the development data), so the comparison doesn't hold literally; the measurable bound (≤ 1.5rem at 1024 and 1280px) is what the spec asserts (approved at plan) → not tracked: raised in the PR for the owner, who agrees or edits the proposed Check
- At 1024 and 1280px, at scroll 0, the right column on Top books, Shelves, a shelf and a series starts 72px below the heading's block: the shared sticky offset applies before any scrolling, while the mockup starts the rail level with the h1 (browser walk; its task-list row is in `docs/06-tasklist.md` § M21, under F-44) → docs/05-roadmap.md § 6.38 (new)
- Top books' error state had the empty state's fault, its message in the rail cell (spec review) → not tracked: done in this PR (plan revision, owner: *fix it here*)
- The mockup's desktop rail for `top` also carries the lift-and-move hint; the app shows it under the list (browser walk) → not tracked: out of scope (the rank control), and not changed by this task
- Main's browser suite alone is over D-161's ceiling (6.2 min a shard at ten, run 47285526687), so this PR needed `e2e-growth` (owner approved) → not tracked: trimming the suite is work the owner already plans to start

## Plan

**Cause, measured** (development data, `/books/top`, 800px high): `.app` is a `min-height:100dvh` flex column, so `main` stretches to the viewport and the `.top-page` grid gets a definite height. With the default `align-content` the spare height is shared between its two `auto` rows: 233.5px / 446.5px, so a 44px heading's row is 233.5px and the first list row starts 191px under the heading at 1024 and 1280px (262px with a one-row list, 178px on *No year*). At 834px the page is block flow: unaffected. A second desktop fault, same block: `.top-empty` has no grid area, so in the empty state auto-placement puts it in the free rail cell beside the heading (x 712 vs 96). With `grid-template-rows:auto 1fr` and `.top-empty{grid-area:list}` injected, the gap is 5px (whole list and one row) and the empty state's 20px, under the heading. Shelves, a shelf and Series detail already use `auto 1fr` for this reason.

Steps:

1. Tests first in `test/e2e/top-books.spec.ts` (below); confirm AC-1 and AC-2 fail on the 1986 year, *No year*, the tall-viewport 1987 and the empty state.
2. `src/app/globals.css`, the Top books `@media (min-width:1024px)` block: `.top-page` gains `grid-template-rows:auto 1fr`; `.top-empty{grid-area:list}`; a comment naming the cause.
3. Extract the empty state's `<main>` from `src/app/books/top/page.tsx` into `TopEmpty` in a new `src/components/TopEmpty.tsx` (server component, same markup), so the spec renders the real markup (a page file may not export it). Adjusted in Phase 3: `TopEmpty` is the frame and the page passes the words and the button in as children, because `docs/review/copy-pass.md` row #79 pins the sentence to `page.tsx` (`test/copy-pass.test.ts`); the spec passes stand-ins.
4. `loading.tsx` unchanged: its `.top-page` is a block child of `LoadingMain`'s `<main>`, not stretched, so it has no gap; AC-4's test guards it.
5. Added after spec review (owner, 2026-12-04: *fix it here*): the error state (`src/app/books/top/error.tsx`) had the empty state's fault, its message in the rail cell beside the heading. The message and *Try again* go in one `.top-error` box that takes the list's cell; the phone and tablet stack as before. Test: `6.36: the error state sits under the heading …`.

Files: `src/app/globals.css` (the fix); `src/app/books/top/page.tsx` (uses `TopEmpty`); `src/components/TopEmpty.tsx` (new, not in Files likely touched: the empty state's frame for the spec); `src/app/books/top/error.tsx` (step 5); `test/e2e/top-books.spec.ts`.

Test strategy (`test/e2e/top-books.spec.ts`, each `@at-w390-light` since it sets its own viewport and theme):
- AC-1 + AC-2 `6.36 AC-1, AC-2: at 1024 and 1280px, light and dark, the first row sits within 1.5rem of the heading in 1987, 1986, No year; the rail stays right and sticks; the floor`: viewport height 1600 so even 1987's 14 rows leave spare height (fails before); 1986 (4 reads) and *No year* fail at any height. Rail x ≥ list's right edge; `position:sticky`, and after a scroll at 800px high the rail's top stays at its sticky offset. `floor()` (axe, contrast, no sideways scroll, nothing `--danger`) on 1987 at each width and theme; screenshot `top-books-1024-<scheme>`.
- AC-2 empty `6.36 AC-2: the empty state sits under the heading at 1024 and 1280px, light and dark`: `swapMain` with `renderToStaticMarkup(TopEmpty)`; `.top-empty` top within 1.5rem of the heading and at its x; `floor()`. Fails before (beside the heading).
- AC-3 `6.36 AC-3: at 360, 390 and 834px the page stacks as before`: block layout, heading → controls → list at one left edge, 4px and 16px apart (±1), the values measured before the fix. A guard: passes before and after.
- AC-4 `6.36 AC-4: the loading skeleton's list starts under its heading at 1024px`: `swapMain` with `Loading`; `.top-list` within 1.5rem of `.top-head` and at the loaded list's x. A guard: the skeleton has no gap today.

Risks: `1fr` under an indefinite height sizes to content, so it can't make the page taller than today; the sticky rail is unchanged. The 1.5rem bound is read from the root font size, not hard-coded px.

Size: 4 files, CSS only plus one extracted component; no schema.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(1: `copy-pass.test.ts`, row #79's sentence moved into `TopEmpty`) → fixed | Verify R2 PASS
- CI R1 FAIL (`e2e-budget` only: 6.2 min a shard, main's own figure; all ten shards passed) → `e2e-growth` (owner)
- Spec R1 APPROVE (advisory: the error state) → fixed (plan step 5, owner) | Verify R3 PASS | Spec R2 APPROVE
- Audit R1 PASS | UI R1 PASS | CI R2 PASS (head 6841e187)
- Close-out check R1 CHANGES (6.38 had no task-list row) → fixed → R2 APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
