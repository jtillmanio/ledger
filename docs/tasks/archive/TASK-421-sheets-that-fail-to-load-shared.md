---
id: TASK-421
title: 6.107 A sheet that can't load says so where you pressed (1 of 2) — the shared way, the shell, Parked, the Library and Add
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 892c59af
---

# TASK-421 — 6.107 A sheet that can't load says so where you pressed (1 of 2) — the shared way, the shell, Parked, the Library and Add

## Goal

Losing the connection never takes away the page you were reading, and coming back online is enough to carry on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.107 (M21; screen audit, batch Y). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-96 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`. `lazy()` and `dynamic()` remember a failed fetch until the page is reloaded, and nothing catches it but the page's `error.tsx`, or Next's own page where there is none (SA-02).
- **One shared helper**, in place of both: it catches the failure at the control, says so with *Retry*, and fetches again on the next press. `BookStatus.tsx`'s *Move in plan* and *All reads* do the first two by hand: start from them.
- **This task's files**, each with the sheet it opens: `ParkedRow.tsx` and `BookRowMenu.tsx` (plan, follow), `AddBooksButton.tsx`, `AddBooks.tsx` and `BookSearch.tsx` (Add, its plan picker, *Whole series*), `Undo.tsx` (the finish message's offers), `nav/MediaBar.tsx` (*Switch medium*).
- **For the plan gate:** whether a failed fetch of a chunk can be asked for again in the same page at all. The bundler keeps its own memory of a failed chunk, so measure it on a production build before choosing the helper's shape.
- Where the control is a menu item that closes, the message goes beside the menu's button. The finish message must keep its *Undo* whatever its offers do.
- *From the owner, issue #751:* `PlanRail.tsx` and `PlanQuarterRows.tsx` are converted here, not in TASK-422, so that no page's first load grows (AC-4). `/settings` and `/inbox` may each ask for one more small script.
- `test/lazy-imports.test.ts` already watches these imports. Roadmap 6.4 (offline) covers queued saves, not this. TASK-234, TASK-311, TASK-321, TASK-371 and TASK-372 change some of these files.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves it for the sheets it names, TASK-422 for the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), on a production build: with no connection, pressing each
control that opens a sheet for the first time leaves the page as it was, says
beside the control that it couldn't load, and offers *Retry*; back online,
pressing it again, or *Retry*, opens the sheet with no reload; a test fails when
a sheet's code is fetched any other way.
- [x] AC-2: With the chunk's request blocked, pressing each control named above leaves the page's `h1` and navigation in place, and focus on the control or its message.
- [x] AC-3: Unblocking it and pressing again opens the sheet; *Retry* does the same.
- [x] AC-4: With the connection up, the sheets open as before, with the same loading blocks, and the first load of no page grows.
- [x] AC-5: Given the finish message with its offers' code blocked, *Undo* still works for its full time.
- [x] AC-6: The message meets the UX floor (`docs/04-design.md` § 10): announced once, 44px *Retry* on a phone, never red on a dashboard; screenshots at each `ui.viewports` width.

## Out of scope

- The other sheets (TASK-422), but for the two Plan files the owner moved here (issue #751).
- Pages opened as sheets by the router (a book, an issue, a film).
- Working with no connection (roadmap 6.4).

## Files likely touched

- A shared helper in `src/components/`
- `src/components/ParkedRow.tsx`, `src/components/BookRowMenu.tsx`, `src/components/AddBooksButton.tsx`, `src/components/AddBooks.tsx`, `src/components/BookSearch.tsx`, `src/components/Undo.tsx`, `src/components/nav/MediaBar.tsx`

## Verification

- Automated: a unit test for the helper (fails once, then loads), `test/lazy-imports.test.ts`, and a browser test that blocks the chunk on Parked and on the Library.
- Manual: open Parked, turn off the network, press *Plan…* → expected: the list stays and a line says it couldn't load.

## Follow-ups

- The pattern, its traps, what a failed press costs in browser time, and the two Plan files already done → docs/tasks/TASK-422-sheets-that-fail-to-load-rest.md § Context
- Coming back from the picker, Add books' sheet loses its place (the pressed button and the line are both in view) → not tracked: it did so before this task, and nothing is out of sight now
- Other browser specs press Ctrl+Z after a save too; whether any does so before its save has answered wasn't checked → not tracked: none has failed for it

## Plan

**Measured first** (the Context's question for the plan gate), on a production build of `892c59af`, Chromium:
Turbopack's runtime forgets a chunk that failed (it drops the resolver and the `<script>`, and retries once by itself
after 200–600 ms), so calling the same `import()` again asks the network again. What remembers the failure is
`React.lazy`, which `next/dynamic` is built on. So the helper only has to replace those two: no URL tricks, no reload.

**Steps**

1. `src/components/SheetCode.tsx`, two exports:
   - `sheetCode(fetch, Loading?)`: takes what `lazy` takes (`() => import("…")`, a module with a `default`) and answers a
     component with the sheet's own props plus a required `onFail`. Mounted, it draws `Loading` (or nothing) while the code
     comes, then the body; once the code is here it draws at once, as `lazy` does. A failure is forgotten and calls
     `onFail`; the next mount fetches again. Presses at once share one fetch. `.preload()` fetches ahead and swallows a
     failure.
   - `LoadFailed({ what, to, onRetry })`: the neutral line (grey ×, never red), `role="status"`, *Couldn't load <what>.*
     and *Retry* (44px under 768px, 32px from there). *Retry* puts focus on `to`, the control, then opens again.
   - On a failure a control closes what it had opened (through the sheet's own close, so Back has no dead press), which
     puts focus back on the control, and draws the line beside it.
2. The controls, each line where the control is:
   - `AddBooksButton.tsx`: the sheet still opens at once on `AddBooksSheetSkeleton`; the line is under the button.
   - `ParkedRow.tsx` (*Plan…*): the line in the row, where a failed save's goes.
   - `BookRowMenu.tsx` (*Plan for…*, *Follow…*): the line in the row, after the ⋯'s span (which is
     `position:absolute`); focus is on the ⋯, where the menu put it.
   - `nav/MediaBar.tsx`: a line inside the sticky bar between the buttons and the tab row; `--bar-h` grows with it under
     768px only, so what sticks under the bar follows and the `h1` isn't covered. It goes when the page changes. `preload`
     uses `.preload()`.
   - `AddBooks.tsx` (*Year or quarter…*, Add to's and a result's): the step closes, and the line is under Add to's chips
     or in the result's row. `BookSearch.tsx` (*Whole series*, *Everything by*): back to the results, the line under the
     offers.
   - `Undo.tsx`: `ToastOffer` through the helper; on a failure the toast says so in the chips' place with *Retry*, with
     no `role` of its own (the toast's region is the live one). Undo, the 8 seconds and the holds are untouched. The
     failure is a child component's state, so the next toast starts clean, and *Retry* moves focus to the toast's own
     *Undo* before its line goes: React fires no blur for a removed element, and the toast would stay held for good.
   - `PlanRail.tsx` (a block, a `+N` stack; the owner, issue #751): the line right under the rail or the strip, which is
     as near as a block 24px wide allows, *the plan picker* or *the list of books*. Nothing had opened (the sheet is
     inside the fetched code), so focus is still on the block, and the rail's own way of finding focus after a move
     isn't started. Another press clears the line, and so does any new plan (`books` changed: a year switch, a move, an
     Undo), since the rail has no `key` and the block may be gone. Drawn at every width, on `/books` and `/books/plan`.
   - `PlanQuarterRows.tsx` (*Move*): the line in the book's own row, under its title and *Move*; gone with that button
     (`isConnected`), so a row that comes back in another quarter doesn't bring an old line with it.
3. CSS in `globals.css`: `.load-failed` and its places. Tokens only. `.plan-row` wraps (`flex-wrap`), or the line would
   run past its side.
4. `test/lazy-imports.test.ts`: `lazy(`, `dynamic(` and a bare `import()` may appear in `src/components` and `src/app`
   only through the helper, but for a named list: the eight files TASK-422 still converts. TASK-422 empties the list.
5. `docs/04-design.md` § 10: two sentences for the rule. A `*From PR*` note in TASK-422 with the pattern, and that its
   two Plan files are done.
6. `U2-rail-own-capacity` (P2, on `PlanRail`): a test in `test/plan-rail.test.ts` with quarters of clearly different
   capacities, where a column laid against Q1's would hatch the wrong book, and its `Fixed:` line.

**Files** (+ marks one not in *Files likely touched*): `src/components/SheetCode.tsx` (new), the seven components,
+`src/components/PlanRail.tsx`, +`src/components/PlanQuarterRows.tsx` (the owner, issue #751), +`test/plan-rail.test.ts`,
+`docs/review/test-audit.md` (the finding),
+`src/app/globals.css` (the line's look), `test/lazy-imports.test.ts`, +`test/sheet-code.test.tsx` (new),
+`test/e2e/sheet-load.spec.ts` (new, `@area: shared`), +`docs/04-design.md` (the rule), +`docs/tasks/TASK-422-*.md`
(a note in Context); from CI's first run, +`test/e2e/shard-times.json` (the new spec's time, so the shards stay even) and
+`test/e2e/watch-views.spec.ts` (waits for a save before it leaves the page). No schema, route or dependency. Level 3.

**Size:** more than eight files, on purpose: 6.107 is already split in two, and each component's change is a few lines.

**Test strategy**

| AC | Proof |
|---|---|
| AC-1 | `test/e2e/sheet-load.spec.ts`, offline (`context.setOffline`) then online, with no reload (a marker on `window` survives): Parked *Plan…*; Library *Add books*, *Plan for…*, *Follow…*; the bar's medium button. Run here on a production build (`test:e2e:build`), as CI's shards do. The last clause: `test/lazy-imports.test.ts` |
| AC-2, AC-3 | The same spec with the chunks' requests aborted, for every control named, *Year or quarter…* (Add to's and a result's), *Whole series*, a rail's block and stack, the strip's block and a quarter row's *Move* included: `h1`, navigation and URL kept, focus on the control, one status line in sight; pressing again asks for the code again, and *Retry* opens the sheet. *Follow…*, a result's *Year or quarter…*, the strip's block and a rail's stack, which share their line with one of the others, fail with no connection only and are opened by pressing again (CI R3); so are the bar's button and a rail's block, besides *Retry*. `test/sheet-code.test.tsx`: fails once then loads, one shared fetch, a second failure, a close before the failure says nothing, `preload` |
| AC-4 | `test/add-books-loading.test.tsx`, `test/e2e/add-books-loading.spec.ts` and the sheets' own specs, unchanged; twelve routes on two production builds, before and after. It passes when no route's scripts and CSS together are more brotli bytes than before and none asks for one more file, but for one more script on `/settings` and on `/inbox` (the owner, issue #751). If another grows, stop and ask |
| AC-5 | `test/sheet-code.test.tsx` with fake timers, and the browser spec: offers blocked, the toast keeps *Undo* its 8 seconds and it undoes; after *Retry* and a blur the toast still goes |
| AC-6 | The browser spec, on Parked, the bar, the Library, Add, the dashboard's strip, the rail and a *Move* row: axe, contrast in both themes, *Retry*'s height on phone and tablet, nothing in `--danger`, no sideways scroll, one live region; screenshots at the six `ui.viewports` widths, dark too at 390 |

**Test-audit findings:** U2-rail-own-capacity is closed here (step 6). U4-onend-fail and U4-onend-notify are in `Undo.tsx`'s `fail` and `notify`, which this
doesn't change.

**Risks:** the shell carries the helper on every route (`Undo.tsx`, `MediaBar.tsx`); AC-4's measurement is the check. A
chunk that a Release has removed fails the same way and *Retry* can't help until a reload: the line still says it couldn't
load, where the whole page went before.

**Follow-ups planned:** the TASK-422 note. Nothing else.

## Review log

- Plan check (an agent that didn't write it): CHANGES, three must-fixes (the toast's *Retry* and its hold; a pass rule for
  AC-4; the ⋯ line's place), all taken into the plan, with five of its six optional points → checked.
- AC-4, measured on two production builds (w390-light; brotli of scripts and CSS together, twelve routes): ten routes are
  565 to 766 bytes smaller and none asks for one more file, but `/books` grows by 524 bytes and `/books/plan` by 501. Both
  still load `next/dynamic` for `PlanRail.tsx` and `PlanQuarterRows.tsx` (TASK-422's) beside the helper. Tried and put
  back: converting those two here makes both pages smaller than before (686 and 641 bytes) and leaves no route bigger,
  but `/settings` and `/inbox` ask for one more script each. The plan says stop and ask → asked the owner.
- The owner chose to convert those two here (issue #751). The plan is changed for it: steps 2, 4, 5 and 6, AC-4's pass rule.
- Plan check of that change (an agent that didn't write it): CHANGES, three must-fixes (when the rail's line goes; the
  quarter row wraps; AC-6 names the new places), all taken, with both optional points → checked.
- AC-4 measured again with the two converted: all twelve routes are smaller (581 to 1,077 bytes) and none asks for one
  more file, `/settings` and `/inbox` included.
- Spec R1 APPROVE. UI R1 CHANGES: after a result's *Year or quarter…* failed, the line was under the fold of Add books'
  sheet. The line now brings itself into view, and the browser spec checks it is in sight for every control. Without the
  fix that check fails for the result and for the dashboard's strip, where nobody had seen it. Run once at 1280 × 800 too:
  every control there passes (the bar's button is the phone's alone).
- CI R1, two failures, neither in what the app does. The shard plan had no time for the new spec: added. A watch-views
  test left the page before its save had answered: it now waits for the toast. The new spec also took 84 s, over the 60 s
  a PR may add: each place's look is now taken where its line is already drawn, 53 s here.
- Verify R3 PASS, the whole chain after those fixes. Audit R1 PASS. UI R2 APPROVE. AC-4's sizes weren't measured a third
  time: the fix is one line of script and one rule, against a margin of 581 bytes.
- CI R2, one failure, in a test this task didn't touch and that failed on `main` too (#752's run): `collection.spec.ts`
  pressed Ctrl+Z 19 ms after *Got it*, and that save took 99 ms, so there was nothing to undo yet. It now waits for the
  toast that offers it. The new spec took 52 s in CI.
- CI R3, one failure: `e2e-budget`, 66 s over the 60 a PR may add. 50 of them are this task's; 16 are tests that came to
  `main` with #752, whose own run there failed and so recorded no times to compare with. The spec now takes about 39 s
  here: a shorter wait for a quiet page, colours read at one width, one page load fewer in two places, and four
  controls that share their line with another open on the second press instead of failing twice. Passed three times over.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
