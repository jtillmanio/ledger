---
id: TASK-413
title: 6.101 Settings and Calibre on a tablet, as drawn
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: d3edefae
---

# TASK-413 — 6.101 Settings and Calibre on a tablet, as drawn

## Goal

On a tablet, Settings fits in fewer screens and the Calibre page has its way back where you'd look for it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.101 (M21; screen audit, batch S). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-53 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`: `.settings-2up` becomes two columns from 1024px only.
- Design: `design/mockups.html` § `settings` and `calibre`, the 834px frames. They win on layout and copy.
- Below 1024px the page's groups aren't the desktop's two halves: the frame pairs two groups, not two columns of everything. The plan says how the present markup gives both without repeating a control.
- A choice row stacks by its own width (`.frow-choice`, a container query), so a narrower column is already catered for.
- `src/app/settings/loading.tsx` draws the same layout and changes with it (TASK-330 compares them).
- TASK-263 and TASK-265 change the Calibre page, TASK-270 Settings.
- *From TASK-412 (6.100, PR #764):* a Settings row's button or stepper sits at the row's right edge, its words at least
  12px short of it (`.settings .frow .btn{margin-left:auto}`, `.settings .stepper-wrap{flex:0 0 auto}` in
  `globals.css`). The *6.100* test in `test/e2e/settings.spec.ts` holds that for every row at each `ui.viewports`
  width, so two columns at 768px must keep it.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 768 and 834px, `/settings` has *Reading pace* and
*Appearance* side by side with no sideways scroll, and `/settings/calibre` has
*‹ Settings* above its title, which opens Settings; at 390 and 1280px both are
as today; axe passes.
- [x] AC-2: At 768px every Settings label is whole and no stepper or segmented control is cut.
- [x] AC-3: Tab order on Settings follows what you see, column by column, at 768 and 1280px.
- [x] AC-4: On Calibre at 768px the phrase *every sync run, newest first* is still there, and *Settings* is linked once above the title, not twice.
- [x] AC-5: Both screens meet the UX floor (`docs/04-design.md` § 10): targets, names, contrast; screenshots at each `ui.viewports` width.

## Out of scope

- New settings, or a new order on the phone.
- Marking *Settings* in the navigation on Calibre (roadmap 6.90).

## Files likely touched

- `src/app/settings/page.tsx`, `src/app/settings/loading.tsx`, `src/app/settings/calibre/page.tsx`, `src/app/globals.css`

## Verification

- Automated: `test/e2e/settings.spec.ts`, `test/e2e/calibre-page.spec.ts`, `test/e2e/mockup-tablet.spec.ts`.
- Manual: open Settings on a tablet held upright → expected: *Reading pace* and *Appearance* side by side.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Settings' skeleton is off from the loaded page beyond its columns: measured at `d3edefae` with the flat markup, its first group starts at 80px where the loaded one starts at 120 (768px and up), 186 against 220 (360px); from 768px *Start on*'s row is 66px against 51.5 and *Suggest authors…*' row 80.5 against 62 → docs/tasks/TASK-330-skeleton-comparison-comics-shared.md § Context
- Settings' groups are now flat children of `.settings-2up`: a new row goes in an existing group, and a new group needs a place in both the tablet's grid and the desktop's columns → docs/tasks/TASK-270-artist-genre-screens.md § Context
- Open question for that task's plan: Calibre's 834px frame draws a run's sections as shaded bands and has no *Sync runs* heading; the app has the heading and no bands at every width, and nothing says whether the tablet should differ → docs/tasks/TASK-411-calibre-page-words.md § Context
- Candidate decision: a width that shows groups in another order than the markup places them with CSS grid and `reading-flow`, which Safari and Firefox don't have → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- The Settings frames also draw rows the app doesn't have (*Theme*, *Density*) → not tracked: already roadmap 6.11's
- The roadmap marks 6.67, 6.69 and 6.100 with `✅` where its legend has `☑`, so the upkeep script counts them open → docs/OWNER-CHECKLIST.md § Approvals from follow-ups

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `d3edefae` on Opus, to be built by another session from this text alone.
Find each place by its text; line numbers are `d3edefae`'s. Facts marked *(measured)* were seen in a throwaway browser test
on the running app. "Tablet" means 768 to 1023px (D-33), written `@media (min-width:768px) and (max-width:1023px)`.

**The one hard part: three group orders from one set of controls**

- Phone, and desktop column by column: Reading pace, Parked, Plan, Appearance, Data. That is the order in the markup today.
- Tablet, as drawn: *Reading pace* | *Appearance* on one row, then *Parked*, *Plan*, *Data*, each the full width.
- So the markup keeps its order. CSS grid places the tablet's groups, and `reading-flow:grid-rows` on that grid makes Tab follow
  the places you see. Without it, Tab goes Pace, Parked, Plan, then back up to Appearance *(measured)*.
- **`reading-flow` only orders the grid's own children** *(measured: with today's two halves as `display:contents` it does
  nothing)*. So the two halves go, and the `h1` and the five groups become direct children of `.settings-2up`.
