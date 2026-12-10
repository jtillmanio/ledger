import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_FIELD } from "@/lib/book-parse";
import { MAX_ID } from "@/lib/book-add";
import { deleteWatchView, renameWatchView, setWatchViewTitle, viewName, type TitleVerb } from "@/db/watch-view-writes";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/**
 * One saved view of the watch list (task 8.3, TASK-189; F-51). Every write answers `{ ok, change }`, which
 * `POST /api/watch/views { undo: change }` sends back to put things as they were.
 *
 * - PATCH `{ name }`: rename it; a name another view has, case and spacing aside, is a 409 that says so.
 * - PATCH `{ titleId, add: true }`: *Add to view*: the title is a member though no filter matches it.
 * - PATCH `{ titleId, remove: true }`: *Remove from this view*: hidden here only; still on the list.
 * - PATCH `{ titleId, putBack: true }`: *Put back* a removed title.
 * - DELETE: delete the view and the titles it held by hand; no title, status or watch changes.
 *
 * 400 for a body that names none of these, or more than one; 404 for no such view, or a title that is missing
 * or removed. Nothing is written on any refusal.
 */
export async function PATCH(req: Request, { params }: Params) {
  if (!(await apiUserId())) return unauthorized();
  const id = await viewOf(params);
  const body = await req.json().catch(() => null);
  const ask = id ? parse(body) : undefined;
  if (!id || !ask) {
    return NextResponse.json({
      error: `the body is one of { name } (1 to ${MAX_FIELD} characters), { titleId, add: true }, { titleId, remove: true } or { titleId, putBack: true }`,
    }, { status: 400 });
  }

  if (ask.kind === "name") {
    const renamed = await renameWatchView(id, ask.name);
    if (!renamed) return notFound("no such view");
    if (!renamed.ok) return NextResponse.json({ error: `You already have a view called ${renamed.name}.` }, { status: 409 });
    return NextResponse.json({ ok: true, change: renamed.change });
  }
  const change = await setWatchViewTitle(id, ask.titleId, ask.verb);
  if (!change) return notFound("no such view or title");
  return NextResponse.json({ ok: true, change });
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!(await apiUserId())) return unauthorized();
  const id = await viewOf(params);
  if (!id) return NextResponse.json({ error: "the view's id is required" }, { status: 400 });
  const change = await deleteWatchView(id);
  if (!change) return notFound("no such view");
  return NextResponse.json({ ok: true, change });
}

async function viewOf(params: Params["params"]): Promise<string | null> {
  const { id } = await params;
  return isId(id) ? id : null;
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}

type Ask = { kind: "name"; name: string } | { kind: "title"; titleId: string; verb: TitleVerb };

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
const VERBS: Record<string, TitleVerb> = { add: "add", remove: "remove", putBack: "put_back" };

/** The write a body asks for, or undefined when it names none, or more than one. */
function parse(body: unknown): Ask | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const b = body as Record<string, unknown>;
  const keys = Object.keys(b);
  if (keys.length === 1 && keys[0] === "name") {
    const name = typeof b.name === "string" ? viewName(b.name) : "";
    return name && name.length <= MAX_FIELD ? { kind: "name", name } : undefined;
  }
  if (keys.length !== 2 || !keys.includes("titleId") || !isId(b.titleId)) return undefined;
  const verb = keys.find((k) => k !== "titleId");
  return verb && Object.hasOwn(VERBS, verb) && b[verb] === true ? { kind: "title", titleId: b.titleId, verb: VERBS[verb] } : undefined;
}
