export const STEPS_KEPT: number;
export type StepSite = { step: string; at: string; times: number; ms: number; longest: number };
export function siteOf(location?: { file: string; line: number }): string;
type Step = { title: string; duration: number; location?: { file: string; line: number }; steps: { duration: number }[] };
export default class StepTimes {
  onStepEnd(test: unknown, result: unknown, step: Step): void;
  costliest(): StepSite[];
  onEnd(): void;
  printsToStdio(): boolean;
}
