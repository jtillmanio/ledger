import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_FIELD } from "@/lib/book-parse";
import { createWatchView, isViewChange, isViewName, undoWatchView, viewName } from "@/db/watch-view-writes";

export const runtime = "nodejs";

/**
 * Saved views of the watch list (task 8.3, TASK-189; F-51).
 *
 * - POST `{ name, filters? }`: *Save view* (the list's filters, `WatchFilter`) or *New view* (none: it holds
 *   only what is added to it). Unknown filter values are dropped, never an error. Answers `{ ok, change }`;
 *   a name another view has, case and spacing aside, is a 409 that says so, and nothing is written.
 * - POST `{ undo: change }`: puts back any view write's change (`/api/watch/views/<id>` answers the others),
 *   a deleted view's included, since its id is gone. 409, changing nothing, once something moved since.
 *
 * 400 for a body that is neither.
 */
export async function POST(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const b: Record<string, unknown> = await jsonBody(req);

  if ("undo" in b) {
    if (Object.keys(b).length !== 1 || !isViewChange(b.undo)) return bad(USAGE);
    if (!(await undoWatchView(b.undo))) {
      return NextResponse.json({ error: "Couldn't undo. The view has changed since." }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  }

  const extra = Object.keys(b).filter((k) => k !== "name" && k !== "filters");
  const name = typeof b.name === "string" ? viewName(b.name) : "";
  const filters = b.filters ?? {};
  if (extra.length || !isViewName(name) || typeof filters !== "object" || Array.isArray(filters) || filters === null) return bad(USAGE);
  const made = await createWatchView(name, filters);
  if (!made.ok) return NextResponse.json({ error: `You already have a view called ${made.name}.` }, { status: 409 });
  return NextResponse.json({ ok: true, change: made.change });
}

const USAGE = `the body is { name, filters? } (a name of 1 to ${MAX_FIELD} characters, filters an object) or { undo: change }`;
