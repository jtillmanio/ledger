export const ASK_LABEL: string;
export const LANES_LABEL: string;
export const LANES_TITLE: string;
export const ZONE: string;
export const DIGEST_HOUR: number;
export const STALE_HOURS: number;

export type Comment = { id: number; body: string | null; created_at: string; user: { login: string; type: string } | null };
export type LaneStatus = { lane: string; state: string; at: string; id: number; next?: boolean };
export type Ask = { key: string; title: string; text: string; reply: boolean };
export type Merged = { number: number; title: string; body: string | null };

export function marker(kind: string, value: string): string;
export function markerOf(body: string | null, kind: string): string | null;
export function leaks(text: string): string[];
export function quiet(text: string): string;
export function askBody(ask: { owner: string; key: string; text: string; reply: boolean }): string;
export function statusBody(status: { lane: string; state: string; at: string; next?: boolean; task?: string; status?: string; steps?: { at: number; text: string }[]; progress?: string }): string;
export function laneStatuses(comments: Comment[], owner: string): LaneStatus[];
export function staleLanes(statuses: LaneStatus[], now: number): LaneStatus[];
export function staleAsk(status: { lane: string; at: string; next?: boolean }): Ask;
export function localTime(now: number): { date: string; hour: number };
export function digests(comments: Comment[]): { date: string; at: string }[];
export function digestDue(now: number, sent: { date: string; at: string }[]): boolean;
export function startDigest(state: { digest?: string }, now: number, start: () => void): void;
export function section(body: string | null, name: string): string;
export function digest(input: {
  owner: string;
  date: string;
  /** When `merged` was read. */
  at: string;
  merged: Merged[];
  unreviewed: number;
  limit: number;
  asks: { number: number; title: string }[];
}): string | null;
