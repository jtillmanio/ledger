import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { destinationShapes, MAX_PICKED, MAX_POSITION, parseDestination, text } from "@/lib/book-add";
import { parsePicked } from "@/lib/book-items";
import { MAX_LINES } from "@/lib/book-parse";
import { noteId } from "@/lib/inbox";
import { bookMatches } from "@/db/queries";
import { addBooks, addPicked, AmbiguousSeries, ClosedQuarter, type BookItem } from "@/db/writes";

export const runtime = "nodejs";

/**
 * Add books, *Paste a list* (tasks 1.4, 1.4c). Called only from a tap on Add
 * books, never while a page loads (task 0.9):
 *
 * - POST `{ lines: [{ title, author }], dryRun: true }`: the review's library
 *   check, writing nothing. One answer per line, in order: the same title and
 *   author, or the closest title at similarity ≥ 0.4.
 * - POST `{ items, destination? }`: the confirm, in one transaction. An item is
 *   a line to create, `{ title, author, series, position }`, or `{ use: bookId }`.
 *   The destination is *Add to*'s (Someday when absent), or a format you own,
 *   `{ kind: 'owned', format: 'physical' | 'audio' }` (task 5.17), or a copy you want,
 *   `{ kind: 'want', format }` (task 5.54: an unnamed wanted copy for each book with none of that format, and no
 *   status, a created book's included; an owned add that finds one wanted makes it the owned copy, `got`), or a shelf
 *   the paste makes once for all its lines, `{ kind: 'new_shelf', name }`
 *   (task 5.1; 409 `{ reason: 'taken', error }` when the name is in use; 409 `{ reason: 'closed', error,
 *   period, opensOn }` when it is a quarter not open yet, task 5.34, and 409 `{ reason: 'series', error }` when a
 *   line's series is the name of two of yours and its author doesn't say which, task 5.19, writing nothing). The
 *   answer is what the undo sends back to `DELETE /api/books`.
 * - POST `{ picked, destination?, note? }`: the results checked in Search, added in one step (task 5.55;
 *   `addSeveral` below). A paste never sends `picked`.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);

  if (body && typeof body === "object" && "picked" in body) return addSeveral(userId, body);

  if (body?.dryRun === true) {
    const lines = list(body.lines, (l) => {
      const title = text(l?.title);
      const author = l?.author === null ? null : text(l?.author);
      return title && author !== undefined ? { title, author } : undefined;
    });
    if (!lines) return bad(`lines is a list of 1 to ${MAX_LINES} { title, author } (author may be null)`);
    return NextResponse.json({ answers: await bookMatches(userId, lines) });
  }

  const items = list(body?.items, (i): BookItem | undefined => {
    if (i && typeof i === "object" && "use" in i) {
      const use = text(i.use);
      return use ? { use } : undefined;
    }
    const title = text(i?.title);
    const author = text(i?.author);
    const series = i?.series == null ? null : text(i.series);
    const position = i?.position == null ? null : i.position;
    // series_position is a real: a number past any series' length is a mistake, and past a real's range a 500.
    const okPosition = position === null || (typeof position === "number" && position >= 0 && position <= MAX_POSITION);
    if (!title || !author || series === undefined || !okPosition) return undefined;
    return { title, author, series, position: series ? position : null };
  });
  // A format you own (task 5.17) is a paste's destination: a matched book gets its row, a new one is Unlisted with it.
  // A new shelf (task 5.1) is made once, for every line.
  // A copy you want (task 5.54) is a paste's too: a book you have gets the copy and keeps its status, a new one has none.
  const destination = parseDestination(body?.destination, { owned: true, want: true, newShelf: true });
  if (!items || !destination) {
    return bad(`items is a list of 1 to ${MAX_LINES}: { title, author, series, position } or { use }; `
      + destinationShapes({ owned: true, want: true, newShelf: true }));
  }
  let result: Awaited<ReturnType<typeof addBooks>>;
  try {
    result = await addBooks(userId, items, destination);
  } catch (e) {
    if (e instanceof ClosedQuarter || e instanceof AmbiguousSeries) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
  if (!result.ok) {
    if (result.reason === "taken") {
      // In `POST /api/shelves`'s words: the screen puts it under the name field.
      return NextResponse.json({ reason: "taken", error: `You already have a shelf called ${result.name}.` }, { status: 409 });
    }
    if (result.reason === "wrong-kind") {
      return NextResponse.json({ reason: "wrong-kind", error: "That is a titles shelf. Books go on a book shelf." }, { status: 400 });
    }
    return result.reason === "gone"
      ? NextResponse.json(
        { error: "A matched book is no longer in your library. Review your list and try again.", missing: result.missing },
        { status: 409 })
      : NextResponse.json({ error: "That shelf no longer exists." }, { status: 409 });
  }
  return NextResponse.json(result);
}

/** Every destination *Add to* offers (task 5.55): a format you own or want, *Coming out* and a new shelf too. */
const PICKED_SHAPES = { owned: true, want: true, release: true, newShelf: true } as const;

