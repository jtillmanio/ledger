---
id: TASK-400
title: 6.90 The navigation shows where you are, and a loading sheet holds the keyboard
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: 6cbacbde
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

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11): at 768 × 1024, `/books/collection` and `/books/add` load
with their own item in view and marked in the rail, and on `/books` the rail
shows that there are more screens below; on `/settings/calibre`, *Settings* is
marked at 390, 768 and 1280px; with *Finish this series* still loading, Tab and
Shift+Tab stay in the sheet, Esc closes it, and focus returns to the control
that opened it; axe passes.
- [x] AC-2: At 768 × 1024 on each of the ten books screens, the rail's current item is wholly inside `.rail-mid`'s visible part, and the page itself hasn't scrolled.
- [x] AC-3: At 768 × 1400, where all ten fit, the hint isn't drawn.
- [x] AC-4: Given a path under `/settings`, exactly one item has `aria-current`; on `/books/list` the dashboard's item isn't marked as well.
- [x] AC-5: Given a sheet with no control in it, Tab and Shift+Tab leave focus on its heading and Esc calls `onClose` once; once a control appears, Tab reaches it.
- [x] AC-6: The rail and the sheet meet the UX floor (`docs/04-design.md` § 10): targets, contrast, reduced motion, names; screenshots at each `ui.viewports` width.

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

- Pressing the mouse on a sheet's plain text leaves focus on the page behind, so Esc isn't heard until Tab brings focus back; on a sheet still loading Tab can't, so Esc stays unheard. Seen in the browser at 390 and 1280px, on *Finish this series* and on the book sheet. (could be done in 6.90) → docs/tasks/TASK-412-shared-small-faults.md § Context
- At 768 × 1024 the fade on `/books` shows only a faint trace of the next item, so it is easy to miss → not tracked: the owner judges it (the PR's Judgment calls)

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `6cbacbde` on Opus, to be built by another session from this text alone.

**The three faults, read in the code**

- *Rail (SA-25):* `.rail-mid` (`globals.css:364`) scrolls with `scrollbar-width:none`, and `NavRail.tsx` has no effect at all.
  `SideMid.tsx` already has both halves for the desktop icon rail (TASK-438), so the plan shares them instead of copying them.
- *Settings (SA-52):* `pathname === itemPath(i)` for the foot's items, in `MediaBar.tsx:43`, `NavRail.tsx:68` and `Sidebar.tsx:98`.
- *Sheet (SA-27):* `useSheetFocus` in `Sheet.tsx` returns early when the sheet has no control. **There is a second way out:**
  from planning, *Finish this series* is a step with *‹ Back to planning* above the heading (`lead`). While it loads, that
  button is the only control and the heading has focus, so neither test in the handler is true and Tab leaves the sheet.
  A rule that only covers "no control at all" misses it.

**Steps**

1. **Tests first** (*Test strategy* below). See each fail for its reason, except those marked *guard*.
2. **`src/components/nav/items.ts`:** beside `itemPath`, export
   `isOnOrUnder(i: NavItem, pathname: string): boolean`: the path is `itemPath(i)` or starts with `` `${itemPath(i)}/` `` (so
   `/settingsx` is not under `/settings`). Its comment says it is for the foot's items alone: a dashboard's path begins every
   other path of its medium. `currentItem` stays as it is.
3. **`MediaBar.tsx`, `NavRail.tsx`, `Sidebar.tsx`:** use it for the foot's items only. The `global` group (Inbox, Progress)
   keeps `pathname === itemPath(i)`. `NavLink` needs no change: a current link is still a link, so *Settings* on
   `/settings/calibre` goes to `/settings`.
4. **`SideMid.tsx`:** move two pieces of the component out into plain DOM functions in the same file, exported, with the
   constants `CLEAR` (24) and `SLACK` (4) they use:
   - `cutEdges(el: HTMLElement): string`: `"up"`, `"down"`, `"up down"` or `""`, as `measure` works it out now.
   - `showCurrent(el: HTMLElement): void`: brings the `[aria-current="page"]` in `el` to `CLEAR` inside its edges by setting
     `el.scrollTop`, never `scrollIntoView`, as the layout effect does now. It does nothing when `el.clientHeight` is 0 (no
     box) or nothing in it is current.

   `SideMid` calls them. Its tooltips, its `ResizeObserver` and its behaviour don't change; the 6.47 tests in
   `shell.spec.ts` guard that.
5. **`NavRail.tsx`:** a small `RailMid({ pathname, children })` in the same file draws `<div className="rail-mid">`, so a
   scroll renders that box and not the whole rail:
   - state `more`, drawn as `data-more={more || undefined}` and set from `cutEdges` on scroll;
   - `useLayoutEffect(() => { if (box.current) showCurrent(box.current); }, [pathname])` (plain, as `TabRow.tsx` does);
   - in a `useEffect`, one `ResizeObserver` on the box and its children (none where it is undefined, as in `SideMid`),
     disconnected on unmount. When an entry's `target` is the box itself, call `showCurrent` first; then always
     `setMore(cutEdges(el))`. The box's own size changes when a tablet is turned (from 1024px the rail is `display:none`, so
     nothing could scroll before) and when what is around it settles after load. It reports once on observing, so this also
     measures on arrival.
   - Update the component's comment: the fade, and the current item in view.
