---
id: TASK-211
title: 5.34 Plan one quarter at a time (3 of 4) — closed quarters on the picker, the plan page and the rail, and the Settings row
status: Review
depends_on: [TASK-209]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 22550240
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser at 390 and 1280px: the picker's 2027-Q2 chip is disabled and reads *Opens 18 Mar*, and axe passes on the picker, the plan page and Settings. TASK-209 and TASK-210 prove the `npm test` half; TASK-212 the dashboard line): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given N = 2 and today 2026-12-18, the picker for a To read book shows 2026's Q4 and 2027's Q1 enabled. 2027's Q2–Q4 are `aria-disabled`, reading *Opens 18 Mar*, *Opens 17 Jun* and *Opens 17 Sep*, each from the rule. *No quarter yet*, *On deck* and *Someday* are enabled. Pressing a disabled chip writes nothing and leaves focus on it.
- [x] AC-3: On `/books/plan?year=2027` with today 2026-12-18, an empty 2027-Q3 is a summary row reading *Opens 17 Jun*, with no *Plan this quarter…* and no *Suggest*. On the desktop rail, dropping a block on it writes nothing and the block returns. A 2027-Q2 that already holds a book lists that book, with no *Plan this quarter…*.
- [x] AC-4: Settings shows *Open the next quarter* reading 2 weeks. Setting it to 0 and reloading keeps 0, and the toast's Undo puts back 2. With 0 and today 2026-12-18, the picker's 2027-Q1 chip is disabled and reads *Opens 1 Jan*.
- [x] AC-5: `design/mockups.html` draws the closed chip (`moveplan`), the closed summary row (`plan`) and the Settings row (`settings`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (task 5.34).
- [x] AC-6: The picker, the plan page and the Settings row meet the UX floor (`docs/04-design.md` § 10): a disabled chip keeps its reason as visible text tied by `aria-describedby`; every control is real and named, ≥ 24px (44px on a phone row); contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- The planning sheet's quarter chips on a year's sheet (*Put in Q2* on next year), and the rebalance sheet's *Into the next quarter* (while the next quarter is closed) and *Even out the quarters* (a year with a closed quarter), still offer a closed quarter; the server refuses them (TASK-209). (*Move here* on a closed quarter's own sheet can no longer be reached: a closed quarter offers no *Plan this quarter…*.) Open question for TASK-212's plan, which changes the planning sheet (approved at plan) → docs/tasks/TASK-212-plan-reminder-screens.md § Context
- The drag readout's figure for a quarter that takes the drop (*Q3 +118k → 533k / 760k*) is now proved by `test/plan-rail.test.ts` alone: `plan-rail-drag.spec.ts`'s quarter drop moved to the lane, as next year's quarters are closed on most days → not tracked: the readout is a pure function the unit test pins, and the spec still drops on the lane and on a closed quarter
- Reviewed and kept: the plan page's next-year *opens on Q1* check now holds only with the rule off (`test/plan-page.test.tsx`), since next year's Q1 is a closed, empty row on most days → not tracked: accepted as is (TASK-211 AC-3 draws it closed)

## Plan

Approved 2026-12-05 (the owner pre-approved the plan and its recommendations at invocation).

**Steps**

