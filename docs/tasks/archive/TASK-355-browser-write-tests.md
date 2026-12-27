---
id: TASK-355
title: 6.65 The browser tests read what a press wrote
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 8762faa1
---

# TASK-355 — 6.65 The browser tests read what a press wrote

## Goal

Pressing Park, Start, Watched, Dropped or a rating is tested by what it saved, not only by what the screen shows.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.65 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: `src/components/TitleStatus.tsx`, `SeasonStatus.tsx`, `ShelfTitles.tsx`, `WatchWrite.tsx` and the close and start writes in `src/db/writes.ts`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- Extend an existing test before adding one: a PR fails for adding more than a minute to the browser suite (D-277).
- E3-second-tap, E3-shelf-row-edits and E3-title-controls make several edits at once. Try each alone too, so that one assertion can't stand in for the others.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| E2-park-writes-dnf | P1 | `test/e2e/quarter-close.spec.ts` | Read book_status after Park, before pressing Undo, and expect parked. |
| E2-start-drops-plan | P1 | `test/e2e/start-reading.spec.ts` | Assert both plan rows still exist with their values, not only that they match. |
| E3-second-tap | P1 | `test/e2e/watch-list.spec.ts`<br>`test/e2e/watch-detail.spec.ts` | Tap a pressed Watched on a season and title and count watch events. |
| E3-shelf-row-edits | P1 | `test/e2e/title-shelves.spec.ts` | Drive Remove from shelf and the note edit, then read the database. |
| E3-title-controls | P1 | `test/e2e/watch-list.spec.ts`<br>`test/e2e/watch-detail.spec.ts` | Drive Dropped, the title rating and a failed write; read the database and toast. |
| E3-watched-day | P1 | `test/e2e/watch-list.spec.ts`<br>`test/e2e/watch-detail.spec.ts` | Pick a past day and assert that date on the watch event. |
| E3-year-counts | P2 | `test/e2e/watch-dashboard.spec.ts` | Assert the three numbers against seeded watches. |

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/e2e/quarter-close.spec.ts`
- `test/e2e/start-reading.spec.ts`
- `test/e2e/title-shelves.spec.ts`
- `test/e2e/watch-dashboard.spec.ts`
- `test/e2e/watch-detail.spec.ts`
- `test/e2e/watch-list.spec.ts`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`, and the touched browser specs with `node scripts/test-files.mjs <specs>`.
- Manual: `git diff main -- src etl` → expected: empty, or only a fix named in the PR.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

None.

## Plan

_Approved in advance by the owner, 2026-12-27 ("approve plan with recommendations", "no input needed"). Run on Opus, not the `model: sonnet` above, for the same reason._

**Steps**

1. Make all the breaks at once and run the whole vitest suite: a break it catches needs no new test.
2. Strengthen the browser tests below, extending an existing one where one already presses the control.
3. Run the changed specs on unbroken code, then make each break alone (each edit of the three findings that have several) and see its test fail, restoring the file each time.
4. `verify.full`, push, PR; then the audit, the review and the `Fixed:` lines.

**Test strategy** (AC-1, AC-2)

| Finding | Test |
|---|---|
| E2-park-writes-dnf | none new: step 1 found `test/quarter-close.test.ts` catches it |
| E2-start-drops-plan | none new: step 1 found `test/reading-again.test.ts` catches it |
| E3-second-tap | `watch-list.spec.ts` (a season in the list's control) and `watch-detail.spec.ts` (the season sheet): what the page sent. The server ignores a repeated mark (`src/db/watch-writes.ts`), so counting watch events alone, as the finding suggests, would pass with the break. The film's guard was already tested |
| E3-shelf-row-edits | `title-shelves.spec.ts`, new: no test there edits a row's note or removes a title |
| E3-title-controls | `watch-list.spec.ts`, new: no test there presses a show's own controls. Dropped, the rating, a write that fails and its Retry |
| E3-watched-day | `watch-list.spec.ts`, the S2 test: a past day is picked, and the event and the status row carry it |
| E3-year-counts | `watch-dashboard.spec.ts`, AC-1: the three numbers, from fixtures dated so that they differ on any day of the year |

**Files:** the four watch specs in the table, `docs/review/test-audit.md`, this file, and the close-out ticks. No app code.

**Test-audit findings:** the seven above.

**Size check:** 4 specs and docs, no schema, no UI.

**Follow-ups:** none from planning.

## Review log

Verify R1 FAIL (1: plan-filters.test.ts:174 timed out at 5 s with tsc and lint run beside the suite; its file alone passes) | rebased on main (#649, #651) before the first push | Verify R2 PASS (tsc, lint, test:no-e2e; the four touched specs at w390-light and w360-light) | Spec R1 APPROVE | Audit R1 PASS (all 11 edits caught, made again by the auditor) | PR review: no issues | CI R1 PASS (watch specs in every project) | Close-out check APPROVE | CI R2 PASS (docs only)

Step 1, all the breaks at once over the whole vitest suite (2026-12-27): it caught E2-park-writes-dnf and E2-start-drops-plan and none of the others, so those two got no new test. Three more tests failed in that run, two in `test/db-reset.test.ts` and one in `test/e2e-guard.test.ts`; both files passed when run again on unbroken code.

Each break is the audit's edit (`docs/review/test-audit-breaks.md`). The two vitest ones were made alone. The browser ones were made in three groups in which each test met one break, so each edit of the findings that make several was seen on its own. Every failure was an assertion.

- E2-park-writes-dnf: `test/quarter-close.test.ts` "Park writes parked and removes the plan row, and the status route's undo of its change puts both back" (already caught; nothing new written): fails with the break, passes restored.
- E2-start-drops-plan: `test/reading-again.test.ts` "starting a planned reread changes no figure: a read in Q1, and one to read in Q3", and the file's other seven (already caught; nothing new written): fails with the break, passes restored.
- E3-second-tap, `TitleStatus`: `test/e2e/watch-list.spec.ts` "Watched on S2 from the list writes it on the day picked without a reload, the row's progress moves on, and the toast's Undo puts both back; S1's pressed Watched sends nothing (AC-3)" (extended and renamed): fails with the break, passes restored.
- E3-second-tap, `SeasonStatus`: `test/e2e/watch-detail.spec.ts` "marking the season watched appends one watch_events row and the show's sheet moves on; a pressed Watched sends nothing, again logs a rewatch (TASK-192, AC-4)" (extended and renamed): fails with the break, passes restored.
- E3-shelf-row-edits, the note and the removal each alone: `test/e2e/title-shelves.spec.ts` "a note edited in place is saved on its title, and Remove from shelf takes that title alone off" (new): fails with the break, passes restored.
- E3-title-controls, Dropped, the rating and the failed write's toast each alone: `test/e2e/watch-list.spec.ts` "a show's Dropped and its own rating are saved, a second press takes Dropped back, and a write that fails says so with Retry" (new): fails with the break, passes restored.
- E3-watched-day: `test/e2e/watch-list.spec.ts` "Watched on S2 from the list writes it on the day picked without a reload, the row's progress moves on, and the toast's Undo puts both back; S1's pressed Watched sends nothing (AC-3)" (extended and renamed): fails with the break, passes restored.
- E3-year-counts: `test/e2e/watch-dashboard.spec.ts` "a show mid-way is in Now once and not in Up next; a show with every season watched is in neither (AC-1)" (extended): fails with the break, passes restored.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (R1 was a timeout from running lint and tsc beside the suite)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
