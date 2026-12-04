---
id: TASK-181
title: 0.17b The heaviest floor tests stop repeating their flows
status: Done
depends_on: [TASK-180]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 87b844be
---

# TASK-181 — 0.17b The heaviest floor tests stop repeating their flows

## Goal

The browser suite has room to grow again under D-161's ceiling: the costliest tests stop carrying a whole flow through every project they run in.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.17b (from 0.17, owner, 2026-12-04). Its **Check:** is AC-1, verbatim. Listed in `docs/06-tasklist.md` M9 beside 0.17.
- **After 0.17** (TASK-180) the suite is about 55.4 min, 5.5 a shard at ten: under the 6.0 ceiling by about 4.5 min of suite time, a few tasks' worth.
- **The pattern to copy:** each spec already has `ONCE = { tag: "@at-w390-light" }` for checks with no layout in them (writes, keys, Undo) and `FLOOR`/`FEEL` (`test/e2e/helpers.ts`) for checks that change with the width. A split test becomes one of each.
- **Candidates**, costliest first, from `main`'s run 47285526687 (seconds over all its projects, its tag): `library-owned.spec.ts` › each toggle writes its row… (62, behaviour); `follows.spec.ts` › a past read logged from To read follows nothing… (52, floor) and › a finish from Reading follows › the toast shows one Now reading chip… (29, floor); `shelves.spec.ts` › Remove from shelf: the floor with its toast shown (27, floor); `new-shelf.spec.ts` › the floor with Back to <shelf> (27, floor); `status.spec.ts` › AC-6: the control open on In flight, Up next and Done (34, feel); `plan-reread.spec.ts` › the ⋯, the picker and the Reread row (34, feel); `books-dashboard.spec.ts` › a strip stack opens its list sheet… (30, feel); `start-reading.spec.ts` › Start reading meets the floor (26, feel). Re-price from the newest `main` run's `e2e-times` artifact before choosing: TASK-180 changes every floor test's cost.
- A behaviour test (untagged) runs at w390, w768, w1280, reduced motion and touch because a control can differ by layout or pointer: keep the part that does in the untagged half.
- Decisions: D-161, D-167, D-174 and TASK-180's row.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim, as the owner reworded it at close-out): On the PR's full CI run, the tests the PR changes are at least 2.0
minutes under `main`'s same tests, with every assertion kept and no test
dropped: every split test's assertions are in its floor half or its flow half,
and the PR lists each split with its time before and after.
`test/e2e/shard-times.json` is refreshed from that run.
- [x] AC-2: Each split's flow half (keys, a write, its Undo) is tagged `@at-w390-light` and its floor half reaches the same state without the flow (a seed, a URL or one click) and keeps every axe, contrast, size and screenshot check the original made, at the original's projects.
- [x] AC-3: Every split test file still passes in w390-light locally (`node scripts/test-files.mjs <spec>`), and the PR's full CI run passes at every project.

## Out of scope

- Changing which projects a tag runs in (TASK-180).
- Splitting a test that costs under about 15 s over its projects.
- Changing any assertion's expected value, or a screen.

## Files likely touched

- `test/e2e/library-owned.spec.ts`, `test/e2e/follows.spec.ts`, `test/e2e/shelves.spec.ts`, `test/e2e/new-shelf.spec.ts` — the first splits.
- `test/e2e/status.spec.ts`, `test/e2e/plan-reread.spec.ts`, `test/e2e/books-dashboard.spec.ts` — if the first four don't reach 2 min.
- `test/e2e/shard-times.json` — refreshed from the PR's full run.

## Verification

- Automated: each split spec in w390-light locally; the PR's full CI run.
- Manual: the PR's `e2e-budget` summary → expected: *This PR adds* at most −2.0 min.

## Follow-ups

- On the phone the toast covers the Library row menu's items after an owned toggle, against D-144 (below 1024px an open sheet makes room for the toast). Confirmed in Phase 2: a w390-light trace shows `.toast` in the `data-over-sheet` region intercepting both menu-item clicks, each of which waits about 8 s for the toast to expire → docs/05-roadmap.md § 6.41 (approved at plan; numbered after #408's 6.39 and 6.40; listed in docs/06-tasklist.md M21 and under F-45)
- `covers.spec.ts` › *no cover box is a gradient…* looked like 37 s of 3 s waits → not tracked: a misreading. Its 16 `tokenColour` evaluations run at once under `Promise.all`, so their step times overlap; the whole test is 7.8 s over its four projects on PR #409's run.
- Candidate decision: `settled` doesn't wait for the toast's countdown bar, a 2 px bar with no text → docs/review/decisions.md § D-209 (approved at close-out)
- AC-1 can miss on runner noise alone: the Check compares one PR run's whole suite with one `main` run, and PR #409's first run had every untouched test 5.5% slower (+147 s), against −176 s on the tests this PR changed → not tracked: the owner judges AC-1 on the close-out run and decides there whether to accept on the per-test numbers.

