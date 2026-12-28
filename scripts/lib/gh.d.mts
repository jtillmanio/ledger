import type { SpawnSyncOptions, SpawnSyncReturns } from "node:child_process";

export function run(cmd: string, args: string[], options?: SpawnSyncOptions): SpawnSyncReturns<string>;
export function api(path: string, options?: { method?: string; body?: unknown; token?: string }): unknown;
export function pages(path: string, key?: string): unknown[];
export function repoName(): string;
