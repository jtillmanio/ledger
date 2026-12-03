---
id: TASK-174
title: 5.27 Say when the quarter you're in won't fit the time left
status: Done
depends_on: [TASK-168]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 44e1ac00
---

# TASK-174 — 5.27 Say when the quarter you're in won't fit the time left

## Goal

When the quarter you're in holds more unread words than your pace can read in its days left, the dashboard and the plan say so in one amber line, and you clear it by choosing: move the rest, or keep it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.27 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Warning when falling behind in plan.* Not a cutover gate.
- Depends on 5.21 (TASK-168): the days-left capacity of the quarter you're in is the figure this compares against.
- Today: the dashboard's *This quarter* strip (`src/components/QuarterStrip.tsx`, 2.2, drawn by `src/app/books/page.tsx`) reads *n of m read · planned · a quarter* whatever the date; 2.7's amber card (`src/components/YearDecision.tsx`) is for a year planned past its capacity, and its rebalance sheet (`src/components/RebalanceSheet.tsx`, `POST /api/plan/rebalance`) moves the overage, the quarter's last-ranked books (`plan_overage`, D-37). The plan page's quarters are `src/components/PlanQuarterRows.tsx`.
- **When:** the quarter you're in has more words still to read (its books not Read, Stopped or Parked) than fit its days left, as 5.21 counts them.
- **Copy:** what is left against what fits (*172k left to read, about 98k fits by 31 Dec*; the figures are the entry's sample, not a fixture), amber (`--blocked`), never `--danger` (hard rule 6); the word *behind* stays off both screens as 2.2 and 2.10b say, unless the owner lifts that at plan time.
- **Stop and ask at plan time:** where *Keep it* is kept. 2.7's `plan_acceptance` (`src/db/schema.ts`) is keyed by year alone, so a quarter's is a new row shape or a new column: a schema change, asked before it is made (CLAUDE.md). A new table goes in `src/db/export-tables.ts` (hard rule 7) and carries no `user_id` (D-91). The answer makes a decisions row.
- Schema and UI together: under `workflow.splitPolicy` `split`, the plan may split this into the stored *Keep it* with its derived warning, and the two screens' line.
- Amber clears when you decide, keeping included (`.claude/rules/ui.md` § Style).
- Screens: `bdash` (the *This quarter* strip; the feel pass, D-40, draws the dashboard: `design/Ledger Feel Review.dc.html`, `design/STYLE_GUIDE.md` §14) and `plan` in `design/mockups.html`; both are redrawn with the line (`ui.redrawFiles`).
- Rules: `.claude/rules/ui.md`, `.claude/rules/schema.md`; the UX floor (`docs/04-design.md` § 10).
- *From TASK-168 (5.21, PR #395):* the figure is `plan_capacity_on(p_today)`'s `capacity` (D-203): for the quarter you're in, the days left × your pace **plus the words already read there**, so *what fits* is `capacity − read words` and the room is `capacity − planned_words`; every reader passes `today()`, so a test fixes the day with one mock (`test/capacity.test.ts`). The dashboard strip (`src/components/QuarterStrip.tsx`) still labels that figure *Xk a quarter*, which for this quarter now means read plus what the days left hold; the line this task adds to that strip is the place to settle its wording.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01, 2026-Q4 holding 300,000 words to read raises the warning with 258,075 fitting, and holding 200,000 does not; a Read book in the quarter adds nothing to what is left. In the browser (0.11) at 390 and 1280px: the line is under the strip and on the plan page's Q4, resolves to `--blocked` and never `--danger`, contains no *behind*; *Keep it* turns it grey and a reload keeps it grey; *Move the rest…* opens the rebalance sheet on 2026-Q4; axe passes.
- [x] AC-2: Given the warning, the line names both figures, what is left to read and what fits by the quarter's last day, as derived (expected: the same two numbers the test computes for the fixture).
- [x] AC-3: Given *Keep it* was chosen in 2026-Q4, when today is 2027-01-01, no line is drawn for 2026-Q4 and 2027-Q1's line, if any, is amber again (expected: *Keep it* lasts the rest of its quarter only).
- [x] AC-4: A quarter that isn't the one you're in never draws the line, on either screen.
- [x] AC-5: The dashboard and the plan page meet the UX floor (`docs/04-design.md` § 10) for the line: glyph and text, never colour alone; *Move the rest…* and *Keep it* real buttons with names, 44px on the phone; nothing red on the dashboard; screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The year's over-capacity card and its acceptance (2.7): unchanged.
- Counting capacity from today: 5.21 (TASK-168).
- Reordering the plan page's quarters: 5.22 (TASK-169).
- Notifications or anything outside the two screens.

## Files likely touched

- `src/db/schema.ts` and a `drizzle/` migration, only after the owner's yes on where *Keep it* lives; `src/db/export-tables.ts` if a table is added
- `etl/views.sql`: the quarter's words left, derived
- `src/db/queries.ts`: read the warning and its *Keep it*
- `src/components/QuarterStrip.tsx`, `src/components/PlanQuarterRows.tsx`: the line
- an API route for *Keep it* (beside `src/app/api/plan/rebalance/`)
- `test/…`: AC-1's data half and AC-3 (vitest); a browser spec for AC-1's browser half, AC-4, AC-5
- `design/mockups.html`, `design/mockups-index.md` (`ui.redrawFiles`)

## Verification

- Automated: a vitest against `TEST_DATABASE_URL` for AC-1's figures and AC-3; a browser spec at 390 and 1280px, light and dark, with axe; `test/plan-acceptance.test.ts` still passes.
- Manual: on the dev database in December with Q4 over-planned → expected: the amber line on the dashboard and the plan; *Keep it* → grey, still grey after a reload.

## Follow-ups

- `docs/03-data-model.md`'s views and tables lists don't name `quarter_keep`, `quarter_pace_on` or `quarter_rest_on`; a planning-doc edit, so queued for the owner's yes → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- The quarter sheet's *Move it to On deck* button reads *Drop 1 book* under *Nothing is deleted* (UI walk): the year sheet's built wording (2.7), which the `rebalance` notes already flag as the review's unbuilt *Move* (E15) → not tracked: one wording for both sheets, to change together with 2.7's when the owner wants it
- `etl/test_views.sql` has no rows for `quarter_rest_on` (schema review R2, MINOR, optional): ties, unknown counts, a book in hand → not tracked: `test/quarter-pace.test.ts` covers the rule and the read-after-unread case; the view-level rows are optional
- A book in hand past the line can leave it amber with nothing to move (schema review R2, NOTE): by design, the sheet says so and *Keep it* still settles it (D-204) → not tracked: designed behaviour

## Plan

Approved by the owner with the recommendations below (2026-12-02: "approve plan with recommendations", "don't ask any questions"). The three preflight calls, each the recommendation the owner pre-approved:

- **Stacked on 5.21.** TASK-168 is Done on its branch, PR #395 unmerged; this branch starts from `task/5.21-capacity-counts-time-left` and its PR targets `main`, carrying 5.21's commits until #395 merges, then rebased `--onto origin/main`.
- **Where *Keep it* lives (the task's "stop and ask"):** a new table `quarter_keep (period text primary key, CHECK period ~ '^\d{4}-Q[1-4]$', kept_at timestamptz not null default now())`, no `user_id` (D-91), in `CATALOG_TABLES` (hard rule 7), an additive migration (no down file). Keyed by period, so a keep only matters while today is in that quarter: AC-3 for free. No figure is stored: the line is grey for the rest of the quarter whatever is added (the entry's "settles it to grey for the rest of the quarter"). D-204.
- **Size:** schema and UI together, over 8 files; kept whole (`splitPolicy` would split), because AC-1 spans `npm test` and the browser and the ACs are the owner's to divide. `autonomy: attended` already.

**Steps**

1. Schema: `quarterKeep` in `src/db/schema.ts`, `npm run db:generate`, `quarter_keep` in `src/db/export-tables.ts`.
2. `etl/views.sql`: `quarter_pace_on(p_today date)`, one row per user for the quarter `p_today` is in (from `plan_capacity_on(p_today)` and `plan_book_words`): `period`, `left_words` (its counted books not read; an unknown count 0), `fits_words` (capacity − read words, what the days left hold), `warn` (left > fits), `kept` (a `quarter_keep` row for the period).
3. `src/db/queries.ts`: `quarterPace(userId, day = today())`. `src/db/writes.ts`: `keepQuarter(period)`, `undoKeepQuarter(period)`; `moveOverage` takes a quarter (`2026-Q4`) as well as a year: that quarter's books past its rule, to read, into the next quarter's end in their order (`next`) or On deck.
4. `src/app/api/plan/rebalance/route.ts`: GET `?period=` answers the quarter's pace, overage and the next quarter's count; POST `{ action: next | on_deck | keep, period }`; DELETE `{ undo: { kind: "keep", period } }`.
5. `src/components/RebalanceSheet.tsx`: a quarter mode (`RebalanceButton period`), three peers: *Move the rest into Q1 2027*, *Move it to On deck*, *Keep it*.
6. `src/components/QuarterPaceLine.tsx` (new, client): `.decide` amber with `?` and *172k left to read, about 98k fits by 31 Dec.*, *Move the rest…* and *Keep it*; kept, `.decide.settled` grey with `✓`, *Kept for the rest of Q4* and *Undo*. Under the strip in `src/app/books/page.tsx`; on the current quarter in `src/components/PlanQuarterRows.tsx` (read in `src/app/books/plan/page.tsx`). `QuarterStrip`'s *Xk a quarter* becomes *Xk this quarter* (TASK-168's follow-up).
7. Tests (below), `design/mockups.html` `bdash` and `plan` frames with the line, `design/mockups-index.md`, D-204.

**Files:** `src/db/schema.ts`, `drizzle/0037_*.sql` + meta, `src/db/export-tables.ts`, `etl/views.sql`, `src/db/queries.ts`, `src/db/writes.ts`, `src/app/api/plan/rebalance/route.ts`, `src/components/RebalanceSheet.tsx`, `src/components/QuarterPaceLine.tsx` (new), `src/components/QuarterStrip.tsx`, `src/components/PlanQuarterRows.tsx`, `src/app/books/page.tsx`, `src/app/books/plan/page.tsx`, `src/app/globals.css` (if the line needs a rule), `test/quarter-pace.test.ts` (new), `test/e2e/quarter-pace.spec.ts` (new), `test/e2e/books-dashboard.spec.ts` (the strip's label), `design/mockups.html`, `design/mockups-index.md`, `docs/review/decisions.md`.

- *Revision 1 (Verify R1):* `test/query-budget.test.ts` and `docs/02-architecture.md` § Performance budget, `/books` 14 → 15 and `/books/plan` 5 → 6 (the pace's one row, in the same wave; the budget's own rule); `test/comics-load.test.ts` (`quarter_keep` is a books table); `test/e2e/shard-times.json` (the new spec priced from its local runs, so the 8-shard plan stays balanced); `src/lib/plan-rail.ts` (`paceText`, `quarterLastDay`); `test/e2e/settings.spec.ts` (the strip's *this quarter*).

- *Revision 2 (Spec R1):* the plan page's line is drawn as two phone frames on `rebalance` (the quarter with its line, kept and not, and the sheet on the quarter), not in the `plan` frames, which show 2027, a quarter ahead, where AC-4 draws none; the `plan` notes and its `design/mockups-index.md` row point there. The `plan` frames' rail legend keeps *a quarter* (a future quarter is a quarter of the year, D-203).

- *Revision 3 (Schema R1, three MINOR):* *Move the rest…* and its sheet read `quarter_rest_on(p_today)` (new in `etl/views.sql`), the warning's own rule (unread books in order against `fits_words`), not `plan_overage_on`, whose running sum counts read words: a Read book ranked after the unread ones left the line amber with nothing to move. *Keep it* is refused (409) for a quarter you aren't in; `GET ?period=` answers `pace` only for that period. Tests in `test/quarter-pace.test.ts`.

**Test strategy**

- AC-1 (data): `test/quarter-pace.test.ts` › 300k warns with 258,075 fitting, 200k doesn't, a Read book adds nothing to what is left (today 2026-12-01).
- AC-1 (browser), AC-2, AC-4, AC-5: `test/e2e/quarter-pace.spec.ts`, every project (390 and 1280 included, light and dark): the line under the strip and on the plan page's quarter, `--blocked`, never `--danger`, no *behind*, both figures as `quarter_pace_on` derives them, *Keep it* grey and grey after a reload, *Move the rest…* opens the sheet on the quarter, axe; another quarter draws none; 44px buttons on the phone; screenshots.
- AC-3: `test/quarter-pace.test.ts` › kept in 2026-Q4, on 2027-01-01 there is no 2026-Q4 line and 2027-Q1's is amber.
- The quarter move and the keep's undo: `test/quarter-pace.test.ts`.

**Risks:** the browser spec runs at the real date, so its fixture is a book far past any quarter (5M words) in the quarter you're in; the line's copy and the sheet's quarter mode are new design, drawn in the mockup in this PR.

## Review log

- Verify R1 FAIL(4: comics-load class, shard plan, two query budgets) → fixed (plan revision 1) → R2 PASS | PR #398 opened | rebased onto #395's merge
- Spec R1 CHANGES (plan-frame legends relabelled, the plan-page line's frame unrecorded, a sample heading off) → fixed (revision 2) | Schema R1 APPROVE, 3 MINOR → fixed (revision 3: quarter_rest_on, keep only this quarter, GET pace per period) | Verify R3 PASS
- Drift R1 update first (main took 5.24, #397; both changed test/e2e/shard-times.json, merged clean) → rebased | Verify R4 PASS | e2e-shards PASS
- Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (1 note: AC-4's browser test widened to another quarter of this year; done) | UI R1 PASS (6 widths, light and dark, both pages; dev DB left as found) | CI R1 FAIL (rebalance.spec.ts:318, w390-reduced-motion and w1280-light: it asserted no .decide at all on the dashboard, and its 3.4M fixture in this quarter now raises the pace line) → fixed: no year card, exactly one pace line | CI R2 PASS (every project)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2 (spec, schema); audit 1; UI 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 3
