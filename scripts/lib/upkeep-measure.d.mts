/** What the lane keeps of a measurement between two looks. */
export type Measure = { at: number; asked?: number; url?: string; before?: number; failed?: string; also?: string };
export type Measured = { run: number; url: string; ok: boolean };
export function measureStep(
  held: Measure,
  io: { repo: string; api(path: string, options?: { method?: string; body?: unknown }): unknown; pages(path: string): unknown[]; now(): number; save(): void },
  head: { pr: number; sha: string },
): { wait: string; done?: undefined; failed?: undefined } | { done: Measured; wait?: undefined; failed?: undefined } | { failed: string; wait?: undefined; done?: undefined };
