---
id: TASK-357
title: 6.67 The add and copy Undo tests catch a break
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 1d1a3d96
---

# TASK-357 — 6.67 The add and copy Undo tests catch a break

## Goal

Undoing an added book or a new copy refuses once you have noted, shelved or planned it, and a test fails if that stops being true.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.67 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: the add and copy Undo in `src/db/writes.ts`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- P7-copy-undo-notes: the recorded break drops only the note guard, so the test must add a note. The rating, finish-date and start-date guards beside it were untested too: cover each on its own.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| N1-add-undo-notes | P1 | `test/add-book.test.ts` | Add a note to the added book's status, undo, expect 409 and the note kept. |
| N1-add-undo-shelved | P1 | `test/add-book.test.ts` | Add a book to Someday, put it on a shelf, undo, expect 409 and the book kept. |
| P7-copy-undo-notes | P1 | `test/book-copies.test.ts` | After Got it, note the Unlisted status, undo, expect 409 and the status kept. The same for a rating, a finish date and a start date. |
| N1-add-undo-planned | P2 | `test/add-book.test.ts` | Add a book to a shelf, plan it, undo, expect 409. (For a Someday add an earlier plan check already refuses.) |

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/add-book.test.ts`
- `test/book-copies.test.ts`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`.
- Manual: `git diff main -- src etl` → expected: empty, or only a fix named in the PR.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

**Steps**

1. Apply each recorded break in `src/db/writes.ts` (four, plus the rating, finish-date and start-date guards of the copy Undo), run the vitest suite, restore.
2. Where an existing test already fails, name it in the Review log and write nothing new.
3. Add the missing tests; repeat each break and see its new test fail.
4. Add the `Fixed:` lines.

**Files**

- `test/add-book.test.ts`: the note, shelved and planned cases.
- `test/collection.test.ts` (not in Files likely touched: the Got it Undo cases already live there): a finish-date case.
- `docs/review/test-audit.md`: `Fixed:` lines.

**Test strategy**: AC-1 by the breaks; AC-2 the Review log; AC-3 the diff; AC-4 `git diff main -- src etl` empty.

**Risks**: the planned case inserts the `reading_plan` row directly, with no status (a status would make another check refuse).

**Test-audit findings** (other than the task's): none. **Follow-ups**: none.

## Review log

_Filled by /implement-task. One line per round._

Breaks ran over the 19 vitest files that call the add or copy Undo or their routes (no other test can reach these guards); 721 passed unbroken before this task, 724 with it.

- N1-add-undo-notes: already caught, nothing written: `test/year-rank.test.ts` "a noted book keeps its row through Add to Someday's undo, which deletes a bare to_read row" fails with the break, passes restored.
- N1-add-undo-shelved: `test/add-book.test.ts` "refuses, keeping the book, once a Someday add's book is on a shelf" fails with the break, passes restored.
- N1-add-undo-planned: `test/add-book.test.ts` "refuses, changing nothing, once a shelf add's book is in the plan" fails with the break, passes restored.
- P7-copy-undo-notes: note guard already caught by `test/collection.test.ts` "its Undo refuses, changing nothing, once you wrote a note on it" (fails with the break, passes restored); the rating and start-date guards by its "once you rated it" and "once it has a start"; the finish-date guard by the new "once it has a finish date".

Verify R1 PASS | CI R1 cancelled by the next push | Spec R1 CHANGES (a stray space) → fixed | Audit R1 PASS (7 of 7 breaks PROVEN) | UI n/a | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
