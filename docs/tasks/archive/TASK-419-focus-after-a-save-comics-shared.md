---
id: TASK-419
title: 6.106 A button that goes away hands the keyboard's place on (2 of 3) — comics, the Inbox and Parked
status: Done
depends_on: [TASK-418, TASK-371]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: a3601ddf
---

# TASK-419 — 6.106 A button that goes away hands the keyboard's place on (2 of 3) — comics, the Inbox and Parked

## Goal

Deciding the last thing in a list leaves you at that list, not at the top of the page.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.106 (M21; screen audit, batch X). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Every watch screen* (SA-84) and *Every screen* (SA-93), checked on `main` at `ef0dad9f`:
  - SA-84, comics' part: *+ Up next* and *Read next* (`QueueButton.tsx`), and *Try again* on an issue search that failed (`IssueSearch.tsx`).
  - SA-93: Inbox, Parked and comics' Status mean to move focus to the page's heading, but their `h1`s have no `tabIndex={-1}`. The dashboards' and Plan's do.
- Use TASK-418's helper. Several lists already look for the heading, so for SA-93 the heading may be the whole fix: check each by pressing.
- **A test holds it:** every page whose code sends focus to its heading has a heading that can take it.
- TASK-231 and TASK-263 change `inbox/page.tsx`, TASK-234 `parked/page.tsx`.
- *From TASK-418 (6.106, PR #748):* the helper is `src/components/HandOn.tsx`. Draw a row's button as `HandOnButton`, or wrap a control that keeps its own ref in `HandOn`, with a `focusId` unique to the row and a `to` that is a module constant (`HandOnTo`: the `kind` the rows share, and `rest`, selectors inside `main` for when no row is left). Call `comesBack(focusId)` in the write's Undo once it is answered; a control that isn't a row takes it with `useArrival`. A heading named in `rest` needs `tabIndex={-1}`. A mouse or finger press moves nothing. In browser tests press with `focus()` and `keyboard.press` (`click()` is a mouse press); for a mouse test assert `document.activeElement` is the body, and set `overflow-anchor: none` where a row coming back above would move the page.
- *From TASK-418 (6.106, PR #748):* on a phone the button focus is handed to can sit mostly under the Undo toast until it goes (`/watch/status` at 390px: 11 of 44px showing, and the page doesn't scroll). Look at it on the lists this task changes.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on comics, the Inbox and Parked, TASK-418 and TASK-420 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [x] AC-2: Closing the last book of a quarter from the Inbox and shutting the sheet leaves focus on *Capture*, the page's heading, or on the next row.
- [x] AC-3: Parking's *Undo* on an empty Parked page returns focus to the row that came back.
- [x] AC-4: After *Try again* on a failed issue search, focus is on the first result, or on the search box when it fails again.
- [x] AC-5: The headings show no focus ring for a mouse press, and the changed screens meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- *Coming out*'s and *Collection*'s headings (TASK-420).
- What a sheet does with focus while open.

## Files likely touched

- `src/components/QueueButton.tsx`, `src/components/IssueSearch.tsx`
- `src/app/inbox/page.tsx`, `src/app/parked/page.tsx`, `src/app/comics/status/page.tsx`

## Verification

- Automated: the heading test, in `test/leaving-and-coming-back.test.tsx` or beside it; `test/e2e/parked.spec.ts`, `test/e2e/queue.spec.ts`, `test/e2e/issue-search.spec.ts`.
- Manual: with one thing in Parked, take it back with the keyboard → expected: the next Tab goes to the first control after the heading.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `test/headings-take-focus.test.ts` lists *Coming out* and *Collection* as waiting: take each out when its heading gets `tabIndex={-1}` → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- The last book off *Listen next* (`ListenNext.tsx`) leaves focus on nothing: pass `ReorderList`'s new `rest`, as `QueueList` does → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- *Retry* after a failed *Done reviewing* (`ParkedDone.tsx`) goes when pressed and takes the keyboard's place with it → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- Flat buttons show no focus ring: `.rel-got .btn`, `.qrow .btn.sm`, `.slot-head .btn` and `.shelf .start` set `box-shadow:none`, which is the ring `.btn:focus-visible` draws → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- A page read again after a write can draw something above a list and push the handed-on button off a phone's screen → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- A full-page screenshot at 1024px and up can redraw the Plan rail as the sheet and back, losing its filters (CI R2; other specs shoot the rail the same way) → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context
- On a phone, *+ Up next* is 34px tall, where TASK-401's AC-3 takes it to be 44px already (seen in the UI walk) → `docs/tasks/TASK-401-titles-get-the-width.md` § Context
- On a phone, a queue row's ⋯ is 32×32 and the search *Add* 34px tall (seen in the UI walk) → `docs/tasks/TASK-412-shared-small-faults.md` § Context

## Plan

_Planned by the `send` lane on 2026-12-31 against `main` at `a3601ddf`. Checked by an agent that didn't write it: it holds, with corrections that are in the text below. The agent applied steps 2 to 7 to a scratch copy: typecheck and lint on the changed folders were clean, 116 test files that need no database passed, and the real components were pressed by keyboard and mouse in Chromium with a stubbed router and network. Neither the app, a browser spec nor a database test was run._

**What was measured**, on a static page in Chromium at 360 × 780, with `globals.css`'s scroll padding, a toast and a bar: a button focused by script can land wholly under the toast (0 of 44px showing); with the rule in step 7 every button tried showed all 44px. A heading with `tabindex="-1"` takes focus from a mouse press and from a script after a mouse press, and shows no ring either time; after a key it shows one. The app itself was only read, not run.

### What is decided

1. **Everything goes through `src/components/HandOn.tsx`** (TASK-418), which doesn't change. Read its comments first. Focus moves when the control leaves the page, only after a key press, to the next peer of the same `kind`, else the one before, else the first match in `rest`. `comesBack(id)` in an Undo sends focus to the control with that `focusId` when it is drawn again.
2. ***+ Up next* and *Read next*:** the next row's same button, skipping rows already queued; else the one before; else the selected tab (Status) or the page's `h1`. A run's own page has no other row, so focus goes to its `h1`.
3. **The last run off *Your queue*:** the selected tab, *Up next*. It is still there after the page is read again; the list isn't.
4. ***Try again*:** focus goes to the search box while the search is out, then to the first result's *Add*. When it fails again, is told to wait, or finds nothing to add, it stays on the box.
5. **Parked uses the helper in place of its own `handOffFocus`.** `tabIndex` on the heading isn't the whole fix there: when the last row leaves, focus goes to *Done reviewing*, which the refresh then takes away too. Three things change with it: focus goes to the next row's *same* button, not its first; the bottom row hands to the row above, not to *Done reviewing*; and a mouse press moves no focus. All three are § 10's rule. *Keep parked* on the last open row still goes to *Done reviewing*, which stays.
6. **The Inbox needs only `tabIndex={-1}` on its `h1`:** `CloseOpener` in `QuarterCloseSheet.tsx` already looks for `main h1`. Every other row there is a link or a picker that leaves the page.
7. **Every page whose code can send focus to its `h1` gets `tabIndex={-1}` there**, and a test reads the source to hold it. *Coming out* and *Collection* wait for TASK-420.
8. **A handed-on control is scrolled clear of the Undo toast** (TASK-418's note), with one CSS rule.

### Steps

1. **Tests first** (*Test strategy*): write them, run them, and see each fail for the reason given.

2. **`src/components/QueueButton.tsx`.** Two module constants and `HandOnButton`s:

   ```tsx
   /** Where focus goes when no row is left with the button (6.106): Status' tab, else the page's heading. */
   const REST = ['[role="tab"][aria-selected="true"]', "h1"];
   const ADD: HandOnTo = { kind: "queue-add", rest: REST };
   const TOP: HandOnTo = { kind: "queue-top", rest: REST };
   ```

   - Both buttons become `<HandOnButton focusId={`${ADD.kind}:${runId}`} to={ADD} className="btn sec sm" …>` (`TOP` for *Read next*). Classes, names, `aria-disabled` and `onClick` stay.
   - In `add`'s undo, between the `DELETE` and `setAt(null)`: ``comesBack(`${(where === "top" ? TOP : ADD).kind}:${runId}`)``. After a refused Undo it isn't reached.
   - The doc comment gains a sentence on focus.

3. **`src/components/ReorderList.tsx` and `QueueList.tsx`.**
   - A new optional prop on `ReorderList`, `rest?: string[]`: *selectors inside `main` for focus when a removal took the last row and there is no `empty`, in order*. Its default is a module constant (`const NO_REST: string[] = []`), so the effect below isn't rerun by a new array.
   - The effect *After a removal or its Undo*, for `EMPTY`: `let to: HTMLElement | null = emptyEl.current; for (const s of rest) to ??= document.querySelector<HTMLElement>(`main ${s}`); to?.focus();`, with `rest` in its deps.
   - `remove`'s undo calls ``comesBack(`reorder:${helpId}:${id}`)`` right after `await inverse()`. The lines after it stay: they serve a list that is still drawn.
   - The `<li>` becomes a small module-level component with its own ref, so a list drawn afresh by the Undo's refresh gives focus to the row that came back. (An effect in `ReorderList` can't tell a first visit from a return, and a child's effect runs before the `<ol>`'s ref is set.)

     ```tsx
     /** A row. When an Undo draws the whole list again (it had emptied), the row's ⋯ takes focus (6.106). */
     function Row({ arrival, ...props }: { arrival: string } & ComponentPropsWithoutRef<"li">) {
       const ref = useRef<HTMLLIElement>(null);
       useArrival(arrival, ref, ".rowmenu-btn");
       return <li {...props} ref={ref} />;
     }
     ```

     Used as ``<Row key={r.id} arrival={`reorder:${helpId}:${r.id}`} className="qrow" data-lifted={…} data-marked={…}>``. Nothing else about the row changes. (`Row` is no other name in this file; the type is `ReorderRow`.)
   - `QueueList` passes `rest={REST}`, its own module constant `['[role="tab"][aria-selected="true"]']`.
   - The doc comment: after *else `empty`* say *else `rest`*, and that a list the page draws again takes focus the same way.
   - No other caller changes. `focusNext` still moves focus after a mouse press too, as today; so removing the last run with the mouse now focuses the tab, with no ring, where nothing had focus before.

4. **`src/components/IssueSearch.tsx`.**

   ```tsx
   /** *Try again* goes once it is pressed: the keyboard waits in the box, then goes to the first result (6.106). */
   const RETRY: HandOnTo = { kind: "search-retry", rest: ["#issue-q"] };
   …
   // Try again was pressed with the keyboard, and its answer isn't in yet.
   const again = useRef(false);
   useLayoutEffect(() => {
     if (state.phase === "loading" || !again.current) return;
     again.current = false;
     if (state.phase !== "answered" || state.answer.status !== "ok" || document.activeElement !== input.current) return;
     document.querySelector<HTMLElement>(".res-add")?.focus();
   }, [state]);
   ```

   - The button: `<HandOnButton focusId={RETRY.kind} to={RETRY} className="btn sec sm" onClick={(e) => { again.current = e.detail === 0; search.run(…as today…); }}>`. `detail` is 0 for a key press. Without it, a mouse user who clicks into the box while the search is out would lose the box.
   - The box's `onChange` sets `again.current = false` before `search.change(…)`: you are typing another search.
   - Don't use `comesBack` here: it lapses after 5 seconds, and Metron can take longer.
   - The doc comment gains a sentence.

5. **Parked: `src/components/useParkedRow.tsx`, `ParkedRow.tsx`, `ParkedTitleRow.tsx`.**
   - `useParkedRow.tsx` exports three constants, and loses `VERBS`, `handOffFocus`, the `row` ref and its place in the answer:

     ```tsx
     export const KEEP: HandOnTo = { kind: "parked-keep", rest: [".parked-done button", "h1"] };
     export const BACK: HandOnTo = { kind: "parked-back", rest: ["h1"] };
     export const OFF: HandOnTo = { kind: "parked-off", rest: ["h1"] };
     ```

     `BACK` and `OFF` leave *Done reviewing* out on purpose: with the last row gone it goes too.
   - `reopen(focusId: string)` calls `comesBack(focusId)`, then `setState("open")`. `keep(focusId: string)` sets `"kept"` and pushes its toast, whose undo calls `reopen(focusId)`. `leave()` is `setState("gone")`. The signature `useParkedRow(name)`, and `state`, `busy`, `problem` and `save`, stay: `test/parked-row.test.tsx` uses them.
   - Each row makes its ids once: `` const ids = { keep: `${KEEP.kind}:${book.id}`, back: …, off: … } `` (`title.id` in the other). The `<article>` loses its `ref`.
   - `ParkedRow`: *Keep parked* → `KEEP`; *Pick it back up* and *Plan…* → `BACK`; *Unlisted* → `OFF`. `status(to)` passes `onUndone: () => reopen(to === "reading" ? ids.back : ids.off)`; `PlanBody` gets `onUndone={() => reopen(ids.back)}`. `onClick={keep}` becomes `() => keep(ids.keep)`. *Plan…* keeps `aria-haspopup` and `setSheet(e.currentTarget)`.
   - `ParkedRow`'s `closed()` changes. It runs after an `await`, so today's `requestAnimationFrame(leave)` can fire before the sheet is off the page; both then go in one commit and focus is lost (6 of 48 runs in the plan check, 0 of 160 with this). Take the sheet off first:

     ```tsx
     // import { flushSync } from "react-dom";
     function closed() {
       if (!planned.current) { setSheet(null); return; }
       planned.current = false;
       // The sheet goes now and gives focus back to Plan…, so the row's leaving can hand it on (6.106).
       flushSync(() => setSheet(null));
       leave();
     }
     ```
   - `ParkedTitleRow`: *Keep parked* → `KEEP`; *To watch* / *Pick it back up* → `BACK`; *Off the watchlist* → `OFF`. `decide` takes one more argument, the id its Undo reopens with.
   - Both row files must keep the text `useParkedRow(` and hold no `querySelectorAll`, `"Kept parked"` or `setBusy` (`test/rebalance-closed.test.tsx`).
   - `ParkedDone.tsx` doesn't change.
   - Rewrite the comments that say the hook hands focus on itself.

6. **`tabIndex={-1}` on the `h1`**, one attribute a page and nothing else:
   - `src/app/inbox/page.tsx`, `src/app/parked/page.tsx`, `src/app/comics/status/page.tsx`
   - `src/app/comics/(dash)/page.tsx`, `src/app/comics/runs/page.tsx`, `src/app/comics/[runId]/page.tsx` (decision 2)
   - `src/app/books/status/page.tsx`, `src/app/watch/status/page.tsx`, `src/app/watch/list/page.tsx`, and the first `h1` in `src/app/watch/page.tsx` (the empty state's). Their code can reach a heading, so the test in step 1 names them. It costs less than a list of exceptions.

7. **`src/app/globals.css`**, after the root's `scroll-padding` rules (about line 650):

   ```css
   /* A control the keyboard's place is handed to (6.106) scrolls clear of the Undo toast too, not only of the bar
      (--toast-clear is set by Undo.tsx only while a toast shows). */
   [data-hand-on]{scroll-margin-bottom:max(0px,calc(var(--toast-clear,0px) - var(--actionbar-h)))}
   ```

   It reaches the Watch lists' buttons as well, on purpose. Nothing scrolls after a mouse press, since nothing takes focus.

8. **`docs/04-design.md` § 10**, the sentence that ends "a mouse or finger press moves no focus (`src/components/HandOn.tsx`)": put "; a row's button it goes to is scrolled clear of the toast" before the full stop, after the bracket.

9. `/verify` with the four changed specs, then the **Check:**'s Comics and Shared clauses as written, and the task's *Manual* line.

No copy, layout or state is redrawn, so `design/mockups.html` doesn't change.

### Files

| File | Why |
|---|---|
| `src/components/QueueButton.tsx`, `IssueSearch.tsx` | Steps 2, 4 |
| `src/components/ReorderList.tsx`, `QueueList.tsx` | Step 3. **Not in *Files likely touched*:** AC-1's *the last run off Your queue* is theirs |
| `src/components/useParkedRow.tsx`, `ParkedRow.tsx`, `ParkedTitleRow.tsx` | Step 5. **Not listed:** AC-3 can't be met from the page alone |
| `src/app/inbox/page.tsx`, `parked/page.tsx`, `comics/status/page.tsx` | One attribute each |
| `src/app/comics/(dash)/page.tsx`, `comics/runs/page.tsx`, `comics/[runId]/page.tsx` | One attribute each. **Not listed:** they draw *+ Up next* |
| `src/app/books/status/page.tsx`, `watch/status/page.tsx`, `watch/list/page.tsx`, `watch/page.tsx` | One attribute each. **Not listed:** the heading test covers every page |
| `src/app/globals.css` | Step 7, one rule. **Not listed** |
| `docs/04-design.md` | Half a sentence |
| `test/headings-take-focus.test.ts` | New |
| `test/issue-search.test.tsx`, `test/e2e/queue.spec.ts`, `parked-review.spec.ts`, `quarter-close.spec.ts`, `issue-search.spec.ts` | *Verification* names `parked.spec.ts`, which is the Library's *Park*; `/parked` is in `parked-review.spec.ts`, and the Inbox's close row in `quarter-close.spec.ts` |
| `docs/tasks/TASK-420-*.md` | Follow-up notes, at close-out |

**Level 3**: `src/components/**`, `src/app/**`, `test/**`, `docs/**`. No route, schema, migration, dependency, config or workflow, and no stored date or read changes meaning. If the work turns out to need one, stop: it is the owner's.

**Size.** Seven components and a CSS rule, plus one attribute in ten pages: more than the eight files that ask for a split. It stays whole. This is already part 2 of 3; the ten pages are one mechanical edit held by one test, and a further split would leave that test failing or with exceptions between the parts.

**Test-audit findings:** none open. `E3-queue-add-undo` (`QueueButton.tsx`) has its `Fixed:` line.

### Test strategy

The browser tests go at the end of each spec under a `6.106 (TASK-419)` comment, tagged `ONCE` where the spec has that constant (else `{ tag: "@at-w390-light" }`). Copy `press` from `test/e2e/watch-status.spec.ts` (`hydrated`, `focus()`, `keyboard.press("Enter")`): `locator.click()` is a mouse press. Undo by `Control+z`, and by F6 then Enter where the table says so. Wait for the row to go or come back before you check focus. Each fails before, unless the table says otherwise.

| AC | Test |
|---|---|
| AC-1 *+ Up next* | `queue.spec.ts`, Status with an empty queue. Read the `aria-label`s of `#ready .queue-verbs button`. Press the first: its row goes and the second has focus; `Control+z`: the first has it. The same once with F6 and Enter. Press the last one drawn: focus is on the one before it. |
| | `queue.spec.ts`, no row left: put every run with `NOT placeholder` but `ids[0]` in the queue by SQL (`afterEach` empties it), press `ids[0]`'s: the *Up next* tab has focus; Undo: its button. |
| | `queue.spec.ts`, `/comics/runs` and the dashboard's `.dash-side`, where the row stays: read the labels in page order, press one, and the next label's button has focus; Undo returns. Read the labels again before each press: the dashboard's ties have no fixed order. |
| AC-1 *Read next* | `queue.spec.ts`, `/comics/<ids[0]>`: pressing *+ Up next*, and in a second round *Read next*, ends on the `h1`; Undo returns to the button that was pressed, not to the other. |
| AC-1 last run off | `queue.spec.ts`, `queue([ids[0]])`: open its ⋯ with Enter, and choose *Remove from Up next* with Enter (the only item with one run). `#queue-head + .empty` shows and the tab has focus. `Control+z`: the row is back and its ⋯ has focus. Again with F6 and Enter. |
| AC-1 refused | `queue.spec.ts`: abort `/api/queue` with `page.route`; press *+ Up next*, and remove the only run: the toast offers *Retry*, and focus is on the button, and on the ⋯. **Passes before**: it guards the new code. |
| AC-1 Parked | `parked-review.spec.ts`, three rows. *Unlisted* on OLD goes to MID's *Unlisted* (before: MID's first button). *Keep parked* on NEW goes to MID's *Keep parked* (before: *Done reviewing*). *Plan…* on NEW, all by keyboard through the sheet to *On deck*, goes to MID's *Pick it back up*; run that once more with the POST to `/api/books/bulk` held back about 400 ms (`page.route`), since the race step 5 closes shows only sometimes. Undo of each returns to the button pressed. A held Enter on OLD's *Unlisted* (as in `watch-status.spec.ts`) sends one write, MID isn't folded, and MID's *Unlisted* has focus (the last two fail before). |
| AC-3, AC-1 last row of Parked | `parked-review.spec.ts`, NEW alone parked (the others `to_read` by SQL; assert `parkedEverywhere()` is 1). *Unlisted*: *Nothing parked.* shows, the `h1` has focus, and one Tab reaches *Open the Library* (the *Manual* line). `Control+z`: the row is back and *Unlisted* has focus; again with F6 and Enter. The same with *Plan…*. *Keep parked* ends on *Done reviewing*, and its Undo on *Keep parked*. With `W_FILM` alone parked (`seedTitles`, `parkTitle`, `cleanTitles` in a `finally`): *To watch*, then *Off the watchlist*, each to the `h1`, and Undo back. |
| AC-1 refused, Parked | Abort `/api/progress/book` and press *Unlisted*: the line says it wasn't saved, and focus is on the button. **Passes before.** |
| AC-2 | `quarter-close.spec.ts`, `seed(true)`, `/inbox`, by keyboard: open *Review*, decide E and F as the dashboard's test does, press *Done*. The row is gone and *Capture* (level 1) has focus; `Control+z` brings the row back and leaves focus there. |
| AC-4 | `issue-search.spec.ts`: answer `/api/metron/search` with a 500 once by `page.route`, then let it through. Search `thor 337-340`, press *Try again*: *Add Thor (1966) #337* has focus. With two 500s: the box has focus and *Try again* is there again; press it once more and focus is on the first *Add*. |
| | `test/issue-search.test.tsx`, *the API states*: the box has focus while the retry is out (hold the answer back); it goes to the first `.res-add` when the answer comes; it stays on the box when text is typed meanwhile, and when the answer is rate-limited. Call `focus()` on *Try again* before `click()`; happy-dom's `click()` has `detail` 0, as a key's has. |
| AC-5 no ring | The mouse test of `watch-status.spec.ts`, for Status' *+ Up next* (Status is long enough with the padding), for *Unlisted* on the only parked row and for *Try again*: after `click()`, `document.activeElement` is the body and nothing matches `:focus-visible`; on Status `scrollY` is unchanged too (add `*{overflow-anchor:none}` to that test's style tag: *Your queue* grows above the row). **Passes before** for all three; prove them by dropping the `last === "pointer"` and `:focus-visible` checks in `HandOn.tsx` for one run. In `quarter-close.spec.ts`, the whole of AC-2 with `click()`: *Capture* has focus and `:focus-visible` matches nothing. On `/parked`, `click()` on the `h1`: it has focus (fails before), with no ring. |
| AC-5 clear of the toast | `parked-review.spec.ts` at 360 × 780: add `main{padding-top:600px;padding-bottom:1200px}`, scroll so that MID's *Keep parked* has its bottom edge 10px above the viewport's, focus **NEW's** with `focus({ preventScroll: true })` (it is below MID, so nothing above MID changes height), press Enter. MID's has focus and its box ends above the toast's top (`boundingBox` of `.toast`, polled, since it rises 12px). Fails without step 7. |
| AC-5 floor | The floor tests in `queue.spec.ts`, `parked-review.spec.ts` and `issue-search.spec.ts` already run axe, contrast, target size and sideways scroll on these screens, and must pass unchanged. One shot of the handed-on focus at each of the six `ui.viewports` with `screenshot()` (it takes both themes): `/comics/status` after the last run leaves, `/parked` after *Unlisted* on OLD, `/inbox` on *Capture*, Add issues on the first *Add*. `quarter-close.spec.ts` and the others need a fresh seed for each width. Look at each: the ring is whole and nothing covers it. |
| The heading test | `test/headings-take-focus.test.ts`, below. Fails before: eight of step 6's ten pages are listed as without it, and `/comics/status` and `/comics/runs` are missing from the pages found (they join with step 2). |
| Existing test | `parked-review.spec.ts`, the first test: after a mouse click it expects the next row's first button focused. That becomes *a mouse press moves no focus (6.106)*: `document.activeElement` is the body. The only existing line that changes. |

**The heading test** reads the source; it draws nothing. Take `SRC` and `parse` from `test/db-source.ts`, and read imports as `importsOf` in `test/module-boundaries.test.ts` does (`import`, `export … from` and `import()`, without type-only ones). If `importsOf` and `target` are to be shared, move them to `test/db-source.ts` unchanged; don't copy them.

- *A file looks a heading up* when it holds a string literal that matches `/(?:^|\s)h1$/` (`"h1"`, `"main h1"`, `".plan-page h1"`). Read literals from the syntax tree, so a comment doesn't count.
- For each `src/app/**/page.tsx`: the files it reaches by value imports, itself included. If one of them looks a heading up, every `<h1>` in the page's own file, or when it has none in the files it imports directly, must have the attribute `tabIndex={-1}`. No `<h1>` found is a failure too.
- `expect(pagesWithout).toEqual(WAITING)`, with `WAITING = ["src/app/books/collection/page.tsx", "src/app/books/releases/page.tsx"]` and a comment that TASK-420 empties it. Being exact, it fails when TASK-420 fixes them and forgets the list.
- Also expect the pages found to include `/parked`, `/inbox`, `/comics/status`, `/comics/runs` and `/watch`, so the reading can't quietly find nothing.
- On `main` at `a3601ddf`, by a scratch script with these rules, 14 pages reach such a file; with steps 2 to 5 `/comics/status` and `/comics/runs` join them.

Also run, unchanged: `test/hand-on.test.tsx`, `reorder-moves.test.tsx`, `add-issues-run.test.tsx`, `parked-row.test.tsx`, `failure-lines.test.tsx`, `rebalance-closed.test.tsx`, `place-links.test.tsx`, `leaving-and-coming-back.test.tsx`, `inbox.test.tsx`, `top-books.test.tsx`, `module-boundaries.test.ts`.

### Risks

- **`ReorderList` serves five other lists.** `Row` must stay a plain `<li>`: the drag reads `closest("li")`, `offsetParent` and `firstElementChild`. `test/e2e/reorder-drag.spec.ts` covers it in CI.
- **An Undo pressed while the page is still being read after the removal** can be drawn twice, and the second drawing would drop focus. TASK-418 accepted the same. The tests wait for the empty state first. If one still flakes for this reason, say so in the PR; don't add a timer.
- **Lint**, `react-hooks` with zero warnings: `rest` in the effect's deps, refs read only in effects and handlers.
- **JS size.** Lighthouse is off now. `/comics/runs` and `/comics/status` gain the helper (about 1 kB before compression). A ceiling is raised only by a decision.
- **TASK-391 and TASK-393** change `QueueButton.tsx` too, TASK-425 and TASK-263 the Inbox, TASK-234 Parked. All are open; whichever comes later rebases.

### Revision, found in implementing

The pictures showed no ring on the button focus was handed to: `.parked-verbs .btn` and `.queue-verbs .btn` set `box-shadow:none`, which switched the focus ring (`--focus-ring`) off since before this task. Both now reset the shadow only while not `:focus-visible` (`globals.css`, already in *Files*), and one assertion in each of `parked-review.spec.ts` and `queue.spec.ts` holds it (AC-5's UX floor). Seen to fail before.

A second one, from the UI walk: on a phone's dashboard, queuing the first run draws the *Up next* card above the list (279px), which pushed the button focus had just been handed to off the screen. `QueueButton.tsx` scrolls it back into view when the page is read again, after a key press only. `queue.spec.ts` holds it; seen to fail before.

### Judgment calls (for the PR)

- On a run's own page, *+ Up next* and *Read next* hand focus to the run's heading, as the Check says, and not to the *In Up next* link that takes their place.
- When *Your queue* empties, focus goes to the *Up next* tab, not to the page's heading. A removal with the mouse does the same, as every removal in these reorderable lists moves focus today.
- *Done reviewing*, a queue row's ⋯ and the headings don't get the toast rule: *Done reviewing* can sit up to 20px under the toast on a very low screen, never wholly.
- In Parked: the same button of the next row, not its first; the row above for the bottom row, not *Done reviewing*; and no focus move after a mouse press.
- *The first result* after *Try again* is the first with an *Add*; an issue already in the run has none.
- The CSS rule keeps the Watch lists' handed-on buttons clear of the toast as well.
- Four headings outside this task's screens got `tabIndex`, so the test needs no exceptions but TASK-420's.

## Review log

_Filled by /implement-task. One line per round._

- 2026-12-31, plan check (an agent that didn't write the plan), against `a3601ddf`: holds with corrections. Settled in the text: *Plan…*'s sheet is taken off before its row leaves (a race lost focus in 6 of 48 runs); the toast test presses NEW's button; the Status mouse test turns scroll anchoring off; three "fails before" claims corrected; what the toast rule leaves out, and the mouse removal of the last queued run, are named as judgment calls. Level 3 holds; nothing on *Owner merges*; no question for the owner.
- 2026-12-31, implementation. Verify R1 PASS (typecheck, lint, every suite but the browser one; four browser specs 58/58). Spec R1 APPROVE. Audit R1 PASS (its two gaps closed: *Pick it back up*'s Undo is now tested, and the toast test was seen to fail by 60px without its rule). UI R1 CHANGES (AC-5: phone dashboard, handed-on button off screen) → fixed → R2 APPROVE. Four browser specs 59/59 after the fix. Not walked by hand: the Inbox clause and AC-2 (no quarter to close in the development data) and Parked handing on to another row; the browser specs cover all three. The four other widths: the specs' own screenshots of each changed screen at all six widths, looked at here.
- 2027-01-01, CI R1 FAIL(2), not this task's code: `test/reading-log.test.tsx` took "this year" from the machine's clock (UTC in CI) and the app takes the Eastern one (D-67), so it failed in the hours between the two midnights. Fixed here, one line; reproduced with `TZ=UTC` before.
- 2027-01-01, CI R2 FAIL(1), not this task's code: `plan-sheet.spec.ts` 5.58 AC-6 lost its filter panel after a full-page screenshot at 1280px, which makes Chromium drop the emulated width for an instant and the rail redraw. Reproduced with a temporary count of width changes; the test now makes the window hold the page for each shot.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 2 (the UI walk)
- First-pass AC FAILs: 1 (AC-5)
- Plan revisions after approval: 2 (the focus ring; the dashboard scroll)
