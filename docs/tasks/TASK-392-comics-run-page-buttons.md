---
id: TASK-392
title: 6.85 Small faults on the comics screens (2 of 2) — the run page's buttons
status: Ready
depends_on: [TASK-391]
size: M
model: sonnet
autonomy: attended
ui: true
lane: comics
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-392 — 6.85 Small faults on the comics screens (2 of 2) — the run page's buttons

## Goal

On a run, every button says which issue it means, sits straight, and is there only when it can do something.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.85 (M21; screen audit, batch B). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** This part ticks 6.85.
- **The findings**, in `docs/review/screen-audit.md` § *Run detail*, all checked on `main` at `ef0dad9f`:
  - SA-07 and SA-61 are one stray rule: `.btn.resume` in `globals.css` (`display:block`, at most `min(11rem,42vw)`) was written for Status's rows and also reaches the run page's *Resume*. It puts the text high in the button and cuts *Resume Thor (1966) #354* with 800px free.
  - SA-10 (owner: *Start*): `src/components/IssueRow.tsx` prints `Resume …` whatever has been read.
  - SA-62 (owner: keep the number): `.mark-label` and `.btn.resume` cut the end of the label. Decided shape: *Mark Thor (19… #354 read*, as STYLE_GUIDE § 5.1 does for issue rows.
  - SA-63 (owner: hide it): `src/components/ThumbBar.tsx` draws *Mark through…* on a run with nothing unread.
- The full label stays the button's accessible name and its `title`. The mark sequence (`MarkButton`, `data-state`, the slide) is the feel pass's and doesn't change (STYLE_GUIDE § 14).
- `test/resume-strip.test.tsx` and `test/spine-toggle.test.tsx` assert *Resume #N*; both are on runs part read.
- TASK-371 changes how these files send a write, TASK-241 adds music to `ThumbBar.tsx`, TASK-330 may change `globals.css`. Whichever is built later rebases.
- Design: `design/mockups.html` § `spine`, `status`. Rules: `.claude/rules/ui.md` (the mark verb names the issue by its label).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-391 proves the clauses on the dashboard, the links and *In Up next*):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: with one run ready, the dashboard
says *1 run unlocked and waiting*; no link on the dashboard or a run is under
24px tall; a queued run reads *In Up next · #2*, with its space; *Resume* is
centred in its button and is never cut while the row has room; the phone bar's
*Mark* and *In flight*'s *Read* keep the issue number; an unstarted run says
*Start*; a finished run has no *Mark through…*; axe passes.
- [ ] AC-2: On a run, *Resume*'s text is centred in its button to within 1px, light and dark; at 1280px a label that fits the row is not cut.
- [ ] AC-3: Given a run with nothing read, blocked or not, its hero says *Start* and the issue's name; given one issue read, *Resume*.
- [ ] AC-4: At 360 and 390px, given a next issue whose series is too long for the button, the bar's *Mark …* and *In flight*'s *Read …* show the whole issue number and cut the series with an ellipsis; the accessible name is the full label.
- [ ] AC-5: Given a run with every issue read, the bar has no *Mark through…*; unmark one and it is back.
- [ ] AC-6: The buttons meet the UX floor (`docs/04-design.md` § 10): 44px in the bar, focus ring visible, nothing scrolls sideways at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- The dashboard, the run list and `BatchSheet` (TASK-391).
- *Start* on the dashboard and queue, which already say so.
- A long title on *In flight* (SA-11: left as it is).

## Files likely touched

- `src/components/IssueRow.tsx`, `src/components/MarkButton.tsx`, `src/components/ThumbBar.tsx`
- `src/app/comics/status/page.tsx`
- `src/app/globals.css`

## Verification

- Automated: `test/e2e/thumb-bar.spec.ts` and `test/e2e/spine.spec.ts` (the number, centring, *Start*, the finished run); `test/resume-strip.test.tsx`.
- Manual: on a run in progress at phone width → expected: *Mark* shows the issue's number.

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
