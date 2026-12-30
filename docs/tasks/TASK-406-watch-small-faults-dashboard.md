---
id: TASK-406
title: 6.95 Small faults on the watch screens (1 of 2) — the dashboard, Status and saved views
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

# TASK-406 — 6.95 Small faults on the watch screens (1 of 2) — the dashboard, Status and saved views

## Goal

Watch's dashboard says truly what is under way, and its small controls and captions read in full.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.95 (M21; screen audit, batch M). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` §§ *Dashboard (`/watch`)*, *List* and *Status*, checked on `main` at `ef0dad9f`:
  - SA-37 (owner: change the words, keep the rule of D-179 and D-216): `lede` in `src/app/watch/page.tsx` and the empty *Now* in `WatchNow.tsx` say *Nothing under way*. With shows in flight, both say *No season under way*, and *Now* links to Status's *In flight*.
  - SA-38: `.watch-shelf .card-meta` holds the caption to one line of 112px and cuts the year. It wraps, as a book's card does.
  - SA-39: `WatchUpNext.tsx`'s *Show all* is a bare link 17px tall. Use the panel and button Status has for the same state.
  - SA-42: `.view-chips .chip` is a flex box, so the space in *+ New view* is dropped. The same slip as SA-06 (TASK-391): fix it the same way.
  - SA-89: `.flight-waiting .seasons-check` is padded 16px from when it sat in a card.
- **Whether any show is in flight** has to come from a read the dashboard already makes, or be added to one: the plan shows the page's query count doesn't grow (`test/query-budget.test.ts`).
- TASK-371 mentions `WatchViews.tsx`.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` and `design/screenshots/` (frames B1, B15).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on the dashboard, Status and the views, TASK-407 the rest):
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
- [ ] AC-2: Given one show with a season watched and none *watching*, both places say *No season under way*, and the link opens `/watch/status` on *In flight*, where that show is listed.
- [ ] AC-3: Given a season marked *watching*, the lede and *Now* are as today.
- [ ] AC-4: Given a caption of season, long service name and year, at 360px all three show, and the row of posters keeps its *Start* buttons on one line.
- [ ] AC-5: At 360px, *Show all* clears the filter, and the changed parts meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- What *Now*, *Up next* and *In flight* hold.
- *+ Up next* on comics (TASK-391).
- *Also* rows (roadmap 6.97).

## Files likely touched

- `src/app/watch/page.tsx`, `src/components/WatchNow.tsx`, `src/components/WatchUpNext.tsx`, `src/components/WatchViews.tsx`
- `src/app/globals.css`; `src/db/watch-queries.ts` only if the count needs it

## Verification

- Automated: `test/watch-dashboard.test.ts`, `test/e2e/watch-dashboard.spec.ts`, `test/e2e/watch-status.spec.ts`, `test/e2e/watch-views.spec.ts`.
- Manual: with no season marked *watching*, open Watch → expected: *No season under way*, with a link to your shows.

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
