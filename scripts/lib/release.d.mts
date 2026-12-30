export function needsBuild(files: string[]): boolean;
export function pendingMigrations(
  entries: { tag: string; when: number }[],
  appliedCreatedAt: (string | number)[],
): { pending: string[]; unknown: number[] };
export function backupSkewProblem(input: {
  commit: string;
  entries: { tag: string; when: number }[];
  applied: (string | number)[];
}): string | null;
export function dryRunNotice(input: {
  dryRun: boolean;
  target: { sha: string } | null;
  problems: string[];
}): string | null;
export function directUrl(url: string): string;
export function refProblem(ref: string | undefined, dryRun: boolean): string | null;
export function releaseProblems(input: {
  live: boolean;
  target: { sha: string };
  tip: string;
  ci: { status: string; conclusion: string | null } | null;
  pending: string[];
  unknown: number[];
}): string[];
export function promoteProblem(deployment: { url: string; target?: string | null; readyState?: string }): string | null;
export function alreadyProduction(status: number, body: { error?: { code?: string; message?: string } } | null): boolean;
export function smokeProblem(input: {
  status: number;
  body: { ok?: boolean; failed?: string; commit?: string | null } | null;
  sha: string;
  finalUrl?: string;
  bypass?: boolean;
}): string | null;
export function snapshotsToPrune<T extends { name: string; created_at: string }>(branches: T[], keep: number): T[];
