// npm run db:refresh: make the development database (.env's DATABASE_URL) a fresh copy of production, then
// bring it up to this checkout. Three steps, one command:
//   1. Neon resets the development branch from its parent, the default branch (production): data and schema
//      both, the connection string unchanged. Production is only read.
//   2. drizzle-kit migrate: production is only as new as the last Release, so the migrations main (or this
//      branch) has and production lacks are applied. The copy brings production's migration history with it.
//   3. etl/views.sql, re-applied (npm run db:views).
// Whatever development held is gone; that's the point (development is disposable, START-HERE Step 10).
//   npm run db:refresh                 asks you to type REFRESH
//   npm run db:refresh -- --yes        no prompt
//   npm run db:refresh -- --dry-run    says which branch it would reset, changes nothing
// Needs NEON_API_KEY and NEON_PROJECT_ID in .env (docs/SERVICES.md). Reads .env only: it never takes another
// env file, and it refuses a branch that isn't a child of the default branch (scripts/lib/db-refresh.mjs).
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import postgres from "postgres";
import { operationsDone, planRefresh } from "./lib/db-refresh.mjs";
import { directUrl } from "./lib/release.mjs";
import { loadDotEnv } from "./lib/testdb.mjs";

const args = new Set(process.argv.slice(2));
const unknown = [...args].filter((a) => !["--yes", "--dry-run"].includes(a));
if (unknown.length) {
  console.error(`db:refresh: unknown option ${unknown.join(", ")} (use --yes or --dry-run)`);
  process.exit(2);
}

loadDotEnv();
const env = process.env;
if (!env.NEON_API_KEY || !env.NEON_PROJECT_ID) {
  console.error("db:refresh: NEON_API_KEY and NEON_PROJECT_ID must be in .env (docs/SERVICES.md § Neon). Nothing was changed.");
  process.exit(2);
}

async function neon(path, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://console.neon.tech/api/v2/projects/${env.NEON_PROJECT_ID}/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${env.NEON_API_KEY}`, Accept: "application/json", "Content-Type": "application/json" },
    });
    // 423: another operation holds the branch; Neon asks callers to wait and retry.
    if (res.status === 423 && attempt < 12) {
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    if (!res.ok) throw new Error(`Neon ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
    return res.json();
  }
}

const [{ branches }, { endpoints }] = await Promise.all([neon("branches"), neon("endpoints")]);
const plan = planRefresh({
  url: env.DATABASE_URL, testUrl: env.TEST_DATABASE_URL, live: env.LEDGER_LIVE, branches, endpoints,
});
if (plan.error) {
  console.error(`db:refresh: ${plan.error}`);
  process.exit(1);
}
const { branch, parent } = plan;
console.log(`Resets Neon branch \`${branch.name}\` (.env's DATABASE_URL) from \`${parent.name}\`, production:`);
console.log("everything on it is replaced by production's data and schema, then migrated and given the views.");

if (args.has("--dry-run")) {
  console.log("Dry run: nothing was changed.");
  process.exit(0);
}
if (!args.has("--yes")) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("Type REFRESH to continue: ");
  rl.close();
  if (answer.trim() !== "REFRESH") {
    console.log("Cancelled. Nothing was changed.");
    process.exit(1);
  }
}

// 1. Reset from parent: Neon's restore, with the parent as the source and no point in time (its head).
console.log(`\n== 1/3 reset ${branch.name} from ${parent.name}`);
const restored = await neon(`branches/${branch.id}/restore`, {
  method: "POST", body: JSON.stringify({ source_branch_id: parent.id }),
});
const ops = restored.operations ?? [];
for (let i = 0; ; i++) {
  const now = await Promise.all(ops.map(async (op) => (await neon(`operations/${op.id}`)).operation));
  const done = operationsDone(now);
  if (done === "") break;
  if (done) throw new Error(done);
  if (i > 90) throw new Error("Neon didn't finish the reset in 3 minutes; check the branch in the Neon console.");
  await new Promise((r) => setTimeout(r, 2000));
}

// The compute restarts after a reset: wait until it answers before migrating.
const url = directUrl(env.DATABASE_URL);
for (let i = 0; ; i++) {
  const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 10, onnotice: () => {} });
  try {
    await sql`SELECT 1`;
    break;
  } catch (e) {
    if (i >= 10) throw new Error(`The development database didn't answer after the reset: ${e.message}`);
    await new Promise((r) => setTimeout(r, 3000));
  } finally {
    await sql.end({ timeout: 1 });
  }
}

function run(what, cmd, cmdArgs, extraEnv = {}) {
  console.log(`\n== ${what}`);
  const r = spawnSync(cmd, cmdArgs, { stdio: "inherit", env: { ...env, ...extraEnv } });
  if (r.status !== 0) {
    throw new Error(`${what} exited ${r.status}. Development is a copy of production now; fix it, then npm run db:migrate and npm run db:views.`);
  }
}
// 2. The migrations production lacks, on the direct endpoint as Release runs them.
run("2/3 migrate", process.execPath, ["node_modules/drizzle-kit/bin.cjs", "migrate"], { DATABASE_URL: url });
// 3. The views, as npm run db:views applies them.
run("3/3 views", process.execPath, ["scripts/sql.mjs", "live", "etl/views.sql"]);

console.log(`\n${branch.name} is a copy of production as of now, migrated to this checkout.`);
