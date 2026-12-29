---
id: TASK-444
title: 8.12 A film's start, and when and why a title was dropped (2 of 2) — *In flight*, *Stopped* and the reason
status: Ready
depends_on: [TASK-443]
size: M
model: sonnet
autonomy: attended
ui: true
lane: watch
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-444 — 8.12 A film's start, and when and why a title was dropped (2 of 2) — *In flight*, *Stopped* and the reason

## Goal

*In flight* shows when you started a film, and *Stopped* shows when you gave something up and why.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.12 (M24). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Frames** in `design/MR-B1-Watch-dashboard-2.dc.html`: B7, *Film · 2025 · 2h 17m · started 20 Nov*; B10, *Dropped after S6 · Mar 2026* with the reason on a grey line under it.
- **B10 also draws *Dropped in S2 · Aug 2026*** for a show given up during a season. `stoppedSub` (`src/components/WatchStatusPanel.tsx`) knows only the last season watched. The season under way is in `season_status`: ask at the plan gate whether it belongs here.
- **Typing the reason isn't drawn.** A drop is one press in the status menu (`src/components/TitleStatus.tsx`). Books ask after a DNF, on the closing card (5.5, `src/components/ClosingCard.tsx`). **The plan proposes one way for the owner to agree;** the drop is saved with the press either way, and the reason stays optional.
- The dashboard's Now draws `started_on` when a row has one (`src/components/WatchNow.tsx`), so a film may gain it there: check the line against its frame.
- TASK-407 and TASK-409 change these files. Grey only: a drop is never red (hard rule 6). Rules: `.claude/rules/ui.md`; `docs/04-design.md` § 11.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves what is drawn; TASK-443 what is stored):
(proposed) test that marking a film *Watching* stores today's
Eastern day and In flight shows *started* with it; that dropping a show with a
reason stores the day and the reason, and *Stopped* draws its month and the
reason line; that the drop's Undo clears both; and that a title with none of
the three draws as it does today.
- [ ] AC-2: Given a film with no known start, its row reads as it does today, with no empty separator; the same for a drop with a day and no reason.
- [ ] AC-3: Given a drop in this year and one in an earlier year, each month carries its year, as B10 draws it.
- [ ] AC-4: Given a long reason at 360px, it wraps inside its row and nothing is cut.
- [ ] AC-5: Given a drop whose reason fails to save, the title stays dropped, the words typed stay, and the failure is said beside them.
- [ ] AC-6: Status and the title's sheet meet the UX floor (`docs/04-design.md` § 10): a labelled field, focus kept after a save, contrast of the grey lines; screenshots at each `ui.viewports` width.

## Out of scope

- Editing a day (8.4b).
- Showing the reason anywhere but *Stopped*, unless the plan asks for it.

## Files likely touched

- `src/components/WatchStatusPanel.tsx`, `src/components/TitleStatus.tsx`, `src/components/WatchNow.tsx`
- `src/app/globals.css`
- `design/mockups.html` and `design/mockups-index.md`, if they draw this screen

## Verification

- Automated: `test/watch-status-tabs.test.ts` and `test/e2e/watch-status.spec.ts`.
- Manual: drop a show with a reason, open Status → Done → *Stopped* → expected: this month and the reason; press *Undo* → expected: both gone.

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
