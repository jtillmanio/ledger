import { NextResponse } from "next/server";
import { isIssuePrior, markIssue, redateIssue, unmarkIssue } from "@/db/comics-writes";
import { jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isRowId } from "@/lib/row-id";
import { resolveFinish } from "@/lib/finish-date";

export const runtime = "nodejs";

/**
 * Mark one placement read or unread (`markIssue`, `unmarkIssue`).
 *
 * Every answer carries `prior`, the row as it was before this write, or null
 * when there was none. Undo (task 1.2) sends it back as `restore`, which puts
 * that exact date and precision back instead of a fresh now() / exact.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { placementId, completed, restore } = await jsonBody(req);

  // run_issues.id is a Postgres integer: anything outside it is a bad request, not a 500.
  if (!isRowId(placementId) || typeof completed !== "boolean") {
    return NextResponse.json({ error: "placementId and completed are required" }, { status: 400 });
  }
  if (restore !== undefined && !(completed && isIssuePrior(restore))) {
    return NextResponse.json({ error: "restore is a prior read: a date with its precision" }, { status: 400 });
  }

  if (!completed) return NextResponse.json({ ok: true, prior: await unmarkIssue(userId, placementId) });

  try {
    const marked = await markIssue(userId, placementId, restore);
    if (!marked) return NextResponse.json({ error: "no such placement" }, { status: 404 });
    return NextResponse.json({ ok: true, prior: marked.prior });
  } catch (err) {
    // A date the check lets through but Postgres can't read (2026-02-30).
    if (BAD_DATE.has(pgCode(err) ?? "")) {
      return NextResponse.json({ error: "restore.completedAt is not a date" }, { status: 400 });
    }
    throw err;
  }
}

/**
 * *Change date…* (task 1.5): `{ placementId, finish }` re-dates a placement
 * that is read here, with the finish-date control's choice. A day after today
 * is refused. 404 when it isn't read here. Answers `prior`, the date and
 * precision it had, which the undo sends back to POST as `restore`.
 */
export async function PATCH(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { placementId, finish: choice } = await jsonBody(req);
  if (!isRowId(placementId)) {
    return NextResponse.json({ error: "placementId is required" }, { status: 400 });
  }
  const resolved = resolveFinish(choice);
  if (!resolved.ok) return NextResponse.json({ error: resolved.error }, { status: 400 });
  const today = (choice as { mode: string }).mode === "today";
  const prior = await redateIssue(userId, placementId, resolved.finish, { today });
  if (!prior) return NextResponse.json({ error: "not read in this run" }, { status: 404 });
  return NextResponse.json({ ok: true, prior });
}

// invalid_datetime_format, datetime_field_overflow, invalid_time_zone_displacement_value
const BAD_DATE = new Set(["22007", "22008", "22009"]);

/** The SQLSTATE of a failed query; drizzle wraps the driver's error in `cause`. */
function pgCode(err: unknown): string | undefined {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = e?.code ?? e?.cause?.code;
  return typeof code === "string" ? code : undefined;
}
