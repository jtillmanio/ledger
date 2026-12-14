// Deletes local branches whose PR has merged, and the worktrees that hold them.
//   npm run prune:merged                 list what would go and why the rest stay (changes nothing)
//   npm run prune:merged -- --apply      delete them
//   npm run prune:merged -- --no-fetch   skip `git fetch --prune` first
//
// Merged means a merged PR came from the branch and that PR's head contains
// the branch's tip (scripts/lib/prune-merged.mjs): squash merges leave
// `git branch --merged` blind, and a branch just started from main has no PR.
// A worktree goes only through `git worktree remove` without --force, so one
// with uncommitted or untracked files is kept, and so is its branch. Ignored
// files (.env, .env.worktree, node_modules, .next) go with the worktree. The
// worktree's test database (ledger_test_<n>) stays: the next worktree reuses it.
// Remote branches are left alone. Runs from the main checkout or any worktree.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { parseWorktrees, planBranch } from "./lib/prune-merged.mjs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const fetch = !args.includes("--no-fetch");
const unknown = args.filter((a) => !["--apply", "--no-fetch"].includes(a));
if (unknown.length) {
  console.error(`prune-merged: unknown argument ${unknown.join(" ")} (use --apply, --no-fetch)`);
  process.exit(2);
}

function run(cmd, cmdArgs, cwd) {
  const r = spawnSync(cmd, cmdArgs, { encoding: "utf8", cwd, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`${cmd} ${cmdArgs.join(" ")}: ${r.error.message}`);
  return r;
}
function git(...gitArgs) {
  const r = run("git", gitArgs);
  if (r.status !== 0) throw new Error(`git ${gitArgs.join(" ")}: ${r.stderr.trim()}`);
  return r.stdout;
}
const same = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/** true when `tip` is in `oid`'s history, false when not, null when `oid` isn't here. */
function contains(tip, oid) {
  const r = run("git", ["merge-base", "--is-ancestor", tip, oid]);
  return r.status === 0 ? true : r.status === 1 ? false : null;
}

function main() {
  if (fetch) git("fetch", "--prune", "--quiet", "origin");

  const here = git("rev-parse", "--show-toplevel").trim();
  const worktrees = parseWorktrees(git("worktree", "list", "--porcelain"));
  const mainPath = worktrees[0].path;
  const base = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD").trim().replace(/^origin\//, "") || "main";

  const view = run("gh", ["pr", "list", "--state", "merged", "--limit", "5000", "--json", "number,headRefName,headRefOid"]);
  if (view.status !== 0) throw new Error(`gh pr list: ${view.stderr.trim()}`);
  const prsByBranch = new Map();
  for (const pr of JSON.parse(view.stdout)) {
    if (!prsByBranch.has(pr.headRefName)) prsByBranch.set(pr.headRefName, []);
    prsByBranch.get(pr.headRefName).push(pr);
  }

  const branches = git("for-each-ref", "--format=%(refname:short)%09%(objectname)", "refs/heads")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split("\t"));

  const plans = [];
  for (const [name, tip] of branches) {
    const wt = worktrees.find((w) => w.branch === name);
    let worktree = null;
    if (wt) {
      const isMain = same(wt.path, mainPath);
      const isCurrent = same(wt.path, here);
      let dirty = false;
      if (!isMain && !isCurrent && !wt.prunable) {
        const st = run("git", ["-C", wt.path, "status", "--porcelain"]);
        dirty = st.status !== 0 || st.stdout.trim() !== "";
      }
      worktree = { path: wt.path, isMain, isCurrent, locked: wt.locked, dirty };
    }

    const merged = (prsByBranch.get(name) ?? []).map((pr) => {
      let c = contains(tip, pr.headRefOid);
      if (c === null) {
        // The PR's head may be gone from this clone; GitHub keeps it at pull/<n>/head.
        run("git", ["fetch", "--quiet", "origin", `pull/${pr.number}/head`]);
        c = contains(tip, pr.headRefOid);
      }
      return { number: pr.number, contains: c };
    });

    plans.push({ name, worktree, ...planBranch({ name, base, merged, worktree }) });
  }

  const going = plans.filter((p) => p.remove);
  const staying = plans.filter((p) => !p.remove);
  const rel = (p) => p.replace(/\\/g, "/").replace(mainPath.replace(/\\/g, "/") + "/", "");

  console.log(`${apply ? "Deleting" : "Would delete"} ${going.length} merged branch(es):`);
  for (const p of going) console.log(`  ${p.name}  (PR #${p.pr})${p.worktree ? `  + worktree ${rel(p.worktree.path)}` : ""}`);
  console.log(`\nKeeping ${staying.length}:`);
  for (const p of staying) console.log(`  ${p.name}  — ${p.reason}${p.worktree && !p.worktree.isMain ? `  [worktree ${rel(p.worktree.path)}]` : ""}`);

  if (!apply) {
    if (going.length) console.log("\nNothing changed. Run with --apply to delete them.");
    return 0;
  }

  let failed = 0;
  for (const p of going) {
    if (p.worktree) {
      // No --force: git refuses a worktree with uncommitted or untracked work.
      const r = run("git", ["worktree", "remove", p.worktree.path]);
      if (r.status !== 0) {
        console.error(`  ! kept ${p.name}: git worktree remove ${rel(p.worktree.path)}: ${r.stderr.trim()}`);
        failed++;
        continue;
      }
    }
    const r = run("git", ["branch", "-D", p.name]);
    if (r.status !== 0) {
      console.error(`  ! git branch -D ${p.name}: ${r.stderr.trim()}`);
      failed++;
      continue;
    }
    console.log(`  deleted ${p.name}${p.worktree ? ` and ${rel(p.worktree.path)}` : ""}`);
  }
  git("worktree", "prune");
  return failed ? 1 : 0;
}

try {
  process.exit(main());
} catch (e) {
  console.error(`prune-merged: ${e.message}`);
  process.exit(2);
}
