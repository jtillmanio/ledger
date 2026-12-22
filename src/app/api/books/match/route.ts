import { NextResponse } from "next/server";
import { authorSpelling, libraryMatches } from "@/db/queries";
import { apiUserId, unauthorized } from "@/lib/auth";
import { text } from "@/lib/book-add";

export const runtime = "nodejs";

/** Authors a Hardcover result lists, at most. */
const MAX_AUTHORS = 10;

export type BookMatchAnswer = {
  book: { id: string; title: string } | null;
  /** The first author as your library spells them, when that isn't how they were typed: the add uses it. */
  author: string | null;
};

/**
 * Whether a title and author typed over a Hardcover result are a book you have (task 5.56, AC-2): `{ title, authors }`,
 * matched as the add matches them (D-61). `{ book, author }`: the book is yours, or null. It writes nothing and asks nobody else; sent
 * when you finish the edit, never while a page loads.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const title = text(body?.title);
  const authors = Array.isArray(body?.authors) && body.authors.length > 0 && body.authors.length <= MAX_AUTHORS
    ? (body.authors as unknown[]).map(text) : [undefined];
  if (!title || authors.some((a) => !a)) {
    return NextResponse.json({ error: `title and authors are required, 1 to ${MAX_AUTHORS} authors` }, { status: 400 });
  }
  // No book has the Hardcover id 0, so this matches on the name alone.
  const spelled = await authorSpelling(authors[0]!);
  const named = [spelled ?? authors[0]!, ...(authors as string[]).slice(1)];
  const mine = (await libraryMatches(userId, [{ hardcoverId: 0, title, authors: named }])).get(0);
  return NextResponse.json({
    book: mine ? { id: mine.id, title: mine.title } : null, author: spelled !== authors[0] ? spelled : null,
  } satisfies BookMatchAnswer);
}
