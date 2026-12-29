---
id: TASK-438
title: 6.47 The Books rail keeps every item on a short window
status: Done
depends_on: []
size: S
model: opus
autonomy: attended
ui: true
lane: pilot
merge: 3
plan_status: checked
planned_at_commit: 71fd30cc
---

# TASK-438 — 6.47 The Books rail keeps every item on a short window

## Goal

On a small laptop window, every item in the narrow sidebar can be seen and pressed.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.47 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding:** SHR-3 in `docs/review/code-audit.md`. It is the 64px icon sidebar, `.side` in `src/app/globals.css`, from 1024 to 1279px. The tablet's `.rail` and the 224px sidebar both scroll in a short window already.
- **Why it doesn't simply scroll:** its tooltips (`[data-tip]::after`) and the medium menu (`.medmenu`) are drawn to its right, and a scrolling box clips them.
- **Stop and ask at plan time.** Proposed in the entry: tighter spacing first, targets staying at 44px, and scrolling only below that. If it scrolls, the tooltips and the menu have to be drawn outside it.
- The items are 40px tall today (`.side .si`) and the Check asks for no target under 44px. **Ask whether that means these windows only**: at 1024 × 900 the rail must stay as it was.
- TASK-400 (6.90) works on the same bars. Design: `design/MR-A-Navigation-2.dc.html` A10; D-33. Rules: `.claude/rules/ui.md`.
- *From TASK-408 (6.96, PR #681):* `:root` now has a vertical `scroll-padding` (the block after the thumb bar's rules in
  `globals.css`). It covers the page's scroll only: a rail that scrolls in itself needs its own. In browser tests,
  `scrollIntoView` now stops short of the bars (`paste-books.spec.ts` `floor()` centres in the window instead), and a
  `locator.click` on a header control of a scrolled page can move the page first. A new spec needs its time in
  `test/e2e/shard-times.json`, or the shard balance test can fail. `focus-bars.spec.ts` walks the rails with Tab.
