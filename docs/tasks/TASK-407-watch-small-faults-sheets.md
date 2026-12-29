---
id: TASK-407
title: 6.95 Small faults on the watch screens (2 of 2) — a film's sheet, franchises and a failed save
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: watch
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-407 — 6.95 Small faults on the watch screens (2 of 2) — a film's sheet, franchises and a failed save

## Goal

A film's sheet and a franchise's page say one thing one way, and Undo undoes what you see as well as what is saved.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.95 (M21; screen audit, batch M). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Status*, *Film, show and season sheets* and *Franchises*, checked on `main` at `ef0dad9f`:
  - SA-85: `rename` in `FranchiseEdit.tsx` passes `send` nothing to run on Undo; `nest`, below it, does. Put the name field back the same way.
  - SA-87: `TitleStatus.tsx` has its own `dayWords` (*18 Sept 2026*); *Watch history* uses `dayWhen` (`src/lib/format.ts`). Use the shared one in both and delete the other.
  - SA-91 (owner: drop it): the *Hue* line on `watch/franchise/[id]/page.tsx`. The swatch by the heading stays.
  - SA-46: `SeasonStatus.tsx` says *S3: watched didn't save*; `watch-mark.ts` *S3 watched didn't save*. Use the colon in both.
  - SA-88: *Couldn't change Agents of S.H.I.E.L.D.. Nothing changed.* One shared helper leaves out the second full stop, used by `FranchiseTree.tsx`, `AddToFranchise.tsx`, `PersonOtherWork.tsx`, `WatchSearch.tsx` and `WatchViews.tsx`.
- TASK-370 and TASK-371 change how these files send a save, messages included. If either is Done first, the helper goes where they put the message.
- `watch-mark.ts`'s label is also the Undo toast's: the plan says what each toast reads after the change, and keeps its Undo.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on a film's sheet, a franchise and a failed save, TASK-406 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: with shows in flight and no
season marked *watching*, the dashboard says *No season under way* with a link
to the shows in flight, and with none in flight *Nothing under way*; every
*Up next* caption shows its year; a filter with nothing in it offers *Show all*
as a button at least 24px tall; *+ New view* has its space; *Checked … ago*
starts where the rows above it start; undoing a franchise's rename puts the old
name back in the field; a film's sheet writes one day one way; a franchise's
page shows no colour code; a failed save reads the same from the season sheet
and from Status, with one full stop after a name that ends in one; axe passes.
- [ ] AC-2: Given a franchise renamed and Undo pressed, the field shows the old name and *Save name* has nothing to save; if Undo itself fails, the field shows the name that is saved.
- [ ] AC-3: Given a film watched on a day this year and one on a day last year, *Your record* and *Watch history* write each day alike.
- [ ] AC-4: The helper gives one full stop for *Agents of S.H.I.E.L.D.* and one for *Andor*; a failed save on each of the five screens uses it.
- [ ] AC-5: With the season's save refused, the sheet's message and the Status row's are the same words.
- [ ] AC-6: The changed parts meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- The status said twice on a film's sheet (roadmap 6.97).
- How a save is sent (TASK-370, TASK-371).
- The findings the owner chose to leave (SA-90).

## Files likely touched

- `src/components/FranchiseEdit.tsx`, `src/components/TitleStatus.tsx`, `src/components/SeasonStatus.tsx`, `src/lib/watch-mark.ts`
- `src/components/FranchiseTree.tsx`, `src/components/AddToFranchise.tsx`, `src/components/PersonOtherWork.tsx`, `src/components/WatchSearch.tsx`, `src/components/WatchViews.tsx`: one line each
- `src/app/watch/franchise/[id]/page.tsx`, `src/lib/format.ts`

## Verification

- Automated: `test/format.test.ts`, `test/watch-taps.test.tsx`, `test/watch-detail.test.tsx`, `test/e2e/franchise.spec.ts`.
- Manual: rename a franchise, press Undo → expected: the heading and the *Name* field both have the old name.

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
