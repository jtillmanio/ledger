import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_ID, parseReleaseDay } from "@/lib/book-add";
import { removeWanted, swapReleaseDate, undoRemoveWanted, type DatedRelease, type WantedRemoval } from "@/db/writes";

export const runtime = "nodejs";

/**
 * Coming out's *Remove* (task 5.7b, D-185), from a row's `⋯`, never while a page loads.
 *
 * - DELETE `{ bookId }`: *Remove*. The book is soft-deleted (Hard rule 4) and leaves every list; its release
 *   stays. 404, writing nothing, for a book that is not live or not on Coming out; 409 for one that has a status
 *   or a plan row since the page drew, and 409 for one you own or want a copy of (task 5.54).
 * - POST `{ bookId, restore: true }`: its undo, the book back on Coming out. 404 for a book that is not a
 *   removed one (an add has brought it back since); 409 for one something holds.
 * - PATCH `{ bookId, from, to }`: *Use Hardcover's date* (task 5.57), each `{ date, source }`, one typed (`hand`) and
 *   one `hardcover`; its undo sends them the other way round. 404 for a book not on Coming out; 409 for one with a
 *   status since, or when `from` isn't its date now or `to` isn't what Hardcover last said.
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

export async function PATCH(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, from, to } = await body(req);
  const [was, now] = [dated(from), dated(to)];
  if (!isBookId(bookId) || !was || !now || was.source === now.source) {
    return bad("bookId is a book's id; from and to are { date, source }, one hand and one hardcover");
  }
  const done = await swapReleaseDate(userId, bookId, was, now);
  if (done === "changed") return NextResponse.json({ error: "That date has changed since." }, { status: 409 });
  return answer(done, "That book isn't on Coming out any more.");
}

/** A day and its source, or undefined for anything else, no date included. */
function dated(raw: unknown): DatedRelease | undefined {
  const { date, source } = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const day = parseReleaseDay(date, source);
  return day && day.date !== null ? day : undefined;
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
