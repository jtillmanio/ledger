---
id: TASK-391
title: 6.85 Small faults on the comics screens (1 of 2) — the dashboard, the run list and *Mark through…*
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: comics
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-391 — 6.85 Small faults on the comics screens (1 of 2) — the dashboard, the run list and *Mark through…*

## Goal

The comics dashboard, run list and *Mark through…* say the right words, can be tapped, and never leave you at a dead end.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.85 (M21; screen audit, batch B). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: the batch touches 12 files). TASK-392 does the run page's buttons and ticks 6.85.
- **The findings**, in `docs/review/screen-audit.md` § *1. Comics*, all checked on `main` at `ef0dad9f`:
  - SA-03: `src/app/comics/(dash)/page.tsx` prints `{readyTotal} runs unlocked and waiting` for one run too.
  - SA-04: *All runs* (dashboard and run page) is 17px tall, the *Up next* heading's link (`.head-link`, `src/components/QueueShelf.tsx`) 15px. `.head-link` is used on other dashboards: look at each.
  - SA-05: `src/app/comics/runs/page.tsx` ends at *No runs match that filter.*, and says it with no filter chosen as well. `EmptySlate` (`src/components/EmptySlate.tsx`) is the pattern.
  - SA-06: `.queued` is `inline-flex`, which drops the space before the number. SA-42 (roadmap 6.95) is the same slip on watch.
  - SA-08: `QueueBadge`'s *○ ready · 1 soft unread* wraps inside its badge.
  - SA-64: `nextUnread` (`src/db/comics-queries.ts`) stops at 50 and `BatchSheet`'s `Pick` doesn't say so.
- TASK-382 (6.80) has moved `nextUnread` to `comics-queries.ts`; TASK-330 may change `globals.css`. Whichever is built later rebases. Roadmap 2.4 and 2.9 rebuild the dashboard and the run list, with no task yet.
- Design: `design/mockups.html` § `home`, `runs`, `queue`; `docs/04-design.md` § 10 and § 14 (*Everywhere*). Rules: `.claude/rules/ui.md`.
- *From PR #739 (TASK-371, 6.78), open question for the plan:* **+ Up next** on a run that is already in flight shows *In Up next · #N* on its page, but the *Up next* tab doesn't list a started run (`run_queue_state`), so once the toast goes nothing on screen takes it off. Seen in the browser walk; the queue's code is not changed by that PR.
- *From TASK-412 (6.100, PR #764), open question for the plan:* an issue search's *Add* (`IssueSearch.tsx`, which this task doesn't list) is 34px tall on a phone, under the 44px asked of icon and primary buttons; seen by TASK-419 (6.106, PR #749). Does this task take it? (The queue row's 32×32 ⋯ seen with it is roadmap 6.34's: it stays 32px and gets a 44px hit area.)

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the clauses on the dashboard, the links and *In Up next*, TASK-392 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: with one run ready, the dashboard
says *1 run unlocked and waiting*; no link on the dashboard or a run is under
24px tall; a queued run reads *In Up next · #2*, with its space; *Resume* is
centred in its button and is never cut while the row has room; the phone bar's
*Mark* and *In flight*'s *Read* keep the issue number; an unstarted run says
*Start*; a finished run has no *Mark through…*; axe passes.
- [ ] AC-2: The count line reads *1 run unlocked and waiting* given one ready run, and *N runs* given none or several.
- [ ] AC-3: Given a filter that matches no run, `/comics/runs` shows an empty slate whose one action, *Show all runs*, clears the filter. Given no runs at all, it doesn't mention a filter.
- [ ] AC-4: *○ ready · 1 soft unread* is one line tall in *Your queue* at 390px and on the dashboard's shelf at 1280px, and at 360px neither row scrolls sideways.
- [ ] AC-5: Given a run with 60 unread issues, *Mark through…* from the dashboard lists 50, says under them that the list stops there, and links to the run. Given 50 unread or fewer, no such line.
- [ ] AC-6: The changed parts meet the UX floor (`docs/04-design.md` § 10): links 24px or taller, text contrast, real controls with names; screenshots at each `ui.viewports` width.

## Out of scope

- The run page's *Resume*, *Mark* and *Mark through…* (TASK-392).
- *Ready, not queued*'s squeezed titles on Status (SA-60, roadmap 6.91).
- The dashboard's and run list's new layouts (roadmap 2.4, 2.9).
- Raising the limit of 50.

## Files likely touched

- `src/app/comics/(dash)/page.tsx`, `src/app/comics/[runId]/page.tsx`, `src/app/comics/runs/page.tsx`
- `src/components/QueueShelf.tsx`, `src/components/QueueButton.tsx`, `src/components/BatchSheet.tsx`
- `src/db/comics-queries.ts` (`nextUnread`)
- `src/app/globals.css`

## Verification

- Automated: `test/e2e/queue.spec.ts` (the space, the badge's height, link heights), a vitest test of `nextUnread` over 50 and of the count line's wording.
- Manual: in `npm run dev` at phone width, open Comics and All runs, and choose a filter with no match → expected: *Show all runs*.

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
