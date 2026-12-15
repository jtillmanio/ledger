import { NextResponse } from "next/server";
import { checkSeasons, SEASONS_BULK_LIMIT } from "@/db/watch-seasons";
import { apiUserId, unauthorized } from "@/lib/auth";
import { failureStatus, tmdbConfigured } from "@/lib/tmdb";

export const runtime = "nodejs";

/** A show's id as `titles` keys it: 'tv-1396'. */
const SHOW_ID = /^tv-\d{1,10}$/;

/**
 * Check for new seasons (task 8.9, TASK-203; F-54; D-74, MR-Q8): a press on *Check now*, never a page render
 * (task 0.9). Each show still running (`tmdb_status` not *Ended* or *Canceled*) is re-read from TMDB; the seasons
 * it now lists are added and `tmdb_status` and `fetched_at` updated, and no status row, season or rating is
 * touched. A show that gained a season and was caught up is `watching` again, by `show_progress`.
 *
 * - POST `{}`: every running show. Answers `{ ok, total, checked, found, failed, remaining, retryIn? }`.
 * - POST `{ titleIds }` (1–50): those shows (the sheet's one, or `remaining` sent again after the wait). An ended
 *   show or one that isn't there is `failed`, never asked of TMDB.
 *
 * It stops at TMDB's rate, saving what was answered: `remaining` is what to send again after `retryIn` seconds.
 * 503, asking nothing, when no key is set; 400 for anything else. No answer carries the key.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const input = parse(body);
  if (!input) {
    return NextResponse.json({
      error: `send {} for every running show, or { titleIds } (1 to ${SEASONS_BULK_LIMIT}): a show's id, as 'tv-1396'`,
    }, { status: 400 });
  }
  if (!tmdbConfigured()) {
    const unconfigured = { status: "error", reason: "unconfigured" } as const;
    return NextResponse.json(unconfigured, { status: failureStatus(unconfigured) });
  }
  return NextResponse.json({ ok: true, ...(await checkSeasons(input.titleIds)) });
}

function parse(raw: unknown): { titleIds?: string[] } | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { titleIds, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (titleIds === undefined) return {};
  if (!Array.isArray(titleIds) || titleIds.length < 1 || titleIds.length > SEASONS_BULK_LIMIT) return null;
  return titleIds.every((id) => typeof id === "string" && SHOW_ID.test(id)) ? { titleIds } : null;
}
