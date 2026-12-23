import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { checkReleaseDates } from "@/db/backfill";

export const runtime = "nodejs";
/** Seconds Vercel lets this run: 50 books a request, a second apart. */
export const maxDuration = 60;

/**
 * *Check dates* on Coming out (task 5.57, D-252; `src/db/backfill.ts`), what the nightly run does by hand. POST with
 * no body: asks Hardcover about each wanted book it hasn't asked about in 7 days, and answers the report. A 429 is
 * never waited out: `{ status: "stopped", retryIn }`, writing nothing. 503 without `HARDCOVER_API_TOKEN`.
 */
export async function POST() {
  if (!(await apiUserId())) return unauthorized();
  const done = await checkReleaseDates({ deadline: Date.now() });
  if (done.status === "refused") return NextResponse.json({ error: done.reason }, { status: 503 });
  return NextResponse.json(done);
}
