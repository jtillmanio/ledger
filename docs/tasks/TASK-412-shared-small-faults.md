---
id: TASK-412
title: 6.100 Small faults on the shared screens
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: choosing a sort with Enter on
Progress, the Library and the watch list leaves focus on that list's *Sort*
button; *Download* is at the row's right edge; no Settings label touches its
stepper; pressing *+* twice on *Suggest authors read in the past* counts twice
with no scrolling; every Inbox row's button is 44px tall on a phone; after a
note fails to save, clearing the box and pressing *Save* shows one message.
- [ ] AC-2: Esc on an open menu still returns focus, and a mouse choice leaves no focus ring where none was before.
- [ ] AC-3: The notice still shows its *Undo* for its full time, and *Undo* puts the number back.
- [ ] AC-4: Given a note that failed to save, typing one more letter removes *Couldn't save it…*, and the note's text stays.
- [ ] AC-5: The changed parts meet the UX floor (`docs/04-design.md` § 10): targets, focus, contrast; screenshots at each `ui.viewports` width.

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

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
