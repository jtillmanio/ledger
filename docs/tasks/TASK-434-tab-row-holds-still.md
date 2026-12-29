---
id: TASK-434
title: 6.43 The tab row holds still while the Inbox count arrives
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-434 — 6.43 The tab row holds still while the Inbox count arrives

## Goal

Nothing in the phone's tab row moves after the page appears.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.43 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The cause:** `Shell.tsx` gives `InboxCount` a `<Suspense>` with no fallback. `TabRow.tsx` puts it in `.count`, and `.count:empty` is `display:none` (`src/app/globals.css`), so *Progress* moves when the number lands. The rail's and the sidebar's counts are laid over the icon and move nothing.
- The fix is room kept from the first paint, wide enough for two digits. **For the plan gate:** what 100 or more does. Proposed: it may take more room, since it can't be known before.
- A failed or signed-out read draws nothing (`InboxCount.tsx`): the kept room stays empty, and nothing announces it.
- TASK-414 changes what the number counts, and TASK-400 the bars around it. Design: `design/mockups.html`, any phone frame's tab row; `design/MR-A-Navigation-1.dc.html` A7. Rules: `.claude/rules/ui.md`.
- *Settled in the lanes PR, so don't ask again:* 100 or more may take more room.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390px, with the count's answer held back 500 ms,
`/books/list`'s layout shift is 0 when a count of 0, 7 or 12 arrives; the
count still reads in the tab's name; `book-detail.spec.ts`'s *opens with
no layout shift* passes under `next dev`.
- [ ] AC-2: Given the count's read fails, the row's layout shift is 0 and the tab's name is *Inbox*.
- [ ] AC-3: Given `/inbox` open, its tab is still wholly in view after the count arrives.
- [ ] AC-4: At 768 and 1280px the rail's and the sidebar's counts look as they did.
- [ ] AC-5: The tab row meets the UX floor (`docs/04-design.md` § 10): 44px targets, the tab's name, no movement; screenshots at each `ui.viewports` width.

## Out of scope

- What the number counts (6.102, TASK-414).
- Making the count's read faster.

## Files likely touched

- `src/components/nav/TabRow.tsx`, `src/components/nav/Shell.tsx`
- `src/app/globals.css`
- `test/e2e/shell.spec.ts`, `test/nav-items.test.tsx`

## Verification

- Automated: a browser test in `test/e2e/shell.spec.ts` that holds the count back; `test/e2e/book-detail.spec.ts`'s *opens with no layout shift*.
- Manual: under `npm run dev` at 390px, reload `/books/list` → expected: *Progress* doesn't move.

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
