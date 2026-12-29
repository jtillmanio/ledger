// The browser suite's time budget (D-161, D-277): what a run records, how it is
// compared with main's, when it fails, and how ci.yml wires it in.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  GROWTH_LABEL, GROWTH_LIMIT_MS, SHARD_CEILING_MS, TREND_ISSUE_TITLE, TREND_RUNS, budgetProblems, ceilingWarnings, compareAreas, compareTimes,
  greenRuns, renderSummary, renderTrendIssue, shardTimes, suiteTrend, timesFromReport, trendIssues,
} from "../scripts/lib/e2e-budget.mjs";
import type { Comparison, Times } from "../scripts/lib/e2e-budget.mjs";
import StepTimes, { STEPS_KEPT, siteOf } from "../scripts/lib/e2e-steps.mjs";
import { ci, ciJob } from "./ci-yml";

// TASK-136 AC-4: compareTimes and budgetProblems on these times, recorded before the budget read areas.
type RecordedCase = { current: Times; baseline: Times; shards: number; recorded: { comparison: Comparison; problems: string[] } };
const everyArea = JSON.parse(readFileSync("test/fixtures/e2e-budget-every-area.json", "utf8")) as {
  areaOf: Record<string, string>;
  cases: Record<string, RecordedCase>;
};

const result = (duration: number, status = "passed") => ({ duration, status });
// The JSON reporter's shape: a suite per file, describes under it (they carry `file` too).
const report = {
  suites: [{
    title: "queue.spec.ts", file: "queue.spec.ts",
    specs: [{ title: "top", file: "queue.spec.ts", tests: [{ projectName: "w390-light", results: [result(1000)] }] }],
    suites: [{
      title: "the shelf", file: "queue.spec.ts",
      specs: [{
        title: "renders", file: "queue.spec.ts",
        tests: [
          { projectName: "w390-light", results: [result(2000)] },
          { projectName: "w1280-light", results: [result(1500, "failed"), result(1200)] },
          { projectName: "w360-light", results: [result(0, "skipped")] },
        ],
      }],
    }],
  }, {
    title: "auth.setup.ts", file: "auth.setup.ts",
    specs: [{ title: "signs in", file: "auth.setup.ts", tests: [{ projectName: "setup", results: [result(900)] }] }],
  }],
};

describe("timesFromReport", () => {
  it("keys each test by file, describes, title and project, and adds every attempt", () => {
    expect(timesFromReport(report)).toEqual({
      "queue.spec.ts › top [w390-light]": 1000,
      "queue.spec.ts › the shelf › renders [w390-light]": 2000,
      "queue.spec.ts › the shelf › renders [w1280-light]": 2700,
    });
  });
});

