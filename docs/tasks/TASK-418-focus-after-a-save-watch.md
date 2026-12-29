---
id: TASK-418
title: 6.106 A button that goes away hands the keyboard's place on (1 of 3) — the shared helper, and Watch
status: Ready
depends_on: [TASK-370, TASK-371]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the Watch clauses, TASK-419 and TASK-420 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [ ] AC-2: Moving a title up three places in a franchise takes three presses of *↑ Up* and no Tab; at the top, where the button can do nothing, focus stays on the row.
- [ ] AC-3: Given a refused save, focus is on the button that was pressed.
- [ ] AC-4: Given a press with a mouse or a finger, nothing on the page scrolls and no focus ring appears.
- [ ] AC-5: The helper has a unit test for the next row, the row before, and none left.
- [ ] AC-6: The changed lists meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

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
