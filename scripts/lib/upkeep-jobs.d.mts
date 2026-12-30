import type { LaneTask } from "./lane.mjs";
import type { Held } from "./lane-runner.mjs";
import type { Entry } from "./upkeep-issue.mjs";

export type JobName = "cleanup" | "docs" | "debt" | "speed" | "lanes" | "app" | "architecture";
export type Run = { job: string; at: number; sha: string; lane: string; pr?: number; ended?: string };
export type Record = { runs: Run[] };
/** One of the files GitHub lists for a PR. No `patch`: it is too big to show. */
export type PrFile = { filename: string; status: string; previous_filename?: string; deletions?: number; patch?: string };
export type Left = Entry & { why: string };
export type Look = { job: JobName; why?: string | null; overdue?: number; take?: Entry[]; leave?: Left[]; dbFree?: boolean; since?: string | null; leftovers?: string[]; slow?: string[]; numbers?: string; ready?: boolean };
export type JobsIo = {
  repo: string;
  api(path: string, options?: { method?: string; body?: unknown }): unknown;
  pages(path: string): unknown[];
  now(): number;
  read(): Record | null;
  write(record: Record): void;
  tasksOnMain(): LaneTask[];
  mainSha(): string;
  otherLane(): string | null;
  /** What the lanes took, as Markdown (lane-digest.mjs). */
  numbers(): string;
};
export type Jobs = {
  on(): boolean;
  look(asked?: string | null): Look[];
  due(): Look | null;
  held(found: Look): Held;
  start(found: Look, lane: string): Held;
  opened(job: string, pr: number): void;
  ended(job: string, how: string): void;
  check(held: Pick<Held, "upkeep" | "answered">, pr: number): { problems: string[]; tests: string[] };
};

export const JOBS: { [job in JobName]: { every: number; soon?: number; title: string; prefix: string; prompt(input: object): string } };
export const UPKEEP_LANE: string;
export function heldBack(input: { job: JobName; runs: Run[]; open?: { number: number }; endOf(run: Run): string | null; now: number; asked?: boolean; sooner?(): boolean }): string | null;
export function splitDone(tasks: LaneTask[]): boolean;
export function cleanupWork(body: string, options: { dbFree: boolean }): { take: Entry[]; leave: Left[] };
export function testsTaken(files: PrFile[]): string[];
export function notAllowed(input: { job: string; files: PrFile[]; dbFree: boolean; answered: boolean }): string[];
export function leftoversOf(body: string | null | undefined): string[];
export function upkeepJobs(io: JobsIo): Jobs;
export function describeJobs(jobs: Look[], options: { held(found: Look): Held; full: boolean }): string[];