6. **`globals.css`:**
   - `.rail-mid`: add `overscroll-behavior:contain;scroll-padding:24px 0`, so an item reached with Tab stops clear of the fade.
   - Move the three fade rules (`.side-mid[data-more]{mask-image:…}` and its `~="up"` and `~="down"`, near line 466) out of the
     short-window media query to beside `.rail-mid`, and make them match both boxes. That is safe for `.side-mid`: outside that
     query it has no box, so it never has `data-more`.
   - The fade is a mask: it has no colour, so it says nothing about state. No new token, no scrollbar, no animation.
   - Under 740px tall `.rail-mid` is `overflow:visible` and the whole rail scrolls (D-190): `cutEdges` is then `""` and nothing
     fades. Leave that as it is.
   - Correct the comments above `.rail` and above the short-window query.
7. **`Sheet.tsx`, the Tab half of `useSheetFocus`** (Esc needs no change: it is heard once focus stays inside). Replace the
   early return and the heading test with one rule, *what is before and after where focus is*:
   ```ts
   const at = document.activeElement;
   // A menu or a sheet drawn from this one reaches here through React, not the page: its Tab is its own.
   if (!at || !dialog.current.contains(at)) return;
   // `all` as now
   if (all.length === 0) { e.preventDefault(); dialog.current.querySelector<HTMLElement>(HEADING)?.focus(); return; }
   const first = all[0], last = all.at(-1)!;
   const before = (at.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
   const after = (at.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
   if (e.shiftKey && !before) { e.preventDefault(); last.focus(); }
   else if (!e.shiftKey && !after) { e.preventDefault(); first.focus(); }
   ```
   It keeps today's answers (first and last wrap; Shift+Tab from the heading goes to a `lead` if there is one, else to the
   last control) and adds the two missing ones. Keep the `contains` guard: without it, a sheet with no control would pull
   focus out of a menu drawn from it. `RouteSheet` uses the same hook and needs no edit. Update the hook's comment.
8. **`design/mockups-index.md` § *Not shown, and why*:** a new item 19 after the short icon rail's: built, not drawn: the
   tablet rail's medium screens fade for 20px at an edge that has more, and the current one is scrolled into view (roadmap
   6.90; the fade was settled in the lanes PR). `design/mockups.html` already marks *Settings* on `calibre`: no redraw.

**Files** (level 3, within `merge: 3`)

| File | Why |
|---|---|
| `src/components/nav/items.ts` | `isOnOrUnder` |
| `src/components/nav/MediaBar.tsx`, `NavRail.tsx`, `Sidebar.tsx` | use it; `RailMid` in `NavRail.tsx` |
| `src/components/nav/SideMid.tsx` (*not in "Files likely touched"*) | its fade and arrival logic, now shared by both rails |
| `src/components/Sheet.tsx` | the Tab rule |
| `src/app/globals.css` | the fade and the scroll padding |
| `design/mockups-index.md` (*not in "Files likely touched"*) | item 19 |
| `test/nav-items.test.tsx`, `test/sheet-focus.test.tsx` (new), `test/e2e/shell.spec.ts`, `test/e2e/series.spec.ts` | tests |

No schema, stored date, dependency, service, key or sign-in file. No open PR touches these. `FinishSeries.tsx` is not edited.

**Test strategy**

*`test/nav-items.test.tsx`*

| AC | Test |
|---|---|
| AC-4 | *under Settings, Settings is the one current item in every bar*: for `/settings/calibre` and `/settings/calibre/x`, each of `bars()` has exactly one `aria-current`, on `href="/settings"`. Fails on `main` (none). In the same test, `/settingsx` marks nothing: a guard |
| AC-4 | *on /books/list the dashboard's item isn't marked* (guard): in the rail and the sidebar the current items of class `ri` / `si` are *Library* alone (the rail's well marks *Books* too, class `rw`: that is the medium, not the dashboard's item), and in the tab row *Library* alone |