- **The desktop then gets its two independent columns from floats**, not a grid: in a grid, *Data* would start level with
  *Parked* and leave a gap under *Appearance*. With the CSS below, the `h1`, headings, rows, buttons and links stand
  exactly where they do today at 360, 390, 412, 1024, 1280 and 1600px, and *Start on*'s open menu is whole *(measured)*.
- Don't reorder with JavaScript or a positive `tabindex`, and don't draw any control twice.
- Chrome and Edge have `reading-flow` from version 137; Safari and Firefox don't (looked up 2027-01-02). They show the same
  layout and tab in markup order: every control is still reached. The Check's browser and CI's are Chromium. Lightning CSS, which the build uses, keeps the property.

**Steps**

1. **Tests first** (*Test strategy*). See each new one fail on the unchanged code for its reason, except the parts marked *guard*.
2. **`src/app/settings/page.tsx`:** make `.settings-2up`'s children flat, in today's order and with every heading, comment and
   component unchanged:
   ```tsx
   <div className="settings-2up">
     <h1 className="t">Settings</h1>
     <div className="set-pace">{/* h2 Reading pace, PaceSettings */}</div>
     <div>{/* h2 Parked and its group */}</div>
     <div>{/* h2 Plan and its group */}</div>
     <div className="set-look set-right">{/* h2 Appearance and its group */}</div>
     <div className="set-right">{/* h2 Data and its group */}</div>
   </div>
   ```
   The JSX comments above stand for today's markup; don't ship them. In the doc comment, replace *Pace on the left, Appearance and data on the right from 1024px* with what each width draws,
   and say that the groups are flat so that the tablet's Tab order can follow its grid (6.101).
