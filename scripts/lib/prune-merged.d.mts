export type PlanWorktree = { path: string; isMain: boolean; isCurrent: boolean; locked: boolean; dirty: boolean };
export function planBranch(input: {
  name: string;
  base?: string;
  merged?: { number: number; contains: boolean | null }[];
  worktree?: PlanWorktree | null;
}): { remove: true; pr: number } | { remove: false; reason: string };
export function parseWorktrees(porcelain: string): { path: string; branch: string | null; locked: boolean; prunable: boolean }[];
