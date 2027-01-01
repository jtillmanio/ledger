---
id: TASK-422
title: 6.107 A sheet that can't load says so where you pressed (2 of 2) — Plan, a book, series, ranking and Watch
status: Done
depends_on: [TASK-421]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: df1e7d7d
---

# TASK-422 — 6.107 A sheet that can't load says so where you pressed (2 of 2) — Plan, a book, series, ranking and Watch

## Goal

Every sheet in the app survives a lost connection the same way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.107 (M21; screen audit, batch Y). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-96 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`. Watch's three weren't tried there, and are written the same way.
- **This task's files:** `PlanQuarterRows.tsx`, `PlanRail.tsx`, `PlanSheet.tsx` (Plan); `BookStatus.tsx` (*Add a past read*, and its hand-made version of the same thing); `FinishSeriesButton.tsx`, `FollowOffer.tsx`, `RankSorter.tsx`; `AddToFranchise.tsx`, `AddToTitleShelf.tsx`, `WatchViews.tsx`.
- **More than eight files, on purpose:** each swaps `lazy` or `dynamic` for TASK-421's helper, a line or two. Splitting would leave the test below with a list of exceptions.
- `PlanSheet.tsx` loads *Finish this series* inside an open sheet: the message goes in its place and the sheet stays open.
- *From PR #753:*
  - `PlanRail.tsx` and `PlanQuarterRows.tsx` are done there (the owner, issue #751), so eight files are left here; those two are proved in `test/e2e/sheet-load.spec.ts`, whose `CONTROLS` list takes each new control; `look` names the one of a place whose line is looked at for the UX floor. A failed press costs about 0.6 s (the bundler retries once) and a PR may add 60 s of browser time, so prefer one page load a control, and give `opensBy: "press"` to a control that shares its line with one that proves *Retry*.
  - The pattern is in `src/components/SheetCode.tsx`: `const X = sheetCode(() => import("…"))`, an `onFail` that closes what the press opened, and `<LoadFailed what to onRetry />` beside the control. A named export is `sheetCode(async () => ({ default: (await import("…")).Name }))`: a `.then()` doesn't type.
  - Traps: inside a `Sheet`, close through `useSheetClose()` and show the line only once the sheet is gone, or Back has a dead press; keep the line out of another live region and out of `.row-more` (absolute); let it go when its control is redrawn (`to.isConnected`, or the props it was pressed on, as the rail does); a flex row needs `flex-wrap`.
  - Empty `NOT_YET` in `test/lazy-imports.test.ts`. Measure the pages' scripts and CSS before and after on a production build (TASK-421's AC-4 row says how).
- TASK-311, TASK-313, TASK-321, TASK-371, TASK-372 and TASK-373 change some of these files.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves it for the sheets it names, and the test over the whole app):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), on a production build: with no connection, pressing each
control that opens a sheet for the first time leaves the page as it was, says
beside the control that it couldn't load, and offers *Retry*; back online,
pressing it again, or *Retry*, opens the sheet with no reload; a test fails when
a sheet's code is fetched any other way.
- [x] AC-2: With the chunk's request blocked, pressing each control named above leaves the page in place with a message and *Retry*; unblocked, it opens without a reload.
- [x] AC-3: `test/lazy-imports.test.ts` fails on any `lazy(` or `dynamic(` in `src/` outside the helper, and names the file.
- [x] AC-4: `BookStatus.tsx` has no way of its own left, and says what it said before.
- [x] AC-5: The messages meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Changing what any sheet does once open.

## Files likely touched

- The ten components in Context
- `test/lazy-imports.test.ts`

## Verification

- Automated: `test/lazy-imports.test.ts`; a browser test that blocks the chunk on Plan and on a film's sheet.
- Manual: open Plan, turn off the network, press *Move* → expected: Plan stays, with a line by the button.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- No test presses the paths that take an old line away again (Top books after an Undo, a saved view's rename after the view
  changes, a book's status after an edit). → not tracked: beyond the acceptance criteria; the test audit called them optional.

## Plan

**What is there already** (PR #753): `src/components/SheetCode.tsx` has `sheetCode(fetchCode, Loading?)`, whose component
takes the sheet's props plus a required `onFail`, and `LoadFailed({ what, to, onRetry })`, the neutral line (`.load-failed`,
`role="status"`, *× Couldn't load <what>.* and *Retry*, which focuses `to` and then calls `onRetry`). Read that file,
`BookRowMenu.tsx`, `ParkedRow.tsx` and the `Offer` component in `Undo.tsx` first: they are the pattern. No `Suspense` is left round
a converted sheet. Each `import()` stays on the line that holds `= sheetCode(`. In none of the eight has the press opened a
`Sheet` of its own before the code is here (the sheet is inside the fetched code), so `onFail` only clears state: no
`useSheetClose()` is needed, and focus is still on the control.

**Steps**

1. **Measure before changing anything.** Write a throwaway `test/e2e/zz-tmp-sizes.spec.ts` (`@area: shared`, tag
   `@at-w390-light`; never staged, deleted before the last commit). For each route it collects the responses for
   `/_next/static/**` `.js` and `.css` until `networkidle`, and writes the route's file count and the sum of
   `brotliCompressSync(body).length` (node:zlib) to a file in the OS temp folder (`os.tmpdir()`, outside the repo) whose name ends
   in the variable `SIZES` (`before`, then `after`): Playwright empties `test-results/` at each run. Routes: `/comics`, `/books`,
   `/books/list`, `/books/plan`, `/books/status`, `/books/top`, a series' page, a book's page, `/watch`, `/watch/list`, a film's
   page (`/watch/title/<id>`), a person's page (`/watch/person/<id>`), `/parked`, `/settings`, `/inbox`; it seeds the rows the
   four id routes need. Run `npm run test:e2e:build -- zz-tmp-sizes`. Step 9 runs it again.
   - *Passes when* no route asks for one more file and none grows by more than 1,000 bytes. If one does, look for the cause;
     if it can't be helped, commit and end with "question".
2. **`SheetCode.tsx`**: `LoadFailed`'s `to` also takes a ref (`HTMLElement | RefObject<HTMLElement | null>`), read only inside
   the click, since lint forbids reading a ref while rendering. Nothing else changes there.
3. **The four plain buttons.** Each keeps its `opener` state and adds `failed: HTMLElement | null`, set by `onFail` (which
   clears `opener`) and cleared by the next press:
   - `AddToFranchise.tsx`, *your franchises*; `AddToTitleShelf.tsx`, *your shelves*. The line is a sibling after the button, so on
     a film's sheet it is a child of the `.frow`, under the list's rows it follows the button, and on a person's page it is
     in `.person-shelf`.
   - `FinishSeriesButton.tsx`, *what's left of the series* (a named export: see Context).
   - `WatchViews.tsx`, two places. `NameSheet` (*Save view*, *New view*, *Rename…*), *the name field*: `failed` holds the
     `Sheet` object that was pressed, the line is the last child of `.view-chips`, and *Retry* sets that object again. It is
     drawn only while its control still offers the same thing: for a rename `current?.id === failed.view.id`, otherwise
     `failed.kind === (saving ? "save" : "new")`, and only while `failed.opener.isConnected`, since the row lives on when the
     view changes. `PickViewSheet` (*Add to
     view…*), *your views*: `TitleViewMenu` returns a fragment, the line a sibling **after** the `HandOn` span (`.row-more` is
     absolute), only while `others.length > 0`.
4. **`PlanSheet.tsx`, *Finish this series*.** `FinishSeries` through `sheetCode`, with the "Loading the series" block that is
   its `Suspense` fallback now as the second argument. The step stays open: its heading, *‹ Back to planning* and the sheet
   are untouched, and the line stands where the series would be. In `PlanBody`, `missed: { finish: Finishing; to: HTMLElement }
   | null`, set in `onFail` with `to = sheetHeading() ?? body.current!`. Where `finish` is set, draw `LoadFailed what="what's
   left of the series"` when `missed?.finish === finish`, else `FinishSeries`; *Retry* clears `missed`, which mounts
   `FinishSeries` and asks again. Each press makes a new `Finishing`, so an old failure never shows on a new press. Crossing
   1024px mounts `PlanBody` anew and so asks again by itself: that is fine.
5. **The two app-wide sheets, `RankSorter.tsx` and `FollowOffer.tsx`**, are drawn in the root layout, far from what was
   pressed, so the failure goes back to whoever asked:
   - `RankOpen` gets `onFail?: () => void`. `RankChip.open` becomes `(opener, onFail) => void` and `SheetChip.open`
     `(opener, offer, onFail) => void` (types in `Undo.tsx`); `useBookWrite.ts` passes the rank chip's `onFail` into `sorter.open`.
   - Each provider's `onFail`: let go of the toast's hold as `onClose` does (`current.current?.release?.()` in RankSorter,
     `letGo()` in FollowOffer, whose `Open` type gains the asker's `onFail`), read the asker's `onFail` from `current`, clear
     `current` and `open` (and RankSorter's `loaded`), then call it. It doesn't call `onClose`: FollowOffer's moves focus. Clearing `current` matters: while it is set, every later press is ignored.
   - `ToastOffer.tsx` keeps `failed: { row: "rank" | "follow"; to: HTMLElement } | null`, cleared by a press on either chip, and
     draws, right after that chip's row, the same line `Undo.tsx`'s `Offer` draws: `.toast-offer` holding `.toast-label`
     (*Couldn't load the ranking.* or *Couldn't load Follow.*) and a `.toast-chip` *Retry*. No `role`: the toast's region is
     the live one. *Retry* focuses the chip first, then opens: React fires no blur for a removed element, and the toast
     would stay held for good. The two chips' opening goes into one function each, which both the chip and *Retry* call.
     The toast's `Undo`, its 8 seconds and its other chips are untouched.
   - `TopBooks.tsx`: `Body` holds `failed: HTMLElement | null`; `rank` takes `(opener, onFail)`. The line, *the ranking*, is drawn in
     the row under the same condition as *Rank it* and only while `failed.isConnected`: the row lives on once the book is
     ranked, and an Undo would otherwise bring the old line back.
6. **`BookStatus.tsx` and `useReads.tsx`** (AC-4):
   - *Add a past read*: `AddPastRead` through `sheetCode`; `onFail` calls `closeEditor()` (focus back on the button) and sets
     `pastFailed`. Under the date line, `pastFailed && !editing && saved.status === "read"` draws `LoadFailed what="the past read form"
     to={pastButton}`. Cleared by pressing *Add a past read* (*Retry* runs that same function), in `edit()`, in `choose()`, and
     when the badge is pressed.
   - *All reads*: `ReadsFailed` goes from `useReads.tsx`, and one line replaces it for both failures, the book's reads and the
     list's code: `LoadFailed what="this book's reads"`, so the words are the ones it had. `AllReads` through `sheetCode`, its
     `onFail` sets `showReads` false and `listFailed` true. The line shows when `dated && (readsFailed || (listFailed &&
     !showReads))`; `to` is the *All reads* button when it is drawn (`listsReads`; `AllReadsToggle` takes a `ref`), else the badge
     (`toggle`). `listFailed` is also cleared in `AddPastRead`'s `onLogged`, which opens the list itself, and when the badge is pressed.
   - Asking again, from the button or *Retry*, is one function: clear `listFailed`; `setShowReads(true)` if `listsReads`; and if
     `readsFailed`, `reload()`. `reload` in `useReads` sets `failed` false before it fetches, so the line goes and a second
     failure is announced again. With no failed load there is nothing to `reload()`: the effect fetches by itself. (On a book's
     sheet both may ask once each after a failed load; that does no harm.) The button closes the list only when the list can show, and `aria-expanded` is false while there is nothing to show:
     `showReads && !(readsFailed && !reads)`.
7. **CSS**, `globals.css`, tokens only, next to `.load-failed` at about line 2002. Check each at 360px:
   - `.detail .frow:has(> .load-failed){flex-wrap:wrap}`, with that row's `.v{flex:1 1 0;min-width:0}` so a long franchise list
     doesn't push the button to a second line when the line appears.
   - `.sp-side > .load-failed{flex:none;align-self:stretch}`: a column, where `flex:1 0 100%` is a height.
   - `.qrow:has(> .load-failed){flex-wrap:wrap}` and `.qrow > .load-failed{order:1}`: the row's ⋯ comes after `Body`.
     And `@media (max-width:767px){ .qrow .load-failed .btn.sm{min-height:44px} }` after `.qrow .btn.sm` (about line 2836),
     which would otherwise hold *Retry* at 32px on a phone.
   - `.rows .row.title-row:has(> .load-failed){flex-wrap:wrap}` with its `.rb{flex:1 1 0;min-width:0}`.
   - In the toast, a line after a chip row spaces as `.toast-rank + .toast-offer` does; add a rule only if it doesn't.
8. **Tests and docs**: the Test strategy below; `docs/04-design.md` § 10, the 6.107 paragraph, two sentences: a step inside a
   sheet keeps its heading and way back, with the line in its body; a toast's chip that can't open its sheet says so in the
   toast, under that chip, and the toast keeps its *Undo*.
9. **Measure again** on the finished code (step 1's pass rule), write both results in the Review log, delete the throwaway spec.

**Files** (+ marks one not in *Files likely touched*)

- The eight components: `PlanSheet.tsx`, `BookStatus.tsx`, `FinishSeriesButton.tsx`, `FollowOffer.tsx`, `RankSorter.tsx`,
  `AddToFranchise.tsx`, `AddToTitleShelf.tsx`, `WatchViews.tsx`. (`PlanRail.tsx` and `PlanQuarterRows.tsx` were done in #753.)
- +`src/components/SheetCode.tsx`: `to` takes a ref.
- +`src/components/useReads.tsx`: the hand-made line goes; the toggle's `ref`; `reload` clears `failed`.
- +`src/components/ToastOffer.tsx`, +`Undo.tsx` (two types), +`useBookWrite.ts`, +`TopBooks.tsx`: where the ranking and *Follow…* are pressed.
- +`src/app/globals.css`: the rows the line is in must wrap.
- `test/lazy-imports.test.ts`; +`test/sheet-code.test.tsx`, +`test/undo.test.tsx`, +`test/reading-log.test.tsx`.
- +`test/e2e/sheet-load.spec.ts` and +`test/e2e/shard-times.json` (its new time).
- +`docs/04-design.md` § 10; this file.

No schema, route, dependency or decision. Level 3, for `src/components/**` and `src/app/**`.

**Size check:** more than eight files, on purpose, as Context says: a split would leave the test with a list of exceptions. The
five components beyond the eight are where two app-wide sheets are pressed, and where `BookStatus`'s own way lives.

**Test strategy**

| AC | Proof |
|---|---|
| AC-1, AC-2 | `test/e2e/sheet-load.spec.ts`, on a production build (`npm run test:e2e:build -- sheet-load`, as CI's shards run it). New entries go at the **end** of `CONTROLS`: later tests index `[4]`, `[9]` and `[11]`. Each is pressed first with no connection (`setOffline`), then opened with no reload; those without `opensBy: "press"` are pressed again with the chunks blocked and opened by *Retry*. See the list under this table. A toast test, after the pattern of *a finish's toast whose chips can't load*: a finish whose toast has both chips, its chips' code already here; chunks blocked, *Rank it in <year>* then *+N · Follow…* each say so under their row, one line at a time; *Undo* is still there; unblocked, *Retry* opens the Follow sheet, and after closing it *Rank it* opens the ranking. Match *+N · Follow…* by pattern, never a fixed N: with a next book in the series the finish may put it On deck. End as the existing toast test does, with *Undo* and a poll until the status is `to_read` again: other tests share `LISTED`. The roadmap's last clause is AC-3's test |
| AC-3 | `test/lazy-imports.test.ts`: `NOT_YET` goes and the expected list is `[]`; the scan covers all of `src/`; the message names the files, as `toEqual([])` prints them. `remembers` also sees `lazy<Props>(` and `dynamic<Props>(`, and lets a type through (`import("./calibre-sync").SyncReport` in `src/db/shared-queries.ts`: an `import("…")` followed by `.` and a capital letter). The self-check test gets a case for each: `lazy<P>(` seen, the type let through, `import("./x").then(` seen |
| AC-4 | `test/reading-log.test.tsx`, *a load that fails says so in grey, never --danger*: the line is `.load-failed`, same words, role `status`; then the fetch answers, *Retry* asks again and the line goes. New in `test/sheet-code.test.tsx`: with the `AllReads` module failing to load (a hoisted `vi.mock` switch like `chips.down`, and `fetch` stubbed to answer two reads), *All reads* says the same words, isn't expanded, and pressing it again opens the list with no line. Not in `reading-log.test.tsx`: `sheetCode` keeps code that has loaded for the whole file, and earlier tests there load it. `test/lazy-imports.test.ts` also asserts that neither `BookStatus.tsx` nor `useReads.tsx` holds its own *Couldn't load* line (`BookStatus.tsx` has none outside `LoadFailed`; `ReadsFailed` is gone) |
| AC-5 | `meetsFloor` in the browser spec, for each entry with `look`: axe, contrast in both themes, *Retry* 44px under 768px and 32px from there, nothing in `--danger`, no sideways scroll, one live region, screenshots at the six `ui.viewports` widths. The toast test does the same for its line, as the existing toast test does. Then the ui-verifier walks the Manual step |
| Providers | `test/undo.test.tsx`: the two assertions on a chip's `open` (about lines 525 and 835) take the new `onFail` argument (`expect.any(Function)`). `test/sheet-code.test.tsx`, beside *a finish's toast whose chips can't load*: a chip whose `open` calls its `onFail` draws the line under its row with one `role="status"` in the toast; the other chip's press replaces it; *Retry* calls `open` again with focus on the chip. And one test for each **real** provider, its sheet's module (`FollowSheet`, `ThisOrThat`) mocked to fail while a switch is on (`undo.test.tsx` about line 699 renders `UndoProvider > FollowOfferProvider`), since a stub never takes the hold: after the failure the line shows; a second press asks for the code again (`current` was cleared); and once the chip is blurred the toast goes after the time it had left (the hold was let go). Blur first: focus in the toast holds it too. Fail before load in each file, as `sheetCode` keeps what has loaded |

The browser spec's new controls. `dialogs` is a new optional field, the number of sheets open behind the line: `saysSo` reads
`c.dialogs ?? (c.first ? 1 : 0)`, because opening a Library row is a `first` with no sheet.

| Control | Where | Says | Notes |
|---|---|---|---|
| *Finish this series* in planning | `/books/plan?year=${YEAR - 1}`, `first`: open `THIS_QUARTER`'s sheet (`[data-plan-target="…"]`), as `series.spec.ts` 917–930 does. Not `PLAN`: next year's quarters are closed most of the year, and a closed one offers no *Finish this series* | *what's left of the series* | `look: "finish-step"`. `control` is the sheet's `[data-sheet-heading]`. `press` does the whole way each time: *‹ Back to planning* if it is there, the sheet's search if the row is gone, the row's ⋯, its item. See below |
| *Finish this series* | the series' page | *what's left of the series* | `look: "series"` |
| *Add a past read* | the Library, `first`: open the Read book's row; `dialogs: 0` | *the past read form* | `look: "reads"` |
| *All reads (2)* | the same row | *this book's reads* | `opensBy: "press"` |
| *Rank it* | `/books/top?year=<seeded year>` | *the ranking* | `look: "top"` |
| *Add to shelf…* | the watch list, `first`: open the film's sheet | *your shelves* | `look: "film"` |
| *Add to franchise…* | the same sheet | *your franchises* | |
| *Add these 2 to a shelf…* | the watch list filtered by the seeded studio | *your shelves* | `look: "watch-list"`, `opensBy: "press"` |
| *Save view* | the same | *the name field* | `look: "views"` |
| *Rename…* | the seeded view, its ⋯ | *the name field* | `opensBy: "press"` |
| *Add to view…* | the watch list filtered, a film's ⋯ | *your views* | `look: "film-row"` |

`meetsFloor` crosses 1024px and back, and each crossing draws the planning step anew: its search is lost (so `press` fills it
again) and it asks for the code once more. So for that entry, after `meetsFloor` and still offline, wait for
`.sheet .load-failed` and run `saysSo()` again before the connection comes back, or the code may arrive by itself and the second
press asks for nothing. Searching the planning sheet needs the connection: where `press` runs offline, fill the search in
`first` and leave it alone while the row is still drawn, filling it only when the row is gone; after `meetsFloor` the next
press is online with only the chunks blocked. *Add a past read*'s `first` calls `hydrated()` on the row's `.status-toggle`
before it presses it.

Seeds keep the spec's `e2e-sl-` prefix where the id is free, and `clean()` takes each away again: a book Read with two dated reads
in a year no other spec uses, unranked; one more unread book in `Sl Cycle`, so the series page offers *Finish this series* (its title must not hold *E2E Sl Listed*, which
`LIBRARY` searches for); two films
of one invented studio, a title shelf, a franchise and two saved views. `film()` in `test/watch-fixtures.ts`, `top-books.spec.ts`
61–111, `watch-views.spec.ts` and `title-shelves.spec.ts` 57–75 show the shapes. `clean()` deletes only its own rows.

**Browser time.** A PR may add 60 s (`e2e-budget`). The spec takes about 39 s now; 11 controls and a toast test should add
30 to 40 s. If it comes near 55 s more, drop `look` from *Add to view…* and give `opensBy: "press"` to *Add to franchise…*. Put the
spec's new time in `shard-times.json`. Run only this spec here; CI runs the rest.

**Component tests that may need a wait** for the code (they drew it through `lazy`): `watch-taps`, `failure-lines`,
`add-to-title-shelf`, `finish-series-screen`, `book-status-dates`, `undo`. Change a wait only, never what is asserted.

**Test-audit findings:** none to close. `E3-franchise-verbs` (`AddToFranchise.tsx`) has its `Fixed:` line; `U4-onend-fail` and
`U4-onend-notify` are in `Undo.tsx`'s `fail` and `notify`, and this changes only two types in that file.

**Risks / judgment calls** (the PR lists the calls)

- *Finish this series* in planning keeps its step open with the line in its body, as Context says, rather than going back to
  planning with the line by the row, as *Add books* does.
- The two app-wide sheets tell whoever asked, which takes five files outside the list. The other way, a line in the layout, would be
  nowhere near the press.
- Pages may grow by up to 1,000 bytes: TASK-421 allowed none, but it dropped `next/dynamic` from the pages, and here `lazy` is in
  React either way.
- The toast is the riskiest part: a hold that isn't let go keeps it up for good. The two tests with the real providers are the check.
- A merge of `main` may bring a new `lazy(`: the widened test names it, and it is converted or asked about.

**Follow-ups planned:** none.

## Review log

- Plan check (an agent that didn't write it): CHANGES, seven must-fixes (the planning step's quarter and its search; the same
  entry after the floor check; tests with the real providers for the toast's hold; *Retry*'s height on Top books; when the *All
  reads* line goes; where the `AllReads` failure test can live; where the sizes are written), all taken into the plan, with its
  three small points and its three optional ones → checked.
- Sizes (production build, `df1e7d7d` against the finished code, brotli): all 15 routes ask for the same number of files
  and grow by 71 to 236 bytes (`/watch/person` the most), within the plan's 1,000. A route's file count can differ by one or
  two between runs of the same code (`/watch` 12 or 14, `/settings` 10 or 11): small error-screen files, prefetched or not.
- Verify R1 FAIL(1: a throwaway spec of this session's, then deleted) → R2 PASS | Spec R1 APPROVE (one lost space, put
  back) | Audit R1 PASS | UI R1 PASS at 390 and 1280 on the development data. It holds no film and no saved view, and a
  finish's toast needs a write, so a series' sheet stood in for a film's; the browser spec presses the rest.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
