---
id: TASK-420
title: 6.106 A button that goes away hands the keyboard's place on (3 of 3) — books
status: Done
depends_on: [TASK-418, TASK-372]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 94d94999
---

# TASK-420 — 6.106 A button that goes away hands the keyboard's place on (3 of 3) — books

## Goal

On the books screens, planning, finishing or moving one book after another needs no trip back from the top.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.106 (M21; screen audit, batch X). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Every watch screen* (SA-84) and *Every screen* (SA-93), checked on `main` at `ef0dad9f`. Each with its *Undo*:
  - *Finished it* on the dashboard (`ThumbBar.tsx`); *Plan* on *On deck* (`OnDeckRow.tsx`); *Move* on Plan, to a quarter or Someday (`PlanQuarterRows.tsx`, `PlanPicker.tsx`); *Park* in the Library when the book leaves the filtered list (`BookStatus.tsx`); *Got it* on *Collection* when it fails, and the *Undo* of *Want it* (`CollectionList.tsx`).
  - The headings of *Coming out* (`books/releases/page.tsx`) and *Collection* (`Collection.tsx`) can't take focus, for when the last book goes.
- Use TASK-418's helper. A move made from a sheet also has the sheet's own return of focus: where the control that opened it has gone, the helper's target wins.
- On the dashboard no row is left behind: focus goes to the bar's new main button, or the heading.
- TASK-241 changes `ThumbBar.tsx`, TASK-311 `PlanPicker.tsx`, TASK-321 `CollectionList.tsx`, `BookStatus.tsx` and `Collection.tsx`.
- *From TASK-416 (6.104, PR #746):* a *Coming out* row's line for a failed *Got it* or *Remove* (`GotIt.tsx`) is now always on the page (`role="status"`, `sr-only` while empty), so it is announced: keep it mounted. In *Rank it*, both cards and *Try again* stay through a save and a failure, so focus stays on the button pressed (`ThisOrThat.tsx`).
- *From TASK-418 (6.106, PR #748):* the helper is `src/components/HandOn.tsx`. Draw a row's button as `HandOnButton`, or wrap a control that keeps its own ref in `HandOn`, with a `focusId` unique to the row and a `to` that is a module constant (`HandOnTo`: the `kind` the rows share, and `rest`, selectors inside `main` for when no row is left). Call `comesBack(focusId)` in the write's Undo once it is answered; a control that isn't a row takes it with `useArrival`. A heading named in `rest` needs `tabIndex={-1}`. A mouse or finger press moves nothing. In browser tests press with `focus()` and `keyboard.press` (`click()` is a mouse press); for a mouse test assert `document.activeElement` is the body, and set `overflow-anchor: none` where a row coming back above would move the page. *Finished it* on In flight already uses it (`FinishBook.tsx`).
- *From TASK-418 (6.106, PR #748):* `ThumbBar.tsx`'s Watch mark (`WatchVerb`) takes the helper's `useHandOn` ref through `MarkButton`'s `ref`, with an id for the bar and one for the header. The books verbs still use `useRefocus`.
- *From TASK-419 (6.106, PR #749):* `test/headings-take-focus.test.ts` lists *Coming out* and *Collection* as waiting: take each out when its heading gets `tabIndex={-1}`.
- *From TASK-419 (6.106, PR #749):* the last book off *Listen next* (`ListenNext.tsx`) leaves focus on nothing: pass `ReorderList`'s new `rest`, as `QueueList` does.
- *From TASK-419 (6.106, PR #749):* *Retry* after a failed *Done reviewing* (`ParkedDone.tsx`) goes when pressed and takes the keyboard's place with it.
- *From TASK-419 (6.106, PR #749):* flat buttons show no focus ring. `.rel-got .btn`, `.qrow .btn.sm` (comics' *Start* in *Your queue* too), `.slot-head .btn` (the comics dashboard's *All N* too) and `.shelf .start` set `box-shadow:none`, which is the ring `.btn:focus-visible` draws; write each as `:not(:focus-visible)`, as `.queue-verbs .btn` now is.
- *From TASK-419 (6.106, PR #749):* a page read again after a write can draw something above the list and push the handed-on button off a phone's screen. Where a books write does that, scroll it back as `QueueButton.tsx` does.
- *From TASK-419 (6.106, PR #749):* at 1024px and up, a full-page screenshot of a page taller than the window makes Chromium drop the emulated width for an instant, and a render then redraws the Plan rail as the sheet and back, losing its filters. It failed CI once, in `test/e2e/plan-sheet.spec.ts`'s 5.58 AC-6, which now makes the window hold the page for each shot. A spec of yours that shoots the rail and goes on using it does the same.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the books clauses, TASK-418 and TASK-419 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [x] AC-2: Given three books *On deck*, planning each with the keyboard needs no Tab past the next row's *Plan*.
- [x] AC-3: Given a book moved to another quarter on Plan, focus goes to the next book in the quarter it left; after *Undo*, to the book that came back.
- [x] AC-4: Given a refused *Got it*, focus is on that row's *Got it*.
- [x] AC-5: Given the last book gone from *Coming out* or *Collection*, focus is on the heading, and after *Undo* on the row that came back.
- [x] AC-6: The changed lists meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- *Finished* on Status, which already hands focus on.
- Reordering by drag.

## Files likely touched

- `src/components/ThumbBar.tsx`, `src/components/OnDeckRow.tsx`, `src/components/PlanQuarterRows.tsx`, `src/components/PlanPicker.tsx`, `src/components/BookStatus.tsx`, `src/components/CollectionList.tsx`
- `src/components/Collection.tsx`, `src/app/books/releases/page.tsx`

## Verification

- Automated: `test/e2e/on-deck-next.spec.ts`, `test/e2e/plan-quarters.spec.ts`, `test/e2e/collection.spec.ts`, `test/e2e/releases.spec.ts`, `test/e2e/thumb-bar.spec.ts`.
- Manual: on Status → *Up next*, press *Plan* on two books in a row with the keyboard → expected: no Tab needed in between but the row's own.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Undo of a move made from a rail block or stack leaves focus where it was: `PlanRail.tsx`'s own return of focus covers only the move. → docs/tasks/TASK-396-books-controls-that-mislead.md § Context
- Parking a book from its own sheet over a filtered list takes away the row that opened the sheet, so closing the sheet leaves focus on nothing. → docs/tasks/TASK-398-books-small-faults-library-record.md § Context
- On Plan, *Move* on a book being read opens a sheet that can only refuse (seen in the UI walk). → not tracked: TASK-396 already has it (SA-13, § Context), settled there as no *Move* for a book in hand
- No test of its own for the Undo of *Plan for…* from a row's `⋯`, for the held-Enter guard on the badge and the `⋯`, or for *Pick a book* in the header bar (test audit, optional). → not tracked: each shares code a test already holds, and all six criteria are proven
- An Undo pressed with the mouse in the toast leaves focus where `Undo.tsx` puts it (seen in the UI walk). → not tracked: unchanged by this task, and a mouse press moves nothing by design

## Plan

_Planned by the `send` lane on 2026-12-31 against `main` at `94d94999`. Checked by an agent that didn't write it: it holds, with corrections that are in the text below. The agent applied steps 2, 4, 5, 6 and 7 to a scratch copy: typecheck was clean, lint and vitest (the files that need no database) gave only what the text below now covers, and step 4's fault with the pace line was reproduced there. The other steps, the app, the browser specs and the database tests were only read, not run._

### What is decided

1. **Everything goes through `src/components/HandOn.tsx`** (TASK-418). Read its comments first. When a control leaves the page after a key press, focus goes to the next peer of the same `kind`, else the one before, else the first match in `rest`. `comesBack(id)` in an Undo sends focus to the control with that `focusId` when it is drawn again. A mouse press moves nothing. The one change to the file: export `oncePerPress`.
2. **The Check's rule is taken literally everywhere:** the next row's *same* control, never its first or another one. Three places do something else today and change: *Got it* and *Remove* on *Coming out* and *Collection* move focus after a mouse press too; on *Collection* → *Own*, *Want it* goes to the same row's *Got it*, and *Got it* to the book's title.
3. ***Park* hands on by what was pressed.** From the `⋯`: the next row's `⋯`. From a button inside the open status panel: the next row's status badge, since the next row's panel is closed. `rest` is the selected tab (Status), else the `h1`. The same wiring covers any status that takes a row off a filtered list.
4. **Undo of a status change puts focus on the control that made it** (the badge, or the `⋯`), if the row had gone and is drawn again. *Add to Someday*'s Undo keeps today's way (`refocus`, back to *Add to Someday*).
5. **On the dashboard, *Finished it* hands on within its own bar**: the thumb bar's to the thumb bar, the header's to the header. The target is the first button there that isn't `aria-disabled`: the next book's *✓ finished*, *Start …* or *Pick a book*. *Log progress* is waiting (`aria-disabled`), so it is skipped. ***Start* isn't in the Check and keeps `refocus`.**
6. **Two sheets need nothing special.** *Move*'s and *Plan for…*'s sheet closes at once and gives focus back to its opener, which is still there; the refresh then takes the row away and the helper moves focus on.
7. **No scroll-back code is needed** (TASK-419's note on a page that pushes the button off a phone's screen). In *On deck*, on Plan and in the Library the row leaves in the same redraw that changes the page above it, so the helper's `focus()` scrolls to the new place. On *Coming out* and *Collection* nothing is drawn above the list after a write. One test holds the worst case, *On deck* with an empty shelf.
8. **The task's *Verification* and *Manual* lines name some wrong places.** *Plan* and *Finished it* are on the books dashboard (`/books`), so their tests go in `test/e2e/books-dashboard.spec.ts`, not `on-deck-next.spec.ts` or `thumb-bar.spec.ts`. Status → *Up next* has no *Plan* button: the manual check is done on the dashboard's *On deck*.

### Steps

1. **Tests first** (*Test strategy*): write them, run them, see each fail for the reason given.

2. **`HandOn.tsx`:** `export const oncePerPress`.

3. **`OnDeckRow.tsx`, `src/app/books/page.tsx`.**

   ```tsx
   /** With nothing left on deck, the slot's heading takes focus (6.106). */
   const PLAN: HandOnTo = { kind: "deck-plan", rest: ["#deck-head", "h1"] };
   ```

   - The button becomes ``<HandOnButton focusId={`${PLAN.kind}:${book.id}`} to={PLAN} className="btn sec sm deck-plan" aria-label=… onClick=…>``. Its own `onKeyDown` goes: the helper has the held-Enter guard.
   - In the undo: ``comesBack(`${PLAN.kind}:${book.id}`)`` right after `await undoMove(sent.move)`.
   - `page.tsx`: `<h2 id="deck-head" tabIndex={-1}>`. The section and heading stay when the deck empties.

4. **`PlanPicker.tsx`, `PlanQuarterRows.tsx`.**
   - `PlanPickerSheet` and `MoveBody` take an optional `onUndone?: () => void` (*called once an Undo of the move is answered, before the page is read again*). The sheet passes it down; `MoveBody`'s undo calls it between `await undoMove(sent.move)` and `router.refresh()`. Only `PlanQuarterRows` and `BookRowMenu` pass it.
   - `PlanQuarterRows`: `const MOVE: HandOnTo = { kind: "plan-move", rest: [".plan-open h2", "h1"] };` and ``<HandOnButton focusId={`${MOVE.kind}:${r.id}`} to={MOVE} className="btn sec sm plan-move" …>``, `onClick` as today (`opener: e.currentTarget`).
   - The sheet: ``onUndone={() => comesBack(`${MOVE.kind}:${moving.row.id}`)}``.
   - **The same wrapper with and without the pace line.** Today `drawQuarter` puts the quarter in a `.plan-paced` `div` only while its warning shows. Moving a book out can clear the warning; every row is then drawn afresh, and focus falls to the `h2` instead of the next *Move*. Always draw the wrapper:

     ```tsx
     const drawQuarter = (cap: Quarter) => {
       const paced = pace?.period === cap.period ? pace : null;
       return (
         <div key={cap.period} className={paced ? "plan-paced" : undefined}>
           {quarterBlock(cap)}
           {paced && <QuarterPaceLine pace={paced} />}
         </div>
       );
     };
     ```

     `.plan-paced` has no CSS, and `.plan-quarters` and `.plan-earlier-list` are flex columns whose items stretch, so nothing should move: compare a shot with today's.
   - Only one quarter is open at a time, so the peers are always that quarter's. A quarter that isn't open yet and loses its last book turns into a plain line with no `h2`: the `h1` takes focus (Plan's already has `tabIndex={-1}`).

5. **`ThumbBar.tsx`.**

   ```tsx
   /** The finished book's button goes with it: focus goes to what the same bar offers next (6.106). */
   const FINISH_BAR: HandOnTo = { kind: "books-finish-bar", rest: [".actionbar .btn:not([aria-disabled])", "h1"] };
   const FINISH_HEADER: HandOnTo = { kind: "books-finish-header", rest: [".headverbs .btn:not([aria-disabled])", "h1"] };
   ```

   - `FinishVerb` gains `where: "bar" | "header"`; the one place that draws it has `where` in scope. `const to = where === "bar" ? FINISH_BAR : FINISH_HEADER`, ``const id = `${to.kind}:${book.id}` ``, `const el = useHandOn<HTMLButtonElement>(id, to)`, and `data-hand-on={to.kind}` on the button. Its `onKeyDown` guard stays.
   - `useRefocus` takes the ref instead of making it (`useRefocus(kind, el)`), so `FinishVerb` also still answers `refocus === "finish"`, which *Start* sets. `StartVerb` makes its own `useRef`.
   - `useBookVerb`'s second argument becomes `{ saved?: "finish" | "start"; undone?: "finish" | "start"; back?: string }`. `onSaved`: `if (focus.saved) refocus = focus.saved;`. `onUndone`: `if (focus.undone) refocus = focus.undone; if (focus.back) comesBack(focus.back);` then `busy.current = false`. `FinishVerb` passes `{ back: id }` alone; `StartVerb` and `StartBook.tsx` pass what they pass today, so `StartBook.tsx` doesn't change.
   - Why not leave *Finish* on `refocus = "start"`: with another book in hand no *Start* is drawn, so focus is lost and the flag stays set for a later *Start*.

6. **`BookRowMenu.tsx`.**

   ```tsx
   const REST = ['[role="tab"][aria-selected="true"]', "h1"];
   export const MORE: HandOnTo = { kind: "book-more", rest: REST };
   ```

   - ``const wrap = useHandOn<HTMLSpanElement>(`${MORE.kind}:${bookId}`, MORE)`` replaces its `useRef`; `span.row-more` gets `data-hand-on={MORE.kind}` and `onKeyDown={oncePerPress}`. The title effect goes on reading `wrap.current`, and its dependency array becomes `[wrap]` (lint asks for it once the ref comes from a hook; the ref never changes, so it still runs once).
   - *Plan for…*'s `PlanPickerSheet` gets ``onUndone={() => comesBack(`${MORE.kind}:${bookId}`)}``.

7. **`BookStatus.tsx`.**

   ```tsx
   /** A row's badge, which the next row's takes over from (6.106): also for a press inside the open panel. */
   const BADGE: HandOnTo = { kind: "book-status", rest: ['[role="tab"][aria-selected="true"]', "h1"] };
   /** In the book's own sheet or page there is no next row, and nothing there leaves. */
   const SHEET: HandOnTo = { kind: "book-sheet-status", rest: [] };
   ```

   - `const to = expanded ? SHEET : BADGE;` and ``const toggle = useHandOn<HTMLButtonElement>(`${to.kind}:${bookId}`, to)`` replaces its `useRef`. The badge gets `data-hand-on={to.kind}` and `onKeyDown={oncePerPress}`.
   - The open panel `<div id={panelId} onKeyDown=…>` becomes a small module-level component, drawn with the same children and props:

     ```tsx
     /** The open control. A press in it that takes the row away hands focus to the next row's badge, so it has no
      * `data-hand-on`: it is never a place to go to. */
     function Panel({ focusId, to, ...props }: { focusId: string; to: HandOnTo } & ComponentPropsWithoutRef<"div">) {
       const ref = useHandOn<HTMLDivElement>(focusId, to);
       return <div {...props} ref={ref} />;
     }
     ```

     with ``focusId={`${to.kind}-panel:${bookId}`}``, an id `comesBack` is never given. It must be at module level: defined inside `BookStatus` it would be remounted on every render and the date fields would lose their text.
   - Undo. `write` gains a last parameter ``back = `${BADGE.kind}:${bookId}` ``, and `choose` one it passes on. In `onUndone` the first line becomes `if (before.status === "unlisted") refocus = bookId; else comesBack(back);`. The `⋯`'s `onPark` passes ``choose("parked", opener, readTitle(), `${MORE.kind}:${bookId}`)``. An expanded sheet keeps the default: an Undo made after the sheet has closed can focus the row. While the sheet is open the page behind is `inert`, so focus stays in the sheet, which is right; write no test that expects more.
   - The comments on `refocus` and on its effect, and the doc comment's *Park* paragraph (*puts focus on its badge*), now say: `refocus` is for *Add to Someday* alone; a park's Undo goes to the badge or the `⋯`, whichever parked it, after a key press.

8. **Headings the Library and the book page can send focus to.** BookStatus now holds the literal `"h1"`, so every page that draws it needs a focusable `h1` (the heading test says which):
   - `src/app/books/list/page.tsx`: `<h1 tabIndex={-1}>Library</h1>`.
   - `RouteSheet.tsx`, `SheetHeading`: `if (!id) return <h1 className={className} tabIndex={-1}>{children}</h1>;` (`/book/[id]` loaded directly).
   - Any other page the test names: the same one attribute.

9. **`GotIt.tsx`, `src/app/books/releases/page.tsx`.**

   ```tsx
   const GOT: HandOnTo = { kind: "rel-got", rest: ["h1"] };
   const MORE: HandOnTo = { kind: "rel-more", rest: ["h1"] };
   ```

   - `handOffFocus` and the `row` ref go. *Got it* becomes a `HandOnButton` with its classes, name and `aria-disabled` as they are (`HardcoverDate` finds it by `.rel-got-btn`). The `⋯`'s `Menu` is wrapped in ``<HandOn focusId={`${MORE.kind}:${bookId}`} to={MORE}>``.
   - `onSaved: () => setGone(true)`; `onUndone: () => { comesBack(got's id); setGone(false); }`; in *Remove*'s undo, `comesBack(more's id)` after `releasesCall` and before `setGone(false)`.
   - The `role="status"` line stays mounted (TASK-416). Doc comment: focus moves to the next row's same control after a key press only.
   - `page.tsx`: the empty page and the full one must start with the same elements, or the refresh after the last book replaces the `h1` that has just taken focus:

     ```tsx
     <main>
       <div className="rel-head">
         <h1 tabIndex={-1}>Coming out</h1>
         {rows.length > 0 && <AddBooksButton … className="btn sec sm rel-add" />}
       </div>
       …
     ```

     Two returns may stay, as long as both begin so. Compare the empty page's shot with today's: the heading must not move.

10. **`CollectionList.tsx`, `Collection.tsx`.**
    - `GOT = { kind: "cp-got", rest: ["h1"] }`, `MORE = { kind: "cp-more", … }`, `WANT = { kind: "cp-want", … }`. Ids: `cp-got:<copy id>`, `cp-more:<copy id>`, `cp-want:<book id>`. Classes stay.
    - *Got it* and the single-format *Want it* become `HandOnButton`; the `⋯`, and *Both*'s *Want it* `Menu`, are wrapped in `HandOn`.
    - `handOffFocus`, `focusBook` and `write`'s `focus` option go; `show` gains `back: string`, the id of the control pressed.
    - Undo: `comesBack(show.back)` after `await undoCopy(change)`, before `set(show.before)` / `drop(…)`.
    - **Failure (AC-4):** in `catch`, `if (show.pending) { comesBack(show.back); drop(show.pending.copy.id); }`. The row was hidden at the press, so focus had moved on; it comes back with the row, for a refusal and for a lost connection. *Want it* has no `pending`: its row never left.
    - *Want*'s groups: each `return [<h2 key=…>, ...rows]` becomes `<Fragment key={g.key}><h2 …>…</h2>{rows}</Fragment>`. Today the groups are arrays without a key, matched by index: when a series empties and the refresh drops it, every later row is drawn afresh and the one that has focus loses it.
    - `Collection.tsx`: `<h1 tabIndex={-1}>Collection</h1>`. Its tree is already the same empty and full.
    - Doc comment: the two sentences on focus follow point 2.

11. **`ListenNext.tsx`:** `rest={REST}` on `ReorderList`, with a module constant `['[role="tab"][aria-selected="true"]']`, as `QueueList.tsx` has.

12. **`ParkedDone.tsx`:** *Retry* becomes `<HandOnButton focusId={RETRY.kind} to={RETRY} className="btn sec sm" …>` with `RETRY = { kind: "review-retry", rest: [".parked-done > .btn"] }`: focus waits on *Done reviewing*.

13. **`globals.css`.**
    - **Focus rings.** `.btn:focus-visible` draws its ring as a `box-shadow`, and these rules switch it off. In each, take `box-shadow:none` out and put it in a rule of its own with `:not(:focus-visible)`, as `.queue-verbs .btn` has: `.rel-got .btn`, `.qrow .btn.sm`, `.slot-head .btn`, `.shelf .start` (TASK-419's four), and three with the same fault found while planning: `.status-line .start-reading`, `.pf-quiet`, `.cdecide .btn`. Rules on `[aria-disabled="true"]` stay.
    - **The toast.** `[data-hand-on]{scroll-margin-bottom:…}` also names the button inside a wrapped control: `[data-hand-on],[data-hand-on] button{…}`.
    - The `HandOn` spans sit in flex rows (`.rel-verbs`, `.cp-list .row`) around an inline-flex `.menu-wrap`: check in the shots that the `⋯` and *Want it* haven't moved.

14. **`test/headings-take-focus.test.ts`:** `WAITING` goes and the test expects `[]`. `/book/[id]/page.tsx` draws its heading two imports down (`BookDetail` → `RouteSheet`), and today's test looks one down: for a page with no `<h1>` of its own, go through its imports level by level and take the first level that has any. Add `books/list`, `books/releases` and `books/collection` to the pages that must be found.

15. **Close-out follow-ups**, for the PR and this file's *Follow-ups*:
    - *Undo of a move made from a rail block or stack leaves focus where it was: `PlanRail.tsx`'s own return of focus covers only the move* → `docs/tasks/TASK-396-books-controls-that-mislead.md` § Context (it changes `PlanRail.tsx`).
    - *Parking a book from its own sheet over a filtered list takes away the row that opened the sheet, so closing the sheet leaves focus on nothing (`useSheetFocus` in `Sheet.tsx` gives it back only to an opener that is still there)* → `docs/tasks/TASK-398-books-small-faults-library-record.md` § Context.

### Files

| File | Why |
|---|---|
| `src/components/OnDeckRow.tsx`, `PlanQuarterRows.tsx`, `PlanPicker.tsx`, `ThumbBar.tsx`, `BookStatus.tsx`, `CollectionList.tsx`, `Collection.tsx`, `src/app/books/releases/page.tsx` | The task's list |
| `src/components/GotIt.tsx` | **Not listed:** it holds *Coming out*'s *Got it* and *Remove* |
| `src/components/BookRowMenu.tsx` | **Not listed:** *Park* is also in the `⋯` |
| `src/components/HandOn.tsx` | **Not listed:** one `export` |
| `src/app/books/page.tsx`, `src/app/books/list/page.tsx`, `src/components/RouteSheet.tsx` | **Not listed:** one attribute each |
| `src/components/ListenNext.tsx`, `ParkedDone.tsx`, `src/app/globals.css` | **Not listed:** asked for by TASK-419's notes in *Context* |
| `test/headings-take-focus.test.ts`, `test/collection-page.test.tsx`, `test/button-focus-ring.test.ts` (new) | Below |
| `test/e2e/books-dashboard.spec.ts`, `plan-quarters.spec.ts`, `parked.spec.ts`, `releases.spec.ts`, `collection.spec.ts`, `listen-queue.spec.ts`, `parked-review.spec.ts`, `quarter-pace.spec.ts` | Below |
| `docs/tasks/TASK-396-books-controls-that-mislead.md`, `TASK-398-books-small-faults-library-record.md` | The follow-ups, at close-out |

**Level 3:** `src/components/**`, `src/app/**` (no route), `test/**`, `docs/**`. No schema, migration, dependency, config or workflow, and no write, stored date or read changes meaning. If the work turns out to need one, stop: it is the owner's.

**Size.** More files than the eight that ask for a split, but it is already part 3 of 3, most files change by a few lines of one pattern, and the shared pieces (`BookStatus`, `PlanPicker`, the heading test) would leave any further part failing. It stays whole.

**Test-audit findings:** none to close. `docs/review/test-audit.md` names, of the files near this, only `PlanRail.tsx` (`U2-rail-own-capacity`), which doesn't change.

### Test strategy

Browser tests go at the end of each spec under a `6.106 (TASK-420)` comment, tagged `ONCE` (`collection.spec.ts` has no such constant: use `{ tag: "@at-w390-light" }`). Copy `press` from `parked-review.spec.ts` (`hydrated`, `focus()`, `keyboard.press("Enter")`): `locator.click()` is a mouse press. Undo by `Control+z`, and once per screen by F6 then Enter. Wait for the row to go or come back before checking focus. Each fails before unless it says **Passes before**.

| AC | Test |
|---|---|
| AC-2, AC-1 *Plan* | `books-dashboard.spec.ts`, `seed({ reading: true })` (four on deck, three drawn). Press *Plan* on the first; then press Enter on whatever has focus, twice more, with no Tab: three books are planned, in deck order, and focus is on the fourth's *Plan*. Plan that too: *Nothing on deck* shows and `#deck-head` has focus. `Control+z`: the last book's row is back and its *Plan* has focus. |
| | The same with the quarter's shelf empty (take the seeded plan rows of this quarter off by SQL) at 390 × 844: after the first *Plan*, the focused button is inside the viewport, above the thumb bar and the toast. |
| | A held Enter on the first *Plan* (as in `watch-status.spec.ts`) plans one book. |
| AC-1 *Finished it* | `books-dashboard.spec.ts`. One book in hand, at 390 (bar) and 1280 (header): focus goes to *Start <title>* in that bar; `Control+z`: to *✓ finished* / *Finished it*. With another book in hand: put this test inside the describe *more than one in hand (5.29)*, whose `beforeEach` seeds it; finishing the *December* book goes to the *November* book's *✓ finished*, and Undo back to *December*'s. With nothing planned: no seed gives a book in hand and no plan, so `seed({ reading: true })` and then delete the fixture books' `reading_plan` rows by SQL, *On deck*'s too; focus goes to *Pick a book*. Then press *Start …* and see focus on *Finished* as today (**Passes before**: it guards `refocus`). |
| AC-3, AC-1 *Move* | `plan-quarters.spec.ts`. Three books in next year's Q3 (that quarter isn't open yet; it lists them once its row is opened). Open *Move* on the first, choose this year's quarter and confirm, all by keyboard: the second's *Move* has focus. `Control+z`: the first is back and its *Move* has focus. Move the last of the three to Someday: the one before has focus. Move the one left: the `h1` has focus, and Undo returns to its *Move*. In this year's open quarter with one book: its `h2`. |
| | The same move with the POST to `/api/plan` held back 400 ms by `page.route`, and again with the page's refresh held back (requests with the `rsc` header): focus ends on the second's *Move* both times. |
| | `quarter-pace.spec.ts`, the warning that clears: `planBig(PERIOD)`, then two ordinary books after it in the same quarter (ids `e2e-pace-…`, so `clean` takes them). See the line on Plan, move the big book to Someday by keyboard: the line goes and the next book's *Move* has focus. Undo: the line is back and the big book's *Move* has focus. Fails without step 4's wrapper. |
| AC-1 *Park* | `parked.spec.ts`, Library filtered to *To read*, FIRST/SECOND/THIRD. By the panel: open FIRST's badge, press *Park*: SECOND's badge has focus; Undo: FIRST's badge. By the `⋯`: SECOND's `⋯`, and back to FIRST's `⋯`. THIRD by the `⋯`: SECOND's. One row left (search narrowed to it): the `h1`, and back. On Status → *In flight* with one book: the tab. The fixture has two there (READING and LISTENING), so set LISTENING to `to_read` by SQL first, and park by the badge's panel: the control has no `⋯` on that tab. |
| AC-1 *Got it*, *Remove* | `releases.spec.ts`. First row's *Got it* → next row's *Got it*, across a group heading; its `⋯` → *Remove* → next row's `⋯`; Undo of each returns. |
| AC-1 *Got it*, *Want it*, *Remove* | `collection.spec.ts`, `saga(info)` plus a second series with one wanted copy. *Want*: *Got it* on the saga's only wanted copy → the other series' *Got it*, and it still has focus after the refresh has dropped the saga's heading (the `Fragment`). Undo returns. *Remove* the same by the `⋯`. *Own*, saga open: *Want it* on the gap, with no other gap → the `h1`; Undo → its *Want it*. *Both*: *Want it* by its menu, the same. |
| AC-4 | `collection.spec.ts`, *Want* with two rows: answer `/api/books/owned` with a 409 by `page.route`: the row is back, the toast has the route's words, and that row's *Got it* has focus. The same with `route.abort()`. With one row alone, too. |
| | `test/collection-page.test.tsx`: a refused *Got it*, with the button given `focus()` before `click()` (happy-dom sends no pointer event): focus is on it again. |
| | `releases.spec.ts`: a 500 from the status write: the line says so, and focus is still on *Got it*. **Passes before.** |
| AC-5 | `releases.spec.ts` and `collection.spec.ts` with one book left: *Got it*, then *Remove*. On *Coming out*, give one of the two seeded releases a `to_read` row by SQL, as `nothingWanted()` does for both (that helper would empty the page). On *Collection*, `saga(info)` alone has one wanted copy. The empty state shows, **and after it has been drawn by the server** the `h1` has focus; one Tab goes on from there. `Control+z`, and once F6 + Enter: the row is back and the control pressed has focus. |
| TASK-419's notes | `listen-queue.spec.ts`: the only book off *Listen next* → the *Up next* tab; Undo → its `⋯`. `parked-review.spec.ts`: abort `/api/parked/review` once, press *Done reviewing*, then *Retry*: focus is on *Done reviewing* while the save is out and after it. |
| AC-6 mouse | One test each on the dashboard's *Plan*, the Library's *Park*, *Coming out* and *Collection*, with `click()`: `document.activeElement` is the body, nothing matches `:focus-visible`, and `scrollY` is unchanged (add `*{overflow-anchor:none}`). *Coming out* and *Collection* fail before; the other two **pass before**. |
| AC-6 ring | `test/button-focus-ring.test.ts` (new) reads `globals.css`: no rule whose selector names `.btn`, `.start`, `.start-reading` or `.pf-quiet`, and not `[aria-disabled`, sets `box-shadow:none` without `:not(:focus-visible)`. And in `releases.spec.ts`, the focused *Got it*'s computed `box-shadow` isn't `none`. |
| AC-6 floor | The floor tests already in these specs run axe, contrast, target size and sideways scroll, and must pass unchanged. One shot of the handed-on focus at each of the six `ui.viewports`, with the spec's own screenshot helper (both themes): the dashboard after a *Plan*, Plan after a *Move*, the Library after a *Park*, *Coming out* and *Collection* with a next row and with none left. Look at each: the ring is whole, nothing covers it (a heading doesn't get the toast rule: check it in the *none left* shots), no button has moved. From 1024px up, a spec that shoots Plan makes the window hold the page first (TASK-419's note, `plan-sheet.spec.ts`). |
| Headings | `test/headings-take-focus.test.ts` (step 14). Fails before. |

**Existing tests that change**, because a mouse press no longer moves focus:

- `releases.spec.ts`: *Got it removes the row…* (115) and *5.7b AC-1, AC-4: Remove…* (377) click and expect focus to move: press by keyboard instead.
- `parked.spec.ts`: *a park takes the row off To read…* (163) clicks *Park* and *Undo* and expects the badge focused: by keyboard instead.
- `test/collection-page.test.tsx`, *Got it hides the row at once…*: `focus()` the button before `click()`.

No other expectation is loosened. These must pass unchanged: `unlisted.spec.ts` (*Add to Someday*), `start-reading.spec.ts`, and in vitest `hand-on`, `thumb-bar`, `book-status-dates`, `book-copies-ui`, `failure-lines`, `leaving-and-coming-back`, `place-links`, `plan-page`, `library-page`, `reading-log`, `parked-row`, `book-detail` and `releases`.

**Manual:** on `/books` → *On deck*, press *Plan* on two books in a row with the keyboard: no Tab between them.

### Risks

- **An Undo pressed while the page is still being read after the write** can draw the row twice, and the second drawing drops focus. TASK-418 and TASK-419 accepted the same. Tests wait for the row to go first. If one flakes for this reason, say so in the PR; don't add a timer.
- **A failed *Got it* on *Collection* takes focus back to its row** from wherever the keyboard is by then, a tab or a field included. It is what AC-4 asks, and the wait is one write long.
- **The Library draws up to 500 rows**, each with two more `data-hand-on` attributes and a few layout effects. Look at `library-page.test.tsx`'s time. `/books/list` has a ceiling of 87,400 bytes of document and RSC (`docs/02-architecture.md` § 7): if Lighthouse runs on the PR, read its figure for that route. A ceiling is raised only by a decision.
- **A book can be drawn twice on Status → *Up next*** (in *Listen next* and in its quarter), so `book-status:<id>` isn't unique there: an Undo focuses the first one drawn again. `refocus` has the same doubt today.
- **`Panel` and the `HandOn` spans** are new elements or component boundaries in `BookStatus`, *Coming out* and *Collection*: a layout that moves is a fault, not a new look.
- **Lint**, `react-hooks` with zero warnings: refs are read only in effects and handlers.
- **Other tasks on these files:** TASK-241 (`ThumbBar.tsx`), TASK-311 (`PlanPicker.tsx`), TASK-321 (`CollectionList.tsx`, `BookStatus.tsx`, `Collection.tsx`), TASK-396 (`PlanQuarterRows.tsx`). Whichever comes later rebases.

### Judgment calls (for the PR)

- On *Collection* → *Own*, where the row stays, focus still goes to the next row's same button, or the heading, as the Check says. Today *Want it* went to that row's *Got it*.
- *Park* from the open panel goes to the next row's status badge, which opens the same panel.
- *Finished it* goes to the next thing the same bar offers, *Start …* or *Pick a book* included.
- A mouse press on *Got it* or *Remove* no longer moves focus.
- *Start* on the dashboard keeps its own way of moving focus: it isn't in the Check.
- Three more flat buttons than TASK-419 named get their focus ring back: *Start reading*, the plan filters' quiet buttons and the Calibre answers.
- Undo of a move made from the plan rail itself isn't covered, and is placed as a follow-up.

## Review log

_Filled by /implement-task. One line per round._

- 2026-12-31, plan check (an agent that didn't write the plan), against `94d94999`: holds with corrections. Settled in the text: a quarter's pace line that clears no longer redraws its rows (reproduced: focus went to the heading); one lint dependency; five test fixtures described exactly; what an open sheet does to an Undo; two risks added; one more follow-up. Level 3 holds; nothing on *Owner merges*; no question for the owner.
- 2027-01-01: Verify R1 FAIL(5: two older tests that pressed with the mouse, three dates) → R2 PASS | Spec R1 CHANGES (an Undo after the book's sheet closed lost focus; missing F6 Undo, mouse ring and scroll checks) → fixed | Audit R1 PASS | UI R1 PASS for the steps the data allowed (not run there: *Move*, *Got it* on *Collection*, AC-4, AC-5; the browser specs cover them) | Claude review: no issues | CI R1 FAIL(3 browser tests) → fixed.
- Outside the task, because the checks failed on them from 1 January 2027 (tests only, no product code): date fixtures in the vitest `inbox` and `capacity` tests, and in the `series` and `where-to-watch` browser specs. In `books-dashboard.spec.ts` the loading-state test now starts the hero's book today, since an older start prints the year and wraps in early January.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1 (findings fixed, then the test runs again)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
