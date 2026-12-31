// Runs a lane of tasks, one after another, without the owner watching (D-287;
// the rules: docs/AUTO-MERGE.md; the flow: scripts/lib/lane-runner.mjs).
//   npm run lane                         every lane, its tasks and what each waits for
//   npm run lane -- music                runs the lane until it is done or stopped
//   npm run lane -- music --account 2    on the second subscription (the home folder's .claude-*2)
//   npm run lane -- music --one          stops after one task
//   npm run lane -- music --dry-run      says what it would start, and starts nothing
//   npm run lane -- --next --account 2   the lanes of docs/AUTO-MERGE.md's list, one after another; --dry-run shows them
//   npm run lane -- --job docs           does one upkeep job (docs/UPKEEP.md has all seven), with no lane running
//   npm run lane -- music --job docs     the lane does that job first, then its tasks; --dry-run says what it would do
//
// It waits by asking GitHub, so waiting for CI, a review, a merge or the owner
// uses no Claude tokens; a session runs only while there is work for one. What
// it knows is in .claude/state/lanes/<lane>.json: stop it any time (Ctrl+C, a
// restart) and the same command goes on from there. It never merges: the merge
// gate does. Issues are opened through lane-issues.yml, so that GitHub notifies
// the owner; the lane's comment on the Lanes issue is written with `gh`.
//
// `--next` runs each lane as a process of its own, with `--run`, from the main
// checkout's copy of this file (D-299, scripts/lib/lane-order.mjs).
import { fork, spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { api, pages, repoName, run } from "./lib/gh.mjs";
import { LANES_LABEL, startDigest } from "./lib/lane-issues.mjs";
import { startPreviews } from "./lib/preview-deploy.mjs";
import { OUTCOME_SCHEMA, accountDir, ending, laneList, laneRules, newWatch, observe, overdue, ownerApprovesPlan, parseArgs, pickTask, readLaneTasks, sessionEnv, sessionSettings } from "./lib/lane.mjs";
import { laneDigest, laneNumbers, tidyLogs } from "./lib/lane-digest.mjs";
import { describeOrder, othersOf, readOrder, runOrder, surveyor, unreviewed } from "./lib/lane-order.mjs";
import { beginLane, makeLane, newState } from "./lib/lane-runner.mjs";
import { git, laneWorktree } from "./lib/lane-worktree.mjs";
import { UNREVIEWED_LIMIT } from "./lib/merge-gate.mjs";
import { UPKEEP_LANE, describeJobs, upkeepJobs } from "./lib/upkeep-jobs.mjs";
import { PRIVATE_NOTE } from "./lib/upkeep-prompts.mjs";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (text) => console.log(`${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}  ${text}`);
const readJson = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^\ufeff/, ""));

const here = dirname(fileURLToPath(import.meta.url));
// The main checkout, wherever this runs from: the lanes' state and worktrees are there.
const root = resolve(git(here, "worktree", "list", "--porcelain").split(/\r?\n/)[0].slice("worktree ".length));
const stateDir = join(root, ".claude", "state", "lanes");
/** The upkeep jobs' record: when each ran, whichever lane it ran in. */
const upkeepPath = join(root, ".claude", "state", "upkeep.json");

// ---- Tasks and state ---------------------------------------------------------

const fetchMain = () => git(root, "fetch", "--quiet", "origin", "main");

/** Every task file on origin/main: the owner approved what main says, not what a branch does. */
function tasksOnMain() {
  const paths = git(root, "ls-tree", "-r", "--name-only", "origin/main", "docs/tasks/").split("\n").filter((p) => /\/TASK-\d+[^/]*\.md$/.test(p));
  const out = run("git", ["cat-file", "--batch"], { cwd: root, input: Buffer.from(paths.map((p) => `origin/main:${p}\n`).join("")), encoding: "buffer" }).stdout;
  let at = 0;
  return readLaneTasks(
    paths.map((path) => {
      // Each answer is `<sha> blob <size>`, a newline, the bytes and a newline.
      const line = out.indexOf(10, at);
      const size = Number(out.subarray(at, line).toString().split(" ")[2]);
      const text = out.subarray(line + 1, line + 1 + size).toString("utf8").replaceAll("\r\n", "\n");
      at = line + 1 + size + 1;
      return { name: path.split("/").at(-1), text };
    }),
  );
}

