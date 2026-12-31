---
id: TASK-418
title: 6.106 A button that goes away hands the keyboard's place on (1 of 3) — the shared helper, and Watch
status: Done
depends_on: [TASK-370, TASK-371]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 73d8e9f5
---

# TASK-418 — 6.106 A button that goes away hands the keyboard's place on (1 of 3) — the shared helper, and Watch

## Goal

On Watch, working down a list with the keyboard, you press once per row and never lose your place.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.106 (M21; screen audit, batch X). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Franchises* and *Every watch screen*, checked on `main` at `ef0dad9f`:
  - SA-83: `Row` is defined inside `FranchiseTree.tsx`, so every press rebuilds every row. Make it a component of its own first; that alone keeps focus where the row stays.
  - SA-84, Watch's part: `WatchMarkButton.tsx` (a Status row and an *Also* row), `WatchViews.tsx` (*Remove from this view*, *Put back*, *Delete view*), `PersonOtherWork.tsx` (*Find their other work*, *+ Add*).
- **Pattern to follow:** `moveFocus` in `src/components/FinishBook.tsx`: the next row's button, else the one before, else the tab. Lift it into one helper the three tasks share. It acts only when focus was on the button that left, so a mouse or thumb press moves nothing.
- The row goes when the server's answer is drawn, not when the button is pressed: the helper has to pick the target before and focus it after.
- The UX floor's *Focus returns where it came from* is written for sheets; the plan proposes one sentence adding lists to `docs/04-design.md` § 10.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the Watch clauses, TASK-419 and TASK-420 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [x] AC-2: Moving a title up three places in a franchise takes three presses of *↑ Up* and no Tab; at the top, where the button can do nothing, focus stays on the row.
- [x] AC-3: Given a refused save, focus is on the button that was pressed.
- [x] AC-4: Given a press with a mouse or a finger, nothing on the page scrolls and no focus ring appears.
- [x] AC-5: The helper has a unit test for the next row, the row before, and none left.
- [x] AC-6: The changed lists meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Comics, the Inbox and Parked (TASK-419) and books (TASK-420).
- Focus after choosing a sort (TASK-412).

## Files likely touched

- A shared helper in `src/components/`, `src/components/FinishBook.tsx`
- `src/components/FranchiseTree.tsx`, `src/components/WatchMarkButton.tsx`, `src/components/WatchViews.tsx`, `src/components/PersonOtherWork.tsx`
- `docs/04-design.md` § 10

## Verification

