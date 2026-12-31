import type { Io } from "./lane-runner.mjs";

export function reachOwner(state: { lane: string; told: Record<string, number> }, io: Pick<Io, "repo" | "pages" | "say" | "sleep" | "now" | "keep" | "startIssues"> & { save(state: unknown): void }): {
  ask(issue: { key: string; title: string; text: string }, waits?: boolean): Promise<number>;
  tell(key: string, title: string, text: string): Promise<void>;
};
