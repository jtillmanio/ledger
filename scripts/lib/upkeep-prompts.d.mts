import type { Entry } from "./upkeep-issue.mjs";

type On = { branch: string; leftovers?: string[] };
export const MOST: number;
export const MOST_TASKS: number;
export const PRIVATE_NOTE: string;
export const REPORTS: { lanes: string; app: string; architecture: string };
export function cleanupPrompt(input: On & { take: Entry[]; dbFree: boolean }): string;
export function docsPrompt(input: On & { since: string | null }): string;
export function debtPrompt(input: On & { since: string | null }): string;
export function speedPrompt(input: On & { slow?: string[]; numbers?: string }): string;
export function timesPrompt(pr: number): string;
export function lanesPrompt(input: On & { numbers?: string }): string;
export function appPrompt(input: On & { since: string | null }): string;
export function measuredPrompt(pr: number, measured: { run: number; url: string; ok: boolean }): string;
export function architecturePrompt(input: On & { since: string | null }): string;
