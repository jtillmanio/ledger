---
id: TASK-180
title: 0.17 The floor runs once per phone layout
status: Review
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: d80913b1
---

# TASK-180 — 0.17 The floor runs once per phone layout

## Goal

`main`'s browser suite fits under D-161's 6-minute shard ceiling again, so a PR fails `e2e-budget` only when it really grew the suite, and the `e2e-growth` label means something again.

## Context

- Roadmap: `docs/05-roadmap.md` § 0.17 (owner, 2026-12-04; **amends D-161 and D-167**). Its **Check:** is AC-1, verbatim. Listed in `docs/06-tasklist.md` M9 beside 0.16. 0.17b (TASK-181) follows it.
- **Today** (`scripts/lib/e2e.mjs`): `E2E_FLOOR` is w360, w390, w768, w1024 and w1280 light; `E2E_FEEL` adds w412-light; `E2E_CORE` (a local run, `/verify`) is w390 light and dark, w768, w1280, reduced motion and touch. `e2eProjects` gives each project its grep from those lists.
- **Why 390 goes:** D-33's breakpoints are 768, 1024 and 1280, so 360, 390 and 412 are one layout and 360 is the tightest. D-161 already kept 412 only for `@feel` on that reasoning. 1024–1279 (icon rail) and 1280+ (sidebar) are separate layouts and both stay.
- **Measured** on `main`'s run 47285526687 (`e2e-times` artifact): 61.6 min over 2,230 test runs, 6.2 a shard at ten; `@floor` 19.6 min at five widths, `@feel` 15.1 at six. 221 tests run at both w360-light and w390-light; their w390-light runs are 6.2 min, leaving 55.4 (5.5 a shard). To reproduce: `SHARDS=10 E2E_AREAS= node scripts/e2e-budget.mjs check <e2e-times.json> <same file>`.
- **Two floor tests branch on w390-light** to resize to 360 and screenshot: `test/e2e/add-books-owned.spec.ts` (the Search with Physical copy floor test, around line 305) and `test/e2e/paste-books.spec.ts` (the paste-to-Physical-copy floor test, around line 232). With w390-light out of `E2E_FLOOR` the branch never runs; w360-light runs the whole test at 360 already.
- **Docs that name the floor's widths:** D-161 and D-167 (`docs/review/decisions.md`), `docs/COMMANDS.md` (the e2e tag notes), `docs/GIT-PR.md`, the comments in `scripts/lib/e2e.mjs`, `test/e2e/helpers.ts` and `playwright.config.ts`; `.claude/project/test-auditor.md`, `test-runner.md`, `implement-task.md` and `.claude/skills/verify/SKILL.md` name w390-light as the one-project run for a changed spec, which still runs behaviour but no longer `@floor` there.
- Decisions: D-33, D-40, D-161, D-167, D-174.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): `test/e2e-guard.test.ts` pins `E2E_FLOOR` as w360, w768, w1024 and
w1280 light, `E2E_FEEL` as those and w412-light, and `E2E_CORE` with
w360-light; a `@floor` or `@feel` test runs at no w390 project unless it says
`@motion`, `@touch` or `@at-`. No spec branches on
`project.name === "w390-light"` inside a `@floor` or `@feel` test. On the
PR's full CI run, the `e2e-budget` summary shows the suite at most 6.0
minutes a shard at ten and the job passes without the `e2e-growth` label.
`test/e2e/shard-times.json` is refreshed from that run. Decision row recorded
(next free D-n), amending D-161 and D-167.
- [x] AC-2: Given a test titled `x @floor`, `e2eProjects("full")` runs it in exactly w360-light, w768-light, w1024-light and w1280-light; `x @feel` adds w412-light; `x @floor @motion` adds w390-reduced-motion and `x @floor @touch` adds w390-touch; an untagged test still runs in w390-light, w768-light, w1280-light, w390-reduced-motion and w390-touch (pinned in `test/e2e-guard.test.ts`).
- [x] AC-3: Given the core scope, `e2eProjects("core")` includes w360-light, and a `@floor` test runs there and at w768-light and w1280-light; an untagged or `@critical` test runs at no w360 project.
- [x] AC-4: A guard test fails on a spec in `test/e2e/` that compares `project.name` with `"w390-light"`, so a floor branch that can never run can't come back; add-books-owned and paste-books pass it.

## Out of scope

- Splitting flows out of floor tests (0.17b, TASK-181).
- Changing `SHARD_CEILING_MS`, `GROWTH_LIMIT_MS` or the shard count (0.16 sizes area runs).
- Dropping w1024 or w1280, or w412 from `@feel` (separate layouts, D-33; design §10).
- Retagging any test (`@floor` to untagged or the reverse).

## Files likely touched

