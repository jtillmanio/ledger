import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { libraryMatches, wordsPerPage, type LibraryMatch } from "@/db/queries";
import { listHardcover, type HardcoverBook, type ListKind } from "@/lib/hardcover";

export const runtime = "nodejs";

/** Postgres' integer, and GraphQL's `Int`. */
const INT_MAX = 2_147_483_647;

/** A book of the list, with your library's when you have it. */
export type ListedBook = HardcoverBook & { library: LibraryMatch | null };

export type BookListAnswer = {
  /** As `BookSearchAnswer`'s: anything but `ok` lists nothing. */
  status: "ok" | "rate_limited" | "error" | "unconfigured";
  retryIn?: number;
  /** The series' or author's name; null when Hardcover has no such id, or didn't answer. */
  name: string | null;
  /** A series' main books in order; an author's books by year, a missing year last. */
  books: ListedBook[];
  /** A series' novellas and extras. Always empty for an author. */
  extras: ListedBook[];
  /** Hardcover has more than a list shows (200 of a series, an author's 100 most read). */
  more: boolean;
  /** Your words per page: a book's *est words* are its pages times this, as the add will save it. */
  wordsPerPage: number;
};

/** `{ series: id }` or `{ author: id }`, never both, or null. */
function asked(body: unknown): { kind: ListKind; id: number } | null {
  const { series, author } = (body ?? {}) as { series?: unknown; author?: unknown };
  if ((series === undefined) === (author === undefined)) return null;
  const id = series ?? author;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > INT_MAX) return null;
  return { kind: series === undefined ? "author" : "series", id };
}

/**
 * Add books, a whole series or everything by an author (task 5.55, D-250).
 * POST `{ series }` or `{ author }`, the Hardcover id a search result carries
 * (`seriesId`, `authorIds`), sent when you open the list, never while a page
 * loads. One request to Hardcover (`listHardcover`, cached 7 days in
 * `hardcover_cache`, D-62). Each book says whether your library has it, its
 * status and the formats you own. The token stays on the server: no answer
 * carries it.
 *
 * It writes nothing but the cache.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const what = asked(await req.json().catch(() => null));
  if (!what) {
    return NextResponse.json({ error: "send { series } or { author }, one Hardcover id" }, { status: 400 });
  }

  const hc = await listHardcover(what.kind, what.id);
  const { name, books, extras, more } = hc.status === "ok" ? hc : { name: null, books: [], extras: [], more: false };
  const [mine, wpp] = await Promise.all([libraryMatches(userId, [...books, ...extras]), wordsPerPage(userId)]);
  const withLibrary = (b: HardcoverBook): ListedBook => ({ ...b, library: mine.get(b.hardcoverId) ?? null });
  const answer: BookListAnswer = {
    status: hc.status, name, books: books.map(withLibrary), extras: extras.map(withLibrary), more, wordsPerPage: wpp,
  };
  if (hc.status === "rate_limited") answer.retryIn = hc.retryIn;
  return NextResponse.json(answer);
}
