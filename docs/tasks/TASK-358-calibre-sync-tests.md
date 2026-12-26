---
id: TASK-358
title: 6.68 The Calibre sync tests catch a break
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: cb0b652b
---

# TASK-358 — 6.68 The Calibre sync tests catch a break

## Goal

A sync that re-dates the wrong read, loses an author change or makes a rough date exact fails a test.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.68 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: `src/db/calibre-sync.ts`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- Fixtures only: no test reads the real Calibre library.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| U6-cs-author-change | P1 | `test/calibre-sync.test.ts` | Change the Calibre author on a matched book and assert it. |
| U6-cs-latestreadid | P1 | `test/calibre-sync.test.ts` | Two reads; assert only the latest is re-dated. |
| U6-cs-month-precision | P1 | `test/calibre-sync.test.ts` | Month-only finish on a created book; expect approximate. |
| U6-cs-owned-wanted | P2 | `test/calibre-sync.test.ts` | A wanted-only copy; expect it not sent as owned. |
| U6-cs-start-after | P2 | `test/calibre-sync.test.ts` | Started read with an earlier Calibre finish; expect a note, not a failure. |

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/calibre-sync.test.ts`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`.
- Manual: `git diff main -- src etl` → expected: empty, or only a fix named in the PR.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None: nothing was noticed and left out → not tracked: nothing to track

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved in advance by the owner ("approve plan with recommendations", 2026-12-26).

1. Make each break, run every vitest file that imports the sync or its route (14 files; nothing else can see a change to `calibre-sync.ts`). Done: U6-cs-author-change and U6-cs-owned-wanted are already caught.
2. Add one test each to `test/calibre-sync.test.ts` for U6-cs-latestreadid, U6-cs-month-precision and U6-cs-start-after; see each fail with its break.
3. Add the `Fixed:` lines to `docs/review/test-audit.md`.

Files: `test/calibre-sync.test.ts`, `docs/review/test-audit.md`, this file, plus the roadmap and task list ticks. No app code.

Test-audit findings: the five in the table.

## Review log

_Filled by /implement-task. One line per round._

U6-cs-author-change: already caught: test/own-title.test.ts "a book whose name you never typed follows Calibre as now" (and "the sync keeps the title and updates the author as it does today") fails with the break; passes with it restored.

U6-cs-latestreadid: test/calibre-sync.test.ts "of two reads, Calibre's date re-dates the latest finish, not the row logged last" fails with the break; passes with it restored.

U6-cs-month-precision: test/calibre-sync.test.ts "a new book's read with a day Calibre calls approximate, a month and year, stays approximate" fails with the break; passes with it restored.

U6-cs-owned-wanted: already caught: test/book-copies.test.ts "neither a paste's review nor the sync's #owned counts it" (and test/collection.test.ts) fails with the break; passes with it restored.

U6-cs-start-after: test/calibre-sync.test.ts "a Calibre date before the read's start is noted, and the sync still runs" fails with the break; passes with it restored.

Verify R1 PASS | Spec R1 APPROVE (AC-2, AC-3 pending close-out) | Audit R1 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
