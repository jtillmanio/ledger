export type Deployment = {
  url: string;
  target?: string | null;
  readyState?: string;
  state?: string;
  created: number;
  meta?: { githubCommitSha?: string };
};
export type BuildIo = {
  find(): Promise<string | null>;
  create(): Promise<{ url: string; limited?: undefined } | { limited: true; url?: undefined }>;
  finish(url: string): Promise<"READY" | "ERROR" | "CANCELED" | "SLOW">;
  pause(ms: number): Promise<void>;
  say(line: string): void;
};
export type CiVerdict = { status: string; conclusion: string | null } | null;
export type CiIo = {
  read(): Promise<{ runs: string[]; ci: CiVerdict }>;
  pause(ms: number): Promise<void>;
  say(line: string): void;
};
export function waitForCi(sha: string, io: CiIo): Promise<{ ci: CiVerdict; why: string | null }>;
export function chooseBuild(deployments: Deployment[], main: {
  tip: string;
  onMain(sha: string): boolean;
  changed(sha: string): string[] | null;
}): { sha: string; url: string | null };
export function buildOf(deployments: Deployment[], sha: string): string | null;
export function autoAssignProblem(project: { autoAssignCustomDomains?: boolean } | null): string | null;
export function buildRequest(input: { project: string; org: string; repo: string; sha: string }): {
  name: string; project: string; target: "production"; autoAssignCustomDomains: false;
  gitSource: { type: "github"; org: string; repo: string; ref: "main"; sha: string };
};
export function live(input: { sha: string; substate?: string | null; before: string | null; after: string | null }): boolean | null;
export function buildOnlyProblem(input: { buildOnly: boolean; pending: string[] }): string | null;
export function build(input: { sha: string; fresh?: boolean }, io: BuildIo): Promise<string>;
