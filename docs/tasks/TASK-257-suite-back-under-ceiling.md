---
id: TASK-257
title: 0.19 The browser suite is back under its ceiling
status: Review
depends_on: [TASK-196]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: c75b9fde
---

# TASK-257 — 0.19 The browser suite is back under its ceiling

## Goal

A PR that runs the whole browser suite passes `e2e-budget` again without the owner's `e2e-growth` label: `main`'s suite is back under D-161's 6.0 minutes a shard, with every check it makes kept.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.19 (from 8.7, TASK-196, PR #457). Its **Check:** is AC-1, verbatim. Listed in `docs/06-tasklist.md` beside 0.18. The roadmap item arrives with PR #457: rebase on `main` once it merges.
- *From 8.7 (TASK-196, PR #457):* `main`'s run 48498199173 (068caf5d) took 60.3 minutes over 2,202 test runs, 6.03 a shard at ten. `e2e-budget` (`scripts/lib/e2e-budget.mjs` `compareTimes`) prices every test `main` also ran at `main`'s time, so every full-scope PR fails it before its own tests count. PR #457 added 0.2 minutes and needed `e2e-growth`.
- **Where the time is** (run 48498199173's `e2e-times` artifact): w390-light 18.8 min, w1280-light 12.0, w768-light 8.7, w360-light 6.7, w1024-light 6.3, the rest under 2.6 each. 353 tests run in four projects or more and take 40.4 of the 60.3 minutes; the 90 of them at 9 s or more over their projects take 20.5. By spec, those 90: `books-dashboard` 3.3 min, `dashboard-covers` 1.6, `status` 1.5, `follows` 1.1, `book-search` 1.1, `book-detail` 1.1, `covers` 0.9, `plan-sheet` 0.9, `plan-reread` 0.9, `queue` 0.9. Median run 1.2 s, p90 3.0 s, p99 8.6 s; 906 runs under 1 s sum 8.5 minutes.
- **What 0.17b learned** (TASK-181, PR #409, its Plan): a split adds back about 4 s of setup a project, so splitting a 1–2 s-a-project flow nets nothing; the saving was waiting: `settled()` (`test/e2e/helpers.ts`, run by `contrastFailures`) hitting its 3 s cap, about 190 s of suite time. Look for waits first: the suite has 34 `waitForTimeout` calls, 3 `networkidle` waits and 304 `screenshot(page, …)` calls. Measure before choosing (step timings from a trace or the JSON reporter), re-pricing from the newest `main` run's `e2e-times` artifact.
- **Why the Check reads as it does:** a PR that speeds up tests `main` already has (a helper, a wait) is priced at `main`'s old times by its own `e2e-budget`, so it cannot show the saving there; the saving shows in the run's measured time and in the first `main` run after the merge, which becomes every later PR's baseline. A split or renamed test is priced at its own time.
- **The pattern to copy:** `ONCE = { tag: "@at-w390-light" }` for checks with no layout in them, `FLOOR`/`FEEL` for checks that change with the width (`test/e2e/helpers.ts`, D-208). A behaviour test (untagged) runs at w390, w768, w1280, reduced motion and touch because a control can differ by layout or pointer: keep the part that does in all of them.
- Decisions: D-161 (the budget; more shards alone ruled out), D-167, D-174, D-208.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim, as reworded in PR #457 before merge): On the PR's full CI run, the tests the PR changes, or whose shared
helpers it changes, are at least 3.0 minutes under `main`'s same tests, with
every assertion kept and no test dropped; the PR lists each change with its
time before and after, and `test/e2e/shard-times.json` is refreshed from that
run.
- [x] AC-2: Every check a changed test made is still made: each axe, contrast, size, `--danger`, focus and screenshot assertion, and each write and Undo, is in the changed test or in one of its halves, at the projects the original ran it in (the PR maps each moved assertion).
- [x] AC-3: A changed helper wait still waits for what its callers need: a harness test (`test/e2e/harness.spec.ts`) that fails before the change pins the new behaviour, as TASK-181's did for `settled()`.
- [x] AC-4: Every changed spec passes locally (`node scripts/test-files.mjs <spec>`), and the PR's full CI run passes at every project.

## Out of scope

- Raising D-161's ceiling or the shard count (the owner's decision; D-161 ruled out more shards alone).
- Changing `e2e-budget`'s pricing (`compareTimes`) so a PR's own speed-up counts: a tooling decision of its own.
- Dropping a test, or a check inside one, to save time.

## Files likely touched

- `test/e2e/helpers.ts` — a wait that costs every caller
- `test/e2e/harness.spec.ts` — the test that pins a changed wait
- `test/e2e/books-dashboard.spec.ts`, `test/e2e/dashboard-covers.spec.ts`, `test/e2e/status.spec.ts` — the costliest multi-project tests, if a split pays
- `test/e2e/shard-times.json` — refreshed from the PR's full run

## Verification

- Automated: the PR's full CI run (every project), its `e2e-budget` summary, and `harness.spec.ts`.
- Manual: the PR's before/after table per changed test, from the PR's run against `main`'s → expected: at least 3.0 minutes saved in total.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `hydrated()`'s `expect.poll` starts at a 100 ms interval (51 s over the four profiled specs); a tighter one could save more → not tracked: the suite is now 4.8 min a shard, 1.2 under D-161's ceiling, and a timing test for it would be flaky; worth it only if the suite nears the ceiling again
- A runner that injects axe once per document (step 3, about 53 s more over the four specs) → not tracked: under the plan's bar, and the saving here is 9.9 min without it; the measurement is in the Plan for whoever needs the next lever
- `test/e2e/mockup-tablet.spec.ts:282` builds its own `AxeBuilder` without legacy mode (spec review R1) → not tracked: about 20 axe runs a test run, some 6 s; outside this plan's files

## Plan

Approved 2026-12-11 (owner: "yes … can do task 257"). From a local profile of the four costliest specs (`books-dashboard`, `dashboard-covers`, `status`, `follows`) at every project, each shared helper timed (instrumentation not committed):

| Helper | Calls | Time | Share of the specs' 930 s |
|---|---|---|---|
| `expectNoAxeViolations` | 297 | 248 s, 834 ms each | 27% |
| `screenshot` | 338 | 62 s | 7% |
| `hydrated` | 356 | 51 s | 5% |
| `contrastFailures` | 295 | 20 s | 2% |
| `settled` (0.17b's fix) | 295 | 2 s, never at its cap | — |

**Where axe's time goes:** `@axe-core/playwright` 4.14.1's default `analyze()` runs `axe.runPartial` in the page, then opens a **new blank page** in the context, injects axe there, runs `axe.finishRun` and closes it (`node_modules/@axe-core/playwright/dist/index.js` `finishRun`). That costs about 310 ms per call before any rule runs (the cheapest rule alone: 311 ms; color-contrast alone: 318 ms; every other rule together adds about 110 ms), and a check that names `color-contrast` pays it twice, once per theme. `setLegacyMode()` runs `axe.run()` in the page instead, no blank page: the library's own switch, meant for exactly this when no cross-origin frame needs `runPartial` (the app has none). Measured: axe 834 → 511 ms a call, `books-dashboard` + `status` 597 → 548 s (−8.3%). 61 of the 66 specs call axe, so the suite should drop by roughly 3.5–5 minutes; the PR's run is the measure.

**Steps**

1. `test/e2e/harness.spec.ts`: a test that fails today: `expectNoAxeViolations` on the unnamed-button fixture, with and without `color-contrast`, opens no second page in the context (`context.on("page")` counts 0; today it counts one per run). The existing harness tests (each rule fails on its fixture and passes once fixed; `dark: color-contrast` in the other theme) stay as they are and prove the checks still catch what they caught.
2. `test/e2e/helpers.ts`: `expectNoAxeViolations` builds each run with `.setLegacyMode()`; its comment says why (the blank page per call, ~310 ms, twice for a contrast check; no cross-origin frames in the app). Nothing else in the helper changes: the same rules, the same `include`, the same other-theme run, the same messages.
3. Re-profile the same four specs locally against step 2; if axe's remaining cost is still mostly re-injection (the second theme's run injects axe again into the same document), inject once per document and reuse it — **only if** it saves at least another minute on those specs, else leave it (a plan revision either way, reported).
4. Run every changed spec and `harness.spec.ts` locally (`node scripts/test-files.mjs`), then push; from the PR's full CI run, build the before/after table (each spec's time against `main`'s newest full run, summed, ≥ 3.0 min), refresh `test/e2e/shard-times.json` from it, and read `e2e-budget`'s summary.

**Step 3, measured (2026-12-11):** a runner that injects axe once per document and calls `axe.run()` itself, against legacy mode, both on a quiet machine, `books-dashboard` + `status` at every project: 412 s against 451 s, 39 s more (about 53 s over the four profiled specs). One legacy run on `/books` is 154 ms against 52 ms run plus 28 ms first injection: `AxeBuilder`'s own setup. Under the minute this step asked for, so not taken: legacy mode alone ships, the library's own switch, no runner of our own. If the PR's run falls short of 3.0 minutes, the runner is the next lever (a plan revision).

**Files**: `test/e2e/helpers.ts`, `test/e2e/harness.spec.ts`, `test/e2e/shard-times.json`, this task file. No spec file changes: every saving is in the helper, so no assertion moves and AC-2 holds by construction (the PR says so). `books-dashboard`, `dashboard-covers` and `status` in *Files likely touched* are not needed.

**Test strategy**: AC-1: the PR's full run and its before/after table. AC-2: no spec changes; the harness's existing axe tests pass unchanged. AC-3: step 1's no-second-page test, red at base, green after. AC-4: `node scripts/test-files.mjs test/e2e/harness.spec.ts` plus the four profiled specs locally, and the PR's full CI run at every project.

**Risks / open questions**
- **This PR's own `e2e-budget` still fails**: it prices every test at `main`'s time, so the projection stays at `main`'s 6.03 a shard until this merges. It needs `e2e-growth` once more, asked for in the PR body; the first `main` run after the merge is the new baseline.
- Legacy mode runs axe through `axe.run()` with `frameMessenger` for same-origin frames: results equal for a page with no cross-origin frames. If a spec ever loads one, `runPartial` would be needed: the helper's comment says so.
- The roadmap item arrives with PR #457: rebase once it merges, before the push (rebase once at the end).
- Out of the plan, noticed: `hydrated()`'s `expect.poll` starts at a 100 ms interval (51 s over these specs); a tighter interval could save more, but a timing test for it would be flaky. Not done here; a follow-up if step 4 falls short.

**Size check**: M by the template (one layer, tests only; 3 files), `autonomy: attended`.

**Follow-ups planned**: none yet.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (tsc, lint, 3,574 passed; harness 10 passed; harness at every project 32 passed)
- Spec R1 APPROVE (AC-1 and AC-4 pending CI; nit: a comment left over the wrong test, fixed)
- Audit R1 PASS (the new harness test fails at base with 3 pages opened; the existing axe tests guard detection)
- CI R1 (eb8dfb3d, full scope): every shard and `e2e-budget` green. The same 2,202 tests: 48.2 min against `main`'s 58.1 (run 48731313385, c06f8134): **9.9 min saved**, 4.8 min a shard; `shard-times.json` refreshed from it (one run, 1.00x balance)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec), 1 (audit); UI not applicable
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (step 3 measured and not taken, as the plan allowed)
