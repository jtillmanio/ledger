import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { librarySearch, type LibraryHit } from "@/db/book-add-queries";
import { wordsPerPage } from "@/db/shared-queries";
import { searchHardcover, type HardcoverBook } from "@/lib/hardcover";

export const runtime = "nodejs";

const MAX_QUERY = 200;

export type BookSearchAnswer = {
  query: string;
  /**
   * `ok`; `rate_limited` with `retryIn` seconds; `error`, Hardcover didn't
   * answer; `unconfigured`, there is no `HARDCOVER_API_TOKEN`, so only your
   * library was searched.
   */
  status: "ok" | "rate_limited" | "error" | "unconfigured";
  retryIn?: number;
  /** Your library's books, listed first. */
  library: LibraryHit[];
  /** What only Hardcover has, most readers first. */
  hardcover: HardcoverBook[];
  /**
   * The series and authors this search's own Hardcover results name (task 5.55, TASK-287): what
   * *Whole series* and *Everything by* open. Empty unless `status` is `ok`.
   */
  offers: Offers;
  /** Your words per page: a result's *est 277k words* is its pages times this, as the add will save it. */
  wordsPerPage: number;
};

const pair = (title: string, author: string | null) => `${title.toLowerCase()}\n${(author ?? "").toLowerCase()}`;

type Named = { id: number; name: string };
export type Offers = { series: Named[]; authors: Named[] };

/** At most this many series, and this many authors, are offered above the results. */
const OFFERED = 2;

/** The names with an id, most often named first; equal counts keep the results' order (the sort is stable). */
function mostNamed(all: { id: number | null; name: string | null }[]): Named[] {
  const seen = new Map<number, Named & { n: number }>();
  for (const { id, name } of all) {
    if (id === null || !name) continue;
    const one = seen.get(id);
    if (one) one.n++;
    else seen.set(id, { id, name, n: 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, OFFERED).map(({ id, name }) => ({ id, name }));
}

/** From every book the search found, the ones you have included: a series you mostly own is still offered. No request. */
const offersOf = (found: HardcoverBook[]): Offers => ({
  series: mostNamed(found.map((b) => ({ id: b.seriesId, name: b.series }))),
  authors: mostNamed(found.flatMap((b) => b.authors.map((name, i) => ({ id: b.authorIds[i] ?? null, name })))),
});

/**
 * Add books, *Search* (task 1.4c, 1.4f; data model 2.15). POST `{ q }`, sent
 * when the user submits or pauses typing (task 1.22, D-84), never while a page
 * loads (task 0.9): your
 * library first, then Hardcover (`src/lib/hardcover.ts`, cached in
 * `hardcover_cache`, D-62, D-94). A Hardcover book your library already holds
 * (by `hardcover_id`, or by its title and any of its authors, D-61) is listed
 * as your book, not a second copy. When Hardcover is busy, fails or isn't set
 * up, your library's books still come back. The token stays on the server: no
 * answer carries it.
 *
 * It writes nothing but the cache: the add is `POST /api/books`.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await jsonBody(req);
  const q = typeof body.q === "string" ? body.q.trim() : "";
  if (!q || q.length > MAX_QUERY) return bad(`q is a search of 1 to ${MAX_QUERY} characters`);

  const hc = await searchHardcover(q);
  const found = hc.status === "ok" ? hc.books : [];
  const pairs = found.flatMap((b) => b.authors.map((author) => ({ title: b.title, author })));
  const [library, wpp] = await Promise.all([
    librarySearch(userId, q, {
      hardcoverIds: found.map((b) => b.hardcoverId),
      titles: pairs.map((p) => p.title), authors: pairs.map((p) => p.author),
    }),
    wordsPerPage(userId),
  ]);

  const ids = new Set(library.flatMap((b) => (b.hardcover_id ? [b.hardcover_id] : [])));
  const held = new Set(library.map((b) => pair(b.title, b.author)));
  const answer: BookSearchAnswer = {
    query: q, status: hc.status, library, wordsPerPage: wpp, offers: offersOf(found),
    hardcover: found.filter((b) => !ids.has(b.hardcoverId) && !b.authors.some((a) => held.has(pair(b.title, a)))),
  };
  if (hc.status === "rate_limited") answer.retryIn = hc.retryIn;
  return NextResponse.json(answer);
}
