// Task 0.14f: the server's side of every books screen, against the DEVELOPMENT
// database, cold and warm. 0.14c measures what a page costs the browser on the
// preview; this times the queries a page waits on.
//
//   npm run perf:server                          # every books route, 6 min idle before each cold load
//   npm run perf:server -- --only top,shelves --idle 7 --label "after the fix"
//
// It starts `next dev` on port 3150 with the env file's values and the app's
// query log on (LEDGER_QUERY_LOG, src/lib/query-log.ts), signs in through
// /api/login, loads each books route in scripts/perf/routes.mjs once to compile
// it, then for each route waits out Neon's suspend, loads it cold, and loads it
// warm WARM_RUNS times (the median is kept). Each load's queries are grouped
// into waves by the query budget's rule, and the run is appended to
// docs/perf/books-server-timing.md (or --out). It never connects to a database
// itself, and refuses an env file that sets LEDGER_LIVE=true: production is
// never timed.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolvedPath, sessionCookie } from "./lib/perf.mjs";
import { ROUTES } from "./routes.mjs";

export const PORT = 3150;
export const DEFAULT_IDLE_MINUTES = 6; // Neon suspends an idle compute after 5
export const WARM_RUNS = 3;
export const SLOW_MS = 500;
export const REPORT = "docs/perf/books-server-timing.md";

/** An env file's KEY=VALUE pairs (comments, `export ` and one level of quotes handled). */
export function parseEnv(text) {
  const env = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(raw);
    if (!m) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    env[m[1]] = value;
  }
  return env;
}

/**
 * Why the run must not start, or null. The env file, or the shell it runs in (whose values the dev server
 * inherits), setting LEDGER_LIVE=true is production's (D-18), and so is a file named .env.live whatever it sets.
 */
export function refuseLive(env, { file = ".env", processEnv = {} } = {}) {
  const live = (e) => /^true$/i.test(e.LEDGER_LIVE ?? "");
  if (live(env)) return "server-timing: the env file sets LEDGER_LIVE=true, which is production's; this times the development database only.";
  if (live(processEnv)) return "server-timing: this shell sets LEDGER_LIVE=true, which is production's; this times the development database only.";
  if (basename(file) === ".env.live") return "server-timing: .env.live is production's; this times the development database only.";
  return null;
}

/** The books routes: the dashboard, everything under /books, and a book's page. */
export function booksRoutes(routes = ROUTES) {
  return routes.filter((r) => r.path === "/books" || r.path.startsWith("/books/") || r.path.startsWith("/book/"));
}

/**
 * The hrefs on a page that a resolve selector's `href^="…"` prefix matches, in
 * page order (the class part of the selector is not checked: no DOM here).
 */
export function hrefsIn(html, selector) {
  const prefix = /href\^="([^"]+)"/.exec(selector)?.[1];
  if (!prefix) return [];
  return [...html.matchAll(/href="([^"]*)"/g)]
    .map((m) => m[1].replace(/&amp;/g, "&"))
    .filter((h) => h.startsWith(prefix));
}

/**
 * Query log lines grouped into waves: a wave starts when nothing is in flight
 * (test/query-budget.test.ts), and lasts from its first start to its last end.
 */
export function waves(lines) {
  const out = [];
  let current = null;
  for (const l of [...lines].sort((a, b) => a.start - b.start)) {
    if (!current || l.start >= current.end) {
      current = { start: l.start, end: l.end, queries: 0 };
      out.push(current);
    }
    current.queries++;
    current.end = Math.max(current.end, l.end);
  }
  return out.map((w) => ({ queries: w.queries, ms: Math.round(w.end - w.start) }));
}

const dbMs = (ws) => ws.reduce((s, w) => s + w.ms, 0);
const waveText = (ws) => (ws.length ? ws.map((w) => `${w.queries}q ${w.ms}`).join(" · ") : "none");
const cells = (load) => ("error" in load ? [load.error, "", ""] : [load.ms, dbMs(load.waves), waveText(load.waves)]);

