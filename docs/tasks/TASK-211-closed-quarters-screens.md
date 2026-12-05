---
id: TASK-211
title: 5.34 Plan one quarter at a time (3 of 4) — closed quarters on the picker, the plan page and the rail, and the Settings row
status: Ready
depends_on: [TASK-209]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-211 — 5.34 Plan one quarter at a time (3 of 4) — closed quarters on the picker, the plan page and the rail, and the Settings row

## Goal

Wherever you choose a quarter, a closed one is shown as closed with the day it opens, and offers nothing to press. Settings has the row that says how many weeks ahead the next quarter opens.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.34 (M17), *Nothing goes into a closed quarter*, *The setting* and *Not drawn yet* bullets. D-210. Feature F-23. Its **Check:** is the contract.
- **Split, 3 of 4.** TASK-209 built the rule, the setting and the server's refusal. This part draws them. TASK-210 stores *Done planning*; TASK-212 draws the reminder and ticks 5.34.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **The picker** (2.3, `src/components/PlanPicker.tsx`, `PlanPickerBody`): one row of years, then *On deck* and *Someday*; a year opens *No quarter yet* and Q1–Q4, each with its word total from `GET /api/plan?firstYear=` (`planYears`). A closed quarter's chip is `aria-disabled` with *Opens 18 Mar* (the day TASK-209's rule gives, short form) as its visible reason, as the picker already draws a disabled chip with `aria-describedby`. *No quarter yet*, *On deck* and *Someday* stay enabled. The years' payload carries each quarter's opening day, so the client never recomputes the rule. The add sheet's *Year or quarter…* (1.4c, `AddBooks.tsx`) and *Plan for…* open this picker, so they follow.
- **The plan page and the rail** (2.10, `src/app/books/plan/page.tsx`, `PlanQuarterRows.tsx`, `PlanRail.tsx`, `RailDrag.tsx`): a closed quarter that holds nothing is a summary row reading *Opens 18 Mar*, with no *Plan this quarter…* (`PlanSheetButton`) and no *Suggest*, and takes no drop. A closed quarter that holds books (planned before this, TASK-209 AC-5) draws them as today, with no *Plan this quarter…*. 2.10's *Suggest* (`suggest`, *the one ahead with the most room*) picks among open quarters only. 2.8's *Place them* (`PlaceThem`) offers open quarters only.
- **The Settings row** (2.0, `src/app/settings/page.tsx`): *Open the next quarter*, N weeks before, 0–12, default 2, beside *Review parked items* (`ParkedReviewSetting.tsx`: a press saves at once and raises the Undo toast; a failed save puts the value back with Retry). The plan picks the control: a stepper as the pace settings use (2.0b, `PaceSettings`), or chips.
- **Not drawn yet.** `design/mockups.html` gains the closed chip (§ `moveplan`), the closed summary row (§ `plan`) and the Settings row (§ `settings`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (`ui.redrawFiles`).
- Design: `design/Plan Rail Spec.dc.html` (the rail's lanes); `docs/04-design.md` § 6 (plan rail), § 10 The UX floor; `.claude/rules/ui.md` (a disabled control keeps its reason visible; never red).
- Decisions: D-210, D-37, D-38, D-139.
- *From TASK-209 (5.34, PR #415):* the rule is `src/lib/plan-open.ts`: `quarterOpensOn(period, weeks)`, `isQuarterOpen(period, today, weeks)`, `opensLabel(day)` (*18 Mar*, the chip's short form), `PLAN_OPENS_BOUNDS` and `DEFAULT_PLAN_OPENS_WEEKS`; `readingSettings()` already answers `planOpensWeeks`, and `PATCH /api/settings` takes it (0–12). A refused write answers `409 { error: "Q2 2027 opens 18 Mar.", reason: "closed", period, opensOn }`. The picker's preview is never refused (D-211), so until the chip is disabled a closed quarter still shows its figure. Until this task draws them, the screens show their generic error on a refusal: the picker's move, *Place them* (*Couldn't place it.*), the rail's drag readout (*Couldn't move it.*) and the plan sheet's row; only the rebalance sheet shows the server's reason. Two more places offer a closed quarter and aren't in the bullets above: the rebalance sheet's *Into the next quarter* (5.27's quarter sheet, while the next quarter is closed) and *Even out the quarters* (2.7, on any year with a closed quarter), both refused whole by the server; and the plan sheet's *Put in Q…* and *Move here* on a closed quarter's sheet. The browser specs that wrote a closed quarter were moved to the quarter you're in or a bare year, or now assert the refusal (D-211): `plan-picker`, `place-them`, `rebalance`, `plan-rail-drag`, `plan-rail`, `plan-sheet`, `book-detail`, `plan-reread`, `book-search`, `parked-review`, `books-dashboard`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser at 390 and 1280px: the picker's 2027-Q2 chip is disabled and reads *Opens 18 Mar*, and axe passes on the picker, the plan page and Settings. TASK-209 and TASK-210 prove the `npm test` half; TASK-212 the dashboard line): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: Given N = 2 and today 2026-12-18, the picker for a To read book shows 2026's Q4 and 2027's Q1 enabled. 2027's Q2–Q4 are `aria-disabled`, reading *Opens 18 Mar*, *Opens 17 Jun* and *Opens 17 Sep*, each from the rule. *No quarter yet*, *On deck* and *Someday* are enabled. Pressing a disabled chip writes nothing and leaves focus on it.
- [ ] AC-3: On `/books/plan?year=2027` with today 2026-12-18, an empty 2027-Q3 is a summary row reading *Opens 17 Jun*, with no *Plan this quarter…* and no *Suggest*. On the desktop rail, dropping a block on it writes nothing and the block returns. A 2027-Q2 that already holds a book lists that book, with no *Plan this quarter…*.
- [ ] AC-4: Settings shows *Open the next quarter* reading 2 weeks. Setting it to 0 and reloading keeps 0, and the toast's Undo puts back 2. With 0 and today 2026-12-18, the picker's 2027-Q1 chip is disabled and reads *Opens 1 Jan*.
- [ ] AC-5: `design/mockups.html` draws the closed chip (`moveplan`), the closed summary row (`plan`) and the Settings row (`settings`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (task 5.34).
- [ ] AC-6: The picker, the plan page and the Settings row meet the UX floor (`docs/04-design.md` § 10): a disabled chip keeps its reason as visible text tied by `aria-describedby`; every control is real and named, ≥ 24px (44px on a phone row); contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The rule, the setting's storage and the server's refusal (TASK-209).
- The dashboard line, the Inbox row and *Done planning* (TASK-210, TASK-212).
- Moving books out of a closed quarter (TASK-209 AC-5 keeps them where they are).

## Files likely touched

- `src/components/PlanPicker.tsx` — the closed chip and its reason
- `src/db/queries.ts` (`planYears`) or `src/app/api/plan/route.ts` — each quarter's opening day in the years payload
- `src/components/PlanQuarterRows.tsx`, `src/components/PlanRail.tsx`, `src/components/RailDrag.tsx` — the closed summary row, no drop, *Suggest* among open quarters
- `src/app/settings/page.tsx` and a new setting component (as `ParkedReviewSetting.tsx`) — the Settings row
- `design/mockups.html`, `design/mockups-index.md` — the three frames
- `test/e2e/plan-picker.spec.ts`, `test/e2e/plan-quarters.spec.ts`, `test/e2e/settings.spec.ts` — AC-1's part, AC-2 to AC-4

## Verification

- Automated: the three e2e specs above at w390-light and w1280-light with axe. They pin today, as the plan specs for 5.21 and 5.22 do.
- Manual: `npm run dev`, Library → a To read book → *Plan for…* → next year → Q2 is disabled with *Opens …*; Settings → set the weeks to 0 → reopen the picker → the next quarter reads *Opens 1 …*.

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
