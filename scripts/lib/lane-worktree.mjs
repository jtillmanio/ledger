// A lane's worktree (D-287, docs/AUTO-MERGE.md § The lane script): one per lane,
// so that chained tasks can share a session, which belongs to its folder. It
// only ever changes that worktree, and the branches of the lane's own tasks.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "./gh.mjs";

export const git = (cwd, ...args) => {
  const r = run("git", args, { cwd });
  if (r.status !== 0) throw new Error(`git ${args.slice(0, 3).join(" ")}: ${r.stderr.trim()}`);
  return r.stdout.trim();
};
const gitSays = (cwd, ...args) => run("git", args, { cwd }).status === 0;

/** `copy`: files git ignores that a worktree needs. `commands`: what sets one up. Both from kit.json. */
export function laneWorktree(state, { root, say, save, copy = [], commands = [] }) {
  const wt = join(root, ".claude", "worktrees", `lane-${state.lane}`);
  const dirty = () => git(wt, "status", "--porcelain") !== "";
  const onMain = (ref) => gitSays(wt, "merge-base", "--is-ancestor", ref, "origin/main");
  const exists = (branch) => gitSays(wt, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);

  /** Installs packages, claims a test database and copies the files git ignores: once, and when the lockfile changed. */
  function setup() {
    const lock = createHash("sha256").update(readFileSync(join(wt, "package-lock.json"))).digest("hex");
    if (state.setup === lock && existsSync(join(wt, "node_modules"))) return;
    say("Setting up the lane's worktree");
    for (const file of copy) if (!existsSync(join(wt, file)) && existsSync(join(root, file))) copyFileSync(join(root, file), join(wt, file));
    for (const command of commands) {
      // npm is a script on Windows, so it needs a shell. The commands are kit.json's own.
      const r = run(command, [], { cwd: wt, shell: true });
      if (r.status !== 0) throw new Error(`${command}: ${(r.stderr || r.stdout).trim().slice(-600)}`);
    }
    state.setup = lock;
    save();
  }

  /** The branch the worktree is on, or null on none (in the middle of a rebase, say). */
  function branch() {
    const on = git(wt, "rev-parse", "--abbrev-ref", "HEAD");
    return on === "HEAD" ? null : on;
  }

  /**
   * Puts the worktree on the branch its session left (`on`), or on the task's
   * own, which starts at origin/main unless it already holds commits.
   */
  function enter(task) {
    let to = task.on ?? task.branch;
    if (!existsSync(wt)) git(root, "worktree", "add", "--quiet", "--detach", wt, "origin/main");
    const on = branch();
    if (on === to) {
      if (!dirty() && onMain("HEAD")) git(wt, "merge", "--ff-only", "--quiet", "origin/main");
    } else {
      if (dirty()) throw new Error(`the lane's worktree holds uncommitted changes on ${on ?? "no branch"}`);
      if (to !== task.branch && !exists(to) && !gitSays(wt, "fetch", "--quiet", "origin", `${to}:${to}`)) {
        say(`${to} is gone, here and on GitHub, so ${task.branch} it is`);
        to = task.branch;
      }
      if (exists(to) && !onMain(to)) git(wt, "switch", "--quiet", to);
      else git(wt, "switch", "--quiet", "--no-track", "-C", to, "origin/main");
    }
    setup();
  }

  /** Puts the worktree on a branch, and gives its commit if that is what GitHub has, with nothing beside it. Else null. */
  function atPushed(to) {
    enter(to);
    const ref = to.on ?? to.branch;
    if (dirty() || branch() !== ref) return null;
    git(wt, "fetch", "--quiet", "origin", ref);
    const pushed = git(wt, "rev-parse", "FETCH_HEAD");
    return git(wt, "rev-parse", "HEAD") === pushed ? pushed : null;
  }

  /** Puts main under a pushed branch when that is clean, without a session. CI then runs every suite on the result. */
  function rebase(task) {
    const pushed = atPushed({ branch: task.branch });
    if (!pushed) return false;
    if (!gitSays(wt, "rebase", "--quiet", "origin/main")) {
      gitSays(wt, "rebase", "--abort");
      return false;
    }
    git(wt, "push", "--quiet", `--force-with-lease=${task.branch}:${pushed}`, "origin", task.branch);
    say(`Rebased ${task.branch} on main`);
    return true;
  }

  /** Pushes an empty commit to a PR's branch: Vercel answers only a push, and refused the last one. */
  function retry(task, ref) {
    if (!atPushed({ branch: task.branch, on: ref })) return false;
    git(wt, "commit", "--quiet", "--allow-empty", "-m", "ci: ask Vercel for the preview again");
    git(wt, "push", "--quiet", "origin", ref);
    say(`Pushed an empty commit to ${ref}, to ask Vercel for its preview again`);
    return true;
  }

  /** After a merge: lets go of the merged branch. `sha` is what merged; a branch that holds anything else stays. */
  function leave(branch, sha) {
    if (dirty()) return say(`${branch} still has uncommitted changes in ${wt}`);
    git(wt, "switch", "--quiet", "--detach", "origin/main");
    if (!exists(branch)) return;
    if (git(wt, "rev-parse", branch) === sha) git(wt, "branch", "--quiet", "-D", branch);
    else say(`${branch} holds commits that didn't merge, so it stays`);
  }

  return { wt, enter, branch, rebase, retry, leave };
}
