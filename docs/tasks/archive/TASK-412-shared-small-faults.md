---
id: TASK-412
title: 6.100 Small faults on the shared screens
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: 8cdbec2a
---

# TASK-412 — 6.100 Small faults on the shared screens

## Goal

Settings, the Inbox and the lists' menus behave: focus stays, buttons stay reachable, and messages don't pile up.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.100 (M21; screen audit, batch R). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Every screen*, *Inbox* and *Settings*, checked on `main` at `ef0dad9f`:
  - SA-54: `ChipMenu.tsx`'s choices that are links call `setOpen(false)`; the ones that are buttons call `close()`, which returns focus. **Reaches every list with a *Sort* or filter menu, and the icon rail's medium menu**, where the link leaves for another screen: decide there on purpose. The new page may draw a new button, so a call before the navigation may not be enough.
  - SA-98: the *Undo* notice (`.toast-region`) comes up over the row whose *+* was pressed (`SuggestAuthorYearsSetting.tsx`). Leave room or scroll the row clear; **the plan names one.**
  - SA-51: `.stepper-wrap` has `min-width:0`, so its stepper spills over the gap.
  - SA-50: `.settings .frow .btn` has no `margin-left:auto`.
  - SA-57: the rule that makes an Inbox row's button 44px on a phone names four rows and leaves out `.parked-review`. Match them all, `.row.note`, not a fifth name.
  - SA-99: `Capture.tsx` clears `error` when the text changes, and not `failed`.
