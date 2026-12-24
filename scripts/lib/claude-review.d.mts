export const REVIEW_WORKFLOW: string;
export function changesCode(files: string[]): boolean;
export function reviewModel(files: string[]): "opus" | "sonnet";
export function reviewPrompt(instructions: string, target: { repo: string; pr: string; code: boolean; report?: boolean }): string;
export function parseLog(text: string): unknown[];
export type ReviewRun = {
  models: string[];
  diffReads: number;
  filesRead: number;
  inlineComments: number;
  summaries: number;
  cost: number | null;
  denials: number;
};
export function readRun(messages: unknown[]): ReviewRun;
export type Verdict = { ok: boolean; problems: string[]; note: string | null };
export function judgeRun(messages: unknown[] | null, files: string[]): Verdict;
export function describeRun(messages: unknown[] | null, files: string[]): string[];