*`test/sheet-focus.test.tsx`, new, `// @vitest-environment happy-dom`* (root and `act` set up as in `test/sheet-code.test.tsx`; a
real `Sheet`; `keydown` events with `bubbles` and `cancelable`, sent to `document.activeElement`). happy-dom doesn't move focus
on Tab, so "the browser moves it" is asserted as `defaultPrevented === false`; the real move is the browser test's.

| AC | Test |
|---|---|
| AC-5 | *a sheet with no control holds Tab and Shift+Tab on its heading*: both prevented, the heading still focused. Fails on `main` |
| AC-5 | *Esc calls onClose once* with no control, also when pressed twice; after the unmount focus is on the opener (guard) |
| AC-5 | *once a control appears, Tab is the browser's again*: drawn again with a button in the body, Tab from the heading isn't prevented, and Tab on that button stays in the sheet (guard) |
| AC-1 | *a lone way back above the heading*: with `lead` only, Tab from the heading focuses it (fails on `main`), and Shift+Tab from the heading isn't prevented (guard) |

*`test/e2e/shell.spec.ts`*, a new describe *the tablet rail shows where you are (6.90)* inside *the tablet rail, the icon rail's
menu and the sidebar (6.25)*, whose `THEMES`, `RULES`, `BOOKS` and `small` it uses. Move `shootWindow` and `off` from the 6.47
describe up to that outer one, and let `off` find `.side-mid, .rail-mid`: it already takes the 20px fade off the visible part.
Never use `screenshot()` for the rail: it takes the whole page, so the window is no longer short. End each test on `/comics`, as
the others do (the last-medium cookie).

| AC | Test |
|---|---|
| AC-1, AC-2 | `ONCE`: at 768 × 1024, for each of `BOOKS` (assert there are ten): `goto`; `.rail-mid [aria-current="page"]` is that item alone; `expect.poll(() => off(current)).toBe(0)`; `scrollY` is 0. `test.setTimeout(60_000)`. Fails on `main` from *Coming out* on (cut there, and *Collection* and *Add* out of sight) |
| AC-1, AC-2 | `ONCE`, *going back, and turning the tablet*: `goto /books/status`, press the rail's *Add*, wait for `/books/add`, `page.goBack()`: *Status* is in view (`off` 0). Then `goto /books/add` at 1024 × 768 and resize to 768 × 1024: *Add* is in view. Both halves fail on `main` (the press scrolls the rail to its end, and nothing brings *Status* back) |
| AC-1, AC-3, AC-6 | `THEMES`: on `/books` at 768 × 1024 `data-more` is `down` and the computed `maskImage` has a `gradient`. First the keyboard, with the box at `scrollTop` 0: focus *Top*, press Tab, *Coming out* is focused and `expect.poll(() => off(it)).toBe(0)` (without the `scroll-padding` it stops under the fade; from any other scroll position this proves nothing). Then `scrollTop` 40 gives `up down` and the end gives `up`. Resize to 768 × 1400: no `data-more`, and `maskImage` is `none`. Resize back to 768 × 1024 (`data-more` is drawn again), then to 834 × 560: no `data-more`. Reach both sizes by resizing, never by a new `goto`: the attribute is missing until the first measure, so a fresh page would pass at once. `test.setTimeout(60_000)`. At 768 × 1024 `small(page, "nav.rail", 44)` is empty; `expectNoAxeViolations(page, RULES, "nav.rail")`; `shootWindow` of `/books` and `/books/collection` at 768 × 1024. Fails on `main` (no `data-more`) |
| AC-1, AC-4, AC-6 | `THEMES`: `/settings/calibre` at 390 × 844 (`header.bar`), 768 × 1024 (`nav.rail`) and 1280 × 800 (`nav.side`): one visible `[aria-current]` in that bar, the *Settings* link; axe on that bar; `shootWindow` of each. Fails on `main` |

The existing *`/books` at every ui.viewports size* test gives AC-6 the rail's pictures at all six widths.

