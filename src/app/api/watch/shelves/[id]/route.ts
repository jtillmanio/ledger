import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import {
  moveOnTitleShelf, saveTitleShelfDescription, saveTitleShelfNote, takeOffTitleShelf, undoCreateTitleShelf,
  undoTakeOffTitleShelf, undoTitleShelfDescription, undoTitleShelfMove, undoTitleShelfNote,
  type TitleShelfDescriptionChange, type TitleShelfMove, type TitleShelfNoteChange, type TitleShelfRemoval,
} from "@/db/title-shelf-writes";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** Longer than any note or description worth keeping; a cap so a runaway paste is refused, not stored. */
const MAX_TEXT = 10_000;
/** More titles than a shelf will hold: a move's order past this is not one. */
const MAX_TITLES = 5_000;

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
  const body = await req.json().catch(() => null);
  const ask = shelfId ? parse(body, shelfId) : undefined;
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
  | { kind: "undo"; change: Undo };

type Undo =
  | { kind: "move"; move: TitleShelfMove }
  | { kind: "note"; note: TitleShelfNoteChange }
  | { kind: "remove"; removal: TitleShelfRemoval }
  | { kind: "description"; description: TitleShelfDescriptionChange };

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
const isText = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_TEXT;
/** A text a change says is stored: NULL, or what a write stores (trimmed, so never empty; at most MAX_TEXT). */
const isStored = (v: unknown): v is string | null => v === null || (isText(v) && v !== "");
const isOrder = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= MAX_TITLES && v.every(isId);
/** A removal's order: `before` names each row once, the title among them, and `after` is `before` without it (empty when it was the only one). */
const isRemoval = (titleId: string, before: string[], after: unknown): after is string[] =>
  Array.isArray(after) && new Set(before).size === before.length && before.includes(titleId)
  && after.length === before.length - 1 && before.filter((id) => id !== titleId).every((id, i) => id === after[i]);
/** The object's keys are exactly these. */
const keys = (o: Record<string, unknown>, ...names: string[]) =>
  Object.keys(o).length === names.length && names.every((k) => k in o);

/** The write a body asks for, or undefined when it names none, or more than one. */
function parse(body: unknown, shelfId: string): Ask | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const b = body as Record<string, unknown>;
  if (keys(b, "description")) return isText(b.description) ? { kind: "description", text: b.description } : undefined;
  if (keys(b, "titleId", "note")) return isId(b.titleId) && isText(b.note) ? { kind: "note", titleId: b.titleId, text: b.note } : undefined;
  if (keys(b, "titleId", "to")) {
    return isId(b.titleId) && Number.isInteger(b.to) && (b.to as number) >= 1
      ? { kind: "move", titleId: b.titleId, to: b.to as number } : undefined;
  }
  if (keys(b, "titleId", "remove")) return isId(b.titleId) && b.remove === true ? { kind: "remove", titleId: b.titleId } : undefined;
  if (keys(b, "undo")) {
    const change = parseUndo(b.undo, shelfId);
    return change && { kind: "undo", change };
  }
  return undefined;
}

/** A write's answer sent back for its undo, on this shelf; undefined for anything else. */
function parseUndo(raw: unknown, shelfId: string): Undo | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const c = raw as Record<string, unknown>;
  if (c.shelfId !== shelfId) return undefined;
  if (keys(c, "shelfId", "titleId", "before", "after")) {
    return isId(c.titleId) && isOrder(c.before) && isOrder(c.after)
      ? { kind: "move", move: { shelfId, titleId: c.titleId, before: c.before, after: c.after } } : undefined;
  }
  if (keys(c, "shelfId", "titleId", "note", "before", "after")) {
    return isId(c.titleId) && isStored(c.note) && isOrder(c.before) && isRemoval(c.titleId, c.before, c.after)
      ? { kind: "remove", removal: { shelfId, titleId: c.titleId, note: c.note, before: c.before, after: c.after } } : undefined;
  }
  if (keys(c, "shelfId", "titleId", "prior", "note")) {
    return isId(c.titleId) && isStored(c.prior) && isStored(c.note)
      ? { kind: "note", note: { shelfId, titleId: c.titleId, prior: c.prior, note: c.note } } : undefined;
  }
  if (keys(c, "shelfId", "prior", "description")) {
    return isStored(c.prior) && isStored(c.description)
      ? { kind: "description", description: { shelfId, prior: c.prior, description: c.description } } : undefined;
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

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}
