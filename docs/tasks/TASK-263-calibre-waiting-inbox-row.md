---
id: TASK-263
title: 4.8 A Calibre book waiting for a decision shows in the Inbox
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: calibre
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-263 — 4.8 A Calibre book waiting for a decision shows in the Inbox

## Goal

When the Calibre sync is holding a book for the owner's decision, the Inbox says so, with a link to the Calibre page, so a held book is never forgotten.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.8 (M16). Its **Check:** is AC-1, verbatim. Owner, 2026-12-16, reviewing how the sync finds a book you were waiting for; not a cutover gate.
- Why: the sync holds a near spelling, a same title under another author, or two Calibre books on one Ledger book (4.4, 4.6, D-89, D-133), and a held book takes none of Calibre's changes meanwhile. Only `/settings/calibre` lists them. The books dashboard's *Calibre last synced …* line (`src/components/CalibreSyncLine.tsx`) shows only past seven days, which the nightly sync (4.4d, D-224) never reaches, so nothing sends the owner to the page.
- The row copies the Inbox's review rows: *Parked review* (5.15, TASK-111, D-105) and *Series you've started* (5.37, TASK-218, D-218) in `src/app/inbox/page.tsx`, their line helpers in `src/lib/inbox.ts`. The dashboards' inbox chip still counts notes only (the page's own comment).
- The count is derived at read, never stored (hard rule 2): the newest `calibre_syncs` run's `report.waiting`, less each decidable entry (`near spelling`, `same title`; `DECIDABLE` in `src/app/settings/calibre/page.tsx`) that `calibre_decisions` has decided, read as `waitingDecisions()` reads it (`src/db/shared-queries.ts`: a merge into a soft-deleted book doesn't count as decided). A `two calibre books` entry has no answer in the app and counts until a sync no longer lists it. 4.10 (TASK-265) adds a third decidable kind, so keep the decidable set in one place both read.
- The query joins the Inbox's one `Promise.all` wave (task 0.9); `test/query-budget.test.ts` holds `/inbox` at `{ queries: 7, waves: 2 }` today.
- Design: `design/mockups.html` `data-id="capture"` (the Inbox's *Unresolved* rows; `design/mockups-index.md` § `capture`). `ui.redrawFiles` lists both, so the frame gains the row in this PR, as TASK-218 drew its row.
- Size: data access (one query) and UI. Kept whole like TASK-218: the files past eight are the Inbox-rendering tests' query mocks (`test/plan-reminder.test.ts`, `test/quarter-close-screens.test.ts`), each a one-line addition.
- Decisions: D-89, D-133, D-105, D-218, D-224.
- *From TASK-290 (5.56, PR #533):* the Inbox now has a *Book names* row (*2 books are named differently in Calibre*, `li.names-review`) under *Series you've started*, for books whose name you typed, not held ones: keep this task's *Calibre* row and its *N books waiting for a decision* wording apart from it (D-269). `/inbox` is at `{ queries: 8, waves: 2 }` in `test/query-budget.test.ts`. Its **Review** needs adding to the phone's 44px rule in `src/app/globals.css` (`.row.note.… .btn`), which lists each row by class.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): with the test database, a newest sync run whose report waits on two
near spellings and one *two Calibre books* entry: the Inbox's *Unresolved*
shows one *Calibre* row reading *3 books waiting for a decision*, its
**Review** links to `/settings/calibre`, and the heading counts it once.
*Merge* on one near spelling makes it *2 books waiting for a decision*; a
newer run waiting on nothing removes the row and the heading drops by one; no
run at all shows no row. At 360px **Review** is 44px in both themes, and axe
reports no violation.
- [ ] AC-2: Given one waiting entry, the row reads *1 book waiting for a decision*; its badge is `books`; **Review** is a real link named *Review Calibre books waiting*.
- [ ] AC-3: Given a newest run whose only waiting entry is a near spelling merged into a book soft-deleted since, the row still counts it (1), as the Calibre page shows it undecided.
- [ ] AC-4: The dashboards' inbox chip count is unchanged by the row (it counts notes only); `/inbox` stays within its query budget with the new query in the existing wave.
- [ ] AC-5: `design/mockups.html` `capture` draws the *Calibre* row in *Unresolved* at 360, 834 and desktop, and `design/mockups-index.md` § `capture` names it with 4.8.
- [ ] AC-6: The Inbox with the row meets the UX floor (`docs/04-design.md` § 10. The UX floor): text contrast 4.5:1 in both themes, **Review** 44px on the phone, a real link with a name, no `--danger` colour, screenshots at each `ui.viewports` width.

## Out of scope

- Anything on the Calibre page itself (4.6's buttons stay as they are).
- Counting the row in the dashboards' inbox chip.
- New hold kinds (4.10, TASK-265) or any change to what the sync holds.
- A notification outside the app (email, push, the sync command's output).

## Files likely touched

- `src/db/shared-queries.ts` — a `calibreWaitingCount()` (or similar) beside `waitingDecisions()`
- `src/lib/inbox.ts` — the row's line (*N books waiting for a decision*) and its href
- `src/app/inbox/page.tsx` — the row, the heading's count, the query in the wave
- `src/app/settings/calibre/page.tsx` or `src/lib/calibre-log.ts` — the decidable kinds moved where both read them
- `design/mockups.html`, `design/mockups-index.md` — the `capture` frames
- `test/inbox.test.ts`, `test/inbox.test.tsx` — the line and the row
- `test/query-budget.test.ts`, `test/plan-reminder.test.ts`, `test/quarter-close-screens.test.ts` — the budget and the Inbox-rendering mocks
- `test/e2e/calibre-page.spec.ts` (or a new Inbox spec) — AC-1's browser half

## Verification

- Automated: `test/inbox.test.ts` (line wording, 1 and N), a test-database test of the count (AC-1's fixture, the merge, the newer empty run, no run, AC-3); `test/query-budget.test.ts`; the e2e spec at w360 light and dark (44px, axe).
- Manual: in `npm run dev` after a sync that holds a near spelling → the Inbox shows *Calibre · 1 book waiting for a decision*; **Review** opens Settings → Calibre with the entry; *Merge* it → the Inbox row is gone on reload.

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
