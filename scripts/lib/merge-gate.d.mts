import type { Commit, Published } from "./dependency-gate.mjs";

export const UNREVIEWED_LIMIT: number;
export const LABELS: { hold: string; unreviewed: string };
export const GATE_CHECK: string;

export type Level = number | "owner";
export type TaskChange = { name: string; before: string | null; after: string | null; main: string | null };
export type Reason = { kind: "owner" | "wait"; code: string; text: string };
export type Verdict = { merge: boolean; level: number; reasons: Reason[]; full?: boolean; dependencies?: boolean };
export type DependabotInput = {
  on: boolean;
  commits: Commit[];
  manifest: { before: string; after: string };
  lock: { before: string; after: string };
  published: Published;
  now: number;
};
export type GateInput = {
  pr: { title: string; draft: boolean; base: string; sameRepo: boolean; labels: string[]; branch?: string };
  files: string[];
  migrations: { path: string; status: string; sql: string }[];
  views: { before: string; after: string } | null;
  roadmap: { before: string; after: string } | null;
  tasks: TaskChange[];
  checks: { name: string; state: string }[];
  review: { state: "covers" | "running" | "failed" | "stale" | "none" };
  openThreads: number;
  drift: { update: boolean; reasons: string[]; behind?: number } | null;
  mainCi: string | null;
  unreviewed: number;
  weakened?: string[];
  dependabot?: DependabotInput | null;
};

export function pathLevel(path: string): { level: Level; why: string | null };
export function filesLevel(files: string[]): { level: number; owner: { path: string; why: string | null }[] };
export function sqlStatements(sql: string): string[];
export function notAdditive(sql: string): string[];
export function viewsBeyond(before: string, after: string): string[];
export function frontMatter(text: string): Record<string, string>;
export function criteria(text: string): string;
export function checks(text: string): string[];
export function taskFile(path: string): string | null;
export function readTasks(tasks: TaskChange[]): {
  finishes: { name: string; id: string; title: string; lane: string; merge: string; planStatus: string; status: string }[];
  owner: string[];
};
export const PATCH_ID: string[];
type Run = { id: number; event: string; status: string; conclusion: string | null; run_attempt?: number; head_repository?: { full_name: string } | null };
export function mainRun<R extends Run>(runs: R[], repo: string): R | null;
export function mainConclusion(runs: Run[], repo: string): string | null;
export function newestReview<R extends Run>(runs: R[], repo: string): R | null;
export const REVIEW_STEP: string;
export function currentChecks<C extends { check_suite?: { id: number } | null }>(
  checkRuns: C[],
  workflowRuns: { id: number; workflow_id: number; event: string; conclusion: string | null; check_suite_id: number; created_at: string }[],
  labels?: string[],
): C[];
export function statusCheck(status: { context: string; state: string; target_url?: string | null }): { name: string; state: string };
export function reviewRan(jobs: { name: string; steps?: { name: string; conclusion: string | null }[] }[]): boolean;
type OpenPull = { state: string; title: string; draft: boolean; head: { sha: string }; base: { ref: string }; labels: { name: string }[] };
export function changedSince(judged: OpenPull, now: OpenPull): string | null;
export function verdict(input: GateInput): Verdict;
export function describe(v: Verdict, mode: string): { title: string; summary: string };