- `scripts/lib/e2e.mjs` — `E2E_FLOOR`, `E2E_FEEL`, `E2E_CORE` and their comments.
- `test/e2e-guard.test.ts` — AC-2 to AC-4.
- `test/e2e/add-books-owned.spec.ts`, `test/e2e/paste-books.spec.ts` — drop the w390-light branch.
- `test/e2e/shard-times.json` — refreshed from the PR's full run (`npm run e2e:plan -- <e2e-times.json>`).
- `docs/review/decisions.md` — D-208, and "Amended by" notes on D-161 and D-167.
- `docs/COMMANDS.md`, `docs/GIT-PR.md` — where they name the floor's widths.

## Verification

- Automated: `test/e2e-guard.test.ts` (AC-2 to AC-4); `npm run test:no-e2e`; `test/e2e-shards.test.ts` and `test/e2e-budget.test.ts` still pass.
- Manual: the PR's CI run, every area → expected: the `e2e-budget` job passes with no `e2e-growth` label, and its summary's *A shard* line reads at most 6.0 min at 10 shards.

## Follow-ups

- Split the flows out of the costliest floor tests, for headroom under the ceiling (owner, 2026-12-04) → docs/05-roadmap.md § 0.17b (TASK-181)
- Design §10's feel-pass line still lists 390 among the screenshot widths; D-208 records that the suite now skips 390. Proposed edit to the line: "at 360, 412, 768, 1024 and 1280px (390 is 360's layout, D-208)" (spec review R1; approved by the owner, 2026-12-04) → docs/04-design.md § 10. The UX floor

## Plan

_Approved by the owner's go-ahead in session, 2026-12-04 ("just start implementation"), at d80913b1._

1. **Tests first** (`test/e2e-guard.test.ts`): pin `E2E_FLOOR` (360, 768, 1024, 1280), `E2E_FEEL` (+412), `E2E_CORE` (+w360-light, first), and the `runsIn` results for `@floor`, `@feel`, `@motion`, `@touch` and untagged at both scopes (AC-2, AC-3); a new guard that fails on a spec comparing `project.name` with `"w390-light"` (AC-4). Confirm they fail.
2. **`scripts/lib/e2e.mjs`**: the three lists and their comments. **`E2E_CRITICAL`**, a new list equal to today's `E2E_CORE`: `areaFilter` adds the critical files only there, so w360-light (core, but where no critical test can run: they carry no `@floor`/`@feel`) plans none. `scripts/lib/e2e.d.mts` declares it. The critical-set tests in `test/e2e-guard.test.ts` and `test/ci-scope.test.ts` read `E2E_CRITICAL`.
3. **The local one-project run** (`scripts/lib/test-files.mjs`, `.d.mts`, `test/test-files.test.ts`): `DEFAULT_E2E_PROJECT` becomes `DEFAULT_E2E_PROJECTS`, w390-light and w360-light. Without it a changed floor spec run locally runs none of its floor tests; the two projects now run disjoint tests, so nothing runs twice. (Not in *Files likely touched*: found in planning.)
4. **Specs**: drop the w390-light branch in `add-books-owned.spec.ts` and `paste-books.spec.ts`.
5. **Docs**: D-208 in `docs/review/decisions.md` and *Amended by* notes on D-161 and D-167; `docs/COMMANDS.md`, `docs/GIT-PR.md`, the comments in `test/e2e/helpers.ts` and `playwright.config.ts`; `.claude/project/test-auditor.md`, `implement-task.md` and `.claude/skills/verify/SKILL.md` (the local default is now two projects).
6. **Verify**: `verify.full`; the two changed specs locally in w360-light and w390-light.
7. **After the PR's full CI run**: `npm run e2e:plan -- <e2e-times.json>` refreshes `test/e2e/shard-times.json`; the `e2e-budget` summary is AC-1's evidence.

**Size:** S in substance, about 15 files, most a pinned list or a line of docs naming the widths; one layer (the test harness). Kept whole: splitting the docs from the lists would leave them wrong in between.
**Risk:** the critical-set budget test sums the critical files' core time from `shard-times.json`; it reads `E2E_CRITICAL`, so w360-light's floor time doesn't count against it.

## Review log

Verify R1 PASS (3,044 vitest + 429 Python; the two specs in w390-light + w360-light, 16 passed) | Audit R1 PASS | Spec R1 CHANGES (stale one-project wording, D-209 pointer, design §10's 390) → fixed | CI R1 not started (PR conflicted with main after #405) → Drift: rebased on 101ee198 (decisions.md: D-207 and D-208 both kept) | Verify R2 PASS (3,063 vitest + 429 Python) | Spec R2 CHANGES (test-auditor.md rerun note; a follow-up's form) → fixed | CI R2 PASS (run 47378120054, every area; `e2e-budget` pass without `e2e-growth`: 52.5 min over 2,016 test runs, 5.0 a shard at ten, −5.7 min against main's run 47372493746, 221 test runs gone) | shard-times.json refreshed from run 47378120054 | Roadmap 0.17 ticked; task list 0.17 Done

## Blocked

## Metrics

- Verify rounds: 2 (R2 after the drift rebase)
- Review rounds: 3 (spec; audit 1)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (the review's wording fixes stayed inside plan step 5's files, plus `.claude/rules/git.md` and `.github/pull_request_template.md`, which describe the same local run)
