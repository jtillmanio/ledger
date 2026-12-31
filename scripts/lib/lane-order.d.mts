import type { Comment } from "./lane-issues.mjs";
import type { LaneTask } from "./lane.mjs";
import type { Io, State } from "./lane-runner.mjs";

/** One `--next` run: when it began, which lane had the window from when, and the last list that could be read. */
export type Run = { started: number; turns: { lane: string; from: number }[]; order: string[] };
/** What a lane on the list could do now (surveyor). */
export type Look = { lane: string; work: "hand" | "back" | "new" | null; waits: "owner" | "tasks" | null; what: string };
/** What looking at the lanes takes. */
export type LookIo = Pick<Io, "repo" | "api" | "pages" | "now" | "judge" | "tasksOnMain"> & {
  /** Every lane's saved state. */
  states(): State[];
  alive(state: State): boolean;
  /** docs/AUTO-MERGE.md on main. */
  orderText(): string;
};
export type RunIo = LookIo & Pick<Io, "say" | "sleep" | "keep" | "startIssues" | "fetch"> & {
  /** The comments on the Lanes issue. */
  laneComments(): Comment[];
  /** Brings the main checkout up to date: null, or why it couldn't. */
  freshen(): string | null;
  runLane(lane: string, run: Run): Promise<{ why?: string; did?: boolean; code?: number | null }>;
};

export const PAUSE: number;
export function readOrder(text: string): string[];
export function stopsOf(comments: Comment[], owner: string, run: Pick<Run, "started" | "turns">): { ends: boolean; out: Set<string> };
export function unreviewed(io: Pick<Io, "repo" | "pages">): number;
export function surveyor(io: LookIo): (order: string[], about: { tasks: LaneTask[]; run?: number | null; out?: Set<string> }) => Look[];
export function chooseLane(looks: Look[], full: boolean): Look | null;
export function othersOf(io: LookIo, run: Run): (out: Set<string>) => Look[];
export function describeOrder(looks: Look[], full: boolean, tasks: LaneTask[]): string[];
export function runOrder(io: RunIo): Promise<string>;
