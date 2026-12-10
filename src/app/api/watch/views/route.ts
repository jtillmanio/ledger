import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_FIELD } from "@/lib/book-parse";
import { MAX_ID } from "@/lib/book-add";
import { HANDS, createWatchView, undoWatchView, viewName, type Hand, type ViewChange } from "@/db/watch-view-writes";

export const runtime = "nodejs";

/** More titles than a view will hold by hand: a deleted view's change past this is not one. */
const MAX_TITLES = 10_000;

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
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return bad();
  const b = body as Record<string, unknown>;

  if ("undo" in b) {
    if (Object.keys(b).length !== 1 || !isChange(b.undo)) return bad();
    if (!(await undoWatchView(b.undo))) {
      return NextResponse.json({ error: "Couldn't undo. The view has changed since." }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  }

  const extra = Object.keys(b).filter((k) => k !== "name" && k !== "filters");
  const name = typeof b.name === "string" ? viewName(b.name) : "";
  const filters = b.filters ?? {};
  if (extra.length || !isName(name) || typeof filters !== "object" || Array.isArray(filters) || filters === null) return bad();
  const made = await createWatchView(name, filters);
  if (!made.ok) return NextResponse.json({ error: `You already have a view called ${made.name}.` }, { status: 409 });
  return NextResponse.json({ ok: true, change: made.change });
}

function bad() {
  return NextResponse.json({
    error: `the body is { name, filters? } (a name of 1 to ${MAX_FIELD} characters, filters an object) or { undo: change }`,
  }, { status: 400 });
}

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
/** A name as a write stores it: `viewName`'s, never empty, at most MAX_FIELD. */
const isName = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_FIELD && viewName(v) === v;
const isHand = (v: unknown): v is Hand => (HANDS as readonly unknown[]).includes(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isView = (v: unknown) => isObject(v) && isId(v.id) && isName(v.name) && isObject(v.filters);

/** A change as a view write answered it. */
function isChange(v: unknown): v is ViewChange {
  if (!isObject(v)) return false;
  switch (v.kind) {
    case "create": return isView(v.view);
    case "rename": return isId(v.id) && isName(v.before) && isName(v.after);
    case "delete":
      return isView(v.view) && Array.isArray(v.titles) && v.titles.length <= MAX_TITLES
        && v.titles.every((t) => isObject(t) && isId(t.titleId) && isHand(t.hand));
    case "title":
      return isId(v.id) && isId(v.titleId) && (v.before === null || isHand(v.before)) && (v.after === null || isHand(v.after));
    default: return false;
  }
}