- Automated: a unit test for the helper; `test/e2e/franchise.spec.ts`, `test/e2e/watch-status.spec.ts`, `test/e2e/watch-views.spec.ts`, `test/e2e/person.spec.ts`.
- Manual: in a franchise's edit mode, press *↑ Up* three times with the keyboard → expected: the title moves three places.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Say what the helper is called and how a list uses it (`HandOnButton`, `HandOn`, `comesBack`, `useArrival`, a constant `HandOnTo`, `tabIndex={-1}` on a heading in `rest`, and that a mouse press moves nothing), in a note headed *From TASK-418 (6.106, PR #n)*, at close-out → docs/tasks/TASK-419-focus-after-a-save-comics-shared.md § Context
- The same note for books → docs/tasks/TASK-420-focus-after-a-save-books.md § Context
- How the Watch dashboard's own mark uses the helper in `ThumbBar.tsx`, for the books bar that changes the same file → docs/tasks/TASK-420-focus-after-a-save-books.md § Context
- On a phone the button focus is handed to can sit mostly under the Undo toast until it goes (seen on `/watch/status`: 11 of its 44px showing) → docs/tasks/TASK-419-focus-after-a-save-comics-shared.md § Context
- A finger tap on the toast's Undo on `/watch/list` puts focus on the bar's *+ Add* (`giveFocusBack` in `Undo.tsx`, unchanged here) → not tracked: the toast's own choice, and nothing scrolls or shows a ring
- The pattern (a list hands the keyboard's place on) needs no decision of its own → not tracked: done in this PR, as `docs/04-design.md` § 10 (plan step 9)

## Plan

_Planned by the `send` lane on 2026-12-31 against `main` at `73d8e9f5`. Checked by an agent that didn't write it: it holds, with corrections that are in the text below. The agent ran an earlier version of the helper below in a scratch list, under happy-dom (its unit tests pass) and in Chromium with the real `Undo.tsx` and `Menu.tsx`, and tried the key-press fix and the 5 second limit it asked for. Neither the app nor any browser spec was run._

**What was measured** before that in Chromium, on a page of plain buttons: after a mouse press the button holds focus but doesn't match `:focus-visible`; after Enter it does, also when the button was clicked before; focus set by script right after the focused button is removed lands, shows a ring, and scrolls a far target into view; `focus()` on a button in a closed `<details>` does nothing. The app itself was only read, not run.

### What is decided

1. **One helper file, `src/components/HandOn.tsx`.** Focus moves when the row leaves the page, not when the save is answered: the leaving control finds its neighbours just before React removes it, and focuses one just after.
2. **Only a keyboard press moves focus.** The test is `:focus-visible` on the control that leaves. After a mouse or finger press nothing takes focus, so nothing scrolls and no ring shows (AC-4). Revised after the browser walk: the last press must also not be a pointer's, since a button reached by keyboard keeps its ring through a mouse press.
3. **Undo puts focus on the row that came back**, as *Finished* does today and as TASK-419 and TASK-420 ask. It never takes focus from where you moved it while the page was being read again.
4. **With no row left**: the selected tab on Status, the open view's chip on the watch list, the page's `h1` in a franchise and on the dashboard, *Their other work*'s heading on a person's page.
5. **After *Find their other work*** focus goes to the first *Add* (TASK-419 AC-4 asks the same of a search), or to the heading when there is none.
6. ***↑ Up* and *↓ Down* need no helper.** Their row stays, and React gives focus back after it reorders keyed rows. Once the row is a component of its own, that is enough.
7. **A franchise takes the next press once the new order is drawn.** Today `busy` clears when the save is answered, before the page is read again, so a quick second press sends the old position. A press in between does nothing, as during the save today.
8. **A held Enter doesn't act on the next row**, as on *Finished* today.

### Steps

1. **Tests first** (see *Test strategy*): write them, run them, and see them fail for the reason given.

2. **`src/components/HandOn.tsx`** (new). Its shape; the comments may be reworded:

   ```tsx
   "use client";

   import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type KeyboardEvent, type RefObject } from "react";

   /** A kind of control that can leave with its row. Always a module constant, never made while rendering. */
   export type HandOnTo = {
     /** The rows' same control: drawn as `data-hand-on`. */
     kind: string;
     /** Where focus goes when no row is left: selectors inside `main`, tried in order. */
     rest: string[];
   };

   const CONTROL = "button, a[href]";
   const controlIn = (el: HTMLElement, selector = CONTROL) =>
     el.matches(selector) ? el : el.querySelector<HTMLElement>(selector);

   /** Where focus could go when `left` leaves: the peers after it, then those before it, nearest first. */
   export function places(peers: Iterable<HTMLElement>, left: HTMLElement): HTMLElement[] {
     const after: HTMLElement[] = [];
     const before: HTMLElement[] = [];
     for (const el of peers) {
       if (el === left) continue;
       (left.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING ? after : before).push(el);
     }
     return [...after, ...before.reverse()];
   }

   /** What the keyboard is on: null after a mouse or finger press, or when nothing has focus. */
   function byKeyboard(): HTMLElement | null {
     const el = document.activeElement;
     return el instanceof HTMLElement && el !== document.body && el.matches(":focus-visible") ? el : null;
   }

   const nothingFocused = () => !document.activeElement || document.activeElement === document.body;

   /** What an Undo is about to draw again, and what had focus when it ran. It lapses after 5 seconds: a row that
    * never left uses nothing up, and mustn't take focus on a later visit. */
   let expected: { id: string; held: HTMLElement | null; until: number } | null = null;

   /** Whether the last press was a key's. An Undo in the toast (F6) can leave nothing focused, when the row that had
    * focus before it is gone: focus still has to come back then, and only then. */
   let keyed = false;
   if (typeof document !== "undefined") {
     document.addEventListener("keydown", () => { keyed = true; }, true);
     document.addEventListener("pointerdown", () => { keyed = false; }, true);
   }

   /** Call once an Undo has been answered, as the page is read again: the control with this id takes focus when it is drawn. */
   export function comesBack(id: string) {
     const held = byKeyboard();
     expected = held || (keyed && nothingFocused()) ? { id, held, until: Date.now() + 5000 } : null;
   }

   /** Takes the focus `comesBack` promised, when the element is drawn or becomes `id`. */
   export function useArrival(id: string, ref: RefObject<HTMLElement | null>, selector?: string) {
     useLayoutEffect(() => {
       if (expected?.id !== id || !ref.current) return;
       const { held, until } = expected;
       expected = null;
       if (Date.now() > until) return;
       // You moved on while the page was read: focus stays with you.
       if (!nothingFocused() && document.activeElement !== held) return;
       const to = controlIn(ref.current, selector);
       to?.focus();
       // A closed <details> can't focus what it holds: its summary takes it.
       if (to && document.activeElement !== to) to.closest("details")?.querySelector("summary")?.focus();
     }, [id, ref, selector]);
   }

   function useHandOn<T extends HTMLElement>(id: string, to: HandOnTo) {
     const ref = useRef<T>(null);
     useArrival(id, ref);
     useLayoutEffect(() => {
       const el = ref.current;
       if (!el) return;
       // React runs this before it takes the element off the page, so focus is still on it.
       return () => {
         const held = byKeyboard();
         if (!held || !el.contains(held)) return;
         const main = el.closest<HTMLElement>("main") ?? document.body;
         const next = places(main.querySelectorAll<HTMLElement>(`[data-hand-on="${to.kind}"]`), el);
         queueMicrotask(() => {
           // Still here (StrictMode runs effects twice), the whole page went, or something else took focus.
           if (el.isConnected || !main.isConnected || !nothingFocused()) return;
           const row = next.find((n) => n.isConnected);
           let target = row ? controlIn(row) : null;
           for (const s of to.rest) target ??= main.querySelector<HTMLElement>(s);
           // An Undo pressed before the row had gone still finds its way back.
           if (expected?.held === held) expected.held = target;
           target?.focus();
         });
       };
     }, [to]);
     return ref;
   }

   /** A held Enter would go on to act on the row focus lands on next. */
   const oncePerPress = (e: KeyboardEvent) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };

   type HandOnProps = { focusId: string; to: HandOnTo };

   /** A row's button that may leave with its row. */
   export function HandOnButton({ focusId, to, ...props }: HandOnProps & ComponentPropsWithoutRef<"button">) {
     const ref = useHandOn<HTMLButtonElement>(focusId, to);
     return <button type="button" onKeyDown={oncePerPress} {...props} ref={ref} data-hand-on={to.kind} />;
   }

   /** The same round a control that keeps its own ref (a row's ⋯ `Menu`). */
   export function HandOn({ focusId, to, ...props }: HandOnProps & ComponentPropsWithoutRef<"span">) {
     const ref = useHandOn<HTMLSpanElement>(focusId, to);
     return <span onKeyDown={oncePerPress} {...props} ref={ref} data-hand-on={to.kind} />;
   }
   ```

   - The file's doc comment says how to use it: the constant, `focusId`, `comesBack` in the Undo, and `tabIndex={-1}` on a heading named in `rest`. TASK-419 and TASK-420 build on it.
   - Two components and not an exported hook, on purpose: the effect must mount with the element. `TitleViewMenu` can draw nothing first and its ⋯ later, and a hook called there would miss it.
   - `comesBack` runs after the Undo's request is answered. A refused Undo rejects before it, so it leaves nothing waiting; `until` covers an Undo whose row had never left.

3. **`src/components/FinishBook.tsx`**: `const FINISH: HandOnTo = { kind: "finish-book", rest: ["#tab-inflight"] }`. The button becomes `<HandOnButton focusId={`finish:${bookId}`} to={FINISH} className="btn sec sm finish-book" …>`. `refocus`, `moveFocus`, the effect, `button`, `redraw`, `onSaved` and the `onKeyDown` go. `onUndone` becomes `() => { comesBack(`finish:${bookId}`); busy.current = false; }` (`useBookWrite` calls it after the answer and before the refresh). Rewrite the doc comment's second paragraph: focus moves when the row leaves, and only after a keyboard press.

4. **`src/components/WatchMarkButton.tsx`** (Status rows and the dashboard's *Also* rows): `const MARK: HandOnTo = { kind: "watch-mark", rest: ['[role="tab"][aria-selected="true"]', "h1"] }`, and

   ```tsx
   const id = `mark:${"seasonId" in mark.target ? mark.target.seasonId : mark.target.titleId}`;
   // Undo brings the row back, or this row's own season: focus goes to it.
   const back: MarkUndo = {
     fail: undo.fail,
     push: (e) => undo.push({ ...e, undo: async () => { await e.undo(); comesBack(id); } }),
   };
   ```

   Pass `back` to `markWatched` in place of `undo`. `src/lib/watch-mark.ts` doesn't change: the thumb bar uses it too. `e.undo()` asks for the refresh just before `comesBack` runs, which is safe, since a refresh is never drawn in the same tick. A show with another season keeps its row and its button, and only the season in it changes. `test/rebalance-closed.test.tsx` looks for `<WatchMarkButton ` in `WatchNow.tsx`: that file isn't touched. The dashboard's `h1` has `tabIndex={-1}` already.

5. **`src/components/FranchiseTree.tsx`**:
   - Lift `Row` and `GroupHead` to module level, as `TreeRow` and `GroupHead` (SA-83). `TreeRow` takes what it read from the closure as props: `t`, `siblings` (`placed(group)`), `drawn`, `chronological`, `isUnplaced`, `editing`, `busy`, `from` (`holder.get(t.franchiseId)`), `onWrite(t, verb)`. Move `placed` to module level. What it draws doesn't change.
   - Three constants, kinds `fr-place`, `fr-unplace` and `fr-remove`, each `rest: ["h1"]`. Both *Place it* buttons, *Unplace* and *Remove* become `HandOnButton`s, with ids like `` `fr-place:${t.franchiseId}:${t.id}` ``. Keep every class as it is: `.fr-place` has a style, so the edit mode's *Place it* doesn't get that class. *↑ Up* and *↓ Down* stay plain buttons.
   - `Verb` gains `back?: string`, the id its Undo returns to, set on those three. The undo becomes `await undoFranchiseChange(res.body.change); if (verb.back) comesBack(verb.back); startRefresh(() => router.refresh());`.
   - `const [refreshing, startRefresh] = useTransition();`, both refreshes go through `startRefresh`, and `const held = busy || refreshing` replaces `busy` in `write`'s guard and in the rows (`src/components/WatchWrite.tsx` is the pattern).
   - Removing the last title replaces the tree with an empty slate, and focus goes to the `h1`. Its Undo draws the tree again with edit mode off, so there is no *Remove* to return to and focus stays on the `h1`. That is meant.

6. **`src/app/watch/franchise/[id]/page.tsx`**: `tabIndex={-1}` on `<h1 className="fr-title">`.

7. **`src/components/WatchViews.tsx`**:
   - `const CHIP = '.view-chips [aria-current="true"]';`, `const MORE: HandOnTo = { kind: "row-more", rest: [CHIP] }`, `const PUT_BACK: HandOnTo = { kind: "put-back", rest: [CHIP] }`.
   - `useTitleWrite`'s `write` takes one more argument, `back: string | null`. Its undo calls `comesBack(back)`, when there is one, between `undoChange` and `router.refresh()`. *Add to view…* passes null, since its row stays.
   - `TitleViewMenu`: `<span className="row-more">` becomes `<HandOn focusId={…} to={MORE} className="row-more">`, id `` `more:${current?.id ?? "list"}:${titleId}` ``. *Remove from this view* passes that id. `Menu` puts focus on the ⋯ before it runs an item, so the ⋯ is what holds focus when the row leaves. `Menu.tsx` doesn't change.
   - `PutBack`: a `HandOnButton`, id `` `put-back:${current.id}:${titleId}` ``, passed to `write`. When the last one is put back the `<details>` goes. Its Undo draws it closed, so focus lands on its summary, *Removed from this view*.
   - `ViewsRow`: a ref on `.view-chips`, and `useArrival(current ? `view:${current.id}` : "views:all", row, current ? ".view-more" : '[aria-current="true"]')`. `remove` calls `comesBack("views:all")` just before `router.push(WATCH_LIST_PATH)`, and `` comesBack(`view:${view.id}`) `` in its undo just before that push. So *Delete* ends on *All* and its Undo on the view's ⋯, whether Next keeps the page or draws a new one.

8. **`src/components/PersonOtherWork.tsx`**:
   - `const HEADING = ".person-other > h2";`, `const ADD: HandOnTo = { kind: "other-add", rest: [HEADING] }`, `const FIND: HandOnTo = { kind: "other-find", rest: ['.person-other [data-hand-on="other-add"]', HEADING] }`. The `h2` gets `tabIndex={-1}`.
   - *Find* becomes a `HandOnButton` with id `other-find`; *Add* one with id `` `other-add:${r.role}-${r.id}` ``. The add's undo calls `comesBack` with it just before its `setAdded`.
   - A title credited in two roles has two rows, and both leave together. `places` skips the twin because it is no longer on the page.

9. **`docs/04-design.md` § 10**, one sentence at the end of the paragraph *Focus returns where it came from*:

   > A list keeps the keyboard's place too (6.106): when a press made with the keyboard takes its own row away, focus goes to the next row's same control, else to the one before, else to the list's heading or tab, and Undo returns it to the row that came back; a mouse or finger press moves no focus (`src/components/HandOn.tsx`).

10. `/verify` with the changed specs, then the **Check:**'s Watch clauses as written.

Nothing is redrawn, so `design/mockups.html` and `globals.css` don't change.

### Files

| File | Why |
|---|---|
| `src/components/HandOn.tsx` | New: the helper |
| `src/components/FinishBook.tsx`, `FranchiseTree.tsx`, `WatchMarkButton.tsx`, `WatchViews.tsx`, `PersonOtherWork.tsx` | Steps 3 to 8 |
| `src/app/watch/franchise/[id]/page.tsx` | `tabIndex` on the `h1`. **Not in *Files likely touched*** |
| `docs/04-design.md` | One sentence |
| `test/hand-on.test.tsx` | New: unit tests |
| `test/e2e/franchise.spec.ts`, `watch-status.spec.ts`, `watch-views.spec.ts`, `person.spec.ts` | Keyboard, refused and mouse tests |
| `test/e2e/watch-dashboard.spec.ts`, `test/e2e/status.spec.ts` | The *Also* row, and *Finished* after decision 2. **Neither is named in *Verification*** |
| `docs/tasks/TASK-419-*.md`, `docs/tasks/TASK-420-*.md` | The follow-up notes, at close-out |
| `src/components/ThumbBar.tsx`, `src/components/MarkButton.tsx` | Added at review: the Watch dashboard's own mark leaves with the last title in Now, and AC-1's *marking a season* covers it |

**Level 3**: `src/components/**`, `src/app/**`, `test/**`, `docs/**`. No route, schema, migration, dependency or workflow. If the work turns out to need one, stop: it is the owner's.

**Size.** Eight files besides the tests, at the limit that asks for a split. The helper is unproven without its callers, and each caller's change is small, so it stays whole.

**Test-audit findings:** none open on these files. `E3-franchise-verbs` in `docs/review/test-audit.md` already has its `Fixed:` line.

### Test strategy

Browser tests carry the spec's `ONCE` tag. Put focus on a control with `locator.focus()` and press with `page.keyboard`: `locator.click()` is a mouse press. Undo by `Control+z`, and twice in `franchise.spec.ts` by F6 and Enter: once after the row has gone, and once with F6 pressed before it goes (hold the page's refresh back with `page.route` on its RSC request, press F6 when the toast shows, let the refresh through, then Enter on *Undo*). Wait for the row to leave or come back before you check focus. All of these fail before, unless the table says otherwise.

| AC | Test |
|---|---|
| AC-5 | `test/hand-on.test.tsx` (happy-dom). `places`: next row first, the row before for the last, empty for the only one. Then a small keyed list of `HandOnButton`s in a `<main>` with a heading, rendered with `act`: remove the focused row and focus is on the next; the last, on the one before; the only one, on the heading; a row without focus, and focus stays put. `comesBack`: the row drawn again takes focus; not when focus has moved to another control since; with nothing focused, it does after a `keydown` and doesn't after a `pointerdown`; not once 5 seconds have passed (fake time). An Undo before the row has gone still returns to it. `<HandOn>` round a button focuses the button. A repeated Enter is prevented, the first one and a repeated ArrowDown are not. Under `StrictMode`, mounting moves nothing. Fails before: there is no such file. happy-dom treats `:focus-visible` as `:focus` and `el.click()` doesn't focus: call `focus()` first |
| AC-1 moving, AC-2 | `franchise.spec.ts`: add `SHOW` to `SAGA` as release 4. In edit mode focus its *↑ Up* and press Enter three times, waiting for the new order after each: focus is on that same button each time, with no Tab, and it ends first. A fourth Enter changes nothing in the database and focus stays. Undo of a move leaves focus there. One press of *↓ Down* on another title keeps its focus |
| AC-1 placing, removing | `franchise.spec.ts`, `SHOW` in `SAGA` unplaced: *Place it* on Three goes to Show's; Undo returns to Three's; placing both ends on the `h1`; Undo returns to the last placed one's. In edit mode *Unplace* goes to the next *Unplace*, and Undo returns. *Remove* goes to the next, from the last row to the one before, and from the only title to the `h1` with the empty slate drawn; the Undo of that one draws the title again with focus still on the `h1` |
| AC-1 marking a season | `watch-status.spec.ts`: marking Andor's S2 leaves focus on *Mark S3 watched, Andor*, and Undo on *Mark S2 watched, Andor*; this one **passes before**, since the row stays, and guards the new code. Marking Sinners goes to the row before (Andor's *Mark S2 watched*; Severance has no verb), and Undo returns. With Andor's title deleted before `goto`, marking Sinners ends on the *In flight* tab, and Undo returns. `watch-dashboard.spec.ts`: with Mr. Robot leading, as in the existing *Also* test, marking Andor's S2 takes its row away (that spec's Andor has two seasons) and focus ends on the `h1`; after Undo it is on *Mark S2 watched, Andor* |
| AC-1 a view | `watch-views.spec.ts`: *Remove from this view* goes to the next row's ⋯, and Undo returns to the title's; removing the only title ends on the view's chip. *Put back* with two removed goes to the other; with one, to the chip, and its Undo to the summary. *Delete view* ends on *All*, and its Undo on the view's ⋯. Open the ⋯ with Enter and choose with the arrows |
| AC-1 other work | `person.spec.ts`: a stub with two films, one of them in two roles. Enter on *Find their other work* goes to the first *Add*; adding goes to the next title's *Add*, never the twin's; Undo returns; adding the last ends on the heading. A stub with no result ends on the heading |
| AC-3 | In each of the four Watch specs: refuse the write (`route.abort()`, or a 409) and press by keyboard. The error toast shows and focus is on the button pressed, or on the ⋯ for a menu's item. This **passes before** for the buttons that stay, and fails before in the franchise, whose rows are rebuilt |
| AC-4 | In `franchise.spec.ts` (*Remove*), `watch-status.spec.ts` (Sinners) and `watch-views.spec.ts` (*Put back*): use a low viewport (390 × 400), make the page long enough that losing a row can't move it (`page.addStyleTag({ content: "main{padding-bottom:1200px}" })`), scroll so the button is in the middle, and press with the mouse. Once the row is gone, `scrollY` is the same and `document.querySelector(":focus-visible")` is null. It **passes before**: it guards the new code. Prove it by taking the `:focus-visible` check out for one run |
| held Enter | `watch-status.spec.ts`: `keyboard.down("Enter")`, wait for the row to go, `keyboard.down("Enter")` again (Playwright sends it as a repeat), `keyboard.up`. One POST was sent. It **passes before**, since focus falls to nothing today: prove it by taking `oncePerPress` out for one run |
| Existing test | `franchise.spec.ts`, *Edit order: move a title, place the unplaced one…*, waits only for the database after each Undo and then clicks. With decision 7 a click during the refresh does nothing, so wait for the screen too: story order Two, One after the first Undo, and `[data-group=unplaced]` visible after the second |
| *Finished* | `status.spec.ts`: its keyboard tests stay as they are and must pass: next row, row before, Undo, the tab. In *AC-1/AC-2: a Reading row finishes today…* the press and its Undo are mouse clicks, and the line after that Undo expects focus on the restored button: it becomes `toBeVisible()` (decision 2) |
| AC-6 | The floor tests in the four Watch specs already draw the changed screens at all six `ui.viewports`, light and dark, and must pass unchanged. In `franchise.spec.ts`, one shot of the handed-on focus in edit mode at each width |

Also run `test/watch-taps.test.tsx`, `test/failure-lines.test.tsx`, `test/rebalance-closed.test.tsx` and `test/module-boundaries.test.ts`: they render or read these components and must pass unchanged. *Mark watched pressed twice (API-4)* in the first needs a second press before the refresh, so don't hold `WatchMarkButton` while the page is read again.

### Risks

- **The leaving effect relies on React running a layout effect's cleanup before it removes the element.** React 19 does. The unit test proves it here, and would catch a change.
- **A row that isn't kept but drawn afresh** by a refresh would send focus to the `rest` target. Every list here has keys. If a browser test shows it, find the missing key; don't search the list again after the commit.
- **The watch list's own JS is near its ceiling** (`scripts/perf/budget.json`). The helper is about 1 kB before compression. If Lighthouse says it is over, make the helper smaller; a ceiling is raised only by a decision.
- **Lint**: `react-hooks` with zero warnings. If it objects to `expected` being set in an effect, note that `FinishBook` sets a module variable in one today.

### Judgment calls (for the PR)

- Undo returns to the row that came back, not to the row after it.
- *Finished* on In flight no longer moves focus after a mouse or finger press.
- Where focus goes with no row left: decision 4, and the first *Add* after *Find*.
- In a franchise a press does nothing until the last one's new order is drawn.
- The dashboard's own mark (bar and header) was first left to TASK-420; the second spec review showed AC-1 covers it, so it hands on to the page's heading here.

## Review log

_Filled by /implement-task. One line per round._

- Plan check, 2026-12-31, by an agent that didn't write it, at `73d8e9f5`: holds with corrections, all taken in. Undo from the toast when the row had already gone left focus on nothing; an Undo whose row never left could take focus later; two tests pass before the change; three facts about fixtures; one existing test to steady; the dashboard's bar became a follow-up.
- Specs R1 101 PASS, 1 FAIL (watch-views, mouse *Put back*: the browser's scroll anchoring moved the page as the title came back above; the test turns it off, and the three mouse tests now also assert nothing has focus) → 5 PASS.
- Guard tests proven: with the `:focus-visible` check and `oncePerPress` taken out, the three mouse tests and the held Enter one failed (4 of 4); restored.
- Verify R1 PASS (tsc, lint, `test:no-e2e`). Pushed as e0eb09ee, PR #748.
- Spec R1 CHANGES REQUIRED (the § 10 sentence sat mid-paragraph, against plan step 9) → moved to its end; docs only, so spec-reviewer isn't re-run for it.
- Audit R1 PASS; four assertions it found too weak were tightened.
- UI R1 PASS (phone-390, desktop-1280) with three notes: a mouse press on a button already showing the keyboard's ring moved focus (fixed, test first); the toast can cover the handed-on button on a phone, and a finger tap on the toast's Undo goes to *+ Add* (see *Follow-ups*).
- Verify R2 PASS (tsc, lint, `test:no-e2e`). Pushed as 05196c56.
- Spec R2 and close-out check CHANGES REQUIRED (AC-1: the dashboard's own mark still dropped focus, which the task's round 1 and the plan had left to TASK-420) → fixed here with two browser tests that failed first; one re-check → APPROVE.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
