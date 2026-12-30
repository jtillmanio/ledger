import type { Finding, Known } from "./upkeep-findings.mjs";

/** A finding as the issue's text says it. */
export type Entry = Finding;
export type Issue = { number: number; title: string; body: string; state: string; locked: boolean; pull_request?: unknown };
export type Step = { do: "open"; title: string; body: string } | { do: "lock" } | { do: "comment"; body: string } | { do: "update"; state: string; body: string };
export type Write = (path: string, method: string, body?: Record<string, string>) => unknown;

export const TITLE: string;
export function keyOf(finding: { kind: string; name: string }): string;
export function unusedLog(sorted: { fresh: Finding[]; known: Known[]; gone: string[] }): string[];
export function issueBody(input: { repo: string; findings: Finding[] }): string;
export function entriesOf(body: string): Entry[];
export function slowdownsOf(body: string): string[];
export function upkeepIssue(issues: Issue[]): Issue | null;
export function plan(input: { issue: Issue | null; findings: Finding[]; owner: string; repo: string }): Step[];
export function carryOut(steps: Step[], to: { issue: Issue | null; write: Write }): number | undefined;
