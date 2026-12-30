import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { isRowId } from "@/lib/row-id";
import { MAX_FIELD } from "@/lib/book-parse";
import {
  addCopy, gotCopy, isCopyName, isOwnedFormat, OWNED_FORMATS, parseCopyChange, removeCopy, renameCopy, setOwned,
  undoCopyChange, wantCopy, type CopyChange, type CopyTaken, type CopyUnnamed, type OwnedFormat,
} from "@/db/book-copy-writes";

export const runtime = "nodejs";

/** A copy as a refusal names it, in the mockup's words (`bookdetail`, TASK-278). */
const COPY_OF: Record<OwnedFormat, string> = { physical: "a paper copy", audio: "an audiobook" };
const OWN_IT: Record<OwnedFormat, string> = { physical: "own it on paper", audio: "own the audiobook" };
const COPIES_OF: Record<OwnedFormat, string> = { physical: "paper copies", audio: "audiobook copies" };

/**
 * What you own, and what you want (task 5.54). A copy is on paper or an audiobook, with a name or none (tasks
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
 * - POST `{ bookId, format, name, state: "want" }`: *Want it*. 409 for one with no
 *   name when you own the format: it has to say which.
 * - PATCH `{ copyId, got: true }`: *Got it*, a copy you want becomes one you own. A
 *   book with no status becomes Unlisted with it.
 * - PATCH `{ copyId, name }`: rename one you own, or take its name off.
 * - PATCH `{ copyId, remove: true }`: remove it, owned or wanted. A read that named it stays.
 *
 * Owning a format uses up a copy of it you wanted with no name: the toggle and
 * *Add a copy* make it the one you own, as *Got it* does, and *Got it* on a named
 * copy removes it. All but the toggle answer `{ change }`, which PATCH `{ undo: change }` sends back;
 * 409 when something changed since, and then nothing is changed. A name a copy
 * of that format has already, case and spacing aside, is a 409 that says so and
 * carries it as `name`. 400 for any other body; 404 for a missing or
 * soft-deleted book, or a copy that isn't there to act on. Nothing is written on
 * any refusal.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, format, owned, name, state }: Record<string, unknown> = await jsonBody(req);
  if (typeof bookId !== "string" || bookId === "") return bad("bookId is required");
  if (!isOwnedFormat(format)) return bad(`format must be one of ${OWNED_FORMATS.join(", ")}`);
  if (state !== undefined && state !== "want") return bad("state is want, or left out for a copy you own");
  if (name !== undefined) {
    if (owned !== undefined) return bad("send owned or name, not both");
    if (!isCopyName(name)) return bad(BAD_NAME);
    return answer(await (state === "want" ? wantCopy(bookId, format, name) : addCopy(userId, bookId, format, name)), "no such book");
  }
  if (state !== undefined) return bad("a copy you want has a name, null for none");
  if (typeof owned !== "boolean") return bad("owned must be true or false");
  const set = await setOwned(userId, bookId, format, owned);
  if (set === null) return notFound("no such book");
  if ("copies" in set) return conflict(`This book has ${set.copies} ${COPIES_OF[format]}. Remove the one you mean.`);
  return NextResponse.json({ ok: true, ...set });
}

export async function PATCH(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { copyId, name, remove, got, undo }: Record<string, unknown> = await jsonBody(req);
  if (undo !== undefined) {
    const change = [copyId, name, remove, got].every((v) => v === undefined) ? parseCopyChange(undo) : null;
    if (!change) return bad("undo is a change this route answered, on its own");
    const undone = await undoCopyChange(userId, change);
    if (undone === null) return notFound("no such copy");
    if (!undone) return conflict("Couldn't undo. This book's copies have changed since.");
    return NextResponse.json({ ok: true });
  }
  if (!isRowId(copyId)) return bad("copyId is a copy's id");
  if (remove !== undefined || got !== undefined) {
    if ((remove ?? got) !== true || (remove !== undefined && got !== undefined) || name !== undefined) {
      return bad("the body is one of { copyId, name }, { copyId, got: true }, { copyId, remove: true } or { undo: change }");
    }
    return answer(await (got ? gotCopy(userId, copyId) : removeCopy(copyId)), "no such copy");
  }
  if (!isCopyName(name)) return bad(BAD_NAME);
  return answer(await renameCopy(copyId, name), "no such copy");
}

const BAD_NAME = `name is the copy's name, at most ${MAX_FIELD} characters, or null for none`;

function answer(result: CopyChange | CopyTaken | CopyUnnamed | null, gone: string) {
  if (result === null) return notFound(gone);
  if ("unnamed" in result) return conflict(`You already ${OWN_IT[result.unnamed]}. Name the copy you want.`);
  if ("taken" in result) {
    const { format, name, state } = result.taken;
    const which = name === null ? (state === "want" ? "" : " with no name") : ` called ${name}`;
    return NextResponse.json({
      error: `You already ${state === "want" ? "want" : "have"} ${COPY_OF[format]}${which}.`, name,
    }, { status: 409 });
  }
  return NextResponse.json({ ok: true, change: result });
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 });
}
