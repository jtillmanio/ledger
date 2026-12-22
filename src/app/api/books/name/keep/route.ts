import { NextResponse } from "next/server";
import { keepBookName, unkeepBookName, type NameSource } from "@/db/writes";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import { SOURCES } from "@/lib/source-names";

export const runtime = "nodejs";

/**
 * *Keep mine* (task 5.56, TASK-290, D-251). POST `{ bookId, source: 'hardcover' | 'calibre', title?, author? }` hides what
 * that source calls the book, `title` and `author` being its names as they were shown, at least one of them: a 409,
 * hiding nothing, once the source calls it something else. DELETE `{ bookId, source }` is the undo. A missing book is a 404.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!names(body)) return bad("bookId and source ('hardcover' or 'calibre') are required");
  const { bookId, source, title, author } = body;
  if ((title === undefined && author === undefined) || !isShown(title) || !isShown(author)) {
    return bad("title and author are the source's names as shown, at least one of them");
  }
  const kept = await keepBookName(bookId, source, { title, author });
  if (kept === null) return NextResponse.json({ error: "no such book" }, { status: 404 });
  if (!kept) {
    return NextResponse.json({ error: `${SOURCES[source]}'s name for this book has changed. Check it and choose again.` }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!names(body)) return bad("bookId and source ('hardcover' or 'calibre') are required");
  const back = await unkeepBookName(body.bookId, body.source);
  if (back === null) return NextResponse.json({ error: "no such book" }, { status: 404 });
  if (!back) return NextResponse.json({ error: "Couldn't undo. The name has changed since." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const isShown = (v: unknown): v is string | undefined => v === undefined || (typeof v === "string" && v !== "");

function names(body: Record<string, unknown> | null): body is { bookId: string; source: NameSource; title?: unknown; author?: unknown } {
  return typeof body?.bookId === "string" && body.bookId !== "" && body.bookId.length <= MAX_ID
    && (body.source === "hardcover" || body.source === "calibre");
}
