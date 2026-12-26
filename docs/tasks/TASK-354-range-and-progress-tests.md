---
id: TASK-354
title: 6.64 The range-marking and issue-progress tests catch a break
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [ ] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [ ] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [ ] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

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
