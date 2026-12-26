---
id: TASK-356
title: 6.66 The plan and follow tests catch a break
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-356 — 6.66 The plan and follow tests catch a break

## Goal

Undoing or accepting a plan touches only its own year and never discards what was added since, and a test fails if that stops being true.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.66 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: the plan writes in `src/db/writes.ts`, `src/db/queries.ts` and one view in `etl/views.sql`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- U2-overage-move-year and U2-overage-read-year: the same clause is in both `src/db/writes.ts` (the move) and `src/db/queries.ts` (the read). Each finding breaks one.
- U3-started-words breaks `etl/views.sql`: `npm run test:db:reset` after making and after restoring it.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| U2-overage-move-year | P1 | `test/plan-acceptance.test.ts` | Seed overages in two years, move one, assert the other is untouched. |
| U2-undo-accept-year | P1 | `test/plan-acceptance.test.ts` | Accept two years, undo one, assert the other survives. |
| U2-undo-many-dnf | P1 | `test/plan-place-many.test.ts` | Mark a placed book DNF before Undo and assert it stays. |
| U2-undo-many-notes | P1 | `test/plan-place-many.test.ts` | Add a note before Undo and assert it survives. |
| U3-started-undo-follow | P1 | `test/started-series.test.ts` | Change the follow before Undo and assert Undo refuses. |
| E2-started-deck-front | P2 | `test/e2e/started-series.spec.ts` | Seed a book already On deck so "end of On deck" differs from the front. |
| U2-accept-again-total | P2 | `test/plan-acceptance.test.ts` | Change the plan between two accepts and expect the new total. |
| U2-accept-fits | P2 | `test/plan-acceptance.test.ts` | Accept an over-capacity quarter and expect the refusal. |
| U2-overage-read-year | P2 | `test/plan-acceptance.test.ts` | Seed overages in two years and assert only one is read. |
| U3-started-words | P2 | `test/started-series.test.ts`<br>`test/started-series-screens.test.tsx` | Assert the next book's words for a counted and a page-only book. |

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [ ] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [ ] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [ ] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/e2e/started-series.spec.ts`
- `test/plan-acceptance.test.ts`
- `test/plan-place-many.test.ts`
- `test/started-series-screens.test.tsx`
- `test/started-series.test.ts`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`, and the touched browser specs with `node scripts/test-files.mjs <specs>`.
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
