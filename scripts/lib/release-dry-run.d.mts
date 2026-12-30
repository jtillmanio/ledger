export function unsafeSteps(yml: string): string[];
export function dryRunProblem(input: { branch: string; head: string; pushed: string | null; yml: string; busy: number }): string | null;
export function dryRunCommand(branch: string): string[];