## Plan

Approved 2026-12-04 (owner: "approve both", A + B). Re-priced from `main`'s run 47394837280 (after #407): the suite sums to 49.7 min. The flows the Context names cost 1–2 s a project and a split adds back a ~4 s setup, so splitting them nets about nothing; the cost is waiting. About 190 s of suite time is `settled()` (`test/e2e/helpers.ts`, run by `contrastFailures`) hitting its 3 s cap, 59 times in 11 tests, about 150 s of it on the toast's 8 s `toast-count` bar.

**Steps**

1. `test/e2e/harness.spec.ts`: a test that fails today: a page with an 8 s `toast-count` animation, a 1.2 s colour transition and a looping spinner; `contrastFailures` still waits for the transition (≥ 900 ms) and returns in under 2.5 s (today ≥ 3 s).
2. `test/e2e/helpers.ts`: `settled()` leaves out the `toast-count` animation (a 2 px bar that shrinks for 8 s and carries no text, so no colour pair moves); every other ending animation is still awaited. Its comment and `contrastFailures`' say so. Saves ~150 s.
3. `test/e2e/library-owned.spec.ts`: split *each toggle writes its row…* (61 s, behaviour, all flow). Untagged half: one paper toggle, its sub-line, toast, row, the menu's *I don't own it on paper*, and Undo (the part a pointer or layout can change, still in all five projects). `@at-w390-light` half: the audiobook toggle and its Undo, both at once, *I don't own it on paper* alone and its Undo, and no reload. Every assertion kept, none changed. Saves ~30 s.
4. Other Context candidates are not split (net ≈ 0); the PR lists each with its time before and after.
5. Push; from the PR's full CI run, refresh `test/e2e/shard-times.json` and read the `e2e-budget` summary (≥ 2.0 min under main's).

**Files**: `test/e2e/helpers.ts` and `test/e2e/harness.spec.ts` (not in Files likely touched: the wait is in the helper), `test/e2e/library-owned.spec.ts`, `test/e2e/shard-times.json`, this task file.

**Test strategy**: AC-1: the PR's full run, its `e2e-budget` summary, and the PR's before/after table. AC-2: the library-owned halves' tags and assertions (the PR maps each original assertion to its half), `node scripts/test-files.mjs test/e2e/library-owned.spec.ts`. AC-3: that, plus `harness.spec.ts`, locally in w390-light and w360-light; the PR's full CI run at every project. The new harness test is the one that would have failed before.

**Risks**: a test that passed only because of the extra 3 s wait may flake (the full run shows it); AC-1's "each split" covers one split.

## Review log

- Verify R1 FAIL (every vitest file "failed to find the runner": the chain ran from a lowercase `c:\`, not the change) → R2 PASS (tsc, lint, vitest 147 files, Python 429) | touched specs (w390-light, w360-light) PASS 17/17
- Spec R1 CHANGES (the plan's three follow-ups had no destinations) → R2 CHANGES (the decision bullet named no D-n) → fixed, D-209 reserved; the close-out follow-ups check reviews it again
- Audit R1 PASS (the harness test fails on `e35ba11f`'s helper at 3,048 ms; the split keeps every assertion)
- CI R1 (run 47417929425) PASS at every project; `e2e-budget` −0.5 min against `main`'s 47394837280, so AC-1 is not met on this run: the tests this PR changed fell 176 s (326 → 150 s), every other test ran 5.5% slower (+147 s). `shard-times.json` refreshed from it.
- schema-reviewer and ui-verifier: n/a (test code and docs only)
- Drift R1 update first (behind #408; roadmap, task list and shard-times.json conflicted, both sides kept, this task's roadmap item renumbered 6.41) → rebased | Verify R3 PASS | CI R2 (run 47428289115) PASS at every project; `e2e-budget` −0.5 min against `main`'s 47424955506, the tests this PR changed 338 → 159 s
- Owner accepted at close-out, 2026-12-04: AC-1's Check reworded to the tests the PR changes (−2.9 and −3.0 min on the two runs)

## Blocked

## Metrics

- Verify rounds: 2 (R1 an environment failure)
- Review rounds: spec 2, audit 1
- First-pass AC FAILs: 1 (AC-1 on CI R1, by runner noise)
- Plan revisions after approval: 0
