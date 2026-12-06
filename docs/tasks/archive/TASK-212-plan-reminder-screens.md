---
id: TASK-212
title: 5.34 Plan one quarter at a time (4 of 4) — the reminder on the dashboard and in the Inbox, and Done planning
status: Done
depends_on: [TASK-210, TASK-211, TASK-208]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 19fc77e6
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser at 390 and 1280px: the dashboard line opens the plan sheet on 2027-Q1 with *On deck* first; nothing resolves to `--danger`; axe passes. TASK-209 to TASK-211 prove the rest): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given today 2026-12-18, N = 2 and 2027-Q1 not planned, the books dashboard's rollup slot shows *Plan Q1 2027 →* in grey, and the Inbox's first rows include *Plan Q1 2027*. Given 2027-Q1 planned, or today 2026-12-17, neither shows.
- [x] AC-3: Given On deck ranked B, A, opening the sheet from the line shows the *On deck* group before every other group, listing B then A. Adding one book to 2027-Q1 from it places that book at the quarter's end.
- [x] AC-4: In that sheet, *Done planning* removes the dashboard line and the Inbox row once the sheet closes. The toast's Undo brings both back. With nothing added to the quarter, *Done planning* still records it.
- [x] AC-5: `design/mockups.html` draws the line (`bdash`), the Inbox row (`capture`) and *Done planning* (the planning sheet, `plan`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (task 5.34).
- [x] AC-6: The line, the Inbox row and the sheet's foot meet the UX floor (`docs/04-design.md` § 10): real links and buttons with names that say the quarter, ≥ 24px (44px on a phone row); contrast in light and dark; no computed colour on the dashboard equals `--danger`; the five slots keep their order; screenshots at each `ui.viewports` width.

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

- The rebalance sheet still offers a closed quarter: *Into the next quarter* (while the next quarter is closed) and *Even out the quarters* (a year with a closed quarter); the server refuses both (TASK-209). A roadmap item of its own beside 5.34, drawing them as the picker does. (approved at plan) → `docs/05-roadmap.md` § 5.34b (new), `docs/06-tasklist.md` § M17 (5.34b row)
- Candidate: the product brief's feature index row F-23 (`docs/01-product.md`) lists the roadmap items serving it and does not yet name 5.34b, which the task list maps to F-23 → not tracked: a planning-doc edit needs the owner's approval; the owner can ask for it with this PR
- `truncateAll` (`test/db.ts`) leaves `quarter_planned` alone, so a test that renders a page reading `planReminder` on a real or fixed day must record its own quarters, as `test/inbox.test.ts`, `test/books-dashboard.test.ts` and the e2e `global-setup.ts` now do → not tracked: accepted as is (the table is the owner's, not a user's, and a test that wants the reminder due clears it)

## Plan

*Approved by the owner 2026-12-06 ("approve"; every recommendation taken).*

### Decisions

1. **Where the line and the row go.** Both are real links to `/books/plan?year=<due year>&plan=<due quarter>`. The plan page opens the sheet on that quarter on load, only when the quarter is open; closing it drops `plan=` from the URL (`router.replace`) and puts focus on that quarter's *Plan this quarter…* button (else the page heading). The dashboard gets no sheet host: it would need next year's figures it doesn't read.
2. **On deck first** whenever the sheet's target is the due quarter (`planReminder`), which is also when *Done planning* shows. Other targets keep 2.10b's group order.
3. **Order.** Inbox: *Plan Q1 2027* above *Parked review*. Dashboard rollup: *Coming out* → *Plan Q1 2027 →* → *Review 3 parked →* → the progress link.
4. ***Done planning*** is a primary button (`btn`) in the sheet's foot beside *Done* (`btn sec`). It sends `POST /api/plan/planned { period }`, closes the sheet, and raises the toast *Q1 2027 planned* with Undo (`DELETE`). An empty plan is allowed. A refused POST shows the server's line in the sheet and keeps it open.
5. **TASK-211's question.** In this sheet, a year's closed quarter chips are drawn as the picker draws them (`aria-disabled`, *Opens 18 Mar*, from the `opensOn` the plan page already works out with `closedUntil`, passed on `PlanFigures`). The rebalance sheet goes to a roadmap item (Follow-ups).

**Copy.** Dashboard line: *Plan Q1 2027 →*, grey, `.plan-line`. Inbox row: title *Plan Q1 2027*, line `books` badge + *starts 1 Jan* (or *started 1 Jan* once the quarter is under way and still unplanned), button **Plan** with `aria-label="Plan Q1 2027"`.

### Steps

1. `src/lib/inbox.ts`: `planReminderLine(period, day)` → *starts 1 Jan* / *started 1 Jan*.
2. `src/components/PlanReminderLine.tsx` (new, as `ParkedReviewLine.tsx`): the grey link, null when nothing is due. `src/app/books/page.tsx` reads `planReminder(userId, day)` in its one wave and draws the line between *Coming out* and the parked review.
3. `src/app/inbox/page.tsx`: reads `planReminder`; the row heads the list above *Parked review*, counted in the heading. The dashboards' inbox chip still counts notes only.
4. `src/app/books/plan/page.tsx`: reads `planReminder` in its wave and `?plan=`; passes `PlanSheetHost` `initial` (the `plan` param when it is an open quarter of the shown year) and `due`, and the quarters' `opensOn` on `figures`.
5. `src/components/PlanSheet.tsx`: `PlanSheetHost` opens on `initial` (opener: that quarter's `[data-plan-target]` button, else the `h1`) and drops `plan=` on close; `PlanBody` puts *On deck* first when `target === due`, draws *Done planning* in the foot when `target === due`, with the Undo toast and `router.refresh()`; `Row`'s year chips draw a closed quarter as the picker does.
6. `src/app/globals.css`: `.plan-line` joins the rollup slot's grey lines (the `:is(.coming-out,.parked-line,.progress-link)` rule), and the closed chip's style if the picker's class can't be reused.
7. `design/mockups.html` and `design/mockups-index.md`: the line (`bdash`), the Inbox row (`capture`) and *Done planning* in the planning sheet (`plan`) at phone, 834px and desktop, with notes entries (task 5.34, TASK-212).

### Files

- `src/lib/inbox.ts`, `src/components/PlanReminderLine.tsx` (new), `src/app/books/page.tsx`, `src/app/inbox/page.tsx`, `src/components/PlanSheet.tsx`: as listed in Files likely touched.
- `src/app/books/plan/page.tsx` (**not in Files likely touched**): reads `planReminder` and `?plan=`, passes `initial`, `due` and `opensOn` to the host.
- `src/app/globals.css` (**not listed**): `.plan-line` and possibly the closed chip.
- `design/mockups.html`, `design/mockups-index.md`: the three frames (`ui.redrawFiles`).
- `test/plan-reminder.test.ts` (new, **not listed**; instead of `test/inbox.test.ts`): page renders at a fixed day need `today` mocked, which would move every other test in `test/inbox.test.ts` and `test/books-dashboard.test.ts`.
- `test/plan-page.test.tsx` (**not listed**): `?plan=` and the closed chips.
- `test/query-budget.test.ts` (**not listed**): `/books` 15 → 16, `/inbox` and `/books/plan` +1 each.
- `test/e2e/plan-reminder.spec.ts` (new).

### Test strategy

- AC-1 (this part): `test/e2e/plan-reminder.spec.ts` at w390-light and w1280-light (the spec sets its own viewports): the dashboard line opens the plan sheet on the due quarter with *On deck* first; no computed colour on the dashboard equals `--danger`; axe passes. The browser can't fix the server's day, so the spec sets `plan_opens_weeks = 12`, clears `quarter_planned` for this quarter and the next, and expects `reminderQuarter(today(), 12, ∅)` (on the first days of a quarter that is the current one). The roadmap's 2027-Q1 days are proved in `test/plan-reminder.test.ts` at 2026-12-18 and by TASK-209 and TASK-210.
- AC-2: `test/plan-reminder.test.ts`, day 2026-12-18, N = 2, 2027-Q1 unplanned: `/books` rollup has `.plan-line` *Plan Q1 2027 →* after *Coming out* and before the parked line, linking `/books/plan?year=2027&plan=2027-Q1`; `/inbox`'s first row is *Plan Q1 2027*. On 2026-12-17 (2026-Q4 recorded) and with 2027-Q1 recorded, neither shows.
- AC-3: e2e: On deck seeded ranked B, A; the sheet's first group is *On deck*, B then A; *Put in* on one places it at the quarter's end (its `reading_plan.ordinal` is the quarter's highest).
- AC-4: e2e: *Done planning* → the sheet closes; the dashboard line and the Inbox row are gone; the toast's Undo brings both back; with nothing added it still records (the `quarter_planned` row). `test/plan-reminder.test.ts`: the route's POST then DELETE make the page render without, then with, the line.
- AC-5: spec-reviewer checks the frames and the index rows; manual look.
- AC-6: e2e: the line, row and foot buttons have names that say the quarter, are ≥ 24px (44 on the phone row); axe `color-contrast` and `target-size`; the five slots' `data-slot` order unchanged; ui-verifier screenshots at every `ui.viewports` width, light and dark.
- `test/plan-page.test.tsx`: `?plan=2027-Q1` with the quarter open draws the host open on it; a closed or malformed `plan` opens nothing; `Row` on a year draws a closed chip `aria-disabled` with *Opens 18 Mar*.

### Risks / open questions

- Opening on load from 1024px has no opener element: focus falls back to the quarter's button, else the heading.
- The query-budget pins rise by one query on three routes, still one wave each.
- Size: 7 source + 2 design + 5 test files, over the 8-file line; kept whole because this is already part 4 of a split and the frames must ship in the same PR (`ui.redrawFiles`).

### Revisions after approval

- `plan=` is dropped from the URL when the page loads (a `useEffect` in `PlanSheetHost`), not when the sheet closes (step 5): the sheet pushes its own history entry, so a drop on close left the old entry's URL naming the quarter and a reload or Back reopened it. The host keeps the first target in state so the refresh a placement makes can't close it. Same outcome, simpler.
- `test/plan-reminder.test.ts` (TASK-210's) was extended, and `test/plan-page.test.tsx` too; no new `test/plan-reminder.test.ts`.
- Files beyond the plan, each so other tests stay independent of the day: `test/inbox.test.ts`, `test/inbox.test.tsx`, `test/books-dashboard.test.ts` (record the quarters as planned, or mock `planReminder`), `test/e2e/global-setup.ts` (the same for every browser spec), `test/e2e/shard-times.json` (recorded times for the new spec, so the shard-balance test holds), `test/e2e/plan-sheet.spec.ts` (its Put in Q2 refused flow: the chip is now disabled), `docs/02-architecture.md` (the three routes' query budget, 15→16, 6→7, 3→4, with the reason, as its Performance budget asks), `docs/05-roadmap.md` and `docs/06-tasklist.md` (the 5.34 ticks and 5.34b).
- The Inbox's *Plan* button is 44px on the phone (`.row.note.plan-reminder .btn`), as AC-6 reads, where the other note rows' buttons are 32px.

## Review log

Verify R1 FAIL(10: 9 inbox tests reading a real-day Plan row, shard balance) → R2 PASS → R3 PASS | CI R1 FAIL(plan-sheet.spec ×2 per project, rebalance.spec ×4 after it in one worker) → fixed, CI R2 on the fix: see the PR's checks | Audit R1 PASS | Spec R1 CHANGES (AC-5 desktop `plan` frame dated 18 Dec drew Q2–Q4 open; books-dashboard parked-line test read `quarter_planned`; deviations unrecorded) → fixed, re-checked in R2 | UI R1 NOT RUN (the ui-verifier was denied reading the passcode to sign in; the browser spec's 360/834/1280px light and dark checks, with axe and contrast, and CI's every-project run stand in; not independent)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (spec-reviewer CHANGES, fixed) and the close-out check
- First-pass AC FAILs: 1 (AC-5, the desktop frame)
- Plan revisions after approval: 4 (see Revisions after approval)
