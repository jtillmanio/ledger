import type { Jobs } from "./upkeep-jobs.mjs";
import type { Measure } from "./upkeep-measure.mjs";
import type { Look, Run } from "./lane-order.mjs";
import type { Ending, LaneTask, Reason, Watch } from "./lane.mjs";

export type Held = Omit<LaneTask, "model"> & {
  taskModel: string;
  phase: "todo" | "working" | "pr" | "asking";
  session?: string | null;
  begun?: boolean;
  job?: "plan" | "work";
  planned?: boolean;
  model?: string;
  on?: string | null;
  pr?: number | null;
  fixes?: number;
  /** What its session is there for, as the Lanes issue says it. */
  doing?: string;
  /** Its last notes, oldest first. */
  steps?: { at: number; text: string }[];
  /** How long the lane has been on it, in ms. */
  spent?: number;
  /** The upkeep job this is, when it is no task. `answered`: the owner has replied about it. */
  upkeep?: string;
  answered?: boolean;
  /** The failed run of main's CI it is to fix, when it is no task (D-298). */
  mends?: number;
  /** The app speed job's page times, while they are measured, and what came of it when they weren't. */
  measure?: Measure | null;
  note?: string;
  /** The speed job has added its times after. */
  timed?: boolean;
  /** When it began, and what it took: rounds of fixes by cause, questions to the owner, sessions that failed. */
  from?: number;
  tally?: Record<string, number>;
  /** `told`: the owner's "1" got its answer, that only GitHub's button merges. */
  ask?: { key: string; title: string; text: string; issue: number | null; told?: boolean } | null;
};
/** One task, or one job, that a lane has let go. */
export type Past = { id: string; from: number | null; to: number; pr: number | null; spent: number; tally: Record<string, number> };
export type State = {
  lane: string;
  tasks: Record<string, Held>;
  skipped: string[];
  finished: { id: string; pr: number; at: string }[];
  /** What each task it let go took, for the lane review (lane-digest.mjs). */
  past?: Past[];
  told: Record<string, number>;
  last: { id: string; session: string; model: string; count: number } | null;
  comment: number | null;
  /**
   * What the lane did about a red main, until it is green: the failed run, when
   * its jobs were run again, whether it got a fix and why that didn't work, the
   * fixes started since main was last green, and when something last merged.
   */
  red?: { run: number; fixes: number; reran?: number; tried?: boolean; why?: string; merged?: number } | null;
  started?: number;
  finishedBefore?: number;
  /** The `--next` run it was last started in (its `started`), or null. */
  run?: number | null;
};
export type Io = {
  repo: string;
  api(path: string, options?: { method?: string; body?: unknown }): unknown;
  pages(path: string, key?: string): unknown[];
  say(text: string): void;
  sleep(ms: number): Promise<void>;
  now(): number;
  save(state: State): void;
  keep(key: string, text: string): string;
  startIssues(inputs?: Record<string, string>): void;
  fetch(): void;
  tasksOnMain(): LaneTask[];
  level4Busy(): boolean;
  /** The running lane, other than this one, that has a fix of main in hand (D-298), or null. */
  mendingElsewhere(): string | null;
  enter(held: Held): void;
  branch(): string | null;
  rebase(held: Held): boolean;
  leave(branch: string, sha: string | null): void;
  /** Commits what a job left uncommitted, so that the worktree is free for the next task. */
  setAside(branch: string): void;
  judge(pr: number): { merge: boolean; reasons: Reason[]; full?: boolean };
  jobs: Jobs;
  /** In a run: the lanes on the list as they are now, without those the owner stopped, and whether another one holds an upkeep job. */
  others?(stopped: Set<string>): Look[];
  jobElsewhere?(): boolean;
  /** Takes in the private note a session left: where it is on this PC now, or null. */
  privateNote(held: Held): string | null;
  runOnce(held: Held, run: { prompt: string; model: string; resume: boolean; onTick(watch: Watch): void }): Promise<Ending>;
};

export function newState(lane: string): State;
export function beginLane(state: State, start: { account: string; pid: number; now: number; run?: Run | null }): State;
export function makeLane(state: State, io: Io, options: { lanesIssue: number; one?: boolean; job?: string | null; run?: Run | null }): {
  /** Whether it did anything since it started. */
  did(): boolean;
  go(): Promise<string>;
  turn(): Promise<string>;
  checkIn(held: Held | null, status: string, note?: string, laneState?: string): void;
};
