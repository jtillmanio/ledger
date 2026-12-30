// The lane's git work (D-287, docs/AUTO-MERGE.md § The lane script), on a throwaway repository with its own origin.
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { git, laneWorktree } from "../scripts/lib/lane-worktree.mjs";

const SLOW = 30_000; // Git starts many processes, slowly on a busy PC.
const made: string[] = [];
const folder = () => {
  made.push(mkdtempSync(join(tmpdir(), "lane-wt-")));
  return made.at(-1)!;
};
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

const commit = (cwd: string, files: Record<string, string>, message: string) => {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
  git(cwd, "add", ...Object.keys(files));
  git(cwd, "commit", "--quiet", "-m", message);
  return git(cwd, "rev-parse", "HEAD");
};

let template = "";
beforeAll(() => {
  template = folder();
  const root = join(template, "main");
  git(template, "init", "--quiet", "--bare", "-b", "main", "origin.git");
  git(template, "init", "--quiet", "-b", "main", "main");
  appendFileSync(join(root, ".git", "config"), `[user]\n\tname = t\n\temail = t@example.invalid\n[core]\n\tautocrlf = false\n\thooksPath = none\n[commit]\n\tgpgsign = false\n[remote "origin"]\n\turl = ../origin.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`);
  commit(root, { "package-lock.json": "1", ".gitignore": ".claude\nnode_modules\nlocal.txt\nruns.txt\n", "a.txt": "a\n" }, "main");
  git(root, "push", "--quiet", "origin", "main");
}, SLOW);

/** An origin, the owner's checkout of it, and a lane's worktree in that checkout. */
function repo() {
  const dir = folder();
  cpSync(template, dir, { recursive: true });
  const root = join(dir, "main");
  git(root, "config", "remote.origin.url", join(dir, "origin.git"));
  const main = (files: Record<string, string>) => {
    const sha = commit(root, files, "main");
    git(root, "push", "--quiet", "origin", "main");
    return sha;
  };
  writeFileSync(join(root, "local.txt"), "copied");
  const said: string[] = [];
  const state = { lane: "music" };
  const setup = [`node -e "require('fs').mkdirSync('node_modules',{recursive:true});require('fs').appendFileSync('runs.txt','x')"`];
  const tree = laneWorktree(state, { root, say: (t) => void said.push(t), save: () => {}, copy: ["local.txt", "missing.txt"], commands: setup });
  const at = (ref: string, cwd = tree.wt) => git(cwd, "rev-parse", ref);
  const read = (name: string) => readFileSync(join(tree.wt, name), "utf8");
  return { root, tree, main, said, at, read };
}
const task = { branch: "task/1.1-a" };

