import { NextResponse } from "next/server";
import { setBookName, undoBookName, useSourceName as takeSourceName, type BookName, type NameChange } from "@/db/writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import { MAX_FIELD } from "@/lib/book-parse";

export const runtime = "nodejs";

const REQUIRED = { title: "Title is required", author: "Author is required" } as const;

/**
 * A book's own title or author (task 5.56, D-251), from its sheet. POST `{ bookId, title?, author? }` stores the name
 * as yours; `{ bookId, use: 'hardcover' | 'calibre', field: 'title' | 'author' | 'both' }` takes that source's name back. Answers
 * `{ change }`, which DELETE sends back to undo it; null when the name was already that. An empty title or author is a
 * 400 with its `field`; the book's own author spelled another way is a 409 with `field: 'author'`; a title and author another book has is a 409 `{ reason: 'taken', error, bookId }` (D-61); a
 * source with nothing to take, or none because the book is gone, is a 409; a missing book is otherwise a 404. A refusal writes nothing.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const bookId = body?.bookId;
  if (!body || !isId(bookId)) return bad("bookId is required");

  if ("use" in body) {
    const { use, field } = body;
    if ((use !== "hardcover" && use !== "calibre") || (field !== "title" && field !== "author" && field !== "both")) {
      return bad("use is 'hardcover' or 'calibre', and field 'title', 'author' or 'both'");
    }
    const taken = await takeSourceName(bookId, use, field);
    if (!taken) return NextResponse.json({ error: "There is no name to take. The book has changed since." }, { status: 409 });
    return "taken" in taken ? inUse(taken.taken) : NextResponse.json({ ok: true, change: taken });
  }

  const { title, author } = body;
  if ((title === undefined && author === undefined) || !isName(title) || !isName(author)) {
    return bad(`title and author are text of at most ${MAX_FIELD} characters, at least one of them`);
  }
  // An author's id is their name's slug, and every name with nothing for one shares `unknown`: two such authors would be one.
  if (author?.trim() && !/[a-z0-9]/i.test(author.normalize("NFKD"))) {
    return NextResponse.json({ error: "The author needs a letter from A to Z or a number", field: "author" }, { status: 400 });
  }
  const res = await setBookName(bookId, { title, author });
  if (!res) return NextResponse.json({ error: "no such book" }, { status: 404 });
  if ("empty" in res) return NextResponse.json({ error: REQUIRED[res.empty], field: res.empty }, { status: 400 });
  if ("spelled" in res) {
    return NextResponse.json({ error: `This author is in your library as ${res.spelled}`, field: "author" }, { status: 409 });
  }
  if ("taken" in res) return inUse(res.taken);
  return NextResponse.json({ ok: true, change: "same" in res ? null : res });
}

/** A name write's undo: `{ change }` as the POST answered it. 409, changing nothing, once the name has changed since. */
export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const change = parseChange((await req.json().catch(() => null))?.change);
  if (!change) return bad("change is a name write's answer");
  const undone = await undoBookName(change);
  if (undone === null) return NextResponse.json({ error: "no such book" }, { status: 404 });
  if (!undone) return NextResponse.json({ error: "Couldn't undo. The name has changed since." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

const inUse = ({ bookId, title }: { bookId: string; title: string }) =>
  NextResponse.json({ reason: "taken", error: `You already have ${title} by this author`, bookId }, { status: 409 });

const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_ID;
const isName = (v: unknown): v is string | undefined => v === undefined || (typeof v === "string" && v.length <= MAX_FIELD);

/** The undo's token, read field by field: only what `undoBookName` writes back. Null when anything in it is no good. */
function parseChange(raw: unknown): NameChange | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { bookId, prior, now } = raw as Record<string, unknown>;
  const before = parseBookName(prior);
  const after = parseBookName(now);
  return isId(bookId) && before && after ? { bookId, prior: before, now: after } : null;
}

/** The title is capped only by what a book may already hold: a loaded one can be longer than a typed one. */
function parseBookName(raw: unknown): BookName | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { title, authorId, titleByHand, authorByHand } = raw as Record<string, unknown>;
  if (typeof title !== "string" || title === "" || !(authorId === null || isId(authorId))) return null;
  if (typeof titleByHand !== "boolean" || typeof authorByHand !== "boolean") return null;
  return { title, authorId, titleByHand, authorByHand };
}
