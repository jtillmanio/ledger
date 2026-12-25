/**
 * What the clients of outside services share (task 6.57): Hardcover, Metron, TMDB and MusicBrainz.
 * Each keeps its own timeout, default wait, pace and cache, which differ on purpose.
 */
import { NextResponse } from "next/server";

export type OutsideFailure =
  | { status: "rate_limited"; retryIn: number }
  /** `unconfigured`: the service's key or contact isn't set, nothing was asked. `not_found`: it has no such id. */
  | { status: "error"; reason: "unconfigured" | "failed" | "not_found" };

/** Seconds a rate-limited answer asks to wait, at least 1; `fallback` when it names none that can be read. */
export function retryAfter(res: Response, fallback: number): number {
  return Math.max(1, Math.ceil(Number(res.headers.get("Retry-After")) || fallback));
}

/**
 * The HTTP status a route answers a failure with (tasks 8.2 and 9.2, D-217): 429 rate limited, 404 no such id,
 * 503 not configured, 502 the service failed.
 */
export function failureStatus(f: OutsideFailure): number {
  if (f.status === "rate_limited") return 429;
  return f.reason === "not_found" ? 404 : f.reason === "unconfigured" ? 503 : 502;
}

/** A route's answer to a failure: the failure itself, which carries no key, and `Retry-After` when rate limited. */
export function outsideFailure(f: OutsideFailure): NextResponse {
  const headers = f.status === "rate_limited" ? { "Retry-After": String(f.retryIn) } : undefined;
  return NextResponse.json(f, { status: failureStatus(f), headers });
}