3. **`src/app/settings/loading.tsx`:** the same flat shape and classes round the same skeleton pieces, in the same order: the
   `sk-h1`, then five divs, each from its `sk-head` to the end of its group (pace's holds both `.group`s). Keep
   `aria-hidden="true"` on every `.group` that has it, and add it to the one in *Data*, whose wrapper carried it.
4. **`src/app/globals.css`, § *Settings* (line 2393):** replace the whole `@media (min-width:1024px)` block there, its
   `.settings-2up>div>h2.s:first-child` rule included, with:
   ```css
   /* The tablet, as drawn (6.101): pace and Appearance share a row, the other groups take the width. Tab follows the
      grid, not the markup, which keeps the phone's and the desktop's order; reading-flow reaches only the grid's own
      children, so the groups are flat. */
   @media (min-width:768px) and (max-width:1023px){
     .settings-2up{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:1.5rem;align-items:start;reading-flow:grid-rows}
     .settings-2up>*{grid-column:1/-1}
     .settings-2up>.set-pace{grid-column:1;grid-row:2}
     .settings-2up>.set-look{grid-column:2;grid-row:2}
   }
   /* The desktop: two columns, each its own height. Floats, since one grid would tie the two columns' rows together. */
   @media (min-width:1024px){
     main:has(> .settings-2up){max-width:var(--content-max)}
     .settings-2up{display:flow-root}
     .settings-2up>*{float:left;clear:left;width:calc(50% - .75rem)}
     .settings-2up>.set-right{float:none;clear:none;width:auto;margin-left:calc(50% + .75rem)}
   }
   /* In a grid or a float the title's margin no longer folds into the heading's under it. */
   @media (min-width:768px){ .settings-2up>h1{margin-bottom:0} }
   ```
   - After the `.settings h2.s{…}` rule, which sets `margin:1.5rem 0 .5rem`, add
     `@media (min-width:1024px){ .settings-2up>.set-look>h2.s{margin-top:.5rem} }`: *Appearance*'s heading sits level with the title.
   - Update the section's opening comment (*Pace on the left and data on the right from 1024px, as the inbox does*).
   - Leave `.frow-choice`, `.stepper-wrap` and `.settings .frow .btn` alone. At 768px the two columns are 304px wide and every
     label and stepper fits; *Review parked items* has the full width, so its choices sit beside its label *(measured)*.
5. **`src/app/settings/calibre/page.tsx`:** above the `h1`, and in the lede:
   ```tsx
   <p className="shelf-back cal-tablet"><Link href="/settings">‹ Settings</Link></p>
   <h1 className="t">Calibre</h1>
   <p className="lede">
     <span className="cal-inline"><Link href="/settings" className="clink">Settings</Link> · every sync run, newest first</span>
     <span className="cal-tablet">Every sync run, newest first.</span>
   </p>
   ```
   `.shelf-back` is the app's own back line (*‹ Shelves*, *‹ Library*), 24px tall. Add a sentence to the page's doc comment.
6. **`src/app/globals.css`, § *the Calibre page*, after `.calibre .lede .clink{…}` (line 2440):** hide each where it isn't drawn.
   `display:none` also takes the hidden link out of the Tab order and away from a screen reader, so there is one at every width.
   ```css
   /* The tablet's way back is above the title, as drawn; the phone's and the desktop's is in the line under it (6.101). */
   @media (max-width:767px),(min-width:1024px){ .cal-tablet{display:none} }
   @media (min-width:768px) and (max-width:1023px){ .cal-inline{display:none} }
   ```
7. **`src/app/settings/calibre/loading.tsx`:** above the `sk-h1`,
   `<p className="shelf-back cal-tablet" aria-hidden="true"><span className="sk sk-line" style={{ width: "4.5rem" }} /></p>`,
   as `src/app/books/shelves/[id]/loading.tsx` draws its back line. Name it in the file's comment.
8. **`src/app/settings/calibre/error.tsx`:** the same `<p className="shelf-back cal-tablet">` with the `Link` (from `next/link`),
   above the `h1`, so that a log that can't be read has the way back too. Phone and desktop are as today.
9. Look at Settings and Calibre at 768, 834 and 1280px beside the mockup's frames, light and dark.

**Files** (8, and all of them level 3 or below; nothing on the *Owner merges* list)

| File | Why |
|---|---|
| `src/app/settings/page.tsx` | flat groups, in today's order |
| `src/app/settings/loading.tsx` | the same shape |
| `src/app/globals.css` | the tablet's grid, the desktop's columns, which back link shows |
| `src/app/settings/calibre/page.tsx` | *‹ Settings* above the title, the lede in two forms |
| `src/app/settings/calibre/loading.tsx` | not in *Files likely touched*: without the back line's bar the title jumps 28px on a tablet |
| `src/app/settings/calibre/error.tsx` | not in *Files likely touched*: the same page, the same way back |
| `test/e2e/settings.spec.ts`, `test/e2e/calibre-page.spec.ts` | the tests |

`design/mockups.html` and its index don't change: both 834px frames are drawn already, and `test/e2e/mockup-tablet.spec.ts` holds
them. It reads only the mockup, so it says nothing about the app: the new tests do.

**Test strategy**

All new tests use the spec's `ONCE` tag and its `AXE` list, and set their own widths. Open the page once and resize, rather
than load it for each width: a PR may add at most 1 minute of browser time (D-277). `ONCE` tests read contrast and axe's
`color-contrast` in one theme only, so switch themes with `page.emulateMedia({ colorScheme })` and check both, as
*the row, the list and the sheet's lines…* in `calibre-page.spec.ts` does. Find a Settings group as its heading's
`nextElementSibling`, which is the same in the old markup and the new.

| AC | Test | What it checks |
|---|---|---|
| AC-1 | `settings.spec.ts`, new: *6.101: on a tablet Reading pace and Appearance share a row, and Parked, Plan and Data have the width below* | At 768 and 834: the two headings' `y` within 1px, Appearance's `x` more than 200px right of pace's; Parked, Plan and Data below the pace card, in that order, at pace's `x`, their groups as wide as `.settings-2up` (1px); `expectNoHorizontalScroll`; axe and contrast, light and dark |
| AC-1 *guard* | `settings.spec.ts`, new: *6.101: the phone and the desktop are as they were* | At 390: the five headings top to bottom in markup order, at one `x`. At 1024 and 1280: pace, Parked and Plan at one `x`; Appearance and Data at another, over 200px right; Appearance's heading higher than pace's; **Data's heading 24px (±1) below Appearance's group, and Parked's 24px (±1) below the pace card**, so neither column waits for the other. Axe at 390 and 1280 is in the *6.100: + twice counts twice…* test already, both themes |
| AC-1, AC-4 | `calibre-page.spec.ts`, new: *6.101: on a tablet ‹ Settings is above the title and opens Settings; elsewhere it is in the line under it* | `main`'s links named `/Settings$/` by role (a role query skips hidden ones) number 1 at every width. At 768 and 834: named exactly *‹ Settings*, its box ends at or above the `h1`'s top, the lede's visible text is *Every sync run, newest first.* At all four widths: axe and contrast in both themes, no sideways scroll. Read the lede with `toHaveText(…, { useInnerText: true })`: the default reads the hidden span too. At 390 and 1280: named *Settings*, below the `h1`, the lede reads *Settings · every sync run, newest first*. Last, at 768, wait for it to hydrate, click it, and expect `/settings` and its `h1` |
| AC-2 | `settings.spec.ts`, new: *6.101: at 768px every label is whole and no control is cut* | For every `.settings .frow`: each `.k` has `scrollWidth <= clientWidth` or is inline, its text's rects (a `Range`, as `rowControls` does) lie inside the row and end left of the row's control; each `.stepper`, `.seg`, `.seg button`, `.switch`, `.chip` and `.btn` lies inside the row's box, and no `.seg button` has `scrollWidth > clientWidth`. Assert how many of each it found, so that a wrong selector can't pass: 5 steppers, 1 segmented control with 3 buttons. *Guard:* it passes today too; to prove it can fail, set the columns to `8rem 1fr` for a moment |
| AC-3 | `settings.spec.ts`, new: *6.101: Tab goes through Settings as you see it* | Focus *Decrease minutes a day*, press Tab until focus leaves `.settings-2up` (at most 40 presses), noting the last `.settings-2up h2` that comes before the focused element in the document (`compareDocumentPosition`), not the `h2` of its `.settings-2up > div`: in today's markup that div is a half, and the guards would fail. On the unchanged code every width gives the phone's order, so 768 and 834 fail for the right reason. 768 and 834: Reading pace, Appearance, Parked, Plan, Data. 390 and 1280 *(guard)*: Reading pace, Parked, Plan, Appearance, Data. Each group once. At 768 Shift+Tab from Appearance's first control lands in Reading pace |
| AC-5 | The `@floor` tests that exist (*meets the floor…* in both specs) | Targets, names, contrast and axe at 360, 768, 1024 and 1280, light and dark. Screenshots at every `ui.viewports` width, both themes, exist already: `settings-plan-opens-<width>-<theme>` (*Settings with Open the next quarter at every width*) and `source-names-list-…` (Calibre). Look at them for 768 |

Tests that exist and change:

- `settings.spec.ts` line 451, *from 1024px pace is on the left and Appearance sits above Data…; below it they stack*: at 768 it
  would fail. Give it a tablet branch (Appearance on pace's row and to its right, Data below at pace's `x`), and change its name.
- `settings.spec.ts` line 287, *the loading state draws the loaded rows' size*: after the 360px checks, a new test beside it,
  *6.101: the skeleton's groups stand in the loaded columns*: at 768 and 1280, each `.settings-2up .group`'s `x` and width within 2px of the
  loaded one's, and at 768 the first and the Appearance skeleton group at one `y`. Take `<main>`'s class off
  when you swap the skeleton in: the real one has none, so a rule that needs `.settings` must fail here. Don't compare heights or tops there: they
  differ today (*Follow-ups*).
- `calibre-page.spec.ts` line 147: `.calibre .lede .clink` is hidden at 768, so its box is null. Take the visible link by role
  instead (`/Settings$/` in `main`); the 44px and 24px floors stay.
- `calibre-page.spec.ts`, *the loading state…*: add that at 768 the back line's bar is visible and above the `h1`'s, and at 360 it isn't drawn.
- `calibre-page.spec.ts`, *the error state…*: add that at 768 *‹ Settings* is above the title, and at 360 no link is drawn.

These should pass unchanged, so a failure is a fault in the change: the *6.100* tests in `settings.spec.ts` (every row's control at
its right edge, at every width), *Start on's open menu is not clipped by its group*, `test/settings.test.tsx` (the
markup's order), `test/loading-states.test.tsx`, `test/calibre-page.test.tsx`. Run them with the two specs before `verify.full`.

Manual: the task's own step, on a tablet held upright, and Calibre's *‹ Settings* there.

**Test-audit findings:** none. No finding names these pages; `U8-emeter-colour` is on a rule of `globals.css` this doesn't change.

**Risks**

- `.settings-2up>*` has the same weight as a class rule on a child. The groups have no other rule, and `h1.t` sets no width.
- The skeleton's `<main>` has no `settings` class, so a rule that must reach both starts at `.settings-2up`.
- TASK-263 and TASK-265 (lane `calibre`) also edit the Calibre page, in other functions: rebase if one merges first.

**Judgment calls for the PR**

- On a tablet, Tab follows the layout in Chrome and Edge only, and the tests prove it in Chromium only. In Safari (an iPad) and
  Firefox it goes Reading pace, Parked, Plan, then back up to Appearance, then Data. The other ways were to change the
  phone's order or to move the groups with JavaScript.
- *‹ Settings* looks like the app's other back links (grey, no underline), not the frame's underlined one.
- Calibre's error state gets the same back link on a tablet, which the Check doesn't ask for.
- The Calibre frame also has no *Sync runs* heading and draws a run's sections as shaded bands. SA-53 and the Check name only the back link, so those
  stay as they are.

**Size check:** 8 files, no schema: one PR.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (an Opus agent that didn't write it; it ran the plan's CSS in the app): design holds, 1 MUST and 6 SHOULD in the text, all seven settled → checked
- Verify R1 PASS (tsc, lint, test:no-e2e; `settings.spec.ts` and `calibre-page.spec.ts` with the three component tests). The new tests failed on the unchanged code for their own reasons; the AC-2 guard failed with the tablet's columns at `8rem 1fr`.
- Spec R1 APPROVE | Audit R1 PASS | UI R1 PASS (phone-390, 768, 834, desktop-1280, on the development database; nothing changed there). schema-reviewer didn't apply.
- PR review R1 FAIL (`globals.css`: plan step 6's two queries are both off at 767.5px and 1023.5px, so zoom drew both back links) → fixed: the first is now the second negated. Verify R2 PASS (the new test failed on the old rule) | Spec R2 APPROVE | UI R2 PASS (the fractional widths too, by a zoomed iframe). The audit wasn't re-run.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
