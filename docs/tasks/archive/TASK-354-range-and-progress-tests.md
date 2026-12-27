---
id: TASK-354
title: 6.64 The range-marking and issue-progress tests catch a break
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: d899109f
---

# TASK-354 — 6.64 The range-marking and issue-progress tests catch a break

## Goal

A range marked with wrong dates, or a mark on a removed issue or run, fails a test instead of being written to the comics history.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.64 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: `src/db/writes.ts` (the spread and `Always use`), the two `src/app/api/progress/` routes and `src/components/RangeSheet.tsx`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- U4-range-401: `src/proxy.ts` already refuses a request with no cookie. The route's own guard is what refuses a bad one; test the route handler directly.
- U4-mark-dead-issue and U4-mark-dead-run: the same text is in `src/db/writes.ts` too. The break is the one in the route.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| U4-mark-dead-issue | P1 | `test/placement-progress.test.ts` | Mark a placement of a soft-deleted issue and expect refusal. |
| U4-mark-dead-run | P1 | `test/placement-progress.test.ts` | Mark a placement of a soft-deleted run and expect refusal. |
| U4-range-401 | P1 | `test/range-marking.test.ts` | Post without a session and expect 401 and no rows. Check what src/proxy.ts already covers. |
| U4-rule-scoped | P1 | `test/bulk-insert.test.ts` | Save Always use with a run-scoped rule present; assert that rule is unchanged. |
| U4-sheet-dates | P1 | `test/range-sheet.test.tsx`<br>`test/batch-sheet.test.tsx` | Assert the request body carries date, and from and to. |
| U4-sheet-spread-from | P1 | `test/range-sheet.test.tsx`<br>`test/batch-sheet.test.tsx` | Use different from and to and assert both. |
| U4-spread-middle | P1 | `test/range-marking.test.ts` | Assert every date across three or more placements. |
| U4-spread-one | P1 | `test/range-marking.test.ts` | Spread one placement with from before to; expect to. |
| U4-spread-order | P1 | `test/range-marking.test.ts` | Placements whose sequence opposes their ids; assert dates. |
| U4-get-order | P2 | `test/bulk-insert.test.ts` | Placements whose sequence opposes their ids. |
| U4-match-removed | P2 | `test/bulk-insert.test.ts` | Remove a placement, review again, expect that run absent. |
| U4-scroll-press | P2 | `test/range-sheet.test.tsx` | Move the pointer or cancel it, advance time, expect no sheet. |

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/batch-sheet.test.tsx`
- `test/bulk-insert.test.ts`
- `test/placement-progress.test.ts`
- `test/range-marking.test.ts`
- `test/range-sheet.test.tsx`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`.
- Manual: `git diff main -- src etl` → expected: empty, or only a fix named in the PR.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The range undo (`DELETE /api/progress/range`) has no test without a valid session. Today a missing user matches no row; once 6.18 drops `user_id`, the route's own guard is all that stops it → docs/05-roadmap.md § 6.18

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

_Approved by the owner at the invocation (2026-12-26: "approve plan with recommendations", confirmed for this task). Run on Opus though the task says sonnet: the owner asked for this session to run it end to end._

**Steps.**
1. Make all 12 breaks at once and run the whole vitest suite, then restore. A break an existing test already catches gets no new test, only its line in the Review log.
2. Write the missing tests (below). They pass on unbroken code.
3. Make each break alone, run the file that covers it, see an assertion fail, restore the file; then run every touched file on the restored code.
4. `verify.full`, PR, `Fixed:` lines, reviews, close-out.

**Files.** `test/range-marking.test.ts`, `test/placement-progress.test.ts`, `test/bulk-insert.test.ts`, `test/range-sheet.test.tsx`, `docs/review/test-audit.md` (`Fixed:` lines); at close-out `docs/05-roadmap.md` and `docs/06-tasklist.md` (ticks). No `src/` or `etl/` change (AC-4). `test/batch-sheet.test.tsx` isn't needed: both sheets render the one `RangeForm`.

**Test strategy.**

