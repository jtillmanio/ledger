export const RELEASE_AGE_DAYS: number;
export const DEPENDENCY_FILES: string[];
export const OWNER_PACKAGES: string[];

export type Account = { login: string; id: number; type: string } | null;
export type Commit = { sha: string; author: Account; committer: Partial<NonNullable<Account>> | null; commit: { verification?: { verified: boolean } } };
export type Release = { id: string; name: string; version: string; integrity: string };
export type Published = Map<string, { time: string; integrity: string } | null>;
type Text = { before: string; after: string };

export function isDependabot(user: Account | undefined): boolean;
export function notDependabots(commits: Commit[]): string[];
export function dependencyChange(change: { files: string[]; manifest: Text; lock: Text }): { problems: string[]; releases: Release[] };
export function releaseProblems(releases: Release[], published: Published, now: number): { owner: string[]; wait: string[] };
