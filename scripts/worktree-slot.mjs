// Give this worktree a test database and browser-suite port of its own, so two
// sessions can work at once (workflow.wipLimit 2). Run by worktree setup
// (workflow.worktreeSetup in .claude/kit.json); safe to run again.
//   node scripts/worktree-slot.mjs [--wait-ms <n>] [--databases <a,b,c>]
// In the main checkout it does nothing: that keeps .env's TEST_DATABASE_URL.
// It reads the main checkout's .env and the other worktrees' .env.worktree,
// lists the databases on the test server (read only), and writes only this
// worktree's .env.worktree (scripts/lib/worktree-slot.mjs decides which slot).
// All of that happens under one lock on the test server: two worktrees set up at
// the same moment once both read "ledger_test_2 is free" and shared it (0.21).
// It waits --wait-ms for the lock (30 s) and never claims without it.
// --databases replaces the server's list, for the tests.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import postgres from "postgres";
import { dbIdentity, WORKTREE_ENV } from "./lib/testdb.mjs";
import { claimSlot, envValue, SLOT_LOCK, withSlotLock } from "./lib/worktree-slot.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const same = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();
const fail = (message) => {
  console.error(`worktree-slot: ${message}`);
  process.exit(1);
};

let options;
try {
  options = parseArgs({ options: { databases: { type: "string" }, "wait-ms": { type: "string", default: "30000" } } }).values;
} catch (e) {
  fail(e.message.split("\n")[0]);
}
// 0 would mean no limit to Postgres.
if (!/^[1-9]\d*$/.test(options["wait-ms"])) fail(`--wait-ms is "${options["wait-ms"]}": use a whole number of milliseconds from 1 up.`);
const waitMs = Number(options["wait-ms"]);

const listWorktrees = () =>
  git("worktree", "list", "--porcelain")
    .split(/\r?\n/)
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length));

const here = git("rev-parse", "--show-toplevel");
const main = listWorktrees()[0];

if (same(here, main)) {
  console.log("worktree-slot: the main checkout keeps .env's TEST_DATABASE_URL; nothing to do.");
  process.exit(0);
}

const mine = join(here, WORKTREE_ENV);
const kept = envValue(read(mine), "TEST_DATABASE_URL");
if (kept) {
  console.log(`worktree-slot: keeping ${WORKTREE_ENV} (${new URL(kept).pathname.slice(1)}, port ${envValue(read(mine), "E2E_PORT")}).`);
  process.exit(0);
}

const mainEnv = read(join(main, ".env"));
const baseUrl = envValue(mainEnv, "TEST_DATABASE_URL");
if (!dbIdentity(baseUrl)) fail(claimSlot({ mainEnv, otherClaims: [], existing: [] }).error);

const sql = postgres(baseUrl, { max: 1, prepare: false, onnotice: () => {} });
let claim;
let problem;
try {
  claim = await withSlotLock(sql, waitMs, async (tx) => {
    // Read after the lock is held: a claim made while this one waited counts.
    const otherClaims = listWorktrees().filter((w) => !same(w, main) && !same(w, here)).map((w) => read(join(w, WORKTREE_ENV)));
    const existing = options.databases?.split(",") ?? (await tx`select datname from pg_database where not datistemplate`).map((r) => r.datname);
    const chosen = claimSlot({ mainEnv, otherClaims, existing });
    if (!chosen.error) writeFileSync(mine, chosen.text);
    return chosen;
  });
  problem = claim.error;
} catch (e) {
  // Never the URL: it can hold a password.
  const { hostname, port, pathname } = new URL(baseUrl);
  problem =
    e.code === "55P03"
      ? `waited ${waitMs / 1000} s for another worktree's claim to finish (lock '${SLOT_LOCK}' in ${decodeURIComponent(pathname.slice(1))} on ${hostname}:${port || 5432}). Nothing was claimed; run it again.`
      : `could not reach the test server: ${e.message || e.code}`;
}
await sql.end();

if (problem) fail(problem);
console.log(`worktree-slot: this worktree uses ${claim.slot.db} and port ${claim.slot.port} (${WORKTREE_ENV}); npm run test:db:reset builds it.`);
