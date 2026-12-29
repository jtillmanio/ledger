// The browser suite's time budget (D-161), run by CI's e2e-budget job:
//
//   node scripts/e2e-budget.mjs record REPORT.json OUT.json [STEPS.json]   each test's time, from the merged JSON report, and each
//                                                             step's (scripts/lib/e2e-steps.mjs)
//   node scripts/e2e-budget.mjs baseline DIR                  main's latest recorded times into DIR (gh)
//   node scripts/e2e-budget.mjs check OUT.json [BASE.json]    the summary; exit 1 when the PR adds too much
//   node scripts/e2e-budget.mjs watch DIR                     main's last runs into DIR; one issue while they are over the
//                                                             ceiling (the nightly run; DRY_RUN=1 prints it instead)
//
// check and watch read SHARDS (the e2e matrix's size). check reads EVENT (only a pull_request can
// fail), LABELS (the PR's, as JSON), BASELINE_RUN, and the run's E2E_AREAS and
// E2E_SCOPE (every area and full when unset, roadmap 0.15): each test's area
// comes from its spec's `// @area` line in test/e2e, and an area run's shards
// are planned as playwright.config.ts planned them. It writes the summary to
// GITHUB_STEP_SUMMARY when set, else to stdout. The rules are in
// scripts/lib/e2e-budget.mjs.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseAreas, plannedProjects, plannedUnits, specArea } from "./lib/e2e.mjs";
import {
  GROWTH_LABEL, TREND_ISSUE_TITLE, TREND_RUNS, budgetProblems, ceilingWarnings, compareAreas, greenRuns, min, renderSummary, renderTrendIssue,
  suiteTrend, timesFromReport, trendIssues,
} from "./lib/e2e-budget.mjs";
import { planShards } from "./lib/e2e-shards.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const SPEC_DIR = join(root, "test", "e2e");
const TIMES_FILE = join(SPEC_DIR, "shard-times.json");

const [command, a, b, c] = process.argv.slice(2);
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function record(reportFile, out, stepsFile) {
  const tests = timesFromReport(readJson(reportFile));
  const steps = stepsFile ? { steps: readJson(stepsFile) } : {};
  writeFileSync(out, JSON.stringify({ sha: process.env.GITHUB_SHA ?? null, at: new Date().toISOString(), tests, ...steps }, null, 1));
  console.log(`e2e-budget: ${Object.keys(tests).length} test runs recorded in ${out}`);
}

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** A run's recorded times into `dir`; false when it recorded none. */
function downloadTimes(databaseId, dir) {
  try {
    gh("run", "download", String(databaseId), "-n", "e2e-times", "-D", dir);
  } catch {
    return false;
  }
  return existsSync(join(dir, "e2e-times.json"));
}

function mainRuns(events) {
  const list = (...filter) => JSON.parse(gh("run", "list", "--workflow", "ci.yml", "--branch", "main", "--limit", "60", ...filter,
    "--json", "databaseId,event,conclusion,createdAt"));
  return greenRuns([list("--status", "success"), list()], events);
}

function shardCount() {
  const shards = Number(process.env.SHARDS);
  if (!Number.isInteger(shards) || shards < 1) throw new Error(`SHARDS is "${process.env.SHARDS}": the e2e matrix's size, a whole number.`);
  return shards;
}

// main's newest green push run that recorded its times. A docs-only push skips
// the browser suite (D-145) and records nothing, so look past those.
function baseline(dir) {
  mkdirSync(dir, { recursive: true });
  for (const { databaseId } of mainRuns(["push"])) {
    if (!downloadTimes(databaseId, dir)) continue;
    console.log(`e2e-budget: baseline from run ${databaseId}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run_id=${databaseId}\n`);
    return;
  }
  console.log("e2e-budget: no recorded run on main to compare with");
}

