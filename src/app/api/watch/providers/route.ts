import { NextResponse } from "next/server";
import { BULK_LIMIT, refreshProviders, refreshTitleProviders } from "@/db/watch-providers";
import { apiUserId, unauthorized } from "@/lib/auth";
import { failureStatus, tmdbConfigured } from "@/lib/tmdb";

export const runtime = "nodejs";

/** A title's id as `titles` keys it: 'movie-27205', 'tv-1396'. */
const TITLE_ID = /^(movie|tv)-\d{1,10}$/;

/**
 * Refresh where to watch (task 8.9, TASK-204; F-54; data model 2.20; D-74): a tap on *Check where to
 * watch* or *Refresh where to watch · 40 titles*, never a page render (task 0.9). Each title's US
 * snapshot is replaced from TMDB's `/watch/providers` and stamped, an empty answer included.
 *
 * - POST `{ titleId }`: one title. Answers `{ ok, titleId, region, fetchedAt, providers }`; 404 when there
 *   is no such live title, and TMDB's failures as the add answers them (429 `{ status: 'rate_limited',
 *   retryIn }` with `Retry-After`, 404, 502, 503). None writes anything.
 * - POST `{ titleIds }` (1–50): many. Answers `{ ok, total, refreshed, failed, remaining, retryIn? }`:
 *   it stops at TMDB's rate, saving what was answered, and `remaining` is what to send again after
 *   `retryIn` seconds. 503, asking nothing, when no key is set.
 *
 * 400 for anything else. No answer carries the key.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const input = parse(body);
  if (!input) {
    return NextResponse.json({
      error: `send { titleId } or { titleIds } (1 to ${BULK_LIMIT}): a title's id, as 'movie-27205' or 'tv-1396'`,
    }, { status: 400 });
  }
  if (!tmdbConfigured()) {
    const unconfigured = { status: "error", reason: "unconfigured" } as const;
    return NextResponse.json(unconfigured, { status: failureStatus(unconfigured) });
  }

  if ("titleIds" in input) {
    return NextResponse.json({ ok: true, ...(await refreshProviders(input.titleIds)) });
  }
  const answer = await refreshTitleProviders(input.titleId);
  if (answer.status === "missing") return NextResponse.json({ error: "No such title" }, { status: 404 });
  if (answer.status !== "ok") {
    const headers = answer.status === "rate_limited" ? { "Retry-After": String(answer.retryIn) } : undefined;
    return NextResponse.json(answer, { status: failureStatus(answer), headers });
  }
  return NextResponse.json({ ok: true, ...answer.snapshot });
}

function parse(raw: unknown): { titleId: string } | { titleIds: string[] } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { titleId, titleIds } = raw as Record<string, unknown>;
  if (titleId !== undefined && titleIds !== undefined) return null;
  if (titleId !== undefined) return typeof titleId === "string" && TITLE_ID.test(titleId) ? { titleId } : null;
  if (!Array.isArray(titleIds) || titleIds.length < 1 || titleIds.length > BULK_LIMIT) return null;
  return titleIds.every((id) => typeof id === "string" && TITLE_ID.test(id)) ? { titleIds } : null;
}