1. `src/lib/plan-open.ts`: `closedUntil(period, today, weeks)`: the day a closed quarter opens, null once it is open (a year, On deck, a quarter open or over). `test/every-quarter-open.ts` also answers `closedUntil = () => null`, so the files that open every quarter stay open.
2. `src/app/api/plan/route.ts`: `GET ?firstYear=` and `?unplaced=` read the settings in the same wave (passed to `planYears` / `planCapacity`, so no second read) and give every quarter `opensOn` (`closedUntil` on the Eastern day). The client never recomputes the rule (task Context). `planYears` and `planCapacity` stay as they are.
3. `src/components/PlanPicker.tsx`: a quarter chip whose `opensOn` is set is `aria-disabled="true"`, shows *Opens 18 Mar* (`opensLabel`) in place of its word total, tied by `aria-describedby`; a press changes nothing and focus stays. *No quarter yet*, *On deck*, *Someday* untouched. The add sheet's *Year or quarter…* and *Plan for…* follow (same body).
4. `src/app/books/plan/page.tsx`: each quarter's `opensOn` from the settings it already reads; *Suggest* (`roomiest`) and the room line (`roomAhead`) count open quarters only, so an all-closed year has no room row.
5. `src/components/PlanQuarterRows.tsx`: a closed quarter with no books is a summary row that is not a button: its name and *Opens 17 Jun*, no *Plan this quarter…*. A closed quarter with books draws as today, its *Plan this quarter…* replaced by the grey text *Opens …*.
6. `src/components/PlanRail.tsx`, `src/components/RailDrag.tsx`, `src/lib/plan-rail.ts`: a closed column carries `data-closed` and *Opens …* in its foot from 768px (the room badge's place); `DropTarget.opensOn`; over a closed column the readout says *Q3 opens 17 Jun*, the column is not outlined, and a release writes nothing (the block stays).
7. `src/components/PlaceThem.tsx`: a closed quarter's button is `aria-disabled`, reads *Opens …* in place of its total (`aria-describedby`), and a press writes nothing.
8. Settings: `src/components/PlanOpensSetting.tsx` (new): a `Stepper` 0–12 (`PLAN_OPENS_BOUNDS`), row *Open the next quarter*, sub-line *2 weeks before it starts* (*On its first day* at 0), under a new *Plan* heading after *Parked* in `src/app/settings/page.tsx`. Saves 500 ms after the last change (as `PaceSettings`), then raises the Undo toast (*Open the next quarter: 0 weeks before*) whose Undo saves the value saved before; a failed save puts it back with Retry (`ParkedReviewSetting`'s way); `router.refresh()` after a save.
9. `src/app/globals.css`: the closed chip, summary row, rail foot and *Place them* button, tokens only, never `--danger`.
10. `design/mockups.html` and `design/mockups-index.md`: the closed chip (`moveplan`), the closed summary row (`plan`) and the Settings row (`settings`) at phone, 834px and desktop.

**Files**: as the steps; `src/lib/plan-rail.ts` (the drag readout) and `src/components/PlaceThem.tsx` are not in *Files likely touched*.

**Test strategy**

- AC-1 (this part): `test/e2e/plan-picker.spec.ts` *the quarter after next is disabled and reads its opening day* (390, 1280; the period and label derived from `today()`, today 2027-Q2 *Opens 18 Mar*), with axe; axe on the plan page (`plan-quarters.spec.ts`) and Settings (`settings.spec.ts`); `--danger` check on each.
- AC-2: `test/plan-opens-payload.test.ts` (GET `firstYear` on 2026-12-18, N = 2: Q1 null, Q2–Q4 `2027-03-18`, `2027-06-17`, `2027-09-17`); `test/plan-picker-closed.test.tsx` (the chips' `aria-disabled`, text, `aria-describedby`; *No quarter yet*, *On deck*, *Someday* enabled; a press posts nothing and leaves focus).
- AC-3: `test/plan-page.test.tsx` at 2026-12-18, `?year=2027` (Q3 *Opens 17 Jun*, no *Plan this quarter…*, *Suggest* not on it; Q2 with a book lists it with no *Plan this quarter…*); `test/e2e/plan-rail-drag.spec.ts` (a drop on next year's Q3 writes nothing, the block returns).
- AC-4: `test/settings.test.tsx` (the row reads 2 weeks, a change saves and Undo puts back); `test/plan-opens-payload.test.ts` (N = 0 on 2026-12-18: Q1 `2027-01-01`); `test/e2e/settings.spec.ts` (0 survives a reload; the toast's Undo puts back 2; with 0 the picker's next quarter reads *Opens 1 …*).
- AC-5: manual review of the frames (spec-reviewer reads them).
- AC-6: the e2e specs' axe (target-size, contrast, names) in light and dark in CI, `aria-describedby` asserted; ui-verifier screenshots at every `ui.viewports` width.
- Place them: `test/e2e/place-them.spec.ts` (a closed quarter's button is disabled with *Opens …*).

**Risks**: the plan-page tests at 2027-05-10 now see Q3 and Q4 closed (no *Plan this quarter…* there): update them. Browser specs can't pin the server's day, so they derive from `today()`; every spec that changes the weeks puts back 2.

**Size**: 14 source files, over 8; kept whole (already part 3 of 4; each change is small; owner's recommendation accepted).

**Plan revision 1 (during Phase 2, pre-approved: the owner approved every recommendation at invocation)**

- `src/app/settings/loading.tsx`: the new *Plan* row's skeleton, so the loading state keeps the loaded geometry (`settings.spec.ts` *the loading state draws the loaded rows' size*).
- `refusal()` in `src/lib/plan-open.ts`: a refused write's 409 shows the server's reason (*Q2 2027 opens 18 Mar.*) in the picker, *Place them* and the drag readout, in place of the generic line; and the picker treats a quarter chosen before its chips loaded closed as no choice.
- `test/plan-opens-setting.test.tsx` (new): the Settings row's press, save, Undo and Retry need a DOM, so they are a happy-dom file beside the static `settings.test.tsx` check.
- The rail's closed foot shows *Opens …* from 1024px (where the room badge shows), not from 768px.
- Browser specs the closed screens change, beyond the three planned: next year's quarters are all closed on most days, so `plan-sheet.spec.ts` opens its quarter sheet on the quarter you're in at a fast pace (and its held stretch-year test on the next quarter at 12 weeks, skipped in a quarter's first days, when no open quarter can show it); `plan-rail.spec.ts`, `plan-rail-drag.spec.ts`, `place-them.spec.ts` and `plan-reread.spec.ts` move their quarter targets to open ones or assert the closed state; `plan-picker.spec.ts`'s previews use the quarter you're in.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 NOT RUN (the local test cluster was down) → R2 FAIL (capacity.test.ts: the chips' route now adds `opensOn`) → fixed | Touched specs R1 FAIL (5: a closed over-capacity rail column lost its amber badge; four tests clicked an `aria-disabled` control without `force`) → fixed → R2 FAIL (1: the primary's click, same cause) → R3 PASS | Verify R3 PASS
- Push 1 (ed74e303), PR #417 | Schema R1 APPROVE (2 MINOR; the plan page now passes its day) | Spec R1 CHANGES (lost coverage of Place them's open quarter; no `--danger` check on the Settings row) | CI R1 FAIL (plan-rail.spec.ts:578 at w1280-light: Q2's foot now says when it opens; mockup-tablet.spec.ts:382: the settings mockup gained a fourth stepper) → fixed
- Verify R4 PASS | Push 2 (f3c9fd98) | Spec R2 APPROVE | CI R2 PASS (every shard) | Audit R1 PASS (every automated AC fails on the pre-task code) | UI R1 NOT RUN (dev database lacked migration 0041; `npm run db:migrate` applied it, under the owner's approval of every command for this task) → R2 PASS (AC-2, AC-3, AC-4, AC-6 at 360–1280, light and dark; 0 console errors; data left as found)
- Close-out: Follow-ups check APPROVE | Drift R1 update first (behind 1: TASK-210, PR #416, migration 0042; conflicts in `src/lib/plan-open.ts` and TASK-212's Context, each side adding beside the other) → rebased, both kept | Verify R5 PASS (rebased head: 156 files, 3153 tests)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4 (plus 3 rounds of the touched browser specs)
- Review rounds: 2 (spec 2, schema 1, audit 1, UI 1 after the dev migration)
- First-pass AC FAILs: 0 (the spec review's round-1 findings were test coverage: Place them's open quarter, the Settings row's `--danger` check)
- Plan revisions after approval: 1 (the loading skeleton, `refusal()`, the happy-dom setting test, the 1024px rail foot, and the browser specs the closed screens change)
- CI fix rounds: 1 of 4
