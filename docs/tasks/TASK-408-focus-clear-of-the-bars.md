---
id: TASK-408
title: 6.96 Keyboard focus is never behind a bar
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
lane: pilot
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-408 — 6.96 Keyboard focus is never behind a bar

## Goal

Moving through any screen with the keyboard, you can always see the control you are on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.96 (M21; screen audit, batch N). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md`, checked on `main` at `ef0dad9f` (nothing in `globals.css` sets a vertical `scroll-padding` for the page):
  - SA-40, § *Every watch screen*: behind the bottom bar; on a run's page at every width, since that bar stays (D-25).
  - SA-55, § *Every screen*: behind the phone's 108px header, going backwards.
- **The change is CSS:** `scroll-padding-top` and `scroll-padding-bottom` on the scrolling root, from `--bar-h` and `--actionbar-h`, which already follow the width and the bar shown, plus the phone's safe area and room for the focus ring.
- `--actionbar-h` is 0 on a desktop dashboard on purpose. `.byhand .field-err` has a `scroll-margin-bottom` of its own (5.19): check the two don't add up to a jump.
- A sheet scrolls inside itself and has its own foot: out of scope unless the plan finds the same fault there cheaply.
- Pattern to follow: `scroll-padding-inline` on `.shelf`, in the same file.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390, 768 and 1280px, on `/watch`, `/watch/list`,
`/progress`, `/settings` and a run's page: tabbing from the first control to
the last and back with Shift+Tab, no focused control is covered, wholly or in
part, by the header, the rail or the bottom bar.
- [ ] AC-2: The test tabs through each page named in the Check in both directions and compares each focused control's box with the bars'; it fails on `main`.
- [ ] AC-3: Opening a page at a `#` address still puts its target in view below the header.
- [ ] AC-4: Tapping or clicking a control that is in view scrolls nothing.
- [ ] AC-5: At 360px with the bar shown, the UX floor's focus rule (`docs/04-design.md` § 10) holds: the whole focus ring shows.

## Out of scope

- Where focus goes after a save (roadmap 6.106).
- The bars' heights or what is on them.

## Files likely touched

- `src/app/globals.css`
- `test/e2e/shell.spec.ts` or `test/e2e/thumb-bar.spec.ts`

## Verification

- Automated: the two-way Tab walk, at the widths in the Check.
- Manual: on `/watch` in a narrow window, press Tab down the page → expected: each focused button is above the bar.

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