describe("a lane's worktree", { timeout: SLOW }, () => {
  it("starts a task's branch at main, sets the worktree up once, and again when the lockfile changed", () => {
    const { root, tree, main, at, read } = repo();
    tree.enter(task);
    expect(at("HEAD")).toBe(at("origin/main"));
    expect(git(tree.wt, "branch", "--show-current")).toBe(task.branch);
    expect(read("local.txt")).toBe("copied");
    tree.enter(task);
    expect(read("runs.txt")).toBe("x");
    const next = main({ "package-lock.json": "2" });
    // Nothing is on the branch yet, so it moves with main.
    tree.enter(task);
    expect(at("HEAD")).toBe(next);
    expect(read("runs.txt")).toBe("xx");
    // The owner's own checkout never moves.
    expect(git(root, "branch", "--show-current")).toBe("main");
  });

  it("goes back to a branch that holds work, and never leaves uncommitted work behind", () => {
    const { tree, main, at } = repo();
    tree.enter(task);
    const work = commit(tree.wt, { "b.txt": "b\n" }, "work");
    tree.enter({ branch: "task/1.2-b" });
    main({ "c.txt": "c\n" });
    tree.enter(task);
    expect(at("HEAD")).toBe(work);
    writeFileSync(join(tree.wt, "b.txt"), "changed\n");
    expect(() => tree.enter({ branch: "task/1.2-b" })).toThrow(/uncommitted changes on task\/1\.1-a/);
  });

  it("goes back to the branch its session made, from GitHub if it must, else to the task's own", () => {
    const { tree, main, at, said } = repo();
    const on = "docs/plan-task-1";
    tree.enter(task);
    expect(tree.branch()).toBe(task.branch);
    // Made and still empty: it stays the session's branch.
    git(tree.wt, "switch", "--quiet", "-c", on);
    tree.enter({ branch: "task/1.2-b" });
    main({ "c.txt": "c\n" });
    tree.enter({ ...task, on });
    expect(tree.branch()).toBe(on);
    const work = commit(tree.wt, { "b.txt": "b\n" }, "the plan");
    git(tree.wt, "push", "--quiet", "origin", on);

    tree.enter(task);
    git(tree.wt, "branch", "--quiet", "-D", on);
    tree.enter({ ...task, on });
    expect([tree.branch(), at("HEAD")]).toEqual([on, work]);

    tree.enter(task);
    git(tree.wt, "branch", "--quiet", "-D", on);
    git(tree.wt, "push", "--quiet", "origin", "--delete", on);
    tree.enter({ ...task, on });
    expect(tree.branch()).toBe(task.branch);
    expect(said.at(-1)).toContain("is gone");
    git(tree.wt, "switch", "--quiet", "--detach");
    expect(tree.branch()).toBeNull();
  });

  it("rebases a pushed branch on main when that is clean, and pushes it", () => {
    const { tree, main, at } = repo();
    tree.enter(task);
    commit(tree.wt, { "b.txt": "b\n" }, "work");
    git(tree.wt, "push", "--quiet", "origin", task.branch);
    const onto = main({ "c.txt": "c\n" });
    expect(tree.rebase(task)).toBe(true);
    expect(at("HEAD~1")).toBe(onto);
    expect(git(tree.wt, "ls-remote", "origin", task.branch).split("\t")[0]).toBe(at("HEAD"));
  });

  it("leaves a conflict, unpushed work and someone else's push alone", () => {
    const { root, tree, main, at } = repo();
    tree.enter(task);
    const work = commit(tree.wt, { "a.txt": "mine\n" }, "work");
    git(tree.wt, "push", "--quiet", "origin", task.branch);
    main({ "a.txt": "theirs\n" });
    expect(tree.rebase(task)).toBe(false);
    expect(at("HEAD")).toBe(work);
    expect(git(tree.wt, "status", "--porcelain")).toBe("");

    commit(tree.wt, { "d.txt": "d\n" }, "not pushed");
    expect(tree.rebase(task)).toBe(false);

    const other = { branch: "task/1.3-c" };
    tree.enter(other);
    commit(tree.wt, { "e.txt": "e\n" }, "work");
    git(tree.wt, "push", "--quiet", "origin", other.branch);
    git(root, "switch", "--quiet", "--detach", `origin/${other.branch}`);
    const owners = commit(root, { "f.txt": "f\n" }, "the owner's fix");
    git(root, "push", "--quiet", "origin", `HEAD:${other.branch}`);
    expect(tree.rebase(other)).toBe(false);
    expect(git(root, "ls-remote", "origin", other.branch).split("\t")[0]).toBe(owners);
  });

  it("after a merge drops the merged branch, unless it holds something that didn't merge", () => {
    const { tree, at, said } = repo();
    tree.enter(task);
    const sha = commit(tree.wt, { "b.txt": "b\n" }, "work");
    tree.leave(task.branch, sha);
    expect(git(tree.wt, "branch", "--list", task.branch)).toBe("");
    expect(at("HEAD")).toBe(at("origin/main"));

    tree.enter(task);
    commit(tree.wt, { "b.txt": "b2\n" }, "more");
    tree.leave(task.branch, sha);
    expect(git(tree.wt, "branch", "--list", task.branch)).toContain(task.branch);
    expect(said.at(-1)).toContain("didn't merge");
  });

  it("drops an upkeep job's branch that holds nothing, and keeps one that holds something", () => {
    const { tree, main } = repo();
    const job = "docs/upkeep-check-2026-12-28";
    tree.enter({ branch: job });
    main({ "c.txt": "c\n" });
    tree.leave(job, null);
    expect(git(tree.wt, "branch", "--list", job)).toBe("");
    tree.enter({ branch: job });
    commit(tree.wt, { "b.txt": "b\n" }, "work");
    tree.leave(job, null);
    expect(git(tree.wt, "branch", "--list", job)).toContain(job);
  });

  it("commits what a job that was let go left behind, so that the next task can start, and never a task's own work", () => {
    const { tree, at, said } = repo();
    const job = "chore/upkeep-cleanup-2026-12-28";
    tree.setAside(job); // No worktree yet.
    tree.enter({ branch: job });
    const before = at("HEAD");
    tree.setAside(job);
    expect(at("HEAD")).toBe(before);
    writeFileSync(join(tree.wt, "b.txt"), "b\n");
    tree.setAside(job);
    expect(git(tree.wt, "show", "--name-only", "--format=", job)).toBe("b.txt");
    expect(said.at(-1)).toContain(job);
    tree.enter(task);
    writeFileSync(join(tree.wt, "a.txt"), "half done\n");
    tree.setAside(job);
    expect(git(tree.wt, "status", "--porcelain")).toContain("a.txt");
  });
});
