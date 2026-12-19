import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import { MAX_FIELD } from "@/lib/book-parse";
import {
  addCopy, copyName, OWNED_FORMATS, removeCopy, renameCopy, setOwned, undoCopyChange,
  type BookCopy, type CopyChange, type CopyTaken, type OwnedFormat,
} from "@/db/writes";

export const runtime = "nodejs";

const FORMATS: readonly string[] = OWNED_FORMATS;
/** A copy as a refusal names it, in the mockup's words (`bookdetail`, TASK-278). */
const COPY_OF: Record<OwnedFormat, string> = { physical: "a paper copy", audio: "an audiobook" };
const COPIES_OF: Record<OwnedFormat, string> = { physical: "paper copies", audio: "audiobook copies" };
/** More reads than one copy will have: an undo naming more is not one this route answered. */
const MAX_READS = 1_000;

/**
 * What you own. A copy is on paper or an audiobook, with a name or none (tasks
 * 5.17 and 5.53, D-132, D-249). The ebook is `books.calibre_id` (D-90), never
 * written here.
 *
 * - POST `{ bookId, format, owned }`, the toggle: `owned` true records an
 *   unnamed copy unless the format is owned already, false drops the format's
 *   one copy. Answers `{ prior }`, whether the book had that format before; the
 *   undo POSTs it back as `owned`. Adding a copy, or dropping one that had a
 *   name or that a read names, also answers `{ change }`, and its undo is
 *   PATCH's. 409 for a false with several copies of the format: it can't say which.
 * - POST `{ bookId, format, name }`: *Add a copy*, `name` null or empty for none.
 * - PATCH `{ copyId, name }`: rename it, or take its name off.
 * - PATCH `{ copyId, remove: true }`: remove it. A read that named it stays.
 *
 * The last three answer `{ change }`, which PATCH `{ undo: change }` sends back;
 * 409 when something changed since, and then nothing is changed. A name a copy
 * of that format has already, case and spacing aside, is a 409 that says so and
 * carries it as `name`. 400 for any other body; 404 for a missing or
 * soft-deleted book, or a copy that isn't one you own. Nothing is written on
 * any refusal.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const { bookId, format, owned, name } = (body ?? {}) as Record<string, unknown>;
  if (typeof bookId !== "string" || bookId === "") return bad("bookId is required");
  if (!isFormat(format)) return bad(`format must be one of ${FORMATS.join(", ")}`);
  if (name !== undefined) {
    if (owned !== undefined) return bad("send owned or name, not both");
    if (!isName(name)) return bad(BAD_NAME);
    return answer(await addCopy(bookId, format, name), "no such book");
  }
  if (typeof owned !== "boolean") return bad("owned must be true or false");
  const set = await setOwned(bookId, format, owned);
  if (set === null) return notFound("no such book");
  if ("copies" in set) return conflict(`This book has ${set.copies} ${COPIES_OF[format]}. Remove the one you mean.`);
  return NextResponse.json({ ok: true, ...set });
}

export async function PATCH(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const { copyId, name, remove, undo } = (body ?? {}) as Record<string, unknown>;
  if (undo !== undefined) {
    const change = copyId === undefined && name === undefined && remove === undefined ? parseChange(undo) : null;
    if (!change) return bad("undo is a change this route answered, on its own");
    const undone = await undoCopyChange(userId, change);
    if (undone === null) return notFound("no such copy");
    if (!undone) return conflict("Couldn't undo. This book's copies have changed since.");
    return NextResponse.json({ ok: true });
  }
  if (!isRowId(copyId)) return bad("copyId is a copy's id");
  if (remove !== undefined) {
    if (remove !== true || name !== undefined) return bad("the body is one of { copyId, name }, { copyId, remove: true } or { undo: change }");
    return answer(await removeCopy(copyId), "no such copy");
  }
  if (!isName(name)) return bad(BAD_NAME);
  return answer(await renameCopy(copyId, name), "no such copy");
}

const BAD_NAME = `name is the copy's name, at most ${MAX_FIELD} characters, or null for none`;

const isFormat = (v: unknown): v is OwnedFormat => FORMATS.includes(v as string);
const isName = (v: unknown): v is string | null => v === null || (typeof v === "string" && v.length <= MAX_FIELD);
/** A name as a write stores it: none, or `copyName`'s form. */
const isStored = (v: unknown): v is string | null => isName(v) && copyName(v) === v;
/** A serial id: a Postgres integer, 1 or more. */
const isRowId = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 2_147_483_647;

/** The change a write of these answered, checked whole and rebuilt, so nothing else in it reaches a write. */
function parseChange(v: unknown): CopyChange | null {
  if (typeof v !== "object" || v === null) return null;
  const c = v as Record<string, unknown>;
  if (c.kind === "rename") {
    const { copyId, prior, name } = c;
    return isRowId(copyId) && isStored(prior) && isStored(name) ? { kind: "rename", copyId, prior, name } : null;
  }
  const copy = parseCopy(c.copy);
  if (!copy) return null;
  if (c.kind === "add") return { kind: "add", copy };
  const { reads } = c;
  if (c.kind !== "remove" || !Array.isArray(reads) || reads.length > MAX_READS || !reads.every(isRowId)) return null;
  return { kind: "remove", copy, reads };
}

function parseCopy(v: unknown): BookCopy | null {
  const { id, bookId, format, name } = (v ?? {}) as Record<string, unknown>;
  if (!isRowId(id) || typeof bookId !== "string" || bookId === "" || bookId.length > MAX_ID) return null;
  return isFormat(format) && isStored(name) ? { id, bookId, format, name } : null;
}

function answer(result: CopyChange | CopyTaken | null, gone: string) {
  if (result === null) return notFound(gone);
  if ("taken" in result) {
    const { format, name } = result.taken;
    return NextResponse.json({
      error: `You already have ${COPY_OF[format]} ${name === null ? "with no name" : `called ${name}`}.`, name,
    }, { status: 409 });
  }
  return NextResponse.json({ ok: true, change: result });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 });
}
