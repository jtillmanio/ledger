import type { PerfRoute } from "./routes.mjs";

export type Wave = { queries: number; ms: number };
export type Load = { ms: number; waves: Wave[] } | { error: string };
export const PORT: number;
export const DEFAULT_IDLE_MINUTES: number;
export const WARM_RUNS: number;
export const SLOW_MS: number;
export const REPORT: string;
export function parseEnv(text: string): Record<string, string>;
export function refuseLive(
  env: Record<string, string | undefined>,
  opts?: { file?: string; processEnv?: Record<string, string | undefined> },
): string | null;
export function booksRoutes(routes?: PerfRoute[]): PerfRoute[];
export function hrefsIn(html: string, selector: string): string[];
export function waves(lines: { start: number; end: number }[]): Wave[];
export function renderRun(run: {
  label: string; date: string; idleMinutes: number; warmRuns: number;
  rows: { id: string; path: string; cold: Load; warm: Load }[];
}): string;
