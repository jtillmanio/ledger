---
id: TASK-181
title: 0.17b The heaviest floor tests stop repeating their flows
status: Ready
depends_on: [TASK-180]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): On the PR's full CI run, the `e2e-budget` summary shows the suite at
least 2.0 minutes under `main`'s, with no test dropped: every split test's
assertions are in its floor half or its flow half, and the PR lists each split
with its time before and after. `test/e2e/shard-times.json` is refreshed from
that run.
- [ ] AC-2: Each split's flow half (keys, a write, its Undo) is tagged `@at-w390-light` and its floor half reaches the same state without the flow (a seed, a URL or one click) and keeps every axe, contrast, size and screenshot check the original made, at the original's projects.
- [ ] AC-3: Every split test file still passes in w390-light locally (`node scripts/test-files.mjs <spec>`), and the PR's full CI run passes at every project.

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

## Plan

## Review log

## Blocked

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
