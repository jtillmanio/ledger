import { describe, expect, it } from "vitest";
import { parseWorktrees, planBranch } from "../scripts/lib/prune-merged.mjs";

const wt = (over = {}) => ({ path: "C:/repo/.claude/worktrees/x", isMain: false, isCurrent: false, locked: false, dirty: false, ...over });

describe("planBranch (scripts/prune-merged.mjs)", () => {
  it("deletes a branch whose merged PR contains its tip", () => {
    expect(planBranch({ name: "task/5.50-reread-pass", merged: [{ number: 477, contains: true }] })).toEqual({ remove: true, pr: 477 });
  });

  it("deletes the branch's clean worktree with it", () => {
    expect(planBranch({ name: "task/8.4-season-sheet", merged: [{ number: 480, contains: true }], worktree: wt() })).toEqual({ remove: true, pr: 480 });
  });

  it("keeps a branch with no merged PR, even one that sits on main (a task just started)", () => {
    expect(planBranch({ name: "task/8.5-franchise-data", merged: [], worktree: wt() })).toEqual({ remove: false, reason: "no merged PR" });
  });

  it("keeps a branch with commits its merged PR never had", () => {
    const v = planBranch({ name: "fix/x", merged: [{ number: 12, contains: false }] });
    expect(v).toEqual({ remove: false, reason: "has commits merged PR #12 never had" });
  });

  it("deletes when any one of several merged PRs from the same branch name contains the tip", () => {
    expect(planBranch({ name: "fix/x", merged: [{ number: 12, contains: false }, { number: 40, contains: true }] })).toEqual({ remove: true, pr: 40 });
  });

  it("keeps a branch when the PR's head can't be compared", () => {
    expect(planBranch({ name: "fix/x", merged: [{ number: 12, contains: null }] }).remove).toBe(false);
  });

  it("keeps a merged branch whose worktree has uncommitted or untracked files", () => {
    const v = planBranch({ name: "fix/x", merged: [{ number: 12, contains: true }], worktree: wt({ dirty: true }) });
    expect(v).toEqual({ remove: false, reason: expect.stringMatching(/uncommitted or untracked/) });
  });

  it("keeps a merged branch whose worktree is locked", () => {
    expect(planBranch({ name: "fix/x", merged: [{ number: 12, contains: true }], worktree: wt({ locked: true }) }).remove).toBe(false);
  });

  it("keeps the base branch, the main checkout's branch and the running worktree's branch", () => {
    const merged = [{ number: 12, contains: true }];
    expect(planBranch({ name: "main", merged }).remove).toBe(false);
    expect(planBranch({ name: "fix/x", merged, worktree: wt({ isMain: true }) }).remove).toBe(false);
    expect(planBranch({ name: "fix/x", merged, worktree: wt({ isCurrent: true }) }).remove).toBe(false);
  });
});

describe("parseWorktrees (scripts/prune-merged.mjs)", () => {
  it("reads paths, branches, detached heads, locks and prunable entries", () => {
    const porcelain = [
      "worktree C:/repo",
      "HEAD aaa",
      "branch refs/heads/main",
      "",
      "worktree C:/repo/.claude/worktrees/a",
      "HEAD bbb",
      "branch refs/heads/task/1.2-a",
      "locked claude session",
      "",
      "worktree C:/repo/.claude/worktrees/b",
      "HEAD ccc",
      "detached",
      "prunable gitdir file points to non-existent location",
      "",
    ].join("\n");
    expect(parseWorktrees(porcelain)).toEqual([
      { path: "C:/repo", branch: "main", locked: false, prunable: false },
      { path: "C:/repo/.claude/worktrees/a", branch: "task/1.2-a", locked: true, prunable: false },
      { path: "C:/repo/.claude/worktrees/b", branch: null, locked: false, prunable: true },
    ]);
  });
});
