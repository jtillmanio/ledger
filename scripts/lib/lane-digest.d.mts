import type { Past } from "./lane-runner.mjs";

/** What one session's log comes to. Times in ms; `usage` is only ever shown as a share. */
export type SessionNumbers = {
  session: string | null;
  from: number | null;
  to: number | null;
  usage: number;
  compactions: number;
  subagents: number;
  refused: number;
  checks: [string, number][];
};
export type LaneNumbers = Record<string, SessionNumbers & { id: string }>;
export const KEEP: number;
export function sessionNumbers(text: string): SessionNumbers;
export function laneNumbers(dir: string): LaneNumbers;
export function tidyLogs(dir: string, now: number): void;
export function laneDigest(lanes: { lane: string; numbers: LaneNumbers; past: Past[] }[], now: number): string;