/** One run as a Markdown section: a row per route, cold and warm. */
export function renderRun({ label, date, idleMinutes, warmRuns, rows }) {
  const lines = [
    `## Run: ${label} (${date})`,
    "",
    `Development database through \`next dev\` (port ${PORT}); ${idleMinutes} min idle before each cold load; ` +
      `warm is the median of ${warmRuns} loads. Times in ms. *Response* is the whole request as the script saw it ` +
      "(dev rendering included); *DB* is the summed query waves; *Waves* lists each as queries and ms. " +
      `*Over* marks a route whose warm response is over ${SLOW_MS} ms.`,
    "",
    "| Route | Path | Cold response | Cold DB | Cold waves | Warm response | Warm DB | Warm waves | Over |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of rows) {
    const over = !("error" in r.warm) && r.warm.ms > SLOW_MS ? "**over**" : "";
    lines.push(`| ${[r.id, `\`${r.path}\``, ...cells(r.cold), ...cells(r.warm), over].join(" | ")} |`);
  }
  return lines.join("\n") + "\n";
}

function args(argv) {
  const opts = { envFile: ".env", idle: DEFAULT_IDLE_MINUTES, only: null, label: "run", out: REPORT };
  for (let i = 0; i < argv.length; i++) {
    const [k, v] = [argv[i], argv[i + 1]];
    // --env, not --env-file: node reads --env-file anywhere in its arguments, the script's included, and loads it itself.
    if (k === "--env") opts.envFile = v;
    else if (k === "--idle") opts.idle = Number(v);
    else if (k === "--only") opts.only = v.split(",");
    else if (k === "--label") opts.label = v;
    else if (k === "--out") opts.out = v;
    else throw new Error(`server-timing: unknown argument ${k}`);
    i++;
  }
  if (!Number.isFinite(opts.idle) || opts.idle < 0) throw new Error("server-timing: --idle takes minutes");
  return opts;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => performance.timeOrigin + performance.now();
const median = (xs) => [...xs].sort((a, b) => a.ms - b.ms)[Math.floor(xs.length / 2)];

function readLog(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function main() {
  const opts = args(process.argv.slice(2));
  // The shell and the file's name are checked before the file is opened, so .env.live is never read.
  const refusedEarly = refuseLive({}, { file: opts.envFile, processEnv: process.env });
  if (refusedEarly) {
    console.error(refusedEarly);
    process.exit(1);
  }
  if (!existsSync(opts.envFile)) throw new Error(`server-timing: no env file at ${opts.envFile}`);
  const fileEnv = parseEnv(readFileSync(opts.envFile, "utf8"));
  const refused = refuseLive(fileEnv, { file: opts.envFile, processEnv: process.env });
  if (refused) {
    console.error(refused);
    process.exit(1);
  }
  if (!fileEnv.APP_PASSCODE) throw new Error("server-timing: the env file has no APP_PASSCODE to sign in with");

  const dir = mkdtempSync(join(tmpdir(), "ledger-server-timing-"));
  const log = join(dir, "queries.jsonl");
  const base = `http://localhost:${PORT}`;
  const next = join("node_modules", "next", "dist", "bin", "next");
  console.log(`server-timing: starting next dev on port ${PORT}`);
  const server = spawn(process.execPath, [next, "dev", "--port", String(PORT)], {
    env: { ...process.env, ...fileEnv, LEDGER_QUERY_LOG: log, NODE_ENV: "development" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const stop = () => {
    if (server.exitCode !== null) return;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill("SIGTERM");
  };
  process.on("exit", stop);
  process.on("SIGINT", () => process.exit(130));

  try {
    for (let i = 0; ; i++) {
      if (server.exitCode !== null) throw new Error("server-timing: next dev exited");
      if (i > 240) throw new Error("server-timing: next dev did not answer /api/health in 2 minutes");
      if ((await fetch(`${base}/api/health`).catch(() => null))?.ok) break;
      await sleep(500);
    }
    const login = await fetch(`${base}/api/login`, {
      method: "POST", redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ passcode: fileEnv.APP_PASSCODE, next: "/books" }),
    });
    const cookie = sessionCookie(login.headers.getSetCookie());
    if (!cookie) throw new Error(`server-timing: /api/login answered ${login.status} without a session`);

    const load = async (path) => {
      const t0 = clock();
      const res = await fetch(base + path, { headers: { cookie }, redirect: "manual" });
      const html = await res.text();
      const t1 = clock();
      if (res.status !== 200) return { error: `${res.status} ${res.statusText}`, html };
      const lines = readLog(log).filter((l) => l.start >= t0 && l.start <= t1);
      return { ms: Math.round(t1 - t0), waves: waves(lines), html };
    };
    const strip = (l) => {
      const rest = { ...l };
      delete rest.html;
      return rest;
    };

    // Resolve each route's path and compile it, so no measured load counts next dev's compile.
    const routes = booksRoutes().filter((r) => !opts.only || opts.only.includes(r.id));
    const targets = [];
    for (const route of routes) {
      let hrefs = [];
      if (route.resolve) {
        const from = await load(route.resolve.from);
        hrefs = hrefsIn(from.html, route.resolve.selector);
      }
      const resolved = resolvedPath(route, hrefs);
      if (resolved.error) {
        targets.push({ route, error: resolved.error });
        continue;
      }
      await load(resolved.path);
      targets.push({ route, path: resolved.path });
      console.log(`server-timing: compiled ${route.id} (${resolved.path})`);
    }

    const rows = [];
    for (const t of targets) {
      if (t.error) {
        rows.push({ id: t.route.id, path: t.route.path, cold: { error: t.error }, warm: { error: t.error } });
        continue;
      }
      if (opts.idle > 0) {
        console.log(`server-timing: idle ${opts.idle} min before ${t.route.id}'s cold load`);
        await sleep(opts.idle * 60_000);
      }
      const cold = strip(await load(t.path));
      const warms = [];
      for (let i = 0; i < WARM_RUNS; i++) warms.push(strip(await load(t.path)));
      const ok = warms.filter((w) => !("error" in w));
      const warm = ok.length ? median(ok) : warms[0];
      rows.push({ id: t.route.id, path: t.path, cold, warm });
      console.log(`server-timing: ${t.route.id} cold ${cold.ms ?? cold.error} ms, warm ${warm.ms ?? warm.error} ms`);
    }

    const section = renderRun({
      label: opts.label, date: new Date().toISOString().slice(0, 10),
      idleMinutes: opts.idle, warmRuns: WARM_RUNS, rows,
    });
    if (!existsSync(opts.out)) writeFileSync(opts.out, "# Books screens: server time against development\n\n");
    appendFileSync(opts.out, "\n" + section);
    console.log(section);
    console.log(`server-timing: appended to ${opts.out}`);
  } finally {
    stop();
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
}