- TASK-371 lists `Capture.tsx`; TASK-263 adds an Inbox row, which the SA-57 rule must also catch.
- *From TASK-419 (6.106, PR #749):* the same fault as SA-57 on comics, seen in the UI walk on a phone: a queue row's ⋯ is 32×32, where the other lists' `.rowmenu-btn` is 44px, and an issue search's *Add* is 34px tall. Both are over the 24px floor and under the 44px asked of icon and primary buttons.
- *From TASK-389 (6.84, PR #756):* SA-92 (`docs/review/screen-audit.md` § *Every screen*) also saw focus left on nothing after *Try again* on a page, and 6.106 finished without that. Open question for this task's plan: when the page comes back after a press with the keyboard, does its heading take focus?
- *From TASK-400 (6.90, PR #759):* pressing the mouse on a sheet's plain text leaves focus on `body`, outside the sheet, so Esc isn't heard until Tab brings focus back; on a sheet still loading Tab can't, so Esc stays unheard. Seen at 390 and 1280px on *Finish this series* (`Sheet.tsx`) and on the book sheet (`RouteSheet.tsx`). `useSheetFocus` in `Sheet.tsx` is the handler both share; a focusable dialog element is a likely fix, not tried. Open question for the plan: does this task take it?
- *From TASK-410 (6.98, PR #761), open question for the plan:* more controls still have a `--rule-2` outline, against D-71: *Reorder*, *All N* and ‹ › in a slot's heading (`.slot-head .btn`), and the genre row's arrows (`.genre-arrow span`). Fix them here or leave them? No Check names them.
- *From TASK-410 (6.98, PR #761), open question for the plan:* on a run's page the *Resume …* button (`.btn.sm.resume`, `IssueRow.tsx`) draws its text at the top of its box, seen at 1280px. Take it here?
- *From PR #761*, for a plan that touches `globals.css`: `test/control-states.test.ts` refuses a `border` on a secondary or icon button under `.actionbar`, `.headverbs` or `.shelf`, and on any badge but `.status-toggle`. A new browser spec needs its time in `test/e2e/shard-times.json`, or `test/e2e-shards.test.ts` fails.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `settings`, `capture`.
- *Settled in the lanes PR, so don't ask again:* SA-98: the row scrolls clear of the notice.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: choosing a sort with Enter on
Progress, the Library and the watch list leaves focus on that list's *Sort*
button; *Download* is at the row's right edge; no Settings label touches its
stepper; pressing *+* twice on *Suggest authors read in the past* counts twice
with no scrolling; every Inbox row's button is 44px tall on a phone; after a
note fails to save, clearing the box and pressing *Save* shows one message.
- [x] AC-2: Esc on an open menu still returns focus, and a mouse choice leaves no focus ring where none was before.
- [x] AC-3: The notice still shows its *Undo* for its full time, and *Undo* puts the number back.
- [x] AC-4: Given a note that failed to save, typing one more letter removes *Couldn't save it…*, and the note's text stays.
- [x] AC-5: The changed parts meet the UX floor (`docs/04-design.md` § 10): targets, focus, contrast; screenshots at each `ui.viewports` width.

## Out of scope

- Focus after a save (roadmap 6.106).
- Settings in two columns on a tablet (roadmap 6.101).
- The notice's place on other screens.

## Files likely touched

- `src/components/ChipMenu.tsx`, `src/components/Capture.tsx`, `src/components/SuggestAuthorYearsSetting.tsx`
- `src/app/globals.css`

## Verification

- Automated: `test/inbox.test.tsx`, `test/suggest-author-years-setting.test.tsx`, `test/e2e/progress.spec.ts`, `test/e2e/library-sort.spec.ts`, `test/e2e/settings.spec.ts`.
- Manual: on Progress, open *Sort* with the keyboard and choose → expected: focus is still on *Sort*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- An issue search's *Add* (`IssueSearch.tsx`, which TASK-391 doesn't list) is 34px tall on a phone, under the 44px asked of icon and primary buttons; seen by TASK-419 (6.106, PR #749). Does TASK-391 take it? → docs/tasks/TASK-391-comics-small-faults-lists.md § Context
- A queue row's ⋯ is 32×32 on a phone, seen with it → not tracked: already tracked in roadmap 6.34, whose Check covers the comics queue
- Pressing the mouse on a sheet's plain text leaves focus on `body`, so Esc isn't heard until Tab brings focus back, and never on a sheet still loading; seen by TASK-400 (6.90, PR #759). `useSheetFocus` in `Sheet.tsx` is shared with `RouteSheet.tsx`; a focusable dialog element is a likely fix, not tried. Does TASK-436 take it? → docs/tasks/TASK-436-sheet-inside-laptop-window.md § Context
- After *Try again* on a page, pressed by keyboard, focus is on nothing (SA-92's last part). Add a roadmap item so that the page's heading takes it? It reaches every `error.tsx` → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- A run page's *Resume …* draws its text at the top of its box → not tracked: already tracked in TASK-392 (AC-2)
- The Inbox's capture *Save* is 33.5px tall on a phone, beside rows whose buttons are now 44px; seen in the UI walk. Does 6.34's plan give it the larger hit area? → docs/05-roadmap.md § 6.34
- *Resolve* open on a note squeezes its title into a narrow column; seen in the UI walk → not tracked: already tracked in TASK-401 (AC-5)
- For the next Settings task: rows keep their control at the right edge, clear of the label, and a test holds it → docs/tasks/TASK-413-settings-on-a-tablet.md § Context
- For the next Inbox note task: every note's buttons are 44px on a phone already → docs/tasks/TASK-425-remove-a-note.md § Context

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `8cdbec2a` on Opus, to be built by another session from this text alone.
Find each place by its text; line numbers are `8cdbec2a`'s. Facts marked *(measured)* were seen in a throwaway browser test.

**What is wrong today**

- *SA-54:* in `ChipMenu.tsx` and `nav/MediumMenu.tsx`, a choice that is a link calls `setOpen(false)`, so the focused link is
  removed and focus falls to `body` *(measured on Progress, the Library, the watch list and the icon rail)*. The button that
  opened the menu is the same element after the new page draws, so focusing it at the press is enough; after a mouse press it
  then has focus without `:focus-visible`, so no ring *(measured, all four)*.
- *SA-98:* the save goes out 500 ms after the last press, then the notice comes up. At 390 × 844, on the page as it opens, the row's + is
  under it: a mouse press there hits the notice. At 360 the row runs past the window's end. At 412px and wider nothing is covered *(measured)*.
- *SA-51:* at 360px the label's words end 2.5px from the stepper; every other row has 33px or more *(measured)*.
- *SA-50:* *Download* ends 107 to 419px short of where the steppers end, 14px (the row's padding) from the row's edge *(measured)*.
- *SA-57, SA-99:* as the Context says.

**Steps**

1. **Tests first** (*Test strategy*). See each new one fail on the unchanged code for its reason, except those marked *guard*.
2. **`src/components/ChipMenu.tsx`:** the `<Link>` choice's `onClick={() => setOpen(false)}` becomes `onClick={close}`. Leave
   the Tab and outside-press paths: they must not take focus back. In the doc comment, say that every choice, link or button,
   closes the list and returns focus to the chip, which stays when the page behind it changes.
3. **`src/components/nav/MediumMenu.tsx`:** add the same `close()` (`setOpen(false); trigger.current?.focus();`), and use it
   for Esc and for the link's `onClick`. Update the doc comment: a choice gives focus back too, on purpose, since the rail
   stays while the screen beside it changes.
4. **`src/components/Capture.tsx`:** the textarea's `onChange` also clears `failed` (`if (failed) setFailed(null)`), and
   `save()`'s blank-note branch calls `setFailed(null)` before it returns. Changing the *Kind* clears nothing.
5. **`src/components/SuggestAuthorYearsSetting.tsx`:** scroll the row clear once a save's notice is up. This was tried and works at
   all six widths *(measured)*:
   ```tsx
   const row = useRef<HTMLDivElement>(null);
   const [saves, setSaves] = useState(0);
   // in onSaved, straight after undo.push(...), with nothing awaited between them:
   setSaves((n) => n + 1);

   useEffect(() => {
     const el = row.current;
     if (saves === 0 || !el) return;
     const { top, bottom } = el.getBoundingClientRect();
     if (bottom > 0 && top < window.innerHeight) el.scrollIntoView({ block: "nearest" });
   }, [saves]);
   ```
   with `ref={row}` on the `.suggest-years-row` div.
   - **It must be `useEffect`, not `useLayoutEffect`:** `UndoProvider` sets `--toast-clear` in its own layout effect, which
     runs after a child's layout effects. The two state changes land in one commit, so this effect runs after both.
   - `block: "nearest"` moves nothing when the row is already clear. The bounds check leaves the page alone when you have
     scrolled the row away since the press. No `behavior: "smooth"`.
   - Add a line on it to the doc comment (6.100, SA-98). `Undo.tsx` and `useSettingsSave.ts` don't change.
6. **`src/app/globals.css`:**
   - Line 657: add `.suggest-years-row` to the selector `[data-hand-on],[data-hand-on] button{scroll-margin-bottom:…}`, and
     name it in the comment above. Without this the scroll stops at the bottom bar, under the notice.
   - Line 2399, `.settings .frow .btn`: add `margin-left:auto`.
   - After line 2414 (`.settings .stepper{margin-left:0}`): add `.settings .stepper-wrap{flex:0 0 auto}`, so the label wraps and the stepper
     keeps its width. Leave the shared `.stepper-wrap` (2412) alone: the plan's recipe editor and the sheets use it.
   - Line 2370, the phone rule that names four rows: it becomes, in the same `@media (max-width:767px)`,
     `.row.note .btn,.resolve-pick .chip{min-height:44px}` and `.row.note .sk-btn{height:44px}` (the loading row's grey button).
     Rewrite the comment: every row, so a new one needs no name here. **Move this media block below `.resolve-pick .chip`
     (2373) and `.sk-btn` (2384):** it ties with `.resolve-pick .chip` and the later rule wins. Keep `min-height:32px` in the base `.row.note .btn`
     and `.resolve-pick .chip`: `test/inbox.test.tsx` pins both, and they are the size from 768px.
   - Line 2600, `.slot-head .btn`: take out `border-color:var(--rule-2)`; every button there is `.btn.sec`, whose own border is
     `--faint-deco`. Line 1919, `.genre-arrow span`: `var(--rule-2)` becomes `var(--faint-deco)` (D-71). Its
     hover rule (1924) only set that same colour, so make it `.genre-arrow:hover span{background:var(--sunk)}`, as `.iconbtn`'s hover is.
7. **`design/mockups.html` § `capture`:** in its two **phone** frames, add `style="min-height:44px"` to the eight row buttons
   without it: *Review parked items* (9346, 9498) and *Resolve* (9358, 9362, 9366, 9502, 9506, 9510), as the rows beside them have.
   Not the tablet or desktop frames. Edit within the lines, so none moves, then run `npm run mockups:index` and commit its output if it
   changed. § `settings` already draws *Download* at the edge.
8. Look at Settings, the Inbox and the four menus at 360, 390 and 1280px, and the books, comics and watch dashboards' headings
   at 1280px, light and dark, before the PR.

**Files** (level 3, within `merge: 3`; no schema, stored date, dependency, service, key or sign-in file)

| File | Why |
|---|---|
| `src/components/ChipMenu.tsx` | step 2 |
| `src/components/nav/MediumMenu.tsx` (*not in "Files likely touched"*; the Context asks the plan to decide it) | step 3 |
| `src/components/Capture.tsx`, `src/components/SuggestAuthorYearsSetting.tsx` | steps 4, 5 |
| `src/app/globals.css` | step 6 |
| `design/mockups.html` (*not listed*; `ui.redrawFiles`), `design/mockups-index.md` only if the script changes it | step 7 |
| `test/inbox.test.tsx`, `test/suggest-author-years-setting.test.tsx`, `test/control-states.test.ts` | unit tests |
| `test/e2e/`: `progress`, `library-sort`, `watch-list`, `shell`, `settings`, `parked-review` `.spec.ts` | browser tests, in specs that exist: a new spec file would need its time in `shard-times.json` |
| at close-out: this file, the roadmap and task list ticks, TASK-391, TASK-436, `docs/OWNER-CHECKLIST.md` | *Follow-ups* |

**Test strategy.** Each new browser test is tagged `ONCE` (`@at-w390-light`) and sets its own sizes with
`page.setViewportSize`. Widths below mean 360 × 780, 390 × 844 and 1280 × 800 unless it says more. Run only the tests added or
changed: `node scripts/test-files.mjs <spec> -- --project=w390-light -g "6.100"`, so put *6.100* in each new title. Three that were
there before need their own `-g`: `shell.spec.ts` *at 1024 the switch names the medium*, `library-sort.spec.ts` *the dropdowns
open by Enter*, and `settings.spec.ts` *the loading state draws the loaded rows* (step 6 narrows a label at 360px; it allows 2px).

A test that loops over widths starts with `test.setTimeout(180_000)`: the default is 30 s. The helpers check only the theme
set in a test with an `@at-` tag, so set each with `page.emulateMedia({ colorScheme, reducedMotion: "reduce" })`; reduced
motion because colours fade for 100ms.

| AC | File | Test |
|---|---|---|
| AC-1 *Sort*, AC-2 | `progress.spec.ts` | *6.100: a choice in Sort leaves focus on Sort, with a ring only by keyboard*: at each width, load the page, take `sort` as `main(page).getByRole("group", { name: "Order" }).getByRole("button")`, wait for `hydrated(sort)`, focus it, Enter, End, Enter; wait for the URL and the button's name to change; then the button is focused and matches `:focus-visible`. Load again, choose by mouse: focused, and not `:focus-visible` |
| AC-1, AC-2 | `library-sort.spec.ts` | the same title and steps, with the file's `sort` and `sortList` on `/books/list?q=E2E%20Srt` |
| AC-1, AC-2 | `watch-list.spec.ts` | *6.100: a choice in a filter menu leaves focus on its button, with a ring only by keyboard*: at 360 and 390 *Genre* → *Drama*: Enter, then Enter again, as *Drama* is first and has focus (the button then reads *Genre · 1*); at 1280 *Network: Any* → *HBO*: Enter, End, Enter (then *Network: HBO*). **Hold the button by something that outlives its name:** `page.locator(".wf-chips .chip.dd").first()`, and at 1280 `page.locator(".wf-rail .wf-field .chip.dd").first()`. Both layouts are in the page; only one is shown |
| AC-2 | `shell.spec.ts` | the 1024px medium menu test: after Enter on Comics, `await expect(switchButton(page)).toBeFocused()`. New, *6.100: a medium chosen by mouse gives the switch focus with no ring*, in the same describe (565), where `switchButton` and `menu` are |
| AC-2, Esc (*guard*) | `library-sort.spec.ts`, `shell.spec.ts` | the tests there now: *the dropdowns open by Enter and Space…* and the 1024px one |
| AC-1 *Download*, labels | `settings.spec.ts` | *6.100: each Settings row's control is at its right edge, clear of its label*: at all six `ui.viewports`, with `suggest_author_years` 3 and then 20 stored (*The highest is 20* shows): for each `.settings .frow` with a `.stepper` or a `.btn`, the control's right edge is within 1px of the row's right edge less its `padding-right`, and the words end 11.5px or more before the control (today 2.5px at 360); no sideways scroll. *The control* is the `.stepper` or the `.btn`, **never `.stepper-wrap`**, which is 12px clear even today. *The words* are the furthest right edge of a `Range` on each **text node** in the row's first child: a `Range` on the whole child measures its boxes |
| AC-1 *+* twice, AC-3 | `settings.spec.ts`, in *Suggest authors read in the past (TASK-223)* (its hooks reset the row) | *6.100: + twice counts twice under the notice, and Undo puts the number back*: at all six `ui.viewports`. Load; if the middle of + is outside the window, scroll it in **before** the first press only. Press with `page.mouse.click` at the middle of +'s box, **never `locator.click()`, which scrolls by itself**. Wait for the toast and `toastSettled`; `expect.poll` that `document.elementFromPoint` at the middle of +'s box is inside + (this fails today at 390). Press again the same way: the output reads 5, `storedYears` polls to 5, and the toast says *5 years* and shows *Undo*. Only now hover the toast, which holds its 8 seconds, for AC-5's reads and both themes' screenshots. Press *Undo*: output and stored value are 4, the value before that save. Call `reset()` before each width |
| AC-3 | `suggest-author-years-setting.test.tsx` | *6.100: the row scrolls clear once the notice is up, and the notice keeps its 8 seconds*: stub `scrollIntoView`, and the row's `getBoundingClientRect` as top 600, bottom 680. Nothing is called on the press; after the answer, one call with `{ block: "nearest" }`, made while `.toast` is in the page. *Undo* is there at 7,900 ms and gone by 8,100; a second save in a new render, then *Undo*, makes no further scroll. *6.100: a row scrolled out of view is left alone*: with top −300, bottom −220, no call |
| AC-1 Inbox | `parked-review.spec.ts` | *6.100: every Inbox row's button is 44px on a phone*: `review("monthly", daysAgo(40))`; at 360, 390 and 412 wide every `.notes .row.note .btn` is 44px or taller, and the list holds both *Review parked items* and a *Resolve* (`global-setup.ts` seeds unsure notes). Press one *Resolve*: each choice under it is 44px too. At 768 and 1280 each is 24px or taller. No sideways scroll |
| AC-1 Inbox | `inbox.test.tsx` | *6.100: the 44px rule names no single row*: in `globals.css`, a rule in `@media (max-width:767px)` whose selectors include `.row.note .btn` sets `min-height:44px` and comes after the base rules, and no rule whose selector holds `.row.note.` sets a `min-height` |
| AC-1 one message | `parked-review.spec.ts` | *6.100: a note that failed to save, then cleared, shows one message*: at each width, `page.route("**/api/inbox", …)` answers a POST with 500. Type, *Save*: *Couldn't save it. Your note is still here.* Clear the box, *Save*: only *Write something first* is shown, and `.capture-failed` is gone |
| AC-4 | `inbox.test.tsx` | *6.100: typing after a failed save takes its line away and keeps the text*: the mocked POST answers 500; the line shows and the text stays; one more letter typed, the line is gone and the field holds the new text. *6.100: a save that fails after the box was cleared leaves one message*: type, *Save*, clear the box while the POST is unanswered, answer 500, *Save*: only `#capture-err` shows (this proves the blank-note branch of step 4) |
| AC-5 | the specs above | in the settings, Inbox and menu tests: `expectNoAxeViolations` with the file's list and `contrastFailures`, at 390 and 1280, light and dark. On Settings run axe on the whole page **before the first press**, since a toast over a control counts against `target-size`; with the toast up, run axe on `.suggest-years-row` and on `.toast` only. `screenshot()` of Settings (toast up) and the Inbox at all six `ui.viewports`, light and dark. `control-states.test.ts`: in *no place gives a secondary or icon button a fainter outline*, add `slot-head` to the `place` pattern and let a last compound of `.btn` count under `.slot-head`; and assert `.genre-arrow span`'s `border` is `1px solid var(--faint-deco)` (find it in `rules`: it is inside a media query, which the file's `base()` skips) |

**Test-audit findings:** none. No entry names `ChipMenu`, `MediumMenu`, `Capture` or `SuggestAuthorYearsSetting`. The one for
`globals.css` (`U8-emeter-colour`) is about the meter's colour, a rule this task doesn't change.

**The Context's open questions, answered**

- *Medium menu (SA-54):* focus goes back to the switch. *SA-98:* the row scrolls, as settled.
- *Inbox row from TASK-263:* `.row.note .btn` catches it with no edit.
- *Slot headings' and genre arrows' outlines (TASK-410):* taken here. D-71 already decides the colour, it is two values, and no open task owns it.
- *Queue row's ⋯ and the search's* Add *(TASK-419):* left, for TASK-391, which has the comics queue's faults; the search would be one more file there.
- *Heading focus after* Try again *(TASK-389):* left. It would change every error page (32 `error.tsx`), and no criterion here asks for it.
- *A mouse press on a sheet's text (TASK-400):* left, for TASK-436, which works on the same sheets.
- *The text in* Resume … *(TASK-410):* left. TASK-392 AC-2 is this.

**Risks**

- `.settings .stepper-wrap` must not push a row wide at 360px: the six-width test reads the sideways scroll with the longest reason showing.
- The dashboards' heading buttons get a slightly darker line in CI's screenshots. That is step 6, not a fault.
- A save that **fails** also brings up a notice, with *Retry*, and the row doesn't scroll for it. No criterion asks for it; don't add it.

**Size check:** five source files, each a few lines, and the mockup; the rest are tests, which earlier plans don't count
towards the eight. One **Check:** covers them all, so no split.

**Judgment calls** (copy into the PR)

- The watch list has no *Sort* button, though the **Check:** names one. It is proved there on the filter menus it has, *Genre* on a phone and *Network* at 1280px; they are the same component as *Sort*.
- Choosing a medium in the icon rail's menu returns focus to the switch, not to the new page's heading. By keyboard its *Switch medium* tooltip then shows, as it does after Esc today.
- The 44px rule reaches every note's *Resolve* on a phone and the choices it opens, not only *Parked review*, so those rows are a little taller.
- Two outlines outside the **Check:** are fixed here, under D-71: the buttons in a dashboard's slot headings and the genre row's arrows. On hover an arrow's disc now turns `--sunk`, as an icon button's does, since its old hover colour is its resting one.
- The row scrolls after a save that worked, not after one that failed.

**The checklist's text** (*Follow-ups*, the *Try again* bullet). `test/owner-checklist.test.ts` fails on an open box without its
*after the switch:* line, so place it whole, at the top of the list:

```
- [ ] Add a roadmap item (next free ID in phase 6, with a **Check:** for you to agree) (from TASK-412, 6.100, PR #<n>;
      SA-92's last part): after *Try again* on a page, pressed by keyboard, the page's heading takes focus. Today focus
      is on nothing. It reaches every `error.tsx`
      *after the switch:* only where the keyboard's focus lands; nothing in the final load depends on it
```

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 CHANGES NEEDED (an agent that didn't write it: 2 must fix, 4 should fix, 5 optional; all in the tests' and follow-ups' text) → all settled | Plan check R2 PASS
- Verify R1 PASS (tsc, lint, `test:no-e2e` 8015 passed; the new and touched browser tests in w390-light)
- Audit R1 PASS | Spec R1 APPROVE | UI R1 PASS (390 and 1280px; no data for *Reorder*, the slot headings' arrows or a note's *Resolve* rows)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
