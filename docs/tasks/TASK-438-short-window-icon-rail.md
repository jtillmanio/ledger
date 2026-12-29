---
id: TASK-438
title: 6.47 The Books rail keeps every item on a short window
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: true
lane: pilot
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-438 — 6.47 The Books rail keeps every item on a short window

## Goal

On a small laptop window, every item in the narrow sidebar can be seen and pressed.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.47 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding:** SHR-3 in `docs/review/code-audit.md`. It is the 64px icon sidebar, `.side` in `src/app/globals.css`, from 1024 to 1279px. The tablet's `.rail` and the 224px sidebar both scroll in a short window already.
- **Why it doesn't simply scroll:** its tooltips (`[data-tip]::after`) and the medium menu (`.medmenu`) are drawn to its right, and a scrolling box clips them.
- **Stop and ask at plan time.** Proposed in the entry: tighter spacing first, targets staying at 44px, and scrolling only below that. If it scrolls, the tooltips and the menu have to be drawn outside it.
- The items are 40px tall today (`.side .si`) and the Check asks for no target under 44px. **Ask whether that means these windows only**: at 1024 × 900 the rail must stay as it was.
- TASK-400 (6.90) works on the same bars. Design: `design/MR-A-Navigation-2.dc.html` A10; D-33. Rules: `.claude/rules/ui.md`.
- *From TASK-408 (6.96, PR #681):* `:root` now has a vertical `scroll-padding` (the block after the thumb bar's rules in
  `globals.css`). It covers the page's scroll only: a rail that scrolls in itself needs its own. In browser tests,
  `scrollIntoView` now stops short of the bars (`paste-books.spec.ts` `floor()` centres in the window instead), and a
  `locator.click` on a header control of a scrolled page can move the page first. A new spec needs its time in
  `test/e2e/shard-times.json`, or the shard balance test can fail. `focus-bars.spec.ts` walks the rails with Tab.
- *From TASK-435 (6.44, PR #688):* a book's page (`/book/{id}`) now draws Books' ten items in the icon rail too, so it has the short-window fault as `/books` does.
- *From TASK-435 (6.44, PR #688), open question for the plan:* the 224px sidebar has a short-window fault of its own, though Context above says it scrolls. At 1280 × 800 with Books open, *Search · Ctrl K* is 20px tall and *Settings* 21px, under the 24px floor (seen on `/book/{id}`, `/books` and `/books/list`). Nothing else tracks it. Out of scope names that sidebar, so the owner decides: take it here, or as a new roadmap item.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first) in
the browser (0.11) at 1024×560 and 1279×560 on `/books`, every rail item
down to Settings can be brought wholly into view and pressed, by mouse and
by keyboard, its tooltip isn't clipped, and no target is under 44px; at
1024×900 the rail is as it was; axe passes.
- [ ] AC-2: At 1024 × 560 on `/comics`, `/watch` and `/music` the same holds.
- [ ] AC-3: At 1024 × 560 the medium menu opens wholly inside the window and every medium in it can be pressed.
- [ ] AC-4: Given focus moved by Tab from the first item to *Settings*, each focused item is wholly in view with its outline and its tooltip, and the page behind doesn't scroll.
- [ ] AC-5: The rail meets the UX floor (`docs/04-design.md` § 10): names, contrast, reduced motion; screenshots at each `ui.viewports` width, and at 1024 × 560.

## Out of scope

- The tablet's rail and the 224px sidebar.
- Fewer items, or a new order for them.

## Files likely touched

- `src/app/globals.css`
- `src/components/nav/Sidebar.tsx`, `src/components/nav/MediumMenu.tsx`
- `test/e2e/shell.spec.ts`

## Verification

- Automated: `test/e2e/shell.spec.ts` at 1024 × 560, 1279 × 560 and 1024 × 900.
- Manual: make the window 1100 × 560 on `/books` → expected: *Settings* can be reached with the mouse and with Tab.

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
