---
id: TASK-356
title: 6.66 The plan and follow tests catch a break
status: Review
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 1ad8ddfc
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

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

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

None.

## Plan

Approved by the owner in advance (2026-12-27: "approve plan with recommendations", no input needed), and run on Opus
although the task says `model: sonnet`.

**Steps**

1. Make all ten breaks at once and run the whole vitest suite, then try each failure's break on its own: which are
   caught already.
2. Write a test for each break nothing catches.
3. Make each break alone, see its test fail on an assertion, restore, and see it pass.
4. Add the `Fixed:` lines to `docs/review/test-audit.md`.

**Files**

- `test/plan-acceptance.test.ts`: four tests, for the move's year, an undo's year, a second accept's total and a year that fits.
- `test/plan-place-many.test.ts`: two cases of the undo's refusals, a book given up and a note.
- `test/started-series.test.ts`: the follow changed before Undo, and the next book's words.
- `docs/review/test-audit.md`: the ten `Fixed:` lines.

**Test strategy**

| Finding | Test |
|---|---|
| U2-overage-move-year | `plan-acceptance` "moving one year's overage leaves another year's where it is" |
| U2-undo-accept-year | `plan-acceptance` "undoing one year's acceptance leaves another year's as it was" |
| U2-accept-again-total | `plan-acceptance` "accepting again after the plan has grown stores the year's new total, and the year reads settled" |
| U2-accept-fits | `plan-acceptance` "has nothing to accept though one of its quarters is over-full: 409, and no row" |
| U2-undo-many-dnf | `plan-place-many` "a To read book was given up" |
| U2-undo-many-notes | `plan-place-many` "the book with no status has a note" |
| U3-started-undo-follow | `started-series` "an On deck Undo refuses once the series' follow has been set %s, and writes nothing" |
| U3-started-words | `started-series` "are its own count when it has one, worked out from its pages when it has only those, and unknown under 50 pages" |
| U2-overage-read-year | caught already by `capacity.test.ts`: nothing new |
| E2-started-deck-front | caught already by `started-series.test.ts`: nothing new, so no browser spec changes |

**Test-audit findings:** the ten above. No source file changes, so there are no others to pick up.

**Risks / open questions:** none. **Size check:** four files. **Follow-ups:** none.

## Review log

Findings (AC-2). Each break was made alone, and its test failed on an assertion; with the code restored it passes.

- U2-overage-move-year: `test/plan-acceptance.test.ts` "moving one year's overage leaves another year's where it is". Fails with the break, passes restored.
- U2-undo-accept-year: `test/plan-acceptance.test.ts` "undoing one year's acceptance leaves another year's as it was". Fails with the break, passes restored.
- U2-undo-many-dnf: `test/plan-place-many.test.ts` "a To read book was given up". Fails with the break, passes restored.
- U2-undo-many-notes: `test/plan-place-many.test.ts` "the book with no status has a note". Fails with the break, passes restored.
- U3-started-undo-follow: `test/started-series.test.ts` "an On deck Undo refuses once the series' follow has been set %s, and writes nothing" (both cases). Fails with the break, passes restored.
- E2-started-deck-front: already caught by `test/started-series.test.ts` "On deck on A puts book 2 at the end of On deck, sets A reading and takes A off the list; its Undo puts back all three". Fails with the break, passes restored.
- U2-accept-again-total: `test/plan-acceptance.test.ts` "accepting again after the plan has grown stores the year's new total, and the year reads settled". Fails with the break, passes restored.
- U2-accept-fits: `test/plan-acceptance.test.ts` "has nothing to accept though one of its quarters is over-full: 409, and no row". Fails with the break, passes restored.
- U2-overage-read-year: already caught by `test/capacity.test.ts` "plan_overage_on rules the quarter you're in at its days left: 300k fits a whole quarter, not December's 31 days". Fails with the break, passes restored. The new "moving one year's overage leaves another year's where it is" in `test/plan-acceptance.test.ts` fails with it too.
- U3-started-words: `test/started-series.test.ts` "are its own count when it has one, worked out from its pages when it has only those, and unknown under 50 pages". Fails with the break, passes restored (database reset both times).

Rounds:

- The first whole-suite run with the breaks in was thrown away: TASK-374's session was using the same test database. It
  has moved to another, and the rerun is the one used.
- Verify R1 PASS (tsc, lint, `test:no-e2e`: 6,189 vitest tests, the Python and the view tests) | Spec R1 APPROVE | Audit R1
  PASS (made all ten breaks again on its own). Schema and UI reviews don't apply.
- The audit's notes, none blocking, left as they are: no case sets words a page to anything but the default, and the undo
  of an acceptance is tested on the earlier of two years only.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
