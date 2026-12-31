import type { Comment } from "./lane-issues.mjs";
import type { Run } from "./lane-order.mjs";

export type LaneTask = {
  id: string;
  title: string;
  status: string;
  lane: string;
  merge: string;
  model: string;
  planStatus: string;
  dependsOn: string[];
  branch: string;
  /** An upkeep job's own prompt. */
  prompt?: string;
};
export type Reason = { kind: "owner" | "wait"; code: string; text: string };
export type Watch = {
  at: number;
  limitedUntil: number | null;
  limitName: string | null;
  result: Record<string, unknown> | null;
  resultAt: number | null;
  shells: string[] | null;
  note: string;
};
export type Outcome = { outcome: string; pr: number | null; summary: string; question: string | null };
export type Ending =
  | { kind: "done"; outcome: Outcome }
  | { kind: "limit"; until: number }
  | { kind: "lost" }
  | { kind: "crash"; why: string };
export type Step = { do: string; for?: string; why?: string; late?: boolean; limit?: boolean; reasons?: Reason[] };
type Settings = Record<string, unknown> & { permissions?: { allow?: string[]; deny?: string[]; ask?: string[]; defaultMode?: string } };

export const CHAIN: number;
export const MAX_FIXES: number;
export const HANG: number;
export const LINGER: number;
export const OUTCOMES: string[];
export const OUTCOME_SCHEMA: { type: string; properties: Record<string, unknown>; required: string[] };
export const LANE_DENY: string[];

export function readLaneTasks(files: { name: string; text: string }[]): LaneTask[];
export function ownerApprovesPlan(task: Pick<LaneTask, "merge" | "planStatus">): boolean;
export function pickTask(tasks: LaneTask[], lane: string, held: Set<string>, level4Busy: boolean): LaneTask | null;
export function laneList(tasks: LaneTask[], lane: string): (LaneTask & { waitsFor: string[] })[];
export function cannotStart(left: (LaneTask & { waitsFor: string[] })[], skipped: string[]): string;
export function isParked(held: { phase: string; ask?: { issue: number | null } | null }): boolean;
export function isStop(why: string): boolean;
export function ownerSaid(held: { phase: string }, comments: Comment[], owner: string, isClosed: () => boolean): { text: string; all: string[] } | "merge" | "skip" | null;
export function stopWords(comments: Comment[], owner: string): { at: number; lane: string | null }[];
export function sharesSession(task: Pick<LaneTask, "dependsOn" | "model">, last: { id: string; model: string; count: number } | null): boolean;
export function laneProgress(input: { tasks: LaneTask[]; lane: string; inHand: boolean; parked: { id: string; issue: number; said: { text: string } | "merge" | "skip" | null }[]; merged: Set<string>; gone: Set<string> }): string;
export function brief(text: string): string;
export function pausing(watch: Watch): boolean;
export function laneRules(lane: string): string;
export function planPrompt(task: LaneTask): string;
export function workPrompt(task: Pick<LaneTask, "id" | "prompt">): string;
export function resumePrompt(task: Pick<LaneTask, "id">, why: string): string;
export function takeoverPrompt(task: Pick<LaneTask, "id" | "prompt">): string;
export function answerPrompt(task: Pick<LaneTask, "id">, issue: number, text: string): string;
export function fixMainPrompt(run: { id: number; head_sha?: string }, branch: string): string;
export function fixPrompt(task: Pick<LaneTask, "id">, pr: number, reasons: Reason[], branch: string): string;
export function newWatch(now: number): Watch;
export function observe(watch: Watch, event: Record<string, unknown>, now: number): Watch;
export function overdue(watch: Watch, now: number): "lingers" | "hangs" | null;
export function ending(watch: Watch, code: number | null, stderr: string, now: number): Ending;
export function backoff(crashes: number): number | null;
export function prStep(input: { merge: boolean; reasons: Reason[]; since: number; reviews: { count: number; at: number }; now: number }): Step;
export function replies(comments: Comment[], owner: string): string[];
export function picksMerge(text: string): boolean;
export function asksToMeasure(text: string): boolean;
export function stopAsked(comments: Comment[], owner: string, lane: string, since: number): boolean;
export function sessionSettings(user: Settings, guard: string): Settings & { hooks: { PreToolUse: { matcher: string; hooks: Record<string, unknown>[] }[] }; permissions: { deny: string[] } };
export function sessionEnv(env: Record<string, string | undefined>, options: { configDir: string | null; bash: string | null }): Record<string, string | undefined>;
export function accountDir(name: string, dirs: string[]): string | null;
export function parseArgs(argv: string[]): { lane: string | null; account: string; dryRun: boolean; one: boolean; job: string | null; next: boolean; run: Run | null };