const statePath = (lane) => join(stateDir, `${lane}.json`);
const load = (lane) => (existsSync(statePath(lane)) ? readJson(statePath(lane)) : null);
function save(state) {
  state.beat = Date.now();
  writeJson(statePath(state.lane), state);
}
/** In one step, so that a stop in the middle leaves the old file. */
function writeJson(path, value) {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
}
const otherLanes = (lane) => (existsSync(stateDir) ? readdirSync(stateDir) : []).filter((f) => /^[a-z0-9-]+\.json$/.test(f) && f !== `${lane}.json`).map((f) => load(f.slice(0, -5)));
/** Whether the script that wrote this state still runs. After a restart of the PC its process number may be another's. */
function alive(state) {
  if (!state?.pid || Date.now() - state.beat > 5 * MINUTE) return false;
  try {
    process.kill(state.pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Keeps the numbers of a lane's logs, and deletes the logs a month later. Trouble with that never stops a lane. */
function tidy(lane) {
  try {
    if (existsSync(join(stateDir, lane))) tidyLogs(join(stateDir, lane), Date.now());
  } catch (e) {
    say(`Couldn't tidy the logs of ${lane}: ${e.message}`);
  }
}

// ---- Sessions ----------------------------------------------------------------

/** The CLI itself, not npm's wrapper script: Node can't start a .cmd or .ps1 without a shell. */
function claudePath() {
  if (process.platform !== "win32") return "claude";
  for (const dir of (process.env.PATH ?? "").split(delimiter).filter(Boolean)) {
    for (const path of [join(dir, "claude.exe"), join(dir, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")]) if (existsSync(path)) return path;
  }
  throw new Error("claude isn't on PATH");
}

/** Git Bash, from git's own folder: Claude Code finds it by itself only from some shells. */
function bashPath() {
  if (process.platform !== "win32") return null;
  const path = resolve(git(root, "--exec-path"), "../../../bin/bash.exe");
  return existsSync(path) ? path : null;
}

let child = null;
/** Ends the session this script started, with everything it started. */
function endSession() {
  if (!child?.pid) return;
  if (process.platform === "win32") run("taskkill", ["/PID", String(child.pid), "/T", "/F"]);
  else child.kill("SIGTERM");
}

/** Runs a session once, from its prompt to its exit. Its events go to a log beside the state. */
function sessions(state, account, wt) {
  const logs = join(stateDir, state.lane);
  mkdirSync(logs, { recursive: true });
  const settings = join(logs, "settings.json");
  const rules = join(logs, "rules.md");
  writeFileSync(settings, JSON.stringify(sessionSettings(account.settings, join(here, "lane-guard.mjs"))));
  writeFileSync(rules, laneRules(state.lane));

  return (held, { prompt, model, resume, onTick }) =>
    new Promise((ok, fail) => {
      const log = createWriteStream(join(logs, `${held.id}-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`));
      let watch = newWatch(Date.now());
      let stderr = "";
      child = spawn(
        claudePath(),
        [
          "-p", "--model", model, "--permission-mode", "auto", "--setting-sources", "project,local", "--settings", settings,
          "--append-system-prompt-file", rules, "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(OUTCOME_SCHEMA),
          "--name", `${state.lane}: ${held.id}`, ...(resume ? ["--resume", held.session] : ["--session-id", held.session]),
        ],
        { cwd: wt, env: account.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
      );
      child.on("error", fail);
      child.stdin.on("error", () => {});
      child.stdin.end(prompt);
      child.stderr.on("data", (d) => (stderr = `${stderr}${d}`.slice(-4000)));
      createInterface({ input: child.stdout }).on("line", (line) => {
        log.write(`${line}\n`);
        try {
          watch = observe(watch, JSON.parse(line), Date.now());
        } catch {
          // Not an event.
        }
      });
      const timer = setInterval(() => {
        const late = overdue(watch, Date.now());
        if (late) {
          say(`The session ${late}, so it is ended`);
          endSession();
        } else onTick(watch);
      }, 30 * SECOND);
      child.on("close", (code) => {
        clearInterval(timer);
        child = null;
        const end = ending(watch, code, stderr, Date.now());
        log.end(() => {
          tidy(state.lane);
          ok(end);
        });
      });
    });
}

/** The upkeep jobs for a lane. Without `write` it can only look. */
const upkeep = (lane, repo, write = () => { throw new Error("a dry run writes nothing"); }) =>
  upkeepJobs({
    repo, api, pages, tasksOnMain, write,
    now: Date.now,
    read: () => (existsSync(upkeepPath) ? readJson(upkeepPath) : null),
    mainSha: () => git(root, "rev-parse", "origin/main"),
    // Without a lane it is only a list, which every lane's next gap goes by.
    otherLane: () => (lane ? (otherLanes(lane).find(alive)?.lane ?? null) : null),
    numbers: () => laneDigest(otherLanes("").filter((s) => s?.lane).map((s) => ({ lane: s.lane, numbers: laneNumbers(join(stateDir, s.lane)), past: s.past ?? [] })), Date.now()),
  });

// ---- GitHub ------------------------------------------------------------------

const autoMerge = (repo) => api(`repos/${repo}/actions/variables/AUTO_MERGE`).value;
const findLanes = (repo) => pages(`repos/${repo}/issues?labels=${LANES_LABEL}&state=open&sort=created&direction=asc`).find((i) => !i.pull_request)?.number;
const issueStarter = (repo) => (inputs) => api(`repos/${repo}/actions/workflows/lane-issues.yml/dispatches`, { method: "POST", body: { ref: "main", ...(inputs ? { inputs } : {}) } });

/** The merge gate's own verdict, read-only. */
function judge(pr) {
  const r = run(process.execPath, [join(here, "merge-gate.mjs"), String(pr), "--json"], { cwd: root });
  if (r.status !== 0) throw new Error(`the merge gate couldn't judge #${pr}: ${r.stderr.trim()}`);
  return JSON.parse(r.stdout)[0];
}

/** Keeps a text for the owner that can't go on a public page. */
function keep(key, text) {
  const file = join(stateDir, `${key}.md`);
  writeFileSync(file, text);
  return file;
}

/** What looking at the lanes on the list takes (lane-order.mjs). It writes nothing. */
const lookIo = (repo) => ({
  repo, api, pages, judge, tasksOnMain, alive,
  now: Date.now,
  states: () => otherLanes("").filter((s) => s?.lane),
  orderText: () => git(root, "show", "origin/main:docs/AUTO-MERGE.md"),
});

// ---- Commands ----------------------------------------------------------------

function showUpkeep(lane, job) {
  try {
    const jobs = upkeep(lane, repoName());
    console.log(["\nUpkeep jobs", ...describeJobs(jobs.look(job), { held: jobs.held, full: Boolean(job) })].join("\n"));
  } catch (e) {
    console.log(`\nUpkeep jobs: couldn't look: ${e.message}`);
    if (job) process.exitCode = 1;
  }
}

function show(lane) {
  const tasks = tasksOnMain();
  const lanes = [...new Set(tasks.map((t) => t.lane).filter(Boolean))].filter((l) => !lane || l === lane).sort();
  if (!lanes.length) return console.log(lane ? `No task on main is in the lane ${lane}.` : "No task on main is in a lane yet.");
  for (const name of lanes) {
    const state = load(name);
    console.log(`\n${name}${alive(state) ? " (running)" : ""}`);
    for (const t of laneList(tasks, name)) console.log(`  ${t.id}  merge ${t.merge}  ${t.model}  ${state?.tasks[t.id]?.phase ?? (t.waitsFor.length ? `waits for ${t.waitsFor.join(", ")}` : t.status)}  ${t.title}`);
  }
  if (!lane) return;
  const next = pickTask(tasks, lane, new Set(Object.keys(load(lane)?.tasks ?? {})), false);
  console.log(next ? `\nNext: ${next.id} on ${next.branch}, with a plan ${ownerApprovesPlan(next) ? "you approve" : "another agent checks"}.` : "\nNothing new in it can start.");
}

/** The account a lane runs on: its folder, its settings and the environment its sessions get. */
function signIn(name) {
  const dir = accountDir(name, readdirSync(homedir()));
  const configDir = dir && join(homedir(), dir);
  const settings = join(configDir ?? join(homedir(), ".claude"), "settings.json");
  const account = { name: dir ?? ".claude", settings: existsSync(settings) ? readJson(settings) : {}, env: sessionEnv(process.env, { configDir, bash: bashPath() }) };
  if (!/"loggedIn":\s*true/.test(run(claudePath(), ["auth", "status"], { env: account.env }).stdout)) throw new Error(`the account ${account.name} isn't signed in`);
  return account;
}

/** The repo, once AUTO_MERGE lets a lane run. */
function mayRun() {
  const repo = repoName();
  const mode = autoMerge(repo);
  if (mode !== "on") throw new Error(`AUTO_MERGE is ${mode}. A lane runs only while it is on, and only the owner changes it (docs/AUTO-MERGE.md)`);
  mkdirSync(stateDir, { recursive: true });
  return repo;
}

/** `--next`: the lanes on the list, one after another (D-299). */
async function startNext({ account: accountName }) {
  const repo = mayRun();
  const account = signIn(accountName);
  const running = otherLanes("").find((s) => alive(s) && s.account === account.name);
  if (running) throw new Error(`the lane ${running.lane} already runs on this account. Stop it first (docs/LANES.md § Stopping)`);

  let lane = null;
  let stopping = false;
  // Ctrl+C reaches the lane by itself: it saves its work and ends, and this follows.
  process.on("SIGINT", () => {
    stopping = true;
    if (!lane) process.exit(130);
  });
  const why = await runOrder({
    ...lookIo(repo), say, sleep, keep,
    fetch: fetchMain,
    startIssues: issueStarter(repo),
    laneComments: () => {
      const issue = findLanes(repo);
      return issue ? pages(`repos/${repo}/issues/${issue}/comments`) : [];
    },
    freshen: () => {
      const on = git(root, "rev-parse", "--abbrev-ref", "HEAD");
      if (on !== "main") return `the main folder is on ${on === "HEAD" ? "no branch" : on}, not on main`;
      const r = run("git", ["pull", "--ff-only", "--quiet"], { cwd: root });
      return r.status === 0 ? null : `git pull --ff-only says: ${(r.stderr || r.stdout).trim().slice(0, 400)}`;
    },
    runLane: (name, about) =>
      new Promise((ok, fail) => {
        let end = {};
        lane = fork(join(root, "scripts", "lane.mjs"), [name, "--account", accountName, "--run", JSON.stringify(about)], { cwd: root });
        lane.on("message", (message) => (end = message));
        lane.on("error", fail);
        lane.on("exit", (code) => {
          const from = lane;
          lane = null;
          const done = () => ok({ ...end, code: stopping ? 130 : code });
          // Its last message may still be on the way when it has gone.
          if (from.connected) from.once("disconnect", done);
          else done();
        });
      }),
  });
  say(`The lanes have ended: ${why}`);
  if (stopping) process.exitCode = 130;
}

/** `--next --dry-run`: the order, and what would start. It works beside a running lane. */
function showNext(accountName) {
  const io = lookIo(repoName());
  const tasks = tasksOnMain();
  const looks = surveyor(io)(readOrder(io.orderText()), { tasks });
  console.log(describeOrder(looks, unreviewed(io) >= UNREVIEWED_LIMIT, tasks).join("\n"));
  const account = accountDir(accountName, readdirSync(homedir())) ?? ".claude";
  const running = io.states().find((s) => alive(s) && s.account === account);
  if (running) console.log(`But the lane ${running.lane} runs on ${account} now, so \`--next\` refuses to start there until that has stopped.`);
}

async function start({ lane, account: accountName, one, job, run: order }) {
  const repo = mayRun();

  const state = load(lane) ?? newState(lane);
  if (alive(state)) throw new Error(`the lane ${lane} already runs (process ${state.pid})`);
  const account = signIn(accountName);
  const rival = otherLanes(lane).find((s) => alive(s) && (s.account === account.name || [lane, s.lane].includes(UPKEEP_LANE)));
  if (rival) throw new Error(`the lane ${rival.lane} already runs${[lane, rival.lane].includes(UPKEEP_LANE) ? ", and upkeep never runs beside another lane" : " on this account: start this one with --account"}`);
  if (state.account && state.account !== account.name) {
    // A session goes on only on the account that holds it: new ones take over.
    state.last = null;
    for (const held of Object.values(state.tasks)) Object.assign(held, { session: null, begun: false });
  }
  save(beginLane(state, { account: account.name, pid: process.pid, now: Date.now(), run: order }));
  for (const name of [lane, ...otherLanes(lane).filter((s) => s?.lane && !alive(s)).map((s) => s.lane)]) tidy(name);
  const startIssues = issueStarter(repo);
  const askVercel = () => api(`repos/${repo}/actions/workflows/preview.yml/dispatches`, { method: "POST", body: { ref: "main" } });
  const beat = setInterval(() => {
    startDigest(state, Date.now(), startIssues);
    startPreviews(state, Date.now(), askVercel);
    save(state);
  }, MINUTE);
  let lanesIssue = findLanes(repo);
  if (!lanesIssue) startIssues();
  for (let i = 0; !lanesIssue && i < 36; i++) {
    await sleep(10 * SECOND);
    lanesIssue = findLanes(repo);
  }
  if (!lanesIssue) throw new Error("the Lanes issue didn't appear: see the runs of the Lane issues workflow");
  say(`Lane ${lane} on ${account.name}. Status: https://github.com/${repo}/issues/${lanesIssue}`);

  const kit = readJson(join(root, ".claude", "kit.json")).workflow;
  const tree = laneWorktree(state, { root, say, save: () => save(state), copy: kit.worktreeCopyFiles, commands: kit.worktreeSetup });
  const runner = makeLane(
    state,
    {
      repo, api, pages, say, sleep, startIssues, tasksOnMain, save, keep, judge,
      now: Date.now,
      others: order && othersOf(lookIo(repo), order),
      jobElsewhere: () => otherLanes(lane).some((s) => Object.values(s?.tasks ?? {}).some((t) => t.upkeep)),
      fetch: fetchMain,
      enter: tree.enter,
      branch: tree.branch,
      rebase: tree.rebase,
      leave: tree.leave,
      setAside: tree.setAside,
      jobs: upkeep(lane, repo, (record) => writeJson(upkeepPath, record)),
      privateNote: (held) => {
        const left = join(tree.wt, PRIVATE_NOTE);
        if (!existsSync(left)) return null;
        const file = join(stateDir, `note-${held.id}-${Date.now()}.md`);
        writeFileSync(file, readFileSync(left));
        rmSync(left);
        return file;
      },
      runOnce: sessions(state, account, tree.wt),
      level4Busy: () => otherLanes(lane).some((s) => Object.values(s?.tasks ?? {}).some((t) => t.merge === "4")),
      // A lane that was stopped with a fix in hand doesn't hold this one up.
      mendingElsewhere: () => otherLanes(lane).find((s) => alive(s) && Object.values(s.tasks ?? {}).some((t) => t.mends))?.lane ?? null,
    },
    { lanesIssue, one, job, run: order },
  );

  const end = () => {
    clearInterval(beat);
    state.pid = null;
    save(state);
  };
  process.on("SIGINT", () => {
    say("Stopping. The work stays, and the same command goes on from here.");
    endSession();
    runner.checkIn(null, "Ended", "It was stopped on the PC.", "stopped");
    end();
    process.exit(130);
  });
  const why = await runner.go();
  end();
  // To `--next`, which picks the lane after this one.
  process.send?.({ why, did: runner.did() });
}

try {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.next) {
    if (!opts.dryRun) await startNext(opts);
    else {
      fetchMain();
      showNext(opts.account);
    }
  } else if (opts.dryRun || (!opts.lane && !opts.job)) {
    fetchMain();
    if (opts.lane || !opts.job) show(opts.lane);
    showUpkeep(opts.lane ?? (opts.job && UPKEEP_LANE), opts.job);
  } else await start({ ...opts, lane: opts.lane ?? UPKEEP_LANE });
} catch (e) {
  console.error(`lane: ${e.message}`);
  process.exitCode = 1;
}
