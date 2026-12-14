import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import { MAX_FIELD } from "@/lib/book-parse";
import { titleShelves } from "@/db/watch-queries";
import { shelfName } from "@/db/writes";
import { addTitlesToShelf, createTitleShelf, undoAddTitles, type TitleShelfAddChange } from "@/db/title-shelf-writes";

export const runtime = "nodejs";

/** More titles than one add will take: a list or an undo past this is not one a screen sends. */
const MAX_TITLES = 5_000;

/**
 * Your title shelves, for *Add these to a shelf…* (task 8.6, TASK-201). Asked when you open the picker, never
 * while a page loads (task 0.9): `{ shelves: [{ id, name, titles }] }`, by name, `titles` the live titles on it.
 */
export async function GET() {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  return NextResponse.json({ shelves: await titleShelves(userId) });
}

/**
 * Title shelves (task 8.6, TASK-201; F-34, D-159). A shelf holds films and shows, never books.
 *
 * - POST `{ name }`: *+ New shelf*, an empty title shelf. Answers `{ ok, shelf: { id, name } }`; its undo is
 *   `DELETE /api/watch/shelves/<id>`. A name one of your title shelves has already, case and spacing aside, is a
 *   409 that says so, and nothing is written.
 * - POST `{ titleIds, shelfId }` or `{ titleIds, newShelf }`: *Add these to a shelf…*. `titleIds` is the list as
 *   it shows, in its order, 1 to MAX_TITLES; they go onto the end of the shelf (or a new one) in that order, in
 *   one write. A title already there records no second row and an id that is no live title is skipped. Answers
 *   `{ ok, change, already, gone }`; `change` is what `PATCH { undo: change }` sends back. 404 when the shelf is
 *   missing, another reader's or deleted; 400 `{ reason: 'wrong-kind' }` when it is one of your book shelves;
 *   409 `{ reason: 'taken' }` when a new shelf's name is in use. Nothing is written on any refusal.
 * - PATCH `{ undo: change }`: *Add these*'s undo: its rows go and the rest close up, and a shelf it made goes
 *   with them. 409, changing nothing, once a row it added has gone or been annotated, or a shelf it made is no
 *   longer bare; 404 when the shelf isn't one of your title shelves.
 *
 * 400 for a body that is none of these.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const ask = parse(body);
  if (!ask) return bad();

  if (ask.kind === "create") {
    const made = await createTitleShelf(userId, ask.name);
    if (!made.ok) return taken(made.name);
    return NextResponse.json(made);
  }
  const res = await addTitlesToShelf(userId, ask.to, ask.titleIds);
  if (!res.ok) {
    if (res.reason === "taken") return taken(res.name);
    if (res.reason === "wrong-kind") {
      return NextResponse.json({ reason: "wrong-kind", error: "That is a book shelf. Titles go on a title shelf." }, { status: 400 });
    }
    return NextResponse.json({ error: "No such shelf." }, { status: 404 });
  }
  const { ok, already, gone, ...change } = res;
  return NextResponse.json({ ok, change, already, gone });
}

export async function PATCH(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const change = isRecord(body) && Object.keys(body).length === 1 ? parseChange(body.undo) : undefined;
  if (!change) return bad();
  const undone = await undoAddTitles(userId, change);
  if (undone === null) return NextResponse.json({ error: "No such shelf." }, { status: 404 });
  if (!undone) {
    return NextResponse.json({ error: "Couldn't undo. The shelf has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

type Ask =
  | { kind: "create"; name: string }
  | { kind: "add"; titleIds: string[]; to: { shelfId: string } | { newShelf: string } };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_TITLES && v.every(isId);
/** The object's keys are exactly these. */
const keys = (o: Record<string, unknown>, ...names: string[]) =>
  Object.keys(o).length === names.length && names.every((k) => k in o);
/** A shelf's name as the write stores it, 1 to MAX_FIELD characters, or "". */
const named = (v: unknown) => {
  const name = typeof v === "string" ? shelfName(v) : "";
  return name.length <= MAX_FIELD ? name : "";
};

function parse(body: unknown): Ask | undefined {
  if (!isRecord(body)) return undefined;
  if (keys(body, "name")) {
    const name = named(body.name);
    return name ? { kind: "create", name } : undefined;
  }
  if (keys(body, "titleIds", "shelfId")) {
    return ids(body.titleIds) && body.titleIds.length > 0 && isId(body.shelfId)
      ? { kind: "add", titleIds: body.titleIds, to: { shelfId: body.shelfId } } : undefined;
  }
  if (keys(body, "titleIds", "newShelf")) {
    const name = named(body.newShelf);
    return ids(body.titleIds) && body.titleIds.length > 0 && name
      ? { kind: "add", titleIds: body.titleIds, to: { newShelf: name } } : undefined;
  }
  return undefined;
}

/** An add's change as it was answered, on any shelf; undefined for anything else. */
function parseChange(raw: unknown): TitleShelfAddChange | undefined {
  if (!isRecord(raw) || !keys(raw, "shelfId", "name", "created", "added")) return undefined;
  return isId(raw.shelfId) && typeof raw.name === "string" && raw.name.length <= MAX_FIELD
    && typeof raw.created === "boolean" && ids(raw.added)
    ? { shelfId: raw.shelfId, name: raw.name, created: raw.created, added: raw.added } : undefined;
}

function taken(name: string) {
  return NextResponse.json({ reason: "taken", error: `You already have a shelf called ${name}.` }, { status: 409 });
}

function bad() {
  return NextResponse.json({
    error: `the body is { name } (1 to ${MAX_FIELD} characters), { titleIds, shelfId } or { titleIds, newShelf }, `
      + `1 to ${MAX_TITLES} ids, or { undo: change }`,
  }, { status: 400 });
}
