---
id: TASK-317
title: 5.45b The book in hand you didn't plan is drawn where it takes room (1 of 2) — the reads and Even out
status: Done
depends_on: [TASK-254, TASK-315]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 58314901
---

# TASK-317 — 5.45b The book in hand you didn't plan is drawn where it takes room (1 of 2) — the reads and Even out

## Goal

The app can say which unplanned book is taking room in the quarter you're in, and *Even out*'s figures count it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.45b (M17; from TASK-254, PR #470). Feature F-21. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`; the whole is over eight files). TASK-318 draws it and ticks 5.45b.
- **The source** is `plan_hand_on(p_today)` (`etl/views.sql`), which `plan_capacity` and `plan_overage_on` already use: each book in hand with no plan row, its words left, in the quarter you're in. Read it; don't work the rule out again.
- **The reads that miss it:** `quarterBlocks`, `planRail` and `planRows` (`src/db/queries.ts`), all from `plan_book_words`. The new rows must be told apart from planned ones (they have no ordinal and can't be moved), or come from a read of their own: other callers of these three expect planned books only.
- **Even out:** `GET /api/plan/rebalance` previews with `evenQuarters` (`src/lib/plan-rail.ts`), and `evenOutQuarters` (`src/db/writes.ts`) writes by the same function. They must keep agreeing. The unplanned book's words stay in the quarter you're in; it is never moved and never written.
- **Stop and ask at plan time:** whether a book finished unplanned in the quarter joins that quarter's *read* count. Today it leaves the count when it is finished.
- TASK-315 settles what *Even out* does with a closed quarter, so it goes first.
- Decisions: D-224 (5.45), D-37, D-210. Rules: `.claude/rules/schema.md`. Hard rule 2: nothing derived is stored.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves *Even out*'s line and that nothing writes a plan row, TASK-318 the drawing):
(proposed; the owner agrees it by merging or edits it first)
`npm run test:e2e`: with this quarter holding One (92k), Two (read, 30k)
and Three (100k), and the hero Reading with no plan row (146k), the
dashboard strip draws four blocks, the hero's first, grey and not a
button, and *1 of 4 read*; the plan rail's column for the quarter lists
the hero first and it can't be dragged; the planning page's quarter
lists four rows; *Even out*'s delta line counts the hero's 146k in the
quarter; nothing writes a `reading_plan` row.
- [x] AC-2: Given two books in hand with no plan row, both are answered, each with its words left, in the order `plan_overage_on` runs them.
- [x] AC-3: Given the quarter's rows and the unplanned books, their words add up to `plan_capacity`'s `planned_words` for that quarter.
- [x] AC-4: Given an unplanned book in hand, *Even out*'s preview and the layout it then writes give the same words in every quarter.
- [x] AC-5: Given a book in hand that is planned, or a quarter you're not in, no unplanned book is answered.
- [x] AC-6: Given an unplanned book with no word count and no page count, it is answered with no words and adds nothing to any total.

## Out of scope

- Drawing it (TASK-318).
- Changing what `plan_capacity` counts.

## Files likely touched

- `src/db/queries.ts`: the read
- `src/lib/plan-rail.ts`: `evenQuarters`
- `src/app/api/plan/rebalance/route.ts`
- `src/db/writes.ts`: `evenOutQuarters`
- `test/plan-rail.test.ts`, `test/plan-acceptance.test.ts`, `test/capacity.test.ts`

## Verification

- Automated: `test/plan-rail.test.ts` (the read, the totals), `test/plan-acceptance.test.ts` (preview against write).
- Manual: none beyond the tests: the drawing is TASK-318's.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- *Even out* puts books still to read into quarters that are already over, in the year you're in → docs/05-roadmap.md § 5.68 (new); docs/06-tasklist.md § M17 (and § Coverage counts, § Features → milestones: F-23)
- With a book in two of the year's quarters, the sheet shows *Even out*'s figures and the write then refuses (schema review; there before this task) → docs/05-roadmap.md § 5.68 (new)
- The read to use, and the settled read count, for the task that draws the book → docs/tasks/TASK-318-unplanned-book-drawn.md § Context
- The Check asks the browser suite for a line that isn't on the sheet for most of the year (spec review) → docs/tasks/TASK-318-unplanned-book-drawn.md § Context
- Candidate decision: how *Even out* counts the unplanned book, and that one finished unplanned stays out of the read count → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- AC-2's *in the order `plan_overage_on` runs them*: that function gives these books no order among themselves (spec review) → not tracked: settled at plan (day started, then title), and tested

## Plan

_Approved by the owner at the invocation, 2026-12-24 ("approve plan with recommendations"). The questions below are settled as recommended._

**Settled at plan**

- *Does a book finished unplanned join the quarter's read count?* **No**, as today: it leaves the count when it is finished. Joining it means changing what `plan_capacity` counts, which is out of scope, and the roadmap's Check doesn't need it.
- *How does Even out count the unplanned book?* It **takes room**: its words stay in the quarter you're in, and the planned books are spread so the four totals, its words included, come out even. A book bigger than a quarter's even share leaves that quarter to it alone, and the other three share the planned books. Not chosen: spreading the planned books as before and adding its words after, which "evens out" to a lopsided year.
- *AC-2's order.* `plan_overage_on` runs the unplanned books ahead of the ranked ones as one sum, with no order among them. The read lists them by the day started (none last), then title, then id.

**Steps**

1. Tests first, seen to fail.
2. `unplannedInHand(userId, period, day)` in `src/db/queries.ts`, a read of its own over `plan_hand_on`; `period` is a quarter or a year. `quarterBlocks`, `planRail` and `planRows` are unchanged: planned books only.
3. `evenQuarters(words, held)` in `src/lib/plan-rail.ts`: `held` is a quarter and the words fixed in it. With none it answers exactly as before.
4. The rebalance route's preview passes the unplanned words as `held` and adds them to that quarter's `even`.
5. `evenOutQuarters` reads the same words in its transaction and passes the same `held`. It writes planned books' rows only.

**Files**

- `src/db/queries.ts`: the read
- `src/lib/plan-rail.ts`: `evenQuarters`
- `src/app/api/plan/rebalance/route.ts`: the preview
- `src/db/writes.ts`: `evenOutQuarters`
- `test/plan-rail.test.ts`: the read, the totals, the rule
- `test/plan-acceptance.test.ts`: preview against write
- `test/even-out-unplanned.test.tsx` (new, not in *Files likely touched*): the sheet's line, drawn from the route's own answer

`test/capacity.test.ts` needs no change: `plan_capacity` doesn't.

**Test strategy**

- AC-1 (this part): `test/even-out-unplanned.test.tsx` (the delta line, the Check's fixture) and `test/plan-acceptance.test.ts` (no `reading_plan` row for the hero)
- AC-2, AC-3, AC-5, AC-6: `test/plan-rail.test.ts` › *the books in hand you didn't plan*
- AC-4: `test/plan-acceptance.test.ts` › *evening out with a book in hand you didn't plan*

**Risks:** none in the schema or the views. No browser spec: nothing is drawn differently but one line's figures, which vitest renders.

**Size:** 7 files, no schema, no UI file.

## Review log

Verify R1 FAIL (`e2e-guard.test.ts`: Playwright's shared transform cache in the temp folder couldn't be opened; the file passed alone) → R2 PASS → R3 PASS (close-out tree) | Spec R1 APPROVE | Schema R1 APPROVE (2 minors taken: a test, a comment) | Audit R1 PASS (2 optional gaps closed) | CI R1 PASS (run 51609060832, every area) | PR review R1 no issues, but its job failed for opening no file | PR review rerun: no issues, same job failure | Drift R1 merge as-is | CI R2 PASS (run 51611954351) | Close-out check CHANGES (5.68's proposed Check proved nothing as worded) → reworded as proposed

AC-1 stays unticked: its drawing is TASK-318's. This part's clauses (*Even out*'s line, no `reading_plan` row) are proven.

The worktree's test database is `ledger_test_10`, made for this task: `ledger_test_2` to `_9` were all claimed by other worktrees.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
