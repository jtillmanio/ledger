// The Release workflow's two steps that need thinking (.github/workflows/release.yml).
//   node scripts/release.mjs plan       pick the commit and its build, wait for CI, list pending migrations
//   node scripts/release.mjs build      ask Vercel for the production build, when there is none yet
//   node scripts/release.mjs snapshot   Neon branch of the live database, before migrating
//   node scripts/release.mjs migrate    drizzle-kit migrate in the current directory
//   node scripts/release.mjs promote    the staged Vercel build becomes production
//   node scripts/release.mjs smoke      production's /api/health answers with that build
//
// plan reads the live database (the migrations table only) and Vercel, and writes nothing.
// It fails with every reason not to release, so a dry run shows them all at once,
// and waits for CI only when nothing else is in the way.
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import postgres from "postgres";
import { isDailyLimit } from "./lib/preview-deploy.mjs";
import { autoAssignProblem, build, buildOf, buildOnlyProblem, buildRequest, chooseBuild, live, waitForCi } from "./lib/release-build.mjs";
import {
  alreadyProduction, directUrl, dryRunNotice, pendingMigrations, promoteProblem, refProblem, releaseProblems, smokeProblem, snapshotsToPrune,
} from "./lib/release.mjs";

const env = process.env;
const PROJECT = "ledger";
const BUILD_ONLY = env.BUILD_ONLY === "true";
const KEEP_SNAPSHOTS = 2; // Neon Free allows 10 branches; previews and `test` need the rest

