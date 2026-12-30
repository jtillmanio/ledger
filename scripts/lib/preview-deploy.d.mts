export type PreviewStatus = { state: string; url: string | null };
export type Pull = { head: string; earlier: string[]; build?: boolean };
export type Questions = {
  statusOf(sha: string): PreviewStatus | null;
  changed(sha: string): string[] | null;
  own(): string[] | null;
};
export type Io = Questions & {
  post(status: PreviewStatus & { description: string }): void;
  find(): Promise<{ url: string } | null>;
  create(): Promise<{ url: string; limited?: undefined } | { limited: true; url?: undefined }>;
  finish(url: string): Promise<"READY" | "ERROR" | "CANCELED" | "SLOW">;
  pause(): Promise<void>;
  say(line: string): void;
};
export const PREVIEW_CONTEXT: string;
export const PREVIEW_LIMIT: number;
export function waitsForRoom(status: PreviewStatus | null): boolean;
export function needsAnotherRun(status: (PreviewStatus & { at: string }) | null, now: number, touched: string): boolean;
export function startPreviews(state: { previews?: number }, now: number, start: () => void): void;
export function isDailyLimit(httpStatus: number, error: { code?: string; message?: string } | null | undefined): boolean;
export function plan(pull: Pull, io: Questions): { do: string; why: string; url?: string | null; from?: string };
export function preview(pull: Pull, io: Io): Promise<void>;
