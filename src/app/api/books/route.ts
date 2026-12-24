import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { count, destinationShapes, MAX_ID, MAX_PAGES, MAX_POSITION, MAX_WORDS, parseDestination, parseReleaseDay, text } from "@/lib/book-add";
import { parseHardcover } from "@/lib/book-items";
import { MAX_LINES } from "@/lib/book-parse";
import { noteId } from "@/lib/inbox";
import { addBook, AmbiguousSeries, ClosedQuarter, undoAddBooks, type AddBookItem, type Dated, type Got, type Restored, type Unparked } from "@/db/writes";
import { isDay } from "@/lib/finish-date";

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
 * - DELETE `{ destination, created, added, statused?, promoted?, unparked?, newShelf?, got?, dates?, restored?, note? }`: that
 *   add's undo, from an add here, a paste or an add of several (`/api/books/bulk`); `dates`, `[{ bookId, date, source? }]`,
 *   the books an add to *Coming out* gave their own day (task 5.55), each checked against it; `restored`,
 *   `[{ bookId, date, source, wasDate, movedOn }]`, the release each book it brought back from *Remove* had, which the
 *   undo writes back (task 5.7c); its
 *   destination may be a format you own (task 5.17, and here task 5.17b) or a copy you want (task 5.54), `got` the
 *   books whose wanted copy the add made owned, `[{ bookId, unlisted }]` (the undo makes it wanted again);
 *   `statused` is the statuses an On deck add wrote (task 1.7), `promoted` the Unlisted books
 *   it moved onto your list (task 1.21), `unparked` the Parked books it moved there
 *   (task 5.15, `[{ bookId, parkedOn }]`: the undo puts back `parked` and the day), `newShelf` that the add made the shelf
 *   (task 5.1), which then goes too. 409 when something changed
 *   since, and then nothing is changed. `note: { id, bookId }` reopens the
 *   note the add resolved.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const item = parseItem(body?.item);
  // *Coming out* (task 5.7) is one book's destination: here, never a paste's. A new shelf (task 5.1) is an add's alone.
  // A format you own (task 5.17b) is a paste's and an add's.
  const destination = parseDestination(body?.destination, ADD_SHAPES);
  const note = body?.note == null ? null : noteId(body.note);
  if (note === undefined) return NextResponse.json({ error: "note is an inbox note's id" }, { status: 400 });
  if (!item || !destination) {
    return NextResponse.json({
      error: "item is { use }, { hardcover: { hardcoverId, title, authors, year, pages, coverUrl, series?, position?, hardcoverTitle?, "
        + "hardcoverAuthor? } } or "
        + "{ hand: { title, author, series, position, pages, words, seriesId? } }; " + destinationShapes(ADD_SHAPES),
    }, { status: 400 });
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
  const body = await req.json().catch(() => null);
  // An add or a paste to a format you own (task 5.17, 5.17b) is undone here, and an add to *Coming out* (task 5.7).
  const destination = parseDestination(body?.destination, { owned: true, want: true, release: true });
  const created = ids(body?.created);
  const added = ids(body?.added);
  const statused = body?.statused === undefined ? [] : ids(body.statused);
  const promoted = body?.promoted === undefined ? [] : ids(body.promoted);
  const unparked = body?.unparked === undefined ? [] : parseUnparked(body.unparked);
  const got = body?.got === undefined ? [] : parseGot(body.got);
  // Several books to Coming out, each on its own day (task 5.55): the undo checks each against its own.
  const dates = body?.dates === undefined ? [] : parseDates(body.dates);
  // What the books the add brought back from *Remove* had in their releases (task 5.7c), written back.
  const restored = body?.restored === undefined ? [] : parseRestored(body.restored);
  // The add made its shelf (task 5.1): the undo removes it too. An undo never names a new shelf itself.
  const newShelf = body?.newShelf === undefined ? false : typeof body.newShelf === "boolean" ? body.newShelf : undefined;
  const note = reopen(body?.note);
  if (!destination || !created || !added || !statused || !promoted || !unparked || !got || !dates || !restored
    || created.length + added.length === 0 || newShelf === undefined || note === undefined) {
    return NextResponse.json({
      error: "destination, and created, added and (if any) statused and promoted: lists of book ids; unparked, if any, "
        + "is a list of { bookId, parkedOn }; got, if any, is a list of { bookId, unlisted }; dates, if any, is a list of "
        + "{ bookId, date, source } (YYYY-MM-DD and 'hardcover' or 'hand', or date: null alone); restored, if any, is a list of "
        + "{ bookId, date, source, wasDate, movedOn } (days or null, wasDate and movedOn both or neither); newShelf, if any, is true or false; note, if any, is { id, bookId }",
    }, { status: 400 });
  }
  const entry = { destination, created, added, statused, promoted, ...(unparked.length && { unparked }), ...(got.length && { got }),
    ...(dates.length && { dates }), ...(restored.length && { restored }), ...(newShelf && { newShelf }) };
  if (!(await undoAddBooks(userId, entry, note ? { note } : {}))) {
    return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

function parseItem(raw: unknown): AddBookItem | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const i = raw as Record<string, unknown>;
  if ("use" in i) {
    const use = text(i.use);
    return use && use.length <= MAX_ID ? { use } : undefined;
  }
  if ("hardcover" in i) {
    // As an add of several reads each of its results (task 5.55), the series and its place included.
    const hardcover = parseHardcover(i.hardcover);
    return hardcover ? { hardcover } : undefined;
  }
  if ("hand" in i) {
    const h = (i.hand ?? {}) as Record<string, unknown>;
    const title = text(h.title);
    const author = text(h.author);
    const series = h.series == null || h.series === "" ? null : text(h.series);
    const position = h.position == null ? null : h.position;
    const okPosition = position === null || (typeof position === "number" && position >= 0 && position <= MAX_POSITION);
    const pages = count(h.pages, MAX_PAGES);
    const words = count(h.words, MAX_WORDS);
    const seriesId = h.seriesId == null ? null : text(h.seriesId);
    if (!title || !author || series === undefined || !okPosition || pages === undefined || words === undefined
      || seriesId === undefined || (seriesId?.length ?? 0) > MAX_ID) return undefined;
    return { hand: {
      title, author, series, position: series ? position as number | null : null, pages, words, ...(seriesId !== null && { seriesId }),
    } };
  }
  return undefined;
}

/** The note an undo reopens: `{ id, bookId }`, null when none, or undefined when malformed. */
function reopen(raw: unknown): { id: number; bookId: string } | null | undefined {
  if (raw == null) return null;
  const n = raw as Record<string, unknown>;
  const id = noteId(n.id);
  const bookId = typeof n.bookId === "string" && n.bookId && n.bookId.length <= MAX_ID ? n.bookId : undefined;
  return id && bookId ? { id, bookId } : undefined;
}

/** A list of book ids, possibly empty, or undefined. */
function ids(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  return raw.every((v) => typeof v === "string" && v.length > 0 && v.length <= MAX_ID) ? raw as string[] : undefined;
}

/** The books an add to a format you own got a wanted copy for (task 5.54): `{ bookId, unlisted }` each, or undefined when malformed. */
function parseGot(raw: unknown): Got[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  const out: Got[] = [];
  for (const v of raw) {
    if (typeof v !== "object" || v === null) return undefined;
    const { bookId, unlisted } = v as Record<string, unknown>;
    if (typeof bookId !== "string" || !bookId || bookId.length > MAX_ID || typeof unlisted !== "boolean") return undefined;
    out.push({ bookId, unlisted });
  }
  return out;
}

/** The books an add to Coming out dated on their own day (task 5.55): `{ bookId, date, source }` each, or `date: null` alone, or undefined when malformed. */
function parseDates(raw: unknown): Dated[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  const out: Dated[] = [];
  for (const v of raw) {
    if (typeof v !== "object" || v === null) return undefined;
    const { bookId, date, source } = v as Record<string, unknown>;
    const day = parseReleaseDay(date, source);
    if (typeof bookId !== "string" || !bookId || bookId.length > MAX_ID || !day) return undefined;
    out.push({ bookId, ...day });
  }
  return out;
}

/**
 * The releases the books an add brought back from *Remove* had (task 5.7c), or undefined when malformed: a real day or
 * null, a source only with a day, and the last move's two days both or neither, as `releases`' CHECKs hold them.
 */
function parseRestored(raw: unknown): Restored[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  const out: Restored[] = [];
  for (const v of raw) {
    if (typeof v !== "object" || v === null) return undefined;
    const { bookId, date, source, wasDate, movedOn } = v as Record<string, unknown>;
    if (typeof bookId !== "string" || !bookId || bookId.length > MAX_ID) return undefined;
    if (!(date === null || isDay(date))) return undefined;
    if (!(source === null || (date !== null && (source === "hardcover" || source === "hand")))) return undefined;
    if (wasDate === null && movedOn === null) out.push({ bookId, date, source, wasDate, movedOn });
    else if (isDay(wasDate) && isDay(movedOn)) out.push({ bookId, date, source, wasDate, movedOn });
    else return undefined;
  }
  return out;
}

/** The Parked books an add unparked (task 5.15): `{ bookId, parkedOn }` each, a real day, or undefined when malformed. */
function parseUnparked(raw: unknown): Unparked[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return undefined;
  const out: Unparked[] = [];
  for (const v of raw) {
    if (typeof v !== "object" || v === null) return undefined;
    const { bookId, parkedOn } = v as Record<string, unknown>;
    if (typeof bookId !== "string" || !bookId || bookId.length > MAX_ID || !isDay(parkedOn)) return undefined;
    out.push({ bookId, parkedOn });
  }
  return out;
}