const git = (...args) => {
  const r = spawnSync("git", args, { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
};
const output = (key, value) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
const summary = (lines) => {
  const text = lines.join("\n");
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
};

async function github(path) {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/${path}`, {
    headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`GitHub ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** The project's newest production deployments. Vercel's own list: GitHub's leaves out the ones it canceled. */
async function deployments(query = "") {
  const { body } = await vercel(`v6/deployments?app=${PROJECT}&target=production&limit=50${query}`);
  return body.deployments ?? [];
}

/** Paths, without renames, that differ between a commit and main's tip, or null when git can't say. */
const changedSince = (sha) => git("diff", "--name-only", "--no-renames", sha, "origin/main")?.split("\n").filter(Boolean) ?? null;

async function ciOn(sha) {
  const { check_runs: runs } = await github(`commits/${sha}/check-runs?check_name=check&per_page=20`);
  const latest = runs.sort((a, b) => b.id - a.id)[0];
  return latest ? { status: latest.status, conclusion: latest.conclusion } : null;
}

/** The runs are read first: once they are all done, the `check` read after them is the last word. */
async function ciState(sha) {
  const { workflow_runs: runs } = await github(`actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=20`);
  return { runs: runs.map((r) => r.status), ci: await ciOn(sha) };
}

async function appliedMigrations() {
  const sql = postgres(directUrl(env.DATABASE_URL), { max: 1, prepare: false, onnotice: () => {} });
  try {
    const [{ exists }] = await sql`SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS exists`;
    if (!exists) return [];
    return (await sql`SELECT created_at FROM drizzle.__drizzle_migrations`).map((r) => r.created_at);
  } finally {
    await sql.end();
  }
}

async function plan() {
  const cutover = env.LEDGER_LIVE === "true";
  const tip = git("rev-parse", "origin/main");
  if (!tip) throw new Error("git can't read origin/main.");
  const target = chooseBuild(await deployments(), {
    tip, onMain: (sha) => git("merge-base", "--is-ancestor", sha, "origin/main") !== null, changed: changedSince,
  });
  const journal = JSON.parse(git("show", `${target.sha}:drizzle/meta/_journal.json`)).entries;
  const { pending, unknown } = pendingMigrations(journal, await appliedMigrations());
  const { body: project } = await vercel(`v9/projects/${PROJECT}`);
  const problemsWith = (ci) => [
    refProblem(env.GITHUB_REF, env.DRY_RUN === "true"),
    autoAssignProblem(project),
    buildOnlyProblem({ buildOnly: BUILD_ONLY, pending }),
    ...releaseProblems({ live: cutover, target, tip, ci, pending, unknown }),
  ].filter(Boolean);
  // Refused whatever CI says: don't wait for it to say so.
  const refused = problemsWith({ status: "completed", conclusion: "success" }).length > 0;
  const { ci, why } = refused
    ? { ci: await ciOn(tip), why: null }
    : await waitForCi(tip, { read: () => ciState(tip), pause: wait, say: console.log });
  const problems = [...problemsWith(ci), ...(why ? [why] : [])];

  const notice = dryRunNotice({ dryRun: env.DRY_RUN === "true", target, problems });
  summary([
    `### Release ${env.DRY_RUN === "true" ? "(dry run: nothing changes)" : BUILD_ONLY ? "(build only: nothing goes live)" : ""}`,
    "",
    `- Build: \`${target.sha.slice(0, 7)}\` ${target.url && !BUILD_ONLY ? target.url : "(Vercel is asked for a new one)"}`,
    `- CI on it: ${ci ? (ci.conclusion ?? ci.status) : "not finished"}` +
      (tip !== target.sha ? ` (on main's tip \`${tip.slice(0, 7)}\`: only tests, docs or config since the build)` : ""),
    `- Cutover done (LEDGER_LIVE): ${cutover ? "yes" : "no"}`,
    `- Migrations to apply: ${pending.length ? pending.join(", ") : "none"}`,
    `- Steps: ${BUILD_ONLY ? "build" : `${target.url ? "" : "build → "}${pending.length ? "snapshot → migrate → " : ""}views → promote`}`,
    ...(problems.length ? ["", "**Refused:**", ...problems.map((p) => `- ${p}`)] : []),
    ...(notice ? ["", `> **${notice}**`] : []),
  ]);
  // An annotation shows on the run's page, where a green dry run otherwise reads as a release.
  if (notice) console.log(`::warning title=Dry run, nothing released::${notice}`);
  if (problems.length) process.exit(1);
  output("sha", target.sha);
  output("url", target.url ?? "");
  output("pending", String(pending.length));
}

async function neon(path, init = {}) {
  const res = await fetch(`https://console.neon.tech/api/v2/projects/${env.NEON_PROJECT_ID}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.NEON_API_KEY}`, Accept: "application/json", "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error(`Neon ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/**
 * A copy-on-write branch of the default (live) branch, taken just before the
 * migration, so a bad one is undone by restoring from it in the Neon console.
 * Waits for Neon to finish creating it, then keeps only the newest few.
 */
async function snapshot() {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const name = `pre-release/${stamp}-${env.RELEASE_SHA.slice(0, 7)}`;
  const created = await neon("branches", { method: "POST", body: JSON.stringify({ branch: { name } }) });
  for (const op of created.operations ?? []) {
    for (let i = 0; ; i++) {
      const { operation } = await neon(`operations/${op.id}`);
      if (operation.status === "finished") break;
      if (["failed", "error", "cancelled"].includes(operation.status) || i > 60) {
        throw new Error(`Neon did not finish creating ${name}: ${operation.status}`);
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const { branches } = await neon("branches");
  for (const old of snapshotsToPrune(branches, KEEP_SNAPSHOTS)) {
    await neon(`branches/${old.id}`, { method: "DELETE" });
    console.log(`deleted old snapshot ${old.name}`);
  }
  summary([`- Snapshot: Neon branch \`${name}\` (restore from it in the Neon console if the migration was wrong)`]);
}

/**
 * drizzle-kit migrate from the working directory (the release's checkout), on
 * the direct endpoint: the transaction pooler is for the app's short queries.
 * The derived URL never reaches the log, where only the pooled secret is masked.
 */
async function migrate() {
  const r = spawnSync(process.execPath, ["node_modules/drizzle-kit/bin.cjs", "migrate"], {
    stdio: "inherit",
    env: { ...env, DATABASE_URL: directUrl(env.DATABASE_URL) },
  });
  if (r.status !== 0) throw new Error(`drizzle-kit migrate exited ${r.status}`);
}

/** `accept(status, body)` lets a caller take a known non-2xx answer instead of throwing. */
async function vercel(path, init = {}, accept = () => false) {
  const sep = path.includes("?") ? "&" : "?";
  const scope = env.VERCEL_SCOPE ? `${sep}slug=${encodeURIComponent(env.VERCEL_SCOPE)}` : "";
  const res = await fetch(`https://api.vercel.com/${path}${scope}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.VERCEL_TOKEN}`, "Content-Type": "application/json" },
  });
  const text = await res.text();
  if (!res.ok) {
    let body = null;
    try { body = JSON.parse(text); } catch { /* not JSON: never accepted */ }
    if (accept(res.status, body)) return { status: res.status, body };
    const hint = res.status === 401 || res.status === 403
      ? " The VERCEL_TOKEN secret is invalid, expired, or has no access to this project's team."
      : res.status === 404
        ? ` Check that the token's scope and the VERCEL_SCOPE variable (${env.VERCEL_SCOPE || "unset"}) are the team that owns the project.`
        : "";
    throw new Error(`Vercel ${init.method ?? "GET"} ${path}: ${res.status} ${text}${hint}`);
  }
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

/** What production's /api/health answers, or null when PRODUCTION_URL isn't set. */
async function health() {
  if (!env.PRODUCTION_URL) return null;
  // Every deployment of the project, production included, is behind Vercel
  // Authentication; this header is how automation gets past it.
  const bypass = env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const headers = { "cache-control": "no-cache", ...(bypass && { "x-vercel-protection-bypass": bypass }) };
  const res = await fetch(new URL("/api/health", env.PRODUCTION_URL), { headers });
  return { status: res.status, body: await res.json().catch(() => null), finalUrl: res.url };
}
/** The commit production serves, or null when it can't be asked. */
const serving = () => health().then((h) => h?.body?.commit ?? null, () => null);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Asks Vercel for the production build of RELEASE_SHA and waits for it. It must stay staged: `promote` puts it live. */
async function buildStep() {
  const sha = env.RELEASE_SHA;
  const [org, repo] = env.GITHUB_REPOSITORY.split("/");
  const before = await serving();
  const read = async (url) => (await vercel(`v13/deployments/${new URL(url).hostname}`, {}, (status) => status >= 500 || status === 429)).body;
  const url = await build({ sha, fresh: BUILD_ONLY }, {
    find: async () => buildOf(await deployments(`&sha=${sha}`), sha),
    async create() {
      const { status, body } = await vercel("v13/deployments?forceNew=1", {
        method: "POST", body: JSON.stringify(buildRequest({ project: PROJECT, org, repo, sha })),
      }, (code, answer) => isDailyLimit(code, answer?.error));
      return isDailyLimit(status, body?.error) ? { limited: true } : { url: `https://${body.url}` };
    },
    async finish(at) {
      for (const deadline = Date.now() + 20 * 60_000; Date.now() < deadline; await wait(10_000)) {
        const { readyState } = await read(at) ?? {};
        if (["READY", "ERROR", "CANCELED"].includes(readyState)) return readyState;
      }
      return "SLOW";
    },
    pause: wait,
    say: (line) => console.log(line),
  });
  output("url", url);

  // Vercel gives a build its addresses just after it is ready. Build only is there
  // to find out, so it looks for two minutes; a release goes on to the migrations.
  let early = null;
  for (let left = BUILD_ONLY ? 12 : 0; ; left--) {
    early = live({ sha, substate: (await read(url))?.readySubstate, before, after: await serving() });
    if (early || !left) break;
    await wait(10_000);
  }
  const now = (await serving())?.slice(0, 7) ?? "unknown";
  summary([`- Built: \`${sha.slice(0, 7)}\` ${url}`, `- Production served \`${before?.slice(0, 7) ?? "unknown"}\` before the build and \`${now}\` after it`]);
  if (early === false) {
    if (BUILD_ONLY) summary(["", "> **The build waits, staged. Nothing went live.**"]);
    return;
  }
  const what = early ? "The new build went live by itself, before Release promoted it." : "Nothing could tell whether the new build went live by itself.";
  if (BUILD_ONLY) throw new Error(`${what} Don't turn off main's own builds (D-292).`);
  // Stopping here would leave the new code on the old schema: the migrations are the next step.
  console.log(`::warning title=Check this release::${what} Release goes on, so that the database catches up.`);
  summary([`- **${what}** Release went on, so that the database catches up`]);
}

/**
 * Point the production domains at the staged build, through Vercel's REST API.
 * The CLI's `vercel promote` loads the token's user first, which a token scoped
 * to a team cannot do ("User not found", 404), so it is not used.
 */
async function promote() {
  const host = new URL(env.RELEASE_URL).hostname;
  const { body: deployment } = await vercel(`v13/deployments/${host}`);
  const problem = promoteProblem(deployment);
  if (problem) throw new Error(problem);
  const { status, body } = await vercel(
    `v10/projects/${deployment.projectId}/promote/${deployment.id}`, { method: "POST" }, alreadyProduction,
  );
  if (alreadyProduction(status, body)) {
    summary([`- Promoted: nothing new, ${env.RELEASE_URL} (${deployment.id}) already serves production. ` +
      "Every merge since the last release was docs-only, so none has a build of its own; the smoke test still runs."]);
    return;
  }
  summary([`- Promoted: ${env.RELEASE_URL} (${deployment.id}, HTTP ${status}${status === 202 ? ", finishing in the background" : ""})`]);
}

/**
 * After promoting: production's /api/health must answer with the released
 * commit, the database reachable and the views applied. A 202 promotion
 * finishes in the background, so it is asked again for up to two minutes.
 */
async function smoke() {
  if (!env.PRODUCTION_URL) {
    console.log("::warning::PRODUCTION_URL is not set; smoke test skipped (START-HERE 10e).");
    summary(["- Smoke test: skipped, PRODUCTION_URL not set"]);
    return;
  }
  const url = new URL("/api/health", env.PRODUCTION_URL);
  let problem = "no answer";
  for (let i = 0; i < 24; i++) {
    try {
      problem = smokeProblem({ ...(await health()), sha: env.RELEASE_SHA, bypass: !!env.VERCEL_AUTOMATION_BYPASS_SECRET });
      // Retrying cannot get past a login page.
      if (/Vercel Authentication/.test(problem ?? "")) break;
    } catch (e) {
      problem = `could not reach ${url}: ${e.message}`;
    }
    if (!problem) {
      summary([`- Smoke test: ${url} serves ${env.RELEASE_SHA.slice(0, 7)}, database and views ok`]);
      return;
    }
    await wait(5000);
  }
  throw new Error(`Smoke test failed: ${problem} (START-HERE Step 13, "When a release goes wrong").`);
}

const command = process.argv[2];
const run = { plan, build: buildStep, snapshot, migrate, promote, smoke }[command];
if (!run) {
  console.error("usage: node scripts/release.mjs <plan|build|snapshot|migrate|promote|smoke>");
  process.exit(2);
}
await run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