describe("where the time goes, step by step (D-288)", () => {
  const helper = { file: "/home/runner/work/ledger/ledger/test/e2e/helpers.ts", line: 41 };
  const step = (title: string, duration: number, inside: number[] = [], location = helper) =>
    ({ title, duration, location, steps: inside.map((ms) => ({ duration: ms })) });

  it("adds up each line's steps over every test, a step's time less what the steps inside it took", () => {
    const times = new StepTimes();
    times.onStepEnd(null, null, step("Evaluate", 300));
    times.onStepEnd(null, null, step("Expect \"toBe\"", 1_000, [300, 200]));
    times.onStepEnd(null, null, step("Click getByRole('button', { name: 'A' })", 40));
    times.onStepEnd(null, null, step("Click getByRole('button', { name: 'B' })", 90));
    // Steps that ran side by side can add up to more than the one around them.
    times.onStepEnd(null, null, { ...step("Before Hooks", 100, [80, 80]), location: undefined });
    expect(times.costliest()).toEqual([
      { step: "Expect", at: "helpers.ts:41", times: 1, ms: 500, longest: 500 },
      { step: "Evaluate", at: "helpers.ts:41", times: 1, ms: 300, longest: 300 },
      { step: "Click getByRole", at: "helpers.ts:41", times: 2, ms: 130, longest: 90 },
      { step: "Before Hooks", at: "Playwright itself", times: 1, ms: 0, longest: 0 },
    ]);
  });

  it("names a line the same on Windows and on CI, and a package's by its name", () => {
    expect(siteOf({ file: "C:\\x\\ledger\\test\\e2e\\helpers.ts", line: 41 })).toBe(siteOf(helper));
    expect(siteOf({ file: "/x/node_modules/@axe-core/playwright/dist/index.js", line: 254 })).toBe("@axe-core/playwright/dist/index.js:254");
  });

  it("keeps the costliest lines only", () => {
    const times = new StepTimes();
    for (let line = 0; line < STEPS_KEPT + 5; line++) times.onStepEnd(null, null, step("Evaluate", line, [], { ...helper, line }));
    expect(times.costliest()).toHaveLength(STEPS_KEPT);
    expect(times.costliest()[0].ms).toBe(STEPS_KEPT + 4);
  });

  it("record keeps them beside the tests' times", () => {
    const dir = mkdtempSync(join(tmpdir(), "e2e-budget-"));
    try {
      const file = (name: string) => join(dir, name);
      const steps = [{ step: "Evaluate", at: "helpers.ts:41", times: 1, ms: 300, longest: 300 }];
      writeFileSync(file("report.json"), JSON.stringify(report));
      writeFileSync(file("steps.json"), JSON.stringify(steps));
      const r = spawnSync(process.execPath, ["scripts/e2e-budget.mjs", "record", file("report.json"), file("out.json"), file("steps.json")], { encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
      const out = JSON.parse(readFileSync(file("out.json"), "utf8"));
      expect(out.steps).toEqual(steps);
      expect(out.tests).toEqual(timesFromReport(report));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("compareTimes and budgetProblems", () => {
  const main = { "a [p1]": 10_000, "a [p2]": 10_000, "gone [p1]": 5_000 };

  it("counts a test main also ran at main's time, so noise is not growth", () => {
    const c = compareTimes({ "a [p1]": 30_000, "a [p2]": 1_000 }, main, 8);
    expect(c.projected).toBe(20_000);
    expect(c.measured).toBe(31_000);
    expect(c.growth).toBe(-5_000);
    expect(c.removedRuns).toBe(1);
    expect(budgetProblems(c)).toEqual([]);
  });

  it("counts a new test at its own time, grouped across its projects, costliest first", () => {
    const current = { "a [p1]": 10_000, "a [p2]": 10_000, "gone [p1]": 5_000, "new [p1]": 4_000, "new [p2]": 5_000, "small [p1]": 1_000 };
    const c = compareTimes(current, main, 8);
    expect(c.growth).toBe(10_000);
    expect(c.addedRuns).toBe(3);
    expect(c.costliest).toEqual([{ test: "new", projects: 2, ms: 9_000 }, { test: "small", projects: 1, ms: 1_000 }]);
  });

  it("fails a PR that adds more than 1 minute; a suite past 6 minutes a shard only warns (D-277)", () => {
    expect(GROWTH_LIMIT_MS).toBe(60_000);
    expect(SHARD_CEILING_MS).toBe(360_000);
    const at = (ms: number) => compareTimes({ ...main, "new [p1]": ms }, main, 8);
    expect(budgetProblems(at(GROWTH_LIMIT_MS))).toEqual([]);
    expect(budgetProblems(at(GROWTH_LIMIT_MS + 1))).toEqual([expect.stringMatching(/adds 1\.0 min .* over the 1\.0 min a PR may add/)]);
    // Every shard's share of the suite: 8 × 6 min is the most the suite may take.
    const big = { "x [p1]": 8 * SHARD_CEILING_MS };
    expect(ceilingWarnings(compareTimes(big, big, 8))).toEqual([]);
    const over = compareTimes({ "x [p1]": 8 * SHARD_CEILING_MS + 8 }, null, 8);
    expect(budgetProblems(over)).toEqual([]);
    expect(ceilingWarnings(over))
      .toEqual([expect.stringMatching(/a shard, over the 6\.0 min ceiling/)]);
  });

  it("with no run on main to compare with, fails nothing", () => {
    const c = compareTimes({ "new [p1]": 10 * 60_000 }, null, 8);
    expect(c.growth).toBe(0);
    expect(c.baseline).toBeNull();
    expect(budgetProblems(c)).toEqual([]);
  });
});

// Roadmap 0.15, task 136: a PR's run is judged area by area against main's
// recording of the same areas, and its shards are the ones its plan made.
describe("compareAreas: the budget follows the area", () => {
  const s = 1_000;
  const m = 60_000;
  const areaOf = { "books.spec.ts": "books", "comics.spec.ts": "comics", "shell.spec.ts": "shared" };
  // Main's latest recording: every area. The comics-only PR runs comics whole and the others' @critical tests.
  const main: Times = {
    "comics.spec.ts › opens a run [w390-light]": 60 * s,
    "comics.spec.ts › opens a run [w1280-light]": 60 * s,
    "books.spec.ts › lists the shelf [w390-light]": 2 * m,
    "books.spec.ts › adds a book @critical [w390-light]": 20 * s,
    "shell.spec.ts › signs in @critical [w390-light]": 10 * s,
  };
  const critical = {
    "books.spec.ts › adds a book @critical [w390-light]": 20 * s,
    "shell.spec.ts › signs in @critical [w390-light]": 10 * s,
  };
  const comicsRun = (extra: Times = {}): Times => ({
    "comics.spec.ts › opens a run [w390-light]": 61 * s,
    "comics.spec.ts › opens a run [w1280-light]": 59 * s,
    ...critical,
    ...extra,
  });
  const unit = (project: string, file: string) => ({ key: `${project}|${file}`, project, file, ms: 0 });

  it("AC-2: fails a comics-only run whose comics tests grew 3.5 minutes, naming comics and the growth", () => {
    const current = comicsRun({ "comics.spec.ts › a new flow [w390-light]": 3.5 * m });
    const c = compareAreas(current, main, 10, { areaOf, areas: ["comics"] });
    expect(c.growth).toBe(3.5 * m);
    expect(c.byArea.find((a) => a.area === "comics")).toMatchObject({ ran: "area", growth: 3.5 * m });
    expect(budgetProblems(c)).toEqual([expect.stringMatching(/adds 3\.5 min .* over the 1\.0 min a PR may add — comics \+3\.5 min$/)]);
    // Before areas, the books tests the run left out counted as removed and hid the growth.
    expect(compareTimes(current, main, 10).growth).toBe(1.5 * m);
    expect(renderSummary(c, { problems: budgetProblems(c), warnings: ceilingWarnings(c), accepted: true, baselineRun: "7" })).toContain("**Accepted:**");
  });

  it("AC-3: passes a comics-only run when main's books tests grew 4 minutes: books are not compared", () => {
    // Main's books grew 4 minutes since the PR branched, enough that main's whole suite is past the ceiling.
    const grownMain: Times = { ...main, "books.spec.ts › lists the shelf [w390-light]": 58 * m, "books.spec.ts › new on main [w390-light]": 4 * m };
    expect(ceilingWarnings(compareTimes(grownMain, grownMain, 10))).not.toEqual([]);
    const plan = [{ ms: 0, units: [unit("w390-light", "comics.spec.ts"), unit("w390-light", "books.spec.ts")] },
      { ms: 0, units: [unit("w1280-light", "comics.spec.ts"), unit("w390-light", "shell.spec.ts")] }];
    const c = compareAreas(comicsRun(), grownMain, 2, { areaOf, areas: ["comics"], plan });
    expect([...budgetProblems(c), ...ceilingWarnings(c)]).toEqual([]);
    expect(c.growth).toBe(0);
    expect(c.removedRuns).toBe(0);
    expect(c.byArea.map((a) => [a.area, a.ran])).toEqual([["books", "critical"], ["comics", "area"], ["shared", "critical"]]);
    expect(c.byArea.find((a) => a.area === "books")).toMatchObject({ growth: 0, baseline: 20 * s });
    expect(c.shardMs).toEqual([80 * s, 70 * s]);
  });

  it("AC-4: a run over every area gives today's comparison and problems, as recorded before the change", () => {
    for (const [name, k] of Object.entries(everyArea.cases)) {
      const c = compareAreas(k.current, k.baseline, k.shards, { areaOf: everyArea.areaOf, areas: null });
      expect(c, name).toMatchObject(k.recorded.comparison);
      expect(c.shardMs, name).toBeNull();
      const problems = [...budgetProblems(c), ...ceilingWarnings(c)];
      expect(problems, name).toHaveLength(k.recorded.problems.length);
      problems.forEach((p, i) => expect(p.startsWith(k.recorded.problems[i]), `${name}: ${p}`).toBe(true));
    }
    expect(everyArea.cases.over.recorded.problems).toHaveLength(2);
    // Its areas partition the run: their growth adds up to the total.
    const c = compareAreas(everyArea.cases.over.current, everyArea.cases.over.baseline, 2, { areaOf: everyArea.areaOf, areas: null });
    expect(c.byArea.reduce((sum, a) => sum + a.growth, 0)).toBe(c.growth);
    expect(budgetProblems(c)[0]).toMatch(/ — books \+2\.5 min, comics \+1\.5 min$/);
  });

  it("AC-5: applies the ceiling to each shard the run had, naming the one over it", () => {
    const tall: Times = { ...main, "comics.spec.ts › opens a run [w390-light]": 6.2 * m };
    const plan = [{ ms: 0, units: [unit("w390-light", "comics.spec.ts")] },
      { ms: 0, units: [unit("w1280-light", "comics.spec.ts"), unit("w390-light", "books.spec.ts")] },
      { ms: 0, units: [unit("w390-light", "shell.spec.ts")] }];
    const c = compareAreas(comicsRun({ "comics.spec.ts › opens a run [w390-light]": 6.1 * m }), tall, 3, { areaOf, areas: ["comics"], plan });
    // The mean shard is under the ceiling; the first shard is not.
    expect(c.perShard).toBeLessThan(SHARD_CEILING_MS);
    expect(c.shardMs).toEqual([6.2 * m, 80 * s, 10 * s]);
    expect(budgetProblems(c)).toEqual([]);
    expect(ceilingWarnings(c)).toEqual([expect.stringMatching(/^shard 1 of 3 would take 6\.2 min of tests, over the 6\.0 min ceiling$/)]);
    expect(ceilingWarnings({ ...c, shardMs: [SHARD_CEILING_MS, 0, 0] })).toEqual([]);
  });

  it("prices a file the run planned for its @critical tests by those tests alone", () => {
    const plan = [{ ms: 0, units: [unit("w390-light", "books.spec.ts")] }];
    expect(shardTimes(plan, critical, main)).toEqual([20 * s]);
    // A new test counts at its own time, a known one at main's.
    expect(shardTimes(plan, { ...critical, "books.spec.ts › new [w390-light]": 5 * s }, { ...main, ...{ "books.spec.ts › adds a book @critical [w390-light]": 30 * s } }))
      .toEqual([35 * s]);
  });

  it("the summary lists each area against main's, and an area run's shards", () => {
    const plan = [{ ms: 0, units: [unit("w390-light", "comics.spec.ts"), unit("w390-light", "books.spec.ts")] },
      { ms: 0, units: [unit("w1280-light", "comics.spec.ts"), unit("w390-light", "shell.spec.ts")] }];
    const c = compareAreas(comicsRun({ "comics.spec.ts › a new flow [w390-light]": 30 * s }), main, 2, { areaOf, areas: ["comics"], plan });
    const text = renderSummary(c, { problems: budgetProblems(c), warnings: ceilingWarnings(c), accepted: false, baselineRun: "7" });
    expect(text).toContain("| This run | 3.0 min over 5 test runs (comics and the critical set) |");
    expect(text).toContain("| Area | This run | Main | This PR adds |");
    expect(text).toContain("| comics | 2.5 min | 2.0 min | +0.5 min |");
    expect(text).toContain("| books (critical set) | 0.3 min | 0.3 min | +0.0 min |");
    expect(text).toContain("| The slowest shard | 1.8 min of tests (shard 1 of 2), plus about 1 min of setup; ceiling 6.0 min |");
    expect(text).toContain("| Shards | 1.8 · 1.2 min |");
  });
});

describe("renderSummary", () => {
  it("names the suite's time, main's, the growth, a shard's share, and the costliest new tests", () => {
    const c = compareTimes({ "a [p1]": 10_000, "a | b [p1]": 200_000 }, { "a [p1]": 10_000 }, 8);
    const text = renderSummary(c, { problems: budgetProblems(c), warnings: ceilingWarnings(c), accepted: false, baselineRun: "42" });
    expect(text).toContain("| Main (run 42) | 0.2 min over 1 test runs |");
    expect(text).toContain("| This PR adds | +3.3 min (1 new test runs, 0 gone); limit 1.0 min |");
    expect(text).toContain("| a \\| b | 1 | 200.0 s |");
    expect(text).toContain("**Over budget:**");
    expect(text).toContain(`\`${GROWTH_LABEL}\` label with a reason`);
    expect(renderSummary(c, { problems: budgetProblems(c), warnings: ceilingWarnings(c), accepted: true, baselineRun: "42" })).toContain("**Accepted:**");
  });
});

describe("scripts/e2e-budget.mjs check", () => {
  const run = (current: object, baseline: object | null, env: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), "e2e-budget-"));
    try {
      writeFileSync(join(dir, "now.json"), JSON.stringify({ tests: current }));
      if (baseline) writeFileSync(join(dir, "base.json"), JSON.stringify({ tests: baseline }));
      const summary = join(dir, "summary.md");
      writeFileSync(summary, "");
      const r = spawnSync(process.execPath, ["scripts/e2e-budget.mjs", "check", join(dir, "now.json"), join(dir, "base.json")], {
        env: { ...process.env, SHARDS: "8", GITHUB_STEP_SUMMARY: summary, ...env }, encoding: "utf8",
      });
      return { status: r.status, out: r.stdout + r.stderr, summary: readFileSync(summary, "utf8") };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const main = { "a [p1]": 1_000 };
  const grown = { ...main, "new [p1]": GROWTH_LIMIT_MS + 1_000 };

  it("fails a PR over budget, with the reason as an error and the summary written", () => {
    const r = run(grown, main, { EVENT: "pull_request", LABELS: "[]" });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/::error::this PR adds/);
    expect(r.summary).toContain("Browser suite time");
  });

  it("passes it with the e2e-growth label, and never fails a push to main", () => {
    expect(run(grown, main, { EVENT: "pull_request", LABELS: JSON.stringify(["e2e:full", GROWTH_LABEL]) }).status).toBe(0);
    const push = run(grown, main, { EVENT: "push", LABELS: "" });
    expect(push.status).toBe(0);
    expect(push.out).toMatch(/::warning::this PR adds/);
  });

  it("passes a PR that adds nothing to a suite already over its ceiling, with a warning and no label (D-277)", () => {
    const heavy = { "a [p1]": 8 * SHARD_CEILING_MS + 60_000 };
    const r = run(heavy, heavy, { EVENT: "pull_request", LABELS: "[]" });
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/::warning::the suite would take 6\.1 min a shard/);
    expect(r.out).not.toContain("::error::");
    expect(r.summary).toContain("**Warning:** the suite would take 6.1 min a shard");
    expect(r.summary).toContain("needs no label");
    expect(r.summary).not.toContain("**Over budget:**");
  });

  it("passes a PR within budget, and one with no recorded run on main", () => {
    expect(run(main, main, { EVENT: "pull_request" }).status).toBe(0);
    expect(run({ "new [p1]": 60_000 }, null, { EVENT: "pull_request" }).status).toBe(0);
  });

  it("judges an area run (E2E_AREAS) by its areas and its shards: comics' growth is named, the label accepts it", () => {
    // Real spec files, so their areas come from test/e2e: queue is comics, dnf-reason books (with @critical tests).
    const base = {
      "queue.spec.ts › the shelf [w390-light]": 30_000,
      "dnf-reason.spec.ts › a long flow [w390-light]": 5 * 60_000,
      "dnf-reason.spec.ts › records a reason @critical [w390-light]": 10_000,
    };
    const now = {
      "queue.spec.ts › the shelf [w390-light]": 30_000,
      "queue.spec.ts › a new flow [w390-light]": 3.5 * 60_000,
      "dnf-reason.spec.ts › records a reason @critical [w390-light]": 10_000,
    };
    const r = run(now, base, { EVENT: "pull_request", LABELS: "[]", E2E_AREAS: "comics", E2E_SCOPE: "full" });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/::error::this PR adds 3\.5 min .* — comics \+3\.5 min/);
    expect(r.summary).toContain("| comics | 4.0 min | 0.5 min | +3.5 min |");
    expect(r.summary).toContain("| books (critical set) |");
    // queue's w390-light unit, priced by this run's tests; its shard may also hold a critical file's 10 s.
    expect(r.summary).toMatch(/\| The slowest shard \| 4\.[0-2] min of tests \(shard \d+ of 8\)/);
    expect(run(now, base, { EVENT: "pull_request", LABELS: JSON.stringify([GROWTH_LABEL]), E2E_AREAS: "comics" }).status).toBe(0);
    // Over every area, the books test the run left out counts as removed, as before.
    expect(run(now, base, { EVENT: "pull_request", LABELS: "[]", E2E_AREAS: "" }).status).toBe(0);
  });

  it("refuses an E2E_AREAS that names no area", () => {
    const r = run(main, main, { EVENT: "pull_request", E2E_AREAS: "comic" });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/E2E_AREAS is "comic"/);
  });

  it("refuses without the shard count", () => {
    const r = run(main, main, { EVENT: "pull_request", SHARDS: "" });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/SHARDS is ""/);
  });
});

describe("the nightly watch on main's suite (D-277)", () => {
  const m = 60_000;
  const night = (total: number): Times => ({ "slow [p1]": total - 2 * m, "slow [p2]": m, "quick [p1]": m });

  it("judges the median of main's last five runs, so one slow run opens nothing", () => {
    expect(TREND_RUNS).toBe(5);
    const oneSlow = suiteTrend([75, 58, 59, 57, 58].map((t) => night(t * m)), 10)!;
    expect(oneSlow.total).toBe(58 * m);
    expect(oneSlow.over).toBe(false);
    const grown = suiteTrend([61, 58, 62, 63, 61].map((t) => night(t * m)), 10)!;
    expect(grown.total).toBe(61 * m);
    expect(grown.over).toBe(true);
    // At the ceiling is within it, and a sixth run is not read.
    expect(suiteTrend([60, 60, 60, 60, 60, 90].map((t) => night(t * m)), 10)!.over).toBe(false);
  });

  it("says nothing with fewer than five runs", () => {
    expect(suiteTrend([90, 90, 90, 90].map((t) => night(t * m)), 10)).toBeNull();
  });

  it("the issue names the runs and the costliest tests, each project at its median, leaving out tests main no longer runs", () => {
    const runs = [night(62 * m), ...[61, 63, 64, 70].map((t) => ({ ...night(t * m), "gone [p1]": 0 }))];
    const trend = suiteTrend(runs, 10)!;
    expect(trend.costliest).toEqual([{ test: "slow", projects: 2, ms: 62 * m }, { test: "quick", projects: 1, ms: m }]);
    const body = renderTrendIssue(trend, [5, 4, 3, 2, 1]);
    expect(body).toContain("takes 63.0 min, 6.3 min a shard at 10, over the 6.0 min ceiling");
    expect(body).toContain("62.0 min (run 5), 61.0 min (run 4)");
    expect(body).toContain("| slow | 2 | 3720.0 s |");
    expect(body).not.toContain("gone");
  });

  it("the issue says where the time goes when a run recorded its steps, 15 lines at most, and leaves the table out when none did (D-288)", () => {
    const trend = suiteTrend([61, 58, 62, 63, 61].map((t) => night(t * m)), 10)!;
    const steps = Array.from({ length: 20 }, (_, i) => ({ step: "Evaluate", at: `helpers.ts:${100 + i}`, times: 7, ms: 9_000 - i, longest: 2_500 }));
    const body = renderTrendIssue(trend, [5, 4, 3, 2, 1], steps);
    expect(body).toContain("| Evaluate | `helpers.ts:100` | 7 | 2.5 s | 9.0 s |");
    expect(body).toContain("helpers.ts:114");
    expect(body).not.toContain("helpers.ts:115");
    expect(renderTrendIssue(trend, [5, 4, 3, 2, 1])).not.toContain("Where the time goes");
  });

  it("opens no second issue, and after one is closed counts only later runs", () => {
    expect(trendIssues([])).toEqual({ open: false, since: null });
    const title = TREND_ISSUE_TITLE;
    const closed = [{ title, state: "closed", closed_at: "2027-01-02T00:00:00Z" }, { title, state: "closed", closed_at: "2026-12-30T00:00:00Z" }];
    expect(trendIssues(closed)).toEqual({ open: false, since: "2027-01-02T00:00:00Z" });
    expect(trendIssues([{ title, state: "open", closed_at: null }, ...closed]).open).toBe(true);
    // The workflows' other issues and PRs say nothing about it.
    const others = [{ title: "Backup failed", state: "open", closed_at: null }, { title, state: "open", closed_at: null, pull_request: {} }, { title: "Backup failed", state: "closed", closed_at: "2027-01-03T00:00:00Z" }];
    expect(trendIssues([...others, ...closed])).toEqual({ open: false, since: "2027-01-02T00:00:00Z" });
  });

  it("lists the workflow's issues, and doesn't search for them: the search by app finds none (#562 to #667)", () => {
    const script = readFileSync("scripts/e2e-budget.mjs", "utf8");
    expect(script).toContain("issues?state=all&creator=github-actions%5Bbot%5D");
    expect(script).not.toMatch(/"issue", "list"/);
  });

  it("reads main's green runs newest first, whichever listing is out of date, and never a fork's PR", () => {
    const listed = (databaseId: number, day: string, event = "push", conclusion = "success") =>
      ({ databaseId, event, conclusion, createdAt: `2026-12-${day}T00:00:00Z` });
    const stale = [listed(2, "22"), listed(1, "21")];
    const fresh = [listed(6, "24", "pull_request"), listed(5, "24", "push", "failure"), listed(4, "24"), listed(3, "23", "schedule"), listed(2, "22")];
    const ids = (listings: Parameters<typeof greenRuns>[0], events: string[]) => greenRuns(listings, events).map((r) => r.databaseId);
    expect(ids([stale, fresh], ["push", "schedule"])).toEqual([4, 3, 2, 1]);
    expect(ids([fresh, stale], ["push"])).toEqual([4, 2, 1]);
  });

  it("runs only at night, alone may write issues, and divides by the matrix's shards", () => {
    const job = ciJob("e2e-watch");
    expect(job).toContain("if: github.event_name == 'schedule'");
    expect(job).toContain('node scripts/e2e-budget.mjs watch "$RUNNER_TEMP/runs"');
    expect(job).toMatch(/permissions:\n\s+contents: read\n\s+actions: read\n\s+issues: write/);
    expect(ci.match(/issues: write/g)).toHaveLength(2); // the grant and its comment
    expect(job).toContain(`SHARDS: ${ciJob("e2e").match(/shard: \[([^\]]*)\]/)![1].split(",").length}`);
  });
});

describe("ci.yml runs the budget after a green browser suite", () => {
  const job = ciJob("e2e-budget");

  it("runs once e2e passed, records the times for 90 days from a full run, and compares a PR's with main's", () => {
    expect(job).toContain("needs: [scope, e2e]");
    expect(job).toContain("if: needs.e2e.result == 'success'");
    expect(job).toContain("node scripts/e2e-budget.mjs record e2e-results.json e2e-times.json e2e-steps.json");
    expect(job).toContain("E2E_STEPS_OUT: ${{ github.workspace }}/e2e-steps.json");
    expect(job).toContain('--reporter "json,$GITHUB_WORKSPACE/scripts/lib/e2e-steps.mjs"');
    expect(job).toMatch(/name: e2e-times\n\s+path: e2e-times\.json\n\s+retention-days: 90/);
    expect(job).toContain("node scripts/e2e-budget.mjs baseline");
    expect(job).toContain("node scripts/e2e-budget.mjs check e2e-times.json");
    expect(job).toContain("actions: read");
  });

  it("judges the run by the areas and the scope the scope job chose (0.15)", () => {
    const step = job.slice(job.indexOf("- name: Within the budget"));
    expect(step).toContain("E2E_AREAS: ${{ needs.scope.outputs.areas }}");
    expect(step).toContain("E2E_SCOPE: ${{ needs.scope.outputs.e2e_scope }}");
  });

  it("divides by as many shards as the e2e matrix has", () => {
    const shards = ciJob("e2e").match(/shard: \[([^\]]*)\]/)![1].split(",").length;
    expect(job).toContain(`SHARDS: ${shards}`);
  });
});