*`test/e2e/series.spec.ts`*, beside the 5.63 tests, in `withSaga`. Hold the read with
`page.route((url) => url.pathname === "/api/plan/series", …)` and a promise the test resolves, set up **inside** `work` (`withSaga`
asks the same address first, through `page.request`, which `page.route` doesn't see), and `unroute` at the end.

| AC | Test |
|---|---|
| AC-1, AC-5 | `{ tag: ["@at-w390-light", "@at-w1280-light"] }`, *while it loads, from the series page*: focus *Finish this series*, Enter; the heading is focused and `.ps-loading` is drawn; Tab three times and Shift+Tab three times, the heading focused after each; `expectNoAxeViolations(page, AXE)`; Esc closes it with focus on the button and the same URL. Open it again and let the read go: once *Put … in …* shows, Tab goes from the heading to the sheet's first button. Fails on `main` |
| AC-1 | `ONCE`, *while it loads, from planning on a phone*: the way in is the 5.63 Check test's (`/books/plan?year=…&plan=…`, search *E2E Fs Book 2*, its ⋯, *Finish this series*): Tab from the heading goes to *Back to planning*, and Tab again and Shift+Tab stay on it. Esc closes the sheet. Fails on `main`. Not at 1280px: there planning is a side rail, which never holds Tab, on purpose |
| AC-6 | `ONCE`: the loading sheet at the six `ui.viewports` sizes, each in light and dark with `page.emulateMedia({ colorScheme })`, as the 5.63 *at every width* test does (the helpers check one theme only in a test with an `@at-` tag): `expectNoHorizontalScroll`, `contrastFailures` empty, `expectNoAxeViolations(page, AXE)`, `screenshot()` with the width and the scheme in its name. `test.setTimeout(120_000)` |

AC-6's reduced motion: nothing here moves (`scrollTop` jumps, a mask doesn't animate), so it has no test of its own. *Manual*
(owner, on the preview): the task's *Verification* step.

*Before `verify.full`:* `node scripts/test-files.mjs test/nav-items.test.tsx test/sheet-focus.test.tsx test/e2e/shell.spec.ts test/e2e/series.spec.ts`.
CI runs every other sheet's spec.

*Test-audit findings:* none to close. `docs/review/test-audit.md` has only `E2-universe-page-nav` (P3) on `items.ts`, about a
`currentOn` this plan doesn't change.

**Risks**

- `.rail-mid`'s own padding is 4px: at the very end of the scroll the last item is whole and the lower fade is gone, so 24px of
  clearance is neither possible nor needed there. `off` allows for that.
- A change of the box's size scrolls back to the current item, also if you had just scrolled away from it. Rare, and the better
  of the two.
- `Sheet.tsx` is under every sheet. Step 7 changes the answer only where focus used to leave the sheet.
- The test audit doesn't swap `.css` files back (`docs/OWNER-CHECKLIST.md`): `data-more` comes from the `.tsx`, so the tests
  still fail without the change.

**Size check:** 8 files and their tests, one layer, no schema. No split.

**Judgment calls, for the PR**

- The fade logic is shared with the desktop icon rail, so `SideMid.tsx` changes though the task doesn't list it.
- Under 740px tall, where the whole rail scrolls as one column (D-190), there is still no hint and no scroll to the current
  item: the finding and the Check are about an upright tablet.
- The sheet fix also covers a sheet whose only control is above its heading, which the finding doesn't name.

**Follow-ups, placed at close-out** (none needs approval)

- Pressing the mouse on a sheet's plain text may leave focus on nothing, so Esc isn't heard, on any sheet, loaded or not. Read
  in the code, not tried: try it once in the browser, and drop this if it doesn't happen →
  `docs/tasks/TASK-412-shared-small-faults.md` § Context.

## Review log

_Filled by /implement-task. One line per round._

- Plan check (an agent that didn't write it): CHANGES, 5 findings (2 to change, 3 minor), all in the tests' descriptions, all settled in the plan; its second look: PASS
- Build: new tests red on the old code (3 unit, 6 browser) for their reasons, and the AC-6 loading-sheet test is a guard; Verify R1 PASS; touched specs 102 passed (w390-light and w360-light)
- Spec R1 APPROVE | Audit R1 PASS (two optional tightenings taken after it: a unit test for the Tab handler's inside-the-sheet check, seen to fail without it, and the fade's 20px; schema-reviewer n/a) | UI R1 PASS (390, 768, 1280; the fade is faint at 768 × 1024; the mouse-press follow-up observed) | Close-out check APPROVE
- PR review R1: 1 thread (any change of height undid a scroll of the rail made by hand, which the plan had taken as rare) → fixed: the rail follows the current screen only while it is still in view; new browser test seen to fail first; verify and `shell.spec.ts` PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