function check(currentFile, baselineFile) {
  const shards = shardCount();
  const { areas, error } = parseAreas(process.env.E2E_AREAS);
  if (error) throw new Error(error);
  const current = readJson(currentFile).tests;
  const base = baselineFile && existsSync(baselineFile) ? readJson(baselineFile).tests : null;
  const files = readdirSync(SPEC_DIR).filter((f) => f.endsWith(".spec.ts"));
  const specs = files.map((file) => ({ file, text: readFileSync(join(SPEC_DIR, file), "utf8") }));
  const areaOf = Object.fromEntries(specs.flatMap(({ file, text }) => {
    const r = specArea(text);
    return "area" in r ? [[file, r.area]] : [];
  }));
  // The shards this run had: its scope and areas, planned from the recorded times (e2e-shards.mjs balance does the same).
  const plan = areas === null ? null
    : planShards(plannedUnits(plannedProjects(process.env.E2E_SCOPE || "full", areas, specs), files, readJson(TIMES_FILE)), shards);
  const c = compareAreas(current, base, shards, { areaOf, areas, plan });
  const problems = budgetProblems(c);
  const warnings = ceilingWarnings(c);
  const labels = JSON.parse(process.env.LABELS || "[]");
  const accepted = labels.includes(GROWTH_LABEL);
  const summary = renderSummary(c, { problems, warnings, accepted, baselineRun: process.env.BASELINE_RUN || "?" });
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  else console.log(summary);
  for (const p of problems) console.log(`${accepted || process.env.EVENT !== "pull_request" ? "::warning::" : "::error::"}${p}`);
  for (const w of warnings) console.log(`::warning::${w}`);
  if (problems.length > 0 && !accepted && process.env.EVENT === "pull_request") process.exit(1);
}

// The suite's size is main's to answer for, not the next PR's (D-277): the
// nightly run reads main's last recorded runs and opens one issue while their
// median is over the ceiling.
function watch(dir) {
  const shards = shardCount();
  // Not `gh issue list --app`: that is a search, which finds none of the app's issues, and says so without an error.
  const issues = JSON.parse(gh("api", "--paginate", "--slurp", "repos/{owner}/{repo}/issues?state=all&creator=github-actions%5Bbot%5D&per_page=100")).flat();
  const { open, since } = trendIssues(issues);
  if (open) {
    console.log("e2e-budget: the issue is already open");
    return;
  }
  const runs = mainRuns(["push", "schedule"]).filter((r) => since === null || r.createdAt > since);
  const found = [];
  for (const { databaseId } of runs) {
    if (found.length === TREND_RUNS) break;
    const to = join(dir, String(databaseId));
    mkdirSync(to, { recursive: true });
    if (downloadTimes(databaseId, to)) found.push({ databaseId, ...readJson(join(to, "e2e-times.json")) });
  }
  const trend = suiteTrend(found.map((r) => r.tests), shards);
  if (!trend) {
    console.log(`e2e-budget: ${found.length} recorded runs on main${since ? ` since the last issue closed (${since})` : ""}; it takes ${TREND_RUNS} to judge`);
    return;
  }
  console.log(`e2e-budget: main's median is ${min(trend.total)}, ${min(trend.perShard)} a shard; ${trend.over ? "over" : "within"} the ceiling (runs ${found.map((r) => r.databaseId).join(", ")})`);
  if (!trend.over) return;
  const body = renderTrendIssue(trend, found.map((r) => r.databaseId), found.find((r) => r.steps)?.steps);
  if (process.env.DRY_RUN) console.log(`${TREND_ISSUE_TITLE}\n\n${body}`);
  else console.log(gh("issue", "create", "--title", TREND_ISSUE_TITLE, "--body", body).trim());
}

const commands = { record: () => record(a, b, c), baseline: () => baseline(a), check: () => check(a, b), watch: () => watch(a) };
if (!commands[command] || !a) {
  console.error("usage: node scripts/e2e-budget.mjs <record REPORT OUT [STEPS] | baseline DIR | check OUT [BASE] | watch DIR>");
  process.exit(2);
}
commands[command]();
