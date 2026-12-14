// Which local branches (and the worktrees that hold them) scripts/prune-merged.mjs
// may delete. PRs are squash-merged, so `git branch --merged` misses them: a
// branch counts as merged only when a merged PR came from it and that PR's
// head contains the branch's tip, i.e. the branch holds no commit the PR
// didn't. A branch that merely sits on main (a task just started) has no
// merged PR and is kept. Pure, so it is tested without git or GitHub.

/**
 * One branch's fate. `merged` lists the merged PRs whose head branch had this
 * name, each with `contains`: true when the PR's head contains the branch's
 * tip, false when the branch has commits the PR never had, null when the PR's
 * head commit can't be found. `worktree` is null or `{ path, isMain,
 * isCurrent, locked, dirty }`. Returns `{ remove: true, pr }` or
 * `{ remove: false, reason }`.
 */
export function planBranch({ name, base = "main", merged = [], worktree = null }) {
  if (name === base) return { remove: false, reason: `the base branch` };
  if (worktree?.isMain) return { remove: false, reason: "checked out in the main checkout" };
  if (worktree?.isCurrent) return { remove: false, reason: "checked out in the worktree running this script" };
  if (merged.length === 0) return { remove: false, reason: "no merged PR" };

  const pr = merged.find((m) => m.contains === true);
  if (!pr) {
    const unknown = merged.find((m) => m.contains === null);
    if (unknown) return { remove: false, reason: `PR #${unknown.number}'s head commit can't be fetched, so it can't be compared` };
    return { remove: false, reason: `has commits merged PR #${merged[0].number} never had` };
  }
  if (worktree?.locked) return { remove: false, reason: `worktree ${worktree.path} is locked` };
  if (worktree?.dirty) return { remove: false, reason: `worktree ${worktree.path} has uncommitted or untracked files` };
  return { remove: true, pr: pr.number };
}

/** `git worktree list --porcelain` as `[{ path, branch, locked, prunable }]`; the first is the main checkout. */
export function parseWorktrees(porcelain) {
  const out = [];
  for (const block of porcelain.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter(Boolean);
    const path = lines.find((l) => l.startsWith("worktree "))?.slice("worktree ".length);
    if (!path) continue;
    const ref = lines.find((l) => l.startsWith("branch "))?.slice("branch ".length);
    out.push({
      path,
      branch: ref?.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null,
      locked: lines.some((l) => l === "locked" || l.startsWith("locked ")),
      prunable: lines.some((l) => l === "prunable" || l.startsWith("prunable ")),
    });
  }
  return out;
}