- *From TASK-435 (6.44, PR #688):* a book's page (`/book/{id}`) now draws Books' ten items in the icon rail too, so it has the short-window fault as `/books` does.
- *From TASK-435 (6.44, PR #688), open question for the plan:* the 224px sidebar has a short-window fault of its own, though Context above says it scrolls. At 1280 × 800 with Books open, *Search · Ctrl K* is 20px tall and *Settings* 21px, under the 24px floor (seen on `/book/{id}`, `/books` and `/books/list`). Nothing else tracks it. Out of scope names that sidebar, so the owner decides: take it here, or as a new roadmap item.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first) in
the browser (0.11) at 1024×560 and 1279×560 on `/books`, every rail item
down to Settings can be brought wholly into view and pressed, by mouse and
by keyboard, its tooltip isn't clipped, and no target is under 44px; at
1024×900 the rail is as it was; axe passes.
- [x] AC-2: At 1024 × 560 on `/comics`, `/watch` and `/music` the same holds.
- [x] AC-3: At 1024 × 560 the medium menu opens wholly inside the window and every medium in it can be pressed.
- [x] AC-4: Given focus moved by Tab from the first item to *Settings*, each focused item is wholly in view with its outline and its tooltip, and the page behind doesn't scroll.
- [x] AC-5: The rail meets the UX floor (`docs/04-design.md` § 10): names, contrast, reduced motion; screenshots at each `ui.viewports` width, and at 1024 × 560.

## Out of scope

- The tablet's rail and the 224px sidebar.
- Fewer items, or a new order for them.

## Files likely touched

- `src/app/globals.css`
- `src/components/nav/Sidebar.tsx`, `src/components/nav/MediumMenu.tsx`
- `test/e2e/shell.spec.ts`

## Verification

- Automated: `test/e2e/shell.spec.ts` at 1024 × 560, 1279 × 560 and 1024 × 900.
- Manual: make the window 1100 × 560 on `/books` → expected: *Settings* can be reached with the mouse and with Tab.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- How the icon rail does its fade and brings the current item into view, to match on the tablet's rail → `docs/tasks/TASK-400-navigation-shows-where-you-are.md` § Context
- Candidate decision: the short icon rail (adds to D-33 and D-178; the owner chose it in issue #689) → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups
- `testAudit.implementationExtensions` has no `.css`, so the test audit doesn't count `globals.css` as code → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups
- Making an open window shorter doesn't bring the current item back into view; loading or changing page does → not tracked: accepted as is, a judgment call in the PR; the item can still be scrolled to
- *Finished it* on `/books` has an accessible name without its visible words (seen by ui-verifier, there before) → not tracked: already in `docs/tasks/TASK-393-names-match-visible-words.md`
- The merge gate can take a cancelled CI run for the newest one, and the PR then stays blocked → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups

## Plan

**The owner chose option 1** (issue #689, 2026-12-29), which carried two defaults the reply left standing: 44px holds in
short windows only, and the 224px sidebar's squashed rows are cured here, although *Out of scope* names that sidebar.
Lane plan (`docs/AUTO-MERGE.md`), written against `71fd30cc`. An agent that didn't write it checked it; its four findings are in the text below.

**Measured** in Chromium at 1024 × 560 on the test database, on the 64px rail. *Fits from* is the window height at which
nothing is cut or shrunk, down to the sync dot under *Settings* (measured with shrinking turned off).

| Rail | Books (10 items) | Watch (6) | Comics (4) | Music (2) |
|---|---|---|---|---|
| As drawn (40px items) | 807px | 639px | 555px | 471px |
| 44px items, spacing as drawn | 863px | 679px | 587px | 495px |
| 44px items, no gaps, 8px padding | 753px | 577px | 489px | 401px |

- At 560px **Books can't fit at any spacing**: its 15 targets at 44px are 660px without the logo. It has to scroll.
  Watch is 17px over with the closest spacing; Comics and Music fit.
- Closer spacing alone saves Books from scrolling only between 753 and 807px.
- **A second fault, the same cause as the 224px sidebar's:** in a short window the flex column shrinks its direct
  children before it overflows. At 1024 × 560 on `/books`, *Search* is 22px tall and *Settings* 20px. At 1280 × 800 the
  sidebar's are 20px and 21px (its content is 823px). `flex:none` on `.side .si` and `.side .brand` cures both.

**Steps**

1. **Tests first** (below); see each fail for its reason, or pass where it is marked a guard.
2. **`src/components/nav/SideMid.tsx`, new:** a client component that wraps the *Media* heading, the media list and the
   *Across media* group in `<div class="side-mid">`, and draws their tooltips after that box, still inside `nav.side`.
   - Everywhere but the short icon rail, `.side-mid` is `display:contents`, so the rail and the sidebar lay out as now.
   - It sets `data-more` (`up`, `down` or both) from the scroll position, on scroll and through a `ResizeObserver` on the
     box and its children (skipped where there is none, as `ChoiceBar` does).
   - Tooltips: `<span class="side-tip" aria-hidden="true" data-by="hover|focus">`, its `top` the item's middle. Hover and
     `:focus-visible` each have their own, as today; one that scrolls out of the box is not drawn.
   - On a path change it sets the box's `scrollTop` so that the current item is in view, never `scrollIntoView`.
3. **`Sidebar.tsx`:** use it. Order, names and items stay.
4. **`globals.css`:**
   - `.side .si,.side .brand,.side .sync{flex:none}`, at every width (the sidebar's rows too; without the sync pill in the
     rule, it would take the whole squeeze).
   - `.side-mid{display:contents}` and `.side-tip{display:none}`.
   - `@media (min-width:1024px) and (max-width:1279.98px) and (max-height:807.98px)`: 8px padding, no gaps; items, the
     logo and Search 44px tall (the Check says *no target*, so the logo's 36px goes too); `.side-mid` a column that
     shrinks and scrolls, with no scrollbar, `overscroll-behavior:contain`, 4px padding for the focus ring and a
     `scroll-padding` longer than the fade; the fade a 20px mask, only on the edge `data-more` names; the ring above its
     neighbours; `.side-mid`'s `::after` tooltips off and `.side-tip` on, with the same look (one shared rule) and delay.
   - `.side-mid` is `width:100%` with `overflow-x:hidden`, as `.rail-mid`: the current item's bar sits 10px left of it.
   - *The delay:* a hover tip is a new element per item (`key`) with an opacity `animation` after `--dur-4`; a focus tip
     has none. A transition wouldn't run on an element that has just been added.
   - The medium menu's rows are 36px (`.menu .opt` wins over `.medmenu .opt`): `.side .medmenu .opt` makes them 44px here.
   - Books then fits from 765px (the foot's padding is 4px), so 1024 × 768 has no fade.
5. **`design/mockups-index.md` § *Not shown, and why*:** an item for the short icon rail, which no frame draws.

**Files:** `src/components/nav/SideMid.tsx` (new: a scroll box, its fade and its tooltips are state the sidebar doesn't
need), `src/components/nav/Sidebar.tsx`, `src/app/globals.css`, `test/e2e/shell.spec.ts`, `test/e2e/shard-times.json`
(the spec's new time), `design/mockups-index.md`. Level 3. No schema, stored date, dependency, service or key. No task in
progress holds these files. `MediumMenu.tsx` needs no edit: it stays outside the scroll box.

**Test strategy** (`test/e2e/shell.spec.ts`, a new describe *the icon rail in a short window (6.47)*)

Presses are recorded by a capture listener on `window` that cancels the click, so each item is pressed without leaving
the page. A tooltip is checked by hit-testing its far end with `pointer-events` turned on for the test: a clipped one
isn't there, wherever it is drawn from.

| AC | Test |
|---|---|
| AC-1, AC-2 | *by mouse:* on `/books` at 1024 × 560 and 1279 × 560, and on `/comics`, `/watch` and `/music` at 1024 × 560: the wheel over the rail brings each item, logo to *Settings*, wholly into the window and the scroll box; it is at least 44 × 44; the pointer on it shows its tooltip whole and level with it (the logo has none); a click reaches it. *Fails on `main`*: *Search* is 22px tall, and items are out of the window |
| AC-1, AC-2, AC-4 | *by keyboard:* the same five: Tab from the logo to *Settings*, then Shift+Tab back: every item in order takes focus, is wholly in view with its 4px ring and clear of the fade, shows its tooltip at once, and Enter reaches it; `scrollY` stays 0 on a page that can scroll. *Fails on `main`* |
| AC-1 | *Settings* by a real click and by a real Enter opens `/settings` at 1024 × 560 |
| AC-1 | *as it was:* at 1024 × 900 and at 1024 × 808 on `/books`, each item's box equals the numbers measured on `main` first, `.side-mid` makes no box, and no `.side-tip` is drawn. A guard: at 807px tall the same numbers must differ |
| AC-3 | At 1024 × 560 with Books' rail scrolled to its end, the menu's box and each medium are inside the window, each is 44px tall and is what the pointer hits, and pressing *Watch* opens `/watch`. *Fails on `main`* on the height (36px); the rest guards |
| AC-1, AC-5 | At 1024 × 560: `data-more` is `down` at the top, both in the middle, `up` at the end, and absent on `/comics`, which fits; `/books/add` loads with *Add* in view and the page not scrolled; the current item's bar is inside the scroll box; a hover tip isn't seen at once and is after the delay; axe with `RULES` on `/books` at 1024 and 1279 and on the other three media; the tooltip has no transition or animation time under reduced motion; screenshots, light and dark |
| AC-5 | Screenshots of `/books` at each `ui.viewports` size, light and dark; the test above them has the 1024 × 560 ones |
| Default 2 | At 1280 × 800 on `/books`, every row is at its drawn height (*Search* and *Settings* 36px, the sync pill 28px), and *Settings* can be scrolled to and pressed. *Fails on `main`* (20 and 21px) |

*Test-audit findings:* none; `docs/review/test-audit.md` lists nothing on these components or these CSS rules.

**Risks**

- `.side`'s glass (`backdrop-filter`) and the fade's mask both change what a child is positioned and clipped by. So the
  tooltips are the scroll box's siblings, not its children.
- A window under about 300px tall leaves the scroll box about one item. It still scrolls; nothing is out of reach.
- TASK-400 adds the same fade and *current item in view* to the tablet's `.rail-mid`. It gets a note, not a shared
  helper now.

**Size check:** 6 files, one layer. No split.

**Judgment calls, for the PR:** the logo is 44px tall in a short window too; the rail opens with the current item in
view, which no AC asks for; the new spacing starts at 807px for every medium, not only for Books, so the rail doesn't
change shape when you switch medium.

**Follow-ups, placed at close-out**

- TASK-400 § Context: how the icon rail's fade and current item are done, to match on the tablet.
- Candidate decision (the short icon rail; adds to D-33 and D-178) → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups.

## Review log

_Filled by /implement-task. One line per round._

- Plan check (an agent that didn't write it): CHANGES, 4 findings, all settled in the plan
- Tests before the change: failed as the plan says (24px logo, items out of view, 36px menu rows, 20/21/18px sidebar rows); the *as it was* numbers matched `main` at 900 and 808px
- Verify R1 PASS (`verify.full`); `shell.spec.ts` in `w390-light` and `w360-light`, its new tests in `w390-dark` too. Only `shell.spec.ts` changed after it: types and the tests touched passed again
- Spec R1 APPROVE (its note on full-page screenshots fixed) | Audit R1 PASS (13 of 16 new tests fail on the old code, 3 are guards; its first hardening note done: a short rail names every item the tall one does)
- UI R1 PASS (390 × 844, 1024, 1100 and 1279 × 560, 1024 × 808 and 900, 1280 × 560, 800 and 1400; light and dark at 1100 × 560). The manual step passed: *Settings* reached by mouse and by Tab at 1100 × 560
- CI on the close-out head: red without a test having failed. The push and the `review:again` label started two runs in the same second; GitHub cancelled one, and the merge gate counted that one. A docs-only push starts a single new run

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
