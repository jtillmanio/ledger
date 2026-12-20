import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID } from "@/lib/book-add";
import { removeWanted, undoRemoveWanted, type WantedRemoval } from "@/db/writes";

export const runtime = "nodejs";

/**
 * Coming out's *Remove* (task 5.7b, D-185), from a row's `⋯`, never while a page loads.
 *
 * - DELETE `{ bookId }`: *Remove*. The book is soft-deleted (Hard rule 4) and leaves every list; its release
 *   stays. 404, writing nothing, for a book that is not live or not on Coming out; 409 for one that has a status
 *   or a plan row since the page drew, and 409 for one you own or want a copy of (task 5.54).
 * - POST `{ bookId, restore: true }`: its undo, the book back on Coming out. 404 for a book that is not a
 *   removed one (an add has brought it back since); 409 for one something holds.
 *
 * 400 for a malformed body, writing nothing.
 */
export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId } = await body(req);
  if (!isBookId(bookId)) return bad("bookId is a book's id");
  return answer(await removeWanted(userId, bookId), "That book isn't on Coming out any more.");
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, restore } = await body(req);
  if (!isBookId(bookId) || restore !== true) return bad("bookId is a book's id, and restore is true");
  return answer(await undoRemoveWanted(userId, bookId), "That book is back already.");
}

function answer(done: WantedRemoval, gone: string) {
  if (done === "gone") return NextResponse.json({ error: gone }, { status: 404 });
  if (done === "held") {
    return NextResponse.json({ error: "That book is on your list now." }, { status: 409 });
  }
  if (done === "copies") {
    return NextResponse.json({ error: "You own or want a copy of that book." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await req.json();
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const isBookId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
