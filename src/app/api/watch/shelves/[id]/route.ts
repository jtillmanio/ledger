import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { hasOnly, isId, isText, MAX_TEXT } from "@/lib/field-checks";
import {
  moveOnTitleShelf, parseTitleShelfUndo, saveTitleShelfDescription, saveTitleShelfNote, takeOffTitleShelf, undoCreateTitleShelf,
  undoTakeOffTitleShelf, undoTitleShelfDescription, undoTitleShelfMove, undoTitleShelfNote, type TitleShelfUndo,
} from "@/db/title-shelf-writes";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/**
 * One of your title shelves (task 8.6, TASK-201), as `/api/shelves/<id>` is for a book shelf, on `titleId`.
 * Every write answers `{ change }`, which `PATCH { undo: change }` sends back to put things as they were; 409
 * when something changed since, and then nothing is changed.
 *
 * - PATCH `{ description }`: what the shelf is for; trimmed, empty clears it.
 * - PATCH `{ titleId, note }`: why that title is on this shelf; the same title on another shelf keeps its own.
 * - PATCH `{ titleId, to }`: move the title to place `to` among the shelf's live titles; the change carries
 *   the whole order before and after.
 * - PATCH `{ titleId, remove: true }`: *Remove from shelf*: the title's row goes and the rest close up; the
 *   change carries its note and the whole order before and after. The title stays in your catalog.
 * - PATCH `{ undo: change }`: one of those writes' undo.
 * - DELETE: *+ New shelf*'s undo; refused (409) once the shelf has a title, a description or a follow.
 *
 * 400 for a body that names none of these, or more than one; 404 for a shelf that is missing, another
 * reader's, a book shelf or deleted, or a title that isn't a live title on it. Nothing is written on any refusal.
 */
export async function PATCH(req: Request, { params }: Params) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const shelfId = await shelfOf(params);
  const ask = shelfId ? parse(await jsonBody(req), shelfId) : undefined;
  if (!shelfId || !ask) {
    return bad("the body is one of { description }, { titleId, note }, { titleId, to }, { titleId, remove: true } or "
      + `{ undo: change }, a note or description at most ${MAX_TEXT} characters and to a position, 1 or more`);
  }

  if (ask.kind === "undo") {
    const c = ask.change;
    const undone = c.kind === "move" ? await undoTitleShelfMove(userId, c.move)
      : c.kind === "note" ? await undoTitleShelfNote(userId, c.note)
        : c.kind === "remove" ? await undoTakeOffTitleShelf(userId, c.removal)
          : await undoTitleShelfDescription(userId, c.description);
    if (undone === null) return notFound("no such shelf");
    if (!undone) return NextResponse.json({ error: "Couldn't undo. The shelf has changed since." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }
  const change = ask.kind === "description" ? await saveTitleShelfDescription(userId, shelfId, ask.text)
    : ask.kind === "note" ? await saveTitleShelfNote(userId, shelfId, ask.titleId, ask.text)
      : ask.kind === "remove" ? await takeOffTitleShelf(userId, shelfId, ask.titleId)
        : await moveOnTitleShelf(userId, shelfId, ask.titleId, ask.to);
  if (!change) return notFound(ask.kind === "description" ? "no such shelf" : "no such title on that shelf");
  return NextResponse.json({ ok: true, change });
}

export async function DELETE(_req: Request, { params }: Params) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const shelfId = await shelfOf(params);
  if (!shelfId) return bad("the shelf's id is required");
  const undone = await undoCreateTitleShelf(userId, shelfId);
  if (undone === null) return notFound("no such shelf");
  if (!undone) {
    return NextResponse.json({ error: "Couldn't undo. The shelf now has a title, description or follow." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

type Ask =
  | { kind: "description"; text: string }
  | { kind: "note"; titleId: string; text: string }
  | { kind: "move"; titleId: string; to: number }
  | { kind: "remove"; titleId: string }
  | { kind: "undo"; change: TitleShelfUndo };

/** The write a body asks for, or undefined when it names none, or more than one. */
function parse(b: Record<string, unknown>, shelfId: string): Ask | undefined {
  if (hasOnly(b, "description")) return isText(b.description) ? { kind: "description", text: b.description } : undefined;
  if (hasOnly(b, "titleId", "note")) return isId(b.titleId) && isText(b.note) ? { kind: "note", titleId: b.titleId, text: b.note } : undefined;
  if (hasOnly(b, "titleId", "to")) {
    return isId(b.titleId) && Number.isInteger(b.to) && (b.to as number) >= 1
      ? { kind: "move", titleId: b.titleId, to: b.to as number } : undefined;
  }
  if (hasOnly(b, "titleId", "remove")) return isId(b.titleId) && b.remove === true ? { kind: "remove", titleId: b.titleId } : undefined;
  if (hasOnly(b, "undo")) {
    const change = parseTitleShelfUndo(b.undo, shelfId);
    return change && { kind: "undo", change };
  }
  return undefined;
}

async function shelfOf(params: Params["params"]): Promise<string | null> {
  try {
    const id = decodeURIComponent((await params).id);
    return isId(id) ? id : null;
  } catch {
    return null;
  }
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}
