---
id: TASK-410
title: 6.98 Secondary buttons and the status badge have an outline you can see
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

# TASK-410 — 6.98 Secondary buttons and the status badge have an outline you can see

## Goal

A control looks like one, in light and in dark, on every dashboard and list.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.98 (M21; screen audit, batch P). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Every watch screen* and *List*, checked on `main` at `ef0dad9f`; the owner chose D-71's rule for both:
  - SA-41: `.actionbar.thumb .btn.sec`, `.actionbar.thumb .iconbtn`, `.headverbs .btn.sec`, `.headverbs .iconbtn` and `.shelf .start` set `border-color:var(--rule-2)`. Use `--faint-deco`, or drop the line where the base rule already gives it.
  - SA-43: `.status-toggle` has `border:0`. Give it the same outline, books and Watch together.
- **All of it is `globals.css`, and all of it is shared**: every dashboard, a run's page, the Library and Watch's lists change. Look at each.
- `design/STYLE_GUIDE.md` draws the bar with `--rule-2`. It is a protected file: leave it, and list the difference in the PR's Follow-ups for the design tool. D-71 is the later decision.
- The outline is drawn inside the badge's present size, so no row grows.
- `.status-toggle[aria-expanded="true"]` marks an open badge with a `--rule-2` outline: open and closed must still differ.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), light and dark: every secondary and icon button in the
bottom bar, in a dashboard's header and on *Up next*'s posters, and the status
badge that opens a control on books' and Watch's rows, has an outline of at
least 3:1 against what is behind it; a badge that opens nothing has none; axe
passes.
- [ ] AC-2: The test reads each control's computed outline and background in both themes and works out the contrast; it fails on `main`.
- [ ] AC-3: A row's height in the Library and on `/watch/list` is the same before and after, at 390px.
- [ ] AC-4: An open badge, a closed one and a focused one can be told apart in both themes.
- [ ] AC-5: The UX floor's contrast rule for controls (`docs/04-design.md` § 10) holds; screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- Any colour token's value.
- `design/STYLE_GUIDE.md` (protected).
- Primary buttons, chips and the filled cards' borders.

## Files likely touched

- `src/app/globals.css`
- `test/control-states.test.ts`

## Verification

- Automated: `test/control-states.test.ts`, `npm run test:tokens`, a contrast check in `test/e2e/thumb-bar.spec.ts`.
- Manual: open `/watch/list` in dark → expected: *to watch* looks like a button.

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
