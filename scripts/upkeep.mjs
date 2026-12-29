// The weekly upkeep check (.github/workflows/upkeep.yml, D-291, docs/UPKEEP.md):
// unused code, routes, scripts, packages and environment variables, and a clear
// slowdown of CI. It only reports, and changes no file.
//   npm run upkeep            says what is new and what it would do to the Upkeep issue
//   npm run upkeep -- --post  does it (the workflow's; it writes as whoever GH_TOKEN is)
// It reads names from .env.example, a tracked template, and never opens
// another .env file: it reads only files git tracks, and knip.jsonc keeps knip
// from loading a config that would.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { api, pages, repoName, run } from "./lib/gh.mjs";
import { leaks } from "./lib/lane-issues.mjs";
import { RUNS_A_WEEK, WEEKS, envFindings, keyOf, knipFindings, median, routeFindings, runTimes, scriptFindings, slowdowns, sortFindings, spread } from "./lib/upkeep-findings.mjs";
import { carryOut, plan, upkeepIssue } from "./lib/upkeep-issue.mjs";

const post = process.argv.includes("--post");
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(`${root}/${file}`, "utf8").replaceAll("\r\n", "\n");

function knip(...args) {
  const r = run(process.execPath, ["node_modules/knip/bin/knip.js", "--no-progress", "--no-config-hints", "--no-exit-code", "--reporter", "json", ...args], { cwd: root });
  // A config it couldn't load makes everything look unused, and it still answers.
  if (r.status !== 0 || r.stderr.includes("ERROR")) throw new Error(`knip: ${r.stderr.trim() || `exit ${r.status}`}`);
  return JSON.parse(r.stdout);
}

function unused() {
  const tracked = run("git", ["ls-files", "-z"], { cwd: root }).stdout.split("\0");
  const texts = (test) => Object.fromEntries(tracked.filter(test).map((f) => [f, read(f)]));
  const ownTest = /^(test\/|etl\/test_)/;
  const code = texts((f) => (/^(src|scripts|etl|\.github)\/.*\.(ts|tsx|mjs|py|yml|ps1|sh)$/.test(f) || /^[^/]+\.(ts|mjs)$/.test(f)) && !f.endsWith(".d.mts") && !ownTest.test(f));
  const commands = texts((f) => f === "package.json" || f === "CLAUDE.md" || /^docs\/[^/]+\.md$/.test(f) || /^\.claude\/.*\.(json|md|ps1)$/.test(f));
  const { fresh, known, gone } = sortFindings([
    ...knipFindings(knip(), knip("--production"), code),
    ...routeFindings(code),
    ...scriptFindings({ ...code, ...commands }),
    ...envFindings({ services: read("docs/SERVICES.md"), template: read(".env.example"), files: code }),
  ], {
    baseline: JSON.parse(read("scripts/upkeep-baseline.json")),
    docs: texts((f) => /^docs\/(05-roadmap\.md|review\/[^/]+\.md|tasks\/TASK-[^/]+\.md)$/.test(f)),
  });
  console.log(`Unused things: ${fresh.length} new, ${known.length} already known.`);
  for (const f of known) console.log(`  known: ${keyOf(f)} (${f.by})`);
  for (const k of gone) console.log(`  no longer found, so it can leave scripts/upkeep-baseline.json: ${k}`);
  return fresh;
}

const DAY = 86_400_000;
const iso = (t) => `${new Date(t).toISOString().slice(0, 19)}Z`;

const gh = promisify(execFile);
/** One page of a list, without waiting for the others: 65 of them one by one take two minutes. */
async function page(path, key) {
  const { stdout } = await gh("gh", ["api", `${path}${path.includes("?") ? "&" : "?"}per_page=100`], { maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  return JSON.parse(stdout)[key];
}
/** `fn` of every item, eight at a time. */
async function eachOf(items, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let i; (i = next++) < items.length;) out[i] = await fn(items[i]);
  }));
  return out;
}

/** CI's green runs on main's pushes, week by week, newest week first. */
async function speed(repo, now) {
  const picked = await eachOf([...Array(WEEKS).keys()], async (w) => {
    const between = `${iso(now - (w + 1) * 7 * DAY)}..${iso(now - w * 7 * DAY)}`;
    // Filtered here and not by GitHub: a listing by status has been days out of date (greenRuns, e2e-budget.mjs).
    const runs = await page(`repos/${repo}/actions/workflows/ci.yml/runs?branch=main&event=push&created=${between}`, "workflow_runs");
    return spread(runs.filter((r) => r.conclusion === "success"), RUNS_A_WEEK).map((r) => ({ w, id: r.id }));
  });
  const times = await eachOf(picked.flat(), async ({ w, id }) => ({ w, times: runTimes(await page(`repos/${repo}/actions/runs/${id}/jobs`, "jobs")) }));
  const weeks = picked.map((_, w) => times.filter((t) => t.w === w).map((t) => t.times));
  const show = (runs, key) => {
    const v = runs.flatMap((r) => r[key] ?? []);
    return v.length ? `${Math.round(median(v))} s` : "none";
  };
  console.log("CI speed, each week's median, newest first:");
  for (const runs of weeks) console.log(`  tests ${show(runs, "tests")}, a shard's setup ${show(runs, "setup")} (${runs.length} runs)`);
  return slowdowns(weeks);
}

try {
  const repo = repoName();
  const findings = [...await speed(repo, Date.now()), ...unused()];
  // Not a search: GitHub's finds none of an app's issues, and says so without an error (e2e-budget.mjs).
  const issue = upkeepIssue(pages(`repos/${repo}/issues?state=all&creator=github-actions%5Bbot%5D`));
  const steps = plan({ issue, findings, owner: repo.split("/")[0], repo });
  if (steps.length === 0) console.log("Nothing new: the Upkeep issue stays as it is.");
  else if (post) console.log(`Upkeep issue #${carryOut(steps, { issue, write: (path, method, body) => api(`repos/${repo}/${path}`, { method, body }) })}: ${steps.map((s) => s.do).join(", ")}`);
  else {
    // The log is public too.
    const held = steps.flatMap((s) => leaks(s.body ?? ""));
    if (held.length) throw new Error(`the text holds ${held.join(" and ")}`);
    for (const s of steps) console.log(`\nWould ${s.do}${s.state ? ` (${s.state})` : ""}:\n${s.body ?? ""}`);
  }
} catch (e) {
  console.error(`upkeep: ${e.message}`);
  process.exitCode = 1;
}