/**
 * The results checked in Search or a series' or author's list, added in one step (task 5.55, D-250):
 * `{ picked, destination? }`, 1 to MAX_PICKED items, each `{ use: bookId }` or `{ hardcover: { hardcoverId,
 * title, authors, year, pages, coverUrl, series?, position? } }`, with an optional `releaseDate` (*Coming
 * out*'s day for that book, `YYYY-MM-DD` with its `releaseSource`, 'hardcover' or 'hand', or null for *No date yet*;
 * task 5.57). 101 is a 400 that writes nothing. One transaction
 * (`addPicked`); the answer is the undo's entry for `DELETE /api/books`, plus each item's book (`books`) and,
 * to a format you own or want, the books that had it already (`has`). 409s as a paste's, and a library book
 * removed meanwhile is a 409 that names it and writes nothing. `note`, an inbox note's id, resolves that note into the
 * first item's book in the same transaction (task 5.55b); the answer's `note` says it did. Any other `note` is a 400.
 */
async function addSeveral(userId: string, body: Record<string, unknown>) {
  const items = parsePicked(body.picked);
  const destination = parseDestination(body.destination, PICKED_SHAPES);
  const note = body.note == null ? null : noteId(body.note);
  if (note === undefined) return bad("note is an inbox note's id");
  if (!items || !destination) {
    return bad(`picked is a list of 1 to ${MAX_PICKED}: { use } or { hardcover: { hardcoverId, title, authors, year, pages, `
      + "coverUrl, series?, position? } }, each with an optional releaseDate (YYYY-MM-DD with a releaseSource, 'hardcover' or 'hand', or null alone); "
      + destinationShapes(PICKED_SHAPES));
  }
  let result: Awaited<ReturnType<typeof addPicked>>;
  try {
    result = await addPicked(userId, items, destination, note === null ? {} : { note });
  } catch (e) {
    if (e instanceof ClosedQuarter || e instanceof AmbiguousSeries) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
  if (result.ok) return NextResponse.json(result);
  if (result.reason === "taken") {
    return NextResponse.json({ reason: "taken", error: `You already have a shelf called ${result.name}.` }, { status: 409 });
  }
  if (result.reason === "wrong-kind") {
    return NextResponse.json({ reason: "wrong-kind", error: "That is a titles shelf. Books go on a book shelf." }, { status: 400 });
  }
  if (result.reason === "gone") {
    const names = result.missing.map((m) => m.title ?? "A book");
    const which = names.length === 1 ? `${names[0]} is` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are`;
    return NextResponse.json({ error: `${which} no longer in your library. Search again.`, missing: result.missing }, { status: 409 });
  }
  return NextResponse.json({ error: "That shelf no longer exists." }, { status: 409 });
}

/** Every element through `each`, or null if the list or any element is no good. */
function list<T>(raw: unknown, each: (v: Record<string, unknown> | null) => T | undefined): T[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null;
  const out: T[] = [];
  for (const v of raw) {
    const parsed = each(v && typeof v === "object" ? v as Record<string, unknown> : null);
    if (parsed === undefined) return null;
    out.push(parsed);
  }
  return out;
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
