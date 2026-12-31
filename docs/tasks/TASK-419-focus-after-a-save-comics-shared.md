---
id: TASK-419
title: 6.106 A button that goes away hands the keyboard's place on (2 of 3) — comics, the Inbox and Parked
status: Ready
depends_on: [TASK-418, TASK-371]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on comics, the Inbox and Parked, TASK-418 and TASK-420 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), with the keyboard: after each press below, and after its
*Undo*, focus is on the next row's same control, or on the list's heading or tab
when no row is left, and never on nothing. Watch: moving, placing and removing
in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
*Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
of *Coming out* and *Collection*.
- [ ] AC-2: Closing the last book of a quarter from the Inbox and shutting the sheet leaves focus on *Capture*, the page's heading, or on the next row.
- [ ] AC-3: Parking's *Undo* on an empty Parked page returns focus to the row that came back.
- [ ] AC-4: After *Try again* on a failed issue search, focus is on the first result, or on the search box when it fails again.
- [ ] AC-5: The headings show no focus ring for a mouse press, and the changed screens meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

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