| Finding | File | Test |
|---|---|---|
| U4-mark-dead-issue, U4-mark-dead-run | placement-progress | POST for a placement of a soft-deleted issue, and of a soft-deleted run: 404, no row |
| U4-range-401 | range-marking | the route handler with no user: 401, no row (`src/proxy.ts` refuses only a request with no cookie) |
| U4-spread-middle | range-marking | four placements over 30 days: every date, evenly spaced |
| U4-spread-one | range-marking | one placement, from before to: dated to |
| U4-spread-order | range-marking | placements whose ids run against their sequence: dates follow the sequence |
| U4-rule-scoped | bulk-insert | *Always use* with a run-scoped rule there: the any-run rule is written, the scoped one unchanged |
| U4-get-order | bulk-insert | GET of a run whose ids run against its sequence: reading order |
| U4-match-removed | bulk-insert | the review of an issue removed from one of its two runs: *Already in 1 run* |
| U4-sheet-dates, U4-sheet-spread-from | range-sheet | *Pick a date* sends date; *Spread over a range* sends different from and to |
| U4-scroll-press | range-sheet | a press that moves over 10px, and one the browser cancels: no sheet |

**Test-audit findings.** The 12 above; no app code changes, so none beside them.

**Risks / open questions.** None. A new test that fails on unbroken code is a real bug, handled by AC-4.

**Size check.** 4 test files and docs, no schema, no UI change: fine whole.

**Follow-ups.** None found in planning.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS (tsc, lint, test:no-e2e) | Spec R1 APPROVE | Drift R1 update first (behind 3; main changed src/db/queries.ts) → rebased before the first push | short check PASS | PR #649 opened | Audit R1 PASS (12 of 12 breaks caught, made again by the auditor) | CI R1 PASS (every area, ten shards) | Close-out check APPROVE

Step 1, the breaks at once over the whole vitest suite (2026-12-27; U4-sheet-spread-from is left out, because it edits a line U4-sheet-dates deletes): 13 tests failed, all of them this task's. No test elsewhere caught any of these breaks, so all 12 findings needed one.

Each break made alone in the file its test covers, the test seen to fail, the file restored and the test seen to pass:

- U4-mark-dead-issue: `test/placement-progress.test.ts` "will not mark a placement whose %s is removed, and writes nothing" (the issue case): fails with the break, passes restored.
- U4-mark-dead-run: `test/placement-progress.test.ts` "will not mark a placement whose %s is removed, and writes nothing" (the run case): fails with the break, passes restored.
- U4-range-401: `test/range-marking.test.ts` "answers 401 without a valid session, and writes nothing": fails with the break, passes restored.
- U4-rule-scoped: `test/bulk-insert.test.ts` "a rule for one run doesn't stand in for the any-run rule: that is written, the run's own unchanged": fails with the break, passes restored.
- U4-sheet-dates: `test/range-sheet.test.tsx` "Pick a date sends the day picked" and "Spread over a range sends the day started and the day finished, each as itself": fails with the break, passes restored.
- U4-sheet-spread-from: `test/range-sheet.test.tsx` "Spread over a range sends the day started and the day finished, each as itself": fails with the break, passes restored.
- U4-spread-middle: `test/range-marking.test.ts` "spreads four placements evenly: every date between the two, not only the ends": fails with the break, passes restored.
- U4-spread-one: `test/range-marking.test.ts` "spreads one placement onto the day it was finished, not the day it was started": fails with the break, passes restored.
- U4-spread-order: `test/range-marking.test.ts` "spreads in reading order when the placements' ids run the other way": fails with the break, passes restored.
- U4-get-order: `test/bulk-insert.test.ts` "answers GET in reading order when the placements' ids run the other way": fails with the break, passes restored.
- U4-match-removed: `test/bulk-insert.test.ts` "doesn't count a run the issue was removed from among those it's already in": fails with the break, passes restored.
- U4-scroll-press: `test/range-sheet.test.tsx` "a press that %s opens no sheet" (both cases, a scroll and a press the browser takes over): fails with the break, passes restored.

U4-range-401 fails on the write itself: with the guard gone, the handler goes on to insert a row with no user, which the database refuses, so the awaited 401 never comes. All 12 pass on unbroken code, so AC-4's exception wasn't needed.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1, and the short check after the rebase
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
