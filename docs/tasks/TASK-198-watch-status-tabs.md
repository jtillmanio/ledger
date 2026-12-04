---
id: TASK-198
title: 8.8 Watch status: In flight · Up next · Done (1 of 3) — /watch/status for films and shows
status: Ready
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-198 — 8.8 Watch status: In flight · Up next · Done (1 of 3) — /watch/status for films and shows

## Goal

Watch has the same status screen as comics and books: what you're in the middle of, with shows waiting for a new season, what's next, and what you've finished or stopped.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.8 Watch status: In flight · Up next · Done (M24). Feature F-12, F-66 and F-69. Its **Check:** is AC-1, verbatim.
- Depends on 1.9 (done) and 8.3. **Split, 1 of 3** (the status tabs, `/progress`'s rows, and parking with its review group are three screens and a write). This part is the tabs.
- `/watch/status`, the 1.9 component (`src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts`, as `src/app/books/status/page.tsx` uses it) with film and TV rows (frames B7–B15, `design/MR-B1-Watch-dashboard-2.dc.html`). **In flight:** *Watching* (shows whose `show_progress.state` is `watching`, with the next season) and *Films* (`title_status = watching`); below them *Waiting for a new season* (MR-D15): `caught_up` shows, grey, each with its last season watched (*Severance · S2 watched · returning*). **Up next:** `to_watch` films and shows, oldest added first, with the dashboard's film/TV toggle and genre chips. **Done:** `watched`, most recent first, with `dropped` films and shows collapsed under *Stopped* (`<details class="stopped">`, each with a grey `dropped` badge).
- **Empty slates:** each tab's, with the design § 14 copy and one primary action (`src/components/EmptySlate.tsx`); the `status` mockup gains watch's three (UX-X07, see 1.9).
- A caught-up show with a new season returns to *Watching* (MR-Q8); its toast is 8.9's (TASK-203).
- Decisions: D-177, MR-D15, MR-Q8, UX-X07. Design: B7–B15; mockup `status`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the whole Check. TASK-199 adds watch's rows to `/progress` and TASK-200 parking; TASK-200's merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [ ] AC-2: Given a show with 1 of 3 seasons watched, In flight lists it with its next season *S2*; given a caught-up returning show, it is under *Waiting for a new season*, grey, with its last season, and not in Done.
- [ ] AC-3: Given a dropped film and a dropped show, Done's *Stopped* is collapsed, and opening it lists both with grey `dropped` badges.
- [ ] AC-4: Each tab with nothing in it shows its empty slate with one primary action.
- [ ] AC-5: `/watch/status` meets the UX floor (`docs/04-design.md` § 10. The UX floor): every tab's empty slate, loading and error drawn, the tabs real with `aria-selected`, chips ≥ 24px, nothing `--danger`, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Watch's rows on `/progress` (TASK-199) and parking (TASK-200).

## Files likely touched

- `src/app/watch/status/page.tsx` (new), `src/app/watch/status/loading.tsx` (new) — the tabs
- `src/db/queries.ts` — the three tabs' reads
- `src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts` — film and TV rows
- `design/mockups.html` § `status`, `design/mockups-index.md` — watch's three empty slates
- `test/watch-status-tabs.test.ts` (new), `test/e2e/watch-status.spec.ts` (new)

## Verification

- Automated: `test/watch-status-tabs.test.ts` (the tabs' reads), `test/e2e/watch-status.spec.ts` (the Check's clauses in the browser).
- Manual: `npm run dev` at 360px → expected: B7–B15's tabs.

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
