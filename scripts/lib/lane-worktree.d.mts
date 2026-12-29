export function git(cwd: string, ...args: string[]): string;
export function laneWorktree(
  state: { lane: string; setup?: string },
  options: { root: string; say(text: string): void; save(): void; copy?: string[]; commands?: string[] },
): {
  wt: string;
  enter(task: { branch: string }): void;
  rebase(task: { branch: string }): boolean;
  leave(branch: string, sha: string): void;
};
