---
id: TASK-209
title: 5.34 Plan one quarter at a time (1 of 4) — which quarters are open, the setting, and the refusal
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 262dd644
---

# TASK-209 — 5.34 Plan one quarter at a time (1 of 4) — which quarters are open, the setting, and the refusal

## Goal

Only the quarter you're in and, from a set number of weeks before it ends, the next one can take books. Every write that would put a book in a later quarter is refused with the day that quarter opens.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.34 Plan one quarter at a time: the next opens two weeks ahead (M17; owner intake 2026-12-04), *Which quarters are open*, *Nothing goes into a closed quarter*, *The setting* and *Books already in a quarter that is now closed* bullets. D-210. Depends on 2.0, 2.3 and 2.10b (done) and 5.33 (TASK-207, TASK-208). Feature F-23. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 4** (`workflow.splitPolicy: split`: a column and a rule enforced in every plan write; a table and the reminder's due rule; three screens; the reminder on two more). This part is the rule, the setting and the refusal. TASK-210 stores *Done planning* and decides when the reminder is due; TASK-211 draws closed quarters on the picker, the plan page and Settings; TASK-212 draws the reminder, and **its merge ticks 5.34**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **The rule.** The quarter today is in is open. The next one opens N weeks before its first day (the last N weeks of the quarter you're in), on the Eastern day (D-67, `today()`): with N = 2, 2027-Q1 opens 18 Dec 2026 and 2027-Q2 opens 18 Mar 2027. Every later quarter is closed. Bare years, On deck and Someday stay open. Whether a quarter is open is derived from today and N, never stored (hard rule 2). Pure, in `src/lib/` beside `quarterLastDay` (`src/lib/plan-rail.ts`), taking today as an argument as `planSuggestions` and D-203's `plan_capacity_on(p_today)` do. A quarter already over is out of this entry: the plan says whether it stays as today or is refused too.
- **The setting.** *Open the next quarter: N weeks before*, 0 meaning on its first day, default 2. **Stop and ask at plan time** (a column): proposed `reading_settings.plan_opens_weeks smallint NOT NULL DEFAULT 2` with a CHECK of 0–12 (`src/lib/settings.ts`'s `SETTING_BOUNDS` and `parseSettingsPatch`, `PATCH /api/settings`). TASK-211 draws its row.
- **One check in every write.** Every plan write funnels through `placeInPlan`, `movePlan`, `restoreToPlan` and `reorderQuarter` (`src/db/writes.ts`, task 1.7). The check sits where a book **joins** a quarter (`placeInPlan`, `movePlan` through `planMove`), so it covers 2.3's picker and Move (`POST /api/plan`), 1.4c's add sheet (`src/lib/book-add.ts` → `placeInPlan`), 2.8's quarter buttons, 2.7's moves (`moveOverage`, `moveQuarterOverage` *into the next quarter*) and *Even out the quarters* (`evenOutQuarters`), 2.10's drag, 2.10b's sheet and *Plan for…*. An undo (`restoreToPlan`, `undoPlanMove`) is not a new placement and still puts a book back. A reorder inside a quarter (`reorderQuarter`) moves nothing in. For 2.7, the plan says what *Into the next quarter* and *Even out the quarters* do when the quarters they'd fill are closed (proposed: offer only open quarters, and say why in the sheet).
- **Books already in a quarter that is now closed.** **Stop and ask at plan time** (moving them rewrites `reading_plan` rows: CLAUDE.md asks first). Proposed: they stay where they are, drawn and counted as today, and nothing joins them until the quarter opens. The migration writes no `reading_plan` row.
- Data model: `docs/03-data-model.md` § 2. Decisions (2.9); `.claude/rules/schema.md` (the four levels). Architecture: `docs/02-architecture.md` § 5 Routes and data access.
- Decisions: D-210, D-37, D-38, D-67, D-203, D-91. Hard rules 2, 3 and 5.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`, the open and closed quarters for N = 2 and N = 0, the refused write into 2027-Q2 and the accepted writes into `2027` and On deck. TASK-210 proves the reminder and *Done planning*; TASK-211 the picker's chip; TASK-212 the dashboard line, the `--danger` check and axe): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: The rule, pure: with N = 2, the day 2027-Q2 opens is 2027-03-18 and the day 2028-Q1 opens is 2027-12-18. With today 2027-03-17, 2027-Q2 is closed; with today 2027-03-18 it is open and 2027-Q3 is not. With N = 12 and today 2026-10-09, 2027-Q1 is open. The quarter today is in is open for every N from 0 to 12.
- [x] AC-3: `reading_settings.plan_opens_weeks` reads 2 when nothing was set (as approved at the plan gate). `PATCH /api/settings` with `{ planOpensWeeks: 0 }` and `12` saves and reads back. With `13`, `-1` or `1.5` it answers 400 and writes nothing.
- [x] AC-4: With today 2026-12-01 and N = 2, each of these answers 4xx with a reason naming 18 Dec and leaves `reading_plan` unchanged: `POST /api/plan` moving a book into 2027-Q1, an add with destination 2027-Q1, and `placeInPlan` into 2027-Q2. Moving the same book into `2027`, On deck or 2026-Q4 succeeds. The undo of a move out of a closed quarter (a book planned there before this task) puts it back at its ordinal.
- [x] AC-5: A book already in 2027-Q2 when the migration runs keeps its row and ordinal. Reordering 2027-Q2's books among themselves still succeeds. The migration writes no `reading_plan` row.

## Out of scope

- *Done planning*, the `quarter_planned` table and when the reminder is due (TASK-210).
- Drawing closed quarters on the picker, the plan page, the rail, or the Settings row (TASK-211).
- The dashboard line and the Inbox row (TASK-212).
- Moving books out of a quarter that is now closed, or carrying a finished quarter's books forward (5.35).
- Changing how a quarter that is already over behaves, beyond what the plan approves.

## Files likely touched

- `src/lib/plan-open.ts` (new) — the pure rule: the day a quarter opens, and whether it is open on a day
- `src/db/schema.ts`, `drizzle/0041_<tag>.sql`, `drizzle/meta/` — `reading_settings.plan_opens_weeks`
- `src/lib/settings.ts`, `src/app/api/settings/route.ts` — the setting's bounds and its PATCH
- `src/db/writes.ts` — the check in `placeInPlan` / `movePlan`; 2.7's moves and `evenOutQuarters` keep to open quarters
- `src/app/api/plan/route.ts`, `src/app/api/plan/rebalance/route.ts` — the refusal's status and reason
- `test/plan-open.test.ts` (new) — AC-2 and the Check's dates
- `test/plan-closed-writes.test.ts` (new) — AC-1's refusal, AC-4, AC-5; `test/settings.test.tsx` or the settings API test — AC-3

## Verification

- Automated: `test/plan-open.test.ts`, `test/plan-closed-writes.test.ts`, the settings test; `test/plan-period.test.ts`, `test/plan-acceptance.test.ts` and `test/capacity.test.ts` still pass. Those last two use fixed future quarters, so the plan says whether they pin today or plan into open quarters.
- Manual: on the dev database with today in Q4, *Plan for…* a book into next year's Q2 from the Library → refused with *Opens 18 Mar*; into next year with *No quarter yet* → saved.

## Follow-ups

- The screens still offer a closed quarter and show their generic error when it is refused (the picker's move, *Place them*, the rail's drag, the plan sheet's *Put in Q…* and *Move here*); the rebalance sheet's *Into the next quarter* and *Even out the quarters* are refused whole by the server; the API surface and the browser specs moved for this task → docs/tasks/TASK-211-closed-quarters-screens.md § Context
- Candidate decision: only a write is refused (never the preview, an undo, a reorder or a re-add); vitest files about something else open every quarter with one `vi.mock`; browser specs write only into the quarter you're in, a bare year or On deck (approved: the owner's "use all recommendations") → docs/review/decisions.md § D-211
- The data model lists no 5.34 addition → docs/03-data-model.md § 4.1 By task (approved: the owner's "use all recommendations")
- The schema rules' plan-helpers paragraph doesn't say a book joins only an open quarter → .claude/rules/schema.md § A to-read book sits at one of four levels (approved: the owner's "use all recommendations")
- AC-4's text says the reason for `placeInPlan` into 2027-Q2 names *18 Dec*; 2027-Q2 opens 18 Mar (AC-2, the roadmap Check's chip), and the test asserts 18 Mar. Proposed rewrite (spec-reviewer): "`POST /api/plan` moving a book into 2027-Q1 and an add with destination 2027-Q1 each answer 409 with a reason naming 18 Dec, and `placeInPlan` into 2027-Q2 throws `ClosedQuarter` naming 18 Mar; each leaves `reading_plan` unchanged." → not tracked: an AC is the owner's to edit; raised in PR #415 and the final report

## Plan

Approved 2026-12-05 by the owner ("approve plan with recommendations"; scope: the whole task, adapting the tests the refusal breaks; "use all recommendations" for the rest of the task).

**Decisions at the plan gate (the stop-and-ask items; the recommendations approved):**

- The column: `reading_settings.plan_opens_weeks smallint NOT NULL DEFAULT 2`, CHECK 0–12, as proposed.
- Books already in a quarter that is now closed stay where they are, drawn and counted as today; nothing joins them until it opens. The migration writes no `reading_plan` row.
- A quarter already over stays as today (open): the rule closes only the quarters after the next. 5.35 owns a quarter's end.
- 2.7: *Into the next quarter* (`moveQuarterOverage`) and *Even out the quarters* (`evenOutQuarters`) are refused whole, with the reason, when they would put a book into a closed quarter; nothing moves. A book may leave a closed quarter for an open one. The sheet offering only open quarters is TASK-211's (follow-up).
- The refusal is a 409 `{ error: <reason>, reason: "closed", period, opensOn }`; the reason reads *Q1 2027 opens 18 Dec.* Undos (`restoreToPlan`, `undoPlanMove(s)`, `undoEvenOut`) are not new placements and are never refused.
- *Revision 1 (Phase 2, under "use all recommendations"):* the picker's preview (`GET /api/plan?to=…`, `previewPlanMove`) is not refused: it makes the move only to read the figure and rolls it back, so it writes nothing, and a closed quarter is previewed as any other until TASK-211 disables its chip. Only the write is refused. This also keeps most of the picker's browser spec as it was.

**Steps:**

1. `src/lib/plan-open.ts` (new, pure): `quarterOpensOn(period, weeks)` (its first day less 7·N days), `isQuarterOpen(period, today, weeks)` (a year, On deck: true), `opensLabel(day)` (*18 Dec*), `closedReason(period, opensOn)`, `DEFAULT_PLAN_OPENS_WEEKS`, `PLAN_OPENS_BOUNDS`. With N ≤ 12 weeks (84 days, under the shortest quarter) only the quarter you're in and the next can be open.
2. Schema: `planOpensWeeks` on `readingSettings` with its CHECK; `npm run db:generate` → `drizzle/0041_*.sql` + meta; `npm run test:db:reset` (TEST only).
3. Settings: `SettingsPatch` / `SavedSettings` gain `planOpensWeeks`, parsed in `parseSettingsPatch` (a whole number 0–12) and kept out of `SETTING_KEYS` (Settings draws no row until TASK-211); `readingSettings()` and `saveReadingSettings` read and answer it; the route's doc comment.
4. `src/db/writes.ts`: a `ClosedQuarter` error; `assertOpen(tx, userId, period)` reads N (the default with no row) and `today()`; called by `placeInPlan`, and by `movePlan` when the book joins `to`. `layOut` takes `check`: `evenOutQuarters` checks, `undoEvenOut` doesn't. `restoreToPlan` unchanged.
5. The routes answer `ClosedQuarter` with the 409: `POST /api/plan`, `POST /api/plan/rebalance`, `POST /api/books`, `POST /api/books/bulk` (the preview never throws it, revision 1).
6. Tests first: `test/plan-open.test.ts` (AC-2, the Check's dates); `test/plan-closed-writes.test.ts` (Date pinned with `vi.setSystemTime`: AC-1's refusal, AC-4, AC-5, 2.7's refusals, an even-out's undo); `test/settings.test.tsx` (AC-3).
7. Adapt the tests the refusal breaks: vitest files about other features that plan years ahead get one `vi.mock("@/lib/plan-open")` opening every quarter (no seam in production code); browser specs that write a closed quarter through the UI move to an open period (the quarter you're in, a bare year, On deck), or assert the refusal where the feature can write no open quarter (Place them, Even out on a future year).

**Test strategy:** AC-1 → `plan-open.test.ts` (the Check's dates) and `plan-closed-writes.test.ts` (2027-Q2 refused; `2027` and On deck accepted); AC-2 → `plan-open.test.ts`; AC-3 → `settings.test.tsx`; AC-4, AC-5 → `plan-closed-writes.test.ts` (the routes called as handlers, as the other API tests do). Manual: the task's own.

**Risks:** the browser-spec rework is wide (about 6 specs) and must not depend on the date (the next quarter opens mid-quarter; only the quarter you're in is always open). Over 8 files, kept whole by the owner's choice; `autonomy: attended`.

## Review log

Verify R0 FAIL (81 vitest tests in 12 files planned closed quarters) → adapted | Verify R1 PASS | e2e (the touched specs, local) R1 3 FAIL → 2 fixed, 1 dev-server only (book-detail layout shift; passed in CI) | Spec R1 CHANGES (AC-4's wording: a SPEC GAP, the owner's) | Schema R1 APPROVE (2 minor: a re-add refused, a comment → fixed) | CI R1 FAIL (plan-rail.spec.ts:383, w390-light: a move into next year's Q4) → fixed | Drift R1 update first (behind 1; both changed test/status.test.ts; main changed globals.css) → rebased | Verify R2 PASS | Audit R1 PASS | CI R2 PASS (3d8918fe, every project) | Close-out CI PASS (efe4bf92, docs only: the browser suite leaned on R2) | Drift R2 merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (after the round-0 run that found the tests to adapt)
- Review rounds: 1 (spec, schema); the schema fixes touched no AC, so neither reviewer was re-run
- First-pass AC FAILs: 0 (AC-4's wording raised as a SPEC GAP)
- Plan revisions after approval: 1 (the preview is not refused)
