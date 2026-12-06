---
id: TASK-212
title: 5.34 Plan one quarter at a time (4 of 4) — the reminder on the dashboard and in the Inbox, and Done planning
status: Ready
depends_on: [TASK-210, TASK-211, TASK-208]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-212 — 5.34 Plan one quarter at a time (4 of 4) — the reminder on the dashboard and in the Inbox, and Done planning

## Goal

When the next quarter opens, a quiet line on the books dashboard and a row in the Inbox say it's time to plan it. Both open the plan sheet with On deck first, and both stay until you press *Done planning*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.34 (M17), *The reminder stays until the plan is made* and *Not drawn yet* bullets. D-210, D-105. Feature F-23. Its **Check:** is the contract.
- **Split, 4 of 4.** TASK-209 built the rule, TASK-210 *Done planning* and `planReminder`, TASK-211 the closed quarters on screen. This part draws the reminder, and **its merge ticks 5.34**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **The line.** The books dashboard's rollup slot (2.2, `src/app/books/page.tsx`, `data-slot="rollup"`) already carries *Coming out*'s line and 5.15's *Review 9 parked →* (`ParkedReviewLine.tsx`). It gains a grey line, *Plan Q1 2027 →*, when `planReminder` answers a quarter. No push (D-105), no nudge copy, never red. The plan sets its order among the slot's lines against the frame.
- **The Inbox row.** The Inbox (`src/app/inbox/page.tsx`, `src/lib/inbox.ts`) lists a *Plan Q1 2027* row at its top while it is due, as the *Parked review* row heads it (task 5.15). The plan sets the order when both are due.
- **Where they go.** Both open 2.10b's planning sheet (`src/components/PlanSheet.tsx`, `PlanSheetButton`, opened with a quarter `target`) on the due quarter, with the *On deck* suggestion group first and its books in 5.33's rank (TASK-207 gives `planSuggestions` rank order; this task puts the group first when the sheet is opened from the reminder, or always, as the plan decides). The plan says whether the line is a link to `/books/plan?plan=<period>` that opens the sheet, or opens the sheet in place.
- **The sheet's *Done planning*.** One button in the sheet's foot, offered when its target is the due quarter. It calls TASK-210's `POST /api/plan/planned` and raises the Undo toast, whose Undo calls `DELETE`. The line and the Inbox row go when it's pressed and come back on Undo. An empty plan is allowed.
- **Not drawn yet.** `design/mockups.html` gains the dashboard line (§ `bdash`), the Inbox row (§ `capture`) and *Done planning* in the sheet (§ `plan`, the planning sheet) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (`ui.redrawFiles`).
- Design: `design/STYLE_GUIDE.md` § 14 (the five slots); `docs/04-design.md` § 10 The UX floor, § 12 The dashboards; `.claude/rules/ui.md` (nothing on a dashboard is red; amber clears when you decide, grey otherwise).
- Decisions: D-210, D-105, D-40, D-139.
- *From TASK-210 (5.34, PR #416):* what TASK-210 built for this part (D-212). `planReminder(userId, day = today())` in `src/db/queries.ts` answers the due quarter (`2027-Q1`) or null: once the next quarter is open it alone can be due, before that the quarter you're in. `POST /api/plan/planned { period }` answers `{ ok, period, recorded }` (`recorded` false on a second press, nothing changed); a closed quarter, a bare year or On deck answers **400** (a closed one with `{ error, reason: 'closed', period, opensOn }`). The Undo is `DELETE /api/plan/planned { period }`, `{ ok: true }`, and 409 when there is no row. Migration 0042 records the quarter it lands in, so on the development database the line shows only once the next quarter opens (or after deleting that row).
- *From TASK-211 (5.34, PR #417), open question for the plan:* TASK-211 drew closed quarters on the picker, the plan page, the rail and *Place them* (a closed quarter offers no *Plan this quarter…*, so the plan sheet can only be opened on an open quarter or a year). Two places still offer a closed quarter, and the server refuses them (TASK-209): the planning sheet's quarter chips on a year's sheet (*Put in Q2* on next year), and the rebalance sheet's *Into the next quarter* (while the next quarter is closed) and *Even out the quarters* (a year with a closed quarter). This task changes the planning sheet (*Done planning*): draw its closed chips there as the picker does (`aria-disabled`, *Opens 18 Mar*, from an `opensOn` the sheet's payload carries; `closedUntil` in `src/lib/plan-open.ts`), or leave both sheets for a roadmap item of their own?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser at 390 and 1280px: the dashboard line opens the plan sheet on 2027-Q1 with *On deck* first; nothing resolves to `--danger`; axe passes. TASK-209 to TASK-211 prove the rest): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with N = 2 and today 2026-12-01, 2026-Q4 is open and
2027-Q1 is closed, opening 2026-12-18; on 2026-12-18, 2027-Q1 is open
and 2027-Q2 is not; with N = 0, 2027-Q1 opens 2027-01-01. A write
placing a book in 2027-Q2 is refused with its reason and writes nothing,
while `2027` and On deck are accepted. With today 2026-12-18 and 2027-Q1
not planned, the reminder is due; *Done planning* makes it not due, and
its Undo makes it due again. In the browser (0.11) at 390 and 1280px:
the picker's 2027-Q2 chip is disabled and reads *Opens 18 Mar*; the
dashboard line opens the plan sheet on 2027-Q1 with *On deck* first;
nothing resolves to `--danger`; axe passes.
- [ ] AC-2: Given today 2026-12-18, N = 2 and 2027-Q1 not planned, the books dashboard's rollup slot shows *Plan Q1 2027 →* in grey, and the Inbox's first rows include *Plan Q1 2027*. Given 2027-Q1 planned, or today 2026-12-17, neither shows.
- [ ] AC-3: Given On deck ranked B, A, opening the sheet from the line shows the *On deck* group before every other group, listing B then A. Adding one book to 2027-Q1 from it places that book at the quarter's end.
- [ ] AC-4: In that sheet, *Done planning* removes the dashboard line and the Inbox row once the sheet closes. The toast's Undo brings both back. With nothing added to the quarter, *Done planning* still records it.
- [ ] AC-5: `design/mockups.html` draws the line (`bdash`), the Inbox row (`capture`) and *Done planning* (the planning sheet, `plan`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (task 5.34).
- [ ] AC-6: The line, the Inbox row and the sheet's foot meet the UX floor (`docs/04-design.md` § 10): real links and buttons with names that say the quarter, ≥ 24px (44px on a phone row); contrast in light and dark; no computed colour on the dashboard equals `--danger`; the five slots keep their order; screenshots at each `ui.viewports` width.

## Out of scope

- The due rule and the `quarter_planned` write (TASK-210).
- An email or push notification (7.6; D-105).
- The close-of-quarter review and *Left from Q4* in the sheet (5.35, TASK-214).

## Files likely touched

- `src/components/PlanReminderLine.tsx` (new, as `ParkedReviewLine.tsx`) — the dashboard line
- `src/app/books/page.tsx` — reads `planReminder`, draws the line in the rollup slot
- `src/app/inbox/page.tsx`, `src/lib/inbox.ts` — the *Plan Qn* row at the top
- `src/components/PlanSheet.tsx` — *On deck* first, *Done planning* with Undo
- `design/mockups.html`, `design/mockups-index.md` — the three frames
- `test/e2e/plan-reminder.spec.ts` (new) — AC-1's part, AC-2 to AC-4; `test/inbox.test.ts` — the row's order and text

## Verification

- Automated: `test/e2e/plan-reminder.spec.ts` at w390-light and w1280-light with axe, pinning today; `test/inbox.test.ts`.
- Manual: `npm run dev` with today inside the window (or N raised in Settings until the next quarter is open), the books dashboard shows *Plan Qn YYYY →*. It opens the sheet with On deck first; *Done planning* removes the line and Undo brings it back.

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
