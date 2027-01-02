import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { destinationShapes, MAX_ID, parseDestination } from "@/lib/book-add";
import { noteId } from "@/lib/inbox";
import { undoAddBooks } from "@/db/book-add-undo";
import { addBook, AmbiguousSeries, parseAddBookItem, parseAddedEntry } from "@/db/book-add-writes";
import { ClosedQuarter } from "@/db/plan-writes";

export const runtime = "nodejs";

/** What an add may name: a format you own (task 5.17b), a copy you want (task 5.54), *Coming out* (task 5.7) and a new shelf (task 5.1) too. */
const ADD_SHAPES = { owned: true, want: true, release: true, newShelf: true } as const;

/**
 * Add one book to a destination (task 1.4c, 1.4f; data model 2.15), from a
 * tap on Add books, never while a page loads (task 0.9).
 *
 * - POST `{ item, destination? }`: an item is `{ use: bookId }` (a library
 *   book the search listed), `{ hardcover: { hardcoverId, title, authors,
 *   year, pages, coverUrl, series?, position?, hardcoverTitle?,
 *   hardcoverAuthor? } }` (a created book keeps its series, task 5.55, and
 *   the name you typed over Hardcover's, sent beside it, task 5.56) or `{ hand: { title, author, series, position,
 *   pages, words, seriesId? } }` (`seriesId` is the series a gap row's link named, task 5.19: used when a series has
 *   it under that name, else the name decides). The destination is *Add to*'s, Someday when absent, or
 *   a shelf the add makes, `{ kind: 'new_shelf', name }` (*New shelf…*, task
 *   5.1). One transaction; the answer says whether the book was reused, and is
 *   what the undo sends back. *Coming out* is `{ kind: 'release', date, source }`, a real
 *   `YYYY-MM-DD` and where it came from, 'hardcover' or 'hand' (task 5.57), or `date: null` alone for *no date yet*
 *   (task 5.7); neither is a 400. `note`, an inbox note's id,
 *   resolves that note into the book in the same transaction (task 1.4b); the
 *   answer's `note` says it did. A format you own, `{ kind: 'owned', format }`
 *   (*Physical copy*, *Audiobook*; task 5.17b), writes that format's row: a
 *   library book keeps its status, a created one is Unlisted (D-152). A copy you want, `{ kind: 'want', format }`
 *   (*Want on paper*, *Want the audiobook*; task 5.54, D-249), writes an unnamed wanted copy and no status, a
 *   created book's included; a book with a copy of that format, owned or wanted, is left as it is, and the answer's
 *   `has` ('own' or 'want') says which. An add to a format you own that finds the book's unnamed copy wanted makes it
 *   the one you own, and the answer's `got` names the book. 409 `{ reason: 'taken', error }` when a new
 *   shelf's name is in use; 409 `{ reason: 'closed', error, period, opensOn }` when the destination is a
 *   quarter not open yet (task 5.34, D-210), and then nothing is written, not even a book typed by hand; 409
 *   `{ reason: 'series', error }` when two series have the name given and the author doesn't say which (task 5.19),
 *   writing nothing either.
 * - DELETE `{ destination, created, added, statused?, promoted?, unparked?, moved?, newShelf?, got?, dates?, restored?, note? }`: that
 *   add's undo, from an add here, a paste or an add of several (`/api/books/bulk`); `dates`, `[{ bookId, date, source? }]`,
 *   the books an add to *Coming out* gave their own day (task 5.55), each checked against it; `restored`,
 *   `[{ bookId, date, source, wasDate, movedOn }]`, the release each book it brought back from *Remove* had, which the
 *   undo writes back (task 5.7c); its
 *   destination may be a format you own (task 5.17, and here task 5.17b) or a copy you want (task 5.54), `got` the
 *   books whose wanted copy the add made owned, `[{ bookId, unlisted }]` (the undo makes it wanted again);
 *   `statused` is the statuses an On deck add wrote (task 1.7), `promoted` the Unlisted books
 *   it moved onto your list (task 1.21), `unparked` the Parked books it moved there
 *   (task 5.15, `[{ bookId, parkedOn }]`: the undo puts back `parked` and the day), `moved` the planned
 *   books it moved, `[{ bookId, prior: [{ period, ordinal, reread?, addedAt? }] }]`, each with the plan rows the undo puts back (D-300), `newShelf` that the add made the shelf
 *   (task 5.1), which then goes too. 409 when something changed
 *   since, and then nothing is changed. `note: { id, bookId }` reopens the
 *   note the add resolved.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await jsonBody(req);
  const item = parseAddBookItem(body.item);
  // *Coming out* (task 5.7) is one book's destination: here, never a paste's. A new shelf (task 5.1) is an add's alone.
  // A format you own (task 5.17b) is a paste's and an add's.
  const destination = parseDestination(body.destination, ADD_SHAPES);
  const note = body.note == null ? null : noteId(body.note);
  if (note === undefined) return bad("note is an inbox note's id");
  if (!item || !destination) {
    return bad("item is { use }, { hardcover: { hardcoverId, title, authors, year, pages, coverUrl, series?, position?, hardcoverTitle?, "
      + "hardcoverAuthor? } } or "
      + "{ hand: { title, author, series, position, pages, words, seriesId? } }; " + destinationShapes(ADD_SHAPES));
  }
  let result: Awaited<ReturnType<typeof addBook>>;
  try {
    result = await addBook(userId, item, destination, note === null ? {} : { note });
  } catch (e) {
    if (e instanceof ClosedQuarter || e instanceof AmbiguousSeries) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
  if (!result.ok) {
    // A new shelf's name in use (task 5.1), in `POST /api/shelves`'s words: the screen puts it under the name field.
    if (result.reason === "taken") {
      return NextResponse.json({ reason: "taken", error: `You already have a shelf called ${result.name}.` }, { status: 409 });
    }
    // A titles shelf holds titles, never books (task 8.6): not a shelf that is gone, so a 400, not a 409.
    if (result.reason === "wrong-kind") {
      return NextResponse.json({ reason: "wrong-kind", error: "That is a titles shelf. Books go on a book shelf." }, { status: 400 });
    }
    return NextResponse.json({
      error: result.reason === "gone"
        ? "That book is no longer in your library. Search again."
        : "That shelf no longer exists.",
    }, { status: 409 });
  }
  return NextResponse.json(result);
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await jsonBody(req);
  const entry = parseAddedEntry(body);
  const note = reopen(body.note);
  if (!entry || note === undefined) {
    return bad("destination, and created, added and (if any) statused and promoted: lists of book ids; unparked, if any, "
      + "is a list of { bookId, parkedOn }; moved, if any, is a list of { bookId, prior }, prior the plan rows it left "
      + "({ period, ordinal, reread, addedAt }); got, if any, is a list of { bookId, unlisted }; dates, if any, is a list of "
      + "{ bookId, date, source } (YYYY-MM-DD and 'hardcover' or 'hand', or date: null alone); restored, if any, is a list of "
      + "{ bookId, date, source, wasDate, movedOn } (days or null, wasDate and movedOn both or neither); newShelf, if any, is true or false; note, if any, is { id, bookId }");
  }
  if (!(await undoAddBooks(userId, entry, note ? { note } : {}))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

/** The note an undo reopens: `{ id, bookId }`, null when none, or undefined when malformed. */
function reopen(raw: unknown): { id: number; bookId: string } | null | undefined {
  if (raw == null) return null;
  const n = raw as Record<string, unknown>;
  const id = noteId(n.id);
  const bookId = typeof n.bookId === "string" && n.bookId && n.bookId.length <= MAX_ID ? n.bookId : undefined;
  return id && bookId ? { id, bookId } : undefined;
}
