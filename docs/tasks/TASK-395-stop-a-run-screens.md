---
id: TASK-395
title: 5.69 Stop a run, and start it again (2 of 2) — the menu, the card and *Stopped* on Done
status: Ready
depends_on: [TASK-394]
size: M
model: sonnet
autonomy: attended
ui: true
lane: comics
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-395 — 5.69 Stop a run, and start it again (2 of 2) — the menu, the card and *Stopped* on Done

## Goal

You can stop a run you've given up on, say why if you like, find it again under *Stopped*, and pick it back up by reading in it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.69 (M18; screen audit, batch D: SA-12). Feature F-66. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-394 stores it; this part ticks 5.69.
- **Decided by the owner, 2026-12-28 (D-286)**, and in 5.69's bullets. The words on screen are *Stopped* and *Start again*; the mockup's *dropped* becomes *stopped*, as books' *Done* says.
- **The verb** goes in the run's own `⋯` menu (`src/components/IssueRow.tsx`, in the hero's actions), on a part-read run only. That menu's accessible name lists what it holds (*More: copy unread, …*), so it changes too. No frame draws it: draw the menu, the card and the run page's line in `design/mockups.html` § `spine`, and correct `queue`'s third frame, in this PR. Then run `npm run mockups:index`.
- **The card** is `src/components/ClosingCard.tsx` as a book's *Did not finish* uses it (5.5, TASK-098): a labelled field, *Save* and *Skip*, Esc as *Skip*, one toast whose Undo takes back both writes.
- **Stopped on Done** copies books' group (`src/app/books/status/page.tsx`, `<details>` at the foot, closed at rest) and its row. The tab's count: books' *Done* is the pattern, so say in the plan whether it counts stopped rows.
- **The run that waits:** the run page already lists what to read first (`src/app/comics/[runId]/page.tsx`); a stopped one says *Stopped* there, in grey. `⊘ 1 run first` stays amber and unchanged.
- TASK-392 changes the same hero's *Resume*; TASK-330 may change `globals.css`.
- Rules: `.claude/rules/ui.md` (stopped is grey; nothing red), `docs/04-design.md` § 10. Decisions: D-105, D-286.
- *Settled in the lanes PR, so don't ask again:* the menu item, the card and the run page's line are drawn in this PR, from the parts books already use; there is no drawing to wait for.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-394 proved its `npm test` sentence):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: stopping a run read to issue 9 of 28
with a typed reason takes it off *In flight* and lists it under *Stopped · 1* on
*Done* as *stopped at issue 9 of 28* with the reason; marking its next issue puts
it back on *In flight*, and Undo of that mark puts it back under *Stopped*, reason
kept. A run with it as a hard prerequisite still reads *1 run first*. `npm test`:
no `issue_progress` row changes on a stop, its Undo or *Start again*, and the
export test passes with the new table.
- [ ] AC-2: *Stop this run…* is in the `⋯` menu of a part-read run, and in neither an unstarted run's nor a finished one's.
- [ ] AC-3: *Skip* stops the run with no reason, and its row then has no empty line; a failed save says so with *Retry* and the run stays in flight.
- [ ] AC-4: A stopped run's page says *Stopped* with the month, and *Start again*, which puts it back on *In flight* with no issue marked; Undo stops it again.
- [ ] AC-5: Marking an issue in a stopped run shows one toast that names the issue and says the run has started again, with one Undo. Given a run that needs a stopped one first, its page names that run with *Stopped* beside it.
- [ ] AC-6: The menu, card and group meet the UX floor (`docs/04-design.md` § 10): focus goes to the card and comes back, targets, contrast, nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Parked runs and their review (5.16).
- Stopping from a row on Status or the dashboard.
- A rating or a note on a finished run (5.4).

## Files likely touched

- `src/components/IssueRow.tsx`, `src/components/ClosingCard.tsx`
- `src/app/comics/status/page.tsx`, `src/app/comics/[runId]/page.tsx`
- `src/app/globals.css`
- `design/mockups.html`, `design/mockups-index.md`

## Verification

- Automated: a browser spec for the stop, the card, *Stopped*, *Start again* and the mark that restarts, with axe; `test/e2e/status.spec.ts` for the empty tabs.
- Manual: stop a run you're part way through, then look at Comics → Status → Done → expected: it is under *Stopped*.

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
