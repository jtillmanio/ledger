/**
 * What an add's request may name as a book from Search (tasks 1.4f, 5.55), read on the server: a Hardcover
 * result, and the results checked for one add. It imports `COVERS` from `@/lib/hardcover`, which reads the
 * database, so the browser's shapes stay in `@/lib/book-add`.
 */
import { count, MAX_ID, MAX_PAGES, MAX_PICKED, MAX_POSITION, parseReleaseDay, text } from "@/lib/book-add";
import { COVERS } from "@/lib/hardcover";
import type { HardcoverItem, PickedItem } from "@/db/writes";

const YEAR_MAX = 3000;
/** Postgres' integer: `books.hardcover_id`. */
const INT_MAX = 2_147_483_647;
/** Authors a Hardcover result lists, at most. */
const MAX_AUTHORS = 10;
const MAX_COVER = 300;

/**
 * A Hardcover result as the search showed it, or undefined when anything in it is no good. Its `series` and
 * `position` (task 5.55, TASK-285's note) are saved with a book the add creates; a position without a series is
 * dropped. `hardcoverTitle` and `hardcoverAuthor` (task 5.56) are Hardcover's own, sent when `title` or the first of
 * `authors` is one you typed. Every other key the search answered (`subtitle`, `seriesId`, `authorIds`) is ignored.
 */
export function parseHardcover(raw: unknown): HardcoverItem | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const hardcoverId = count(o.hardcoverId, INT_MAX);
  const title = text(o.title);
  const authors = Array.isArray(o.authors) && o.authors.length > 0 && o.authors.length <= MAX_AUTHORS
    ? o.authors.map(text) : [undefined];
  const year = count(o.year, YEAR_MAX);
  const pages = count(o.pages, MAX_PAGES);
  // Only Hardcover's own cover host: the add writes what the search showed, nothing else.
  const coverUrl = o.coverUrl == null ? null
    : typeof o.coverUrl === "string" && o.coverUrl.startsWith(COVERS) && o.coverUrl.length <= MAX_COVER ? o.coverUrl : undefined;
  const series = o.series == null || o.series === "" ? null : text(o.series);
  const position = o.position == null ? null : o.position;
  const theirs = { hardcoverTitle: o.hardcoverTitle, hardcoverAuthor: o.hardcoverAuthor };
  const named: { hardcoverTitle?: string; hardcoverAuthor?: string } = {};
  for (const key of ["hardcoverTitle", "hardcoverAuthor"] as const) {
    if (theirs[key] == null) continue;
    const name = text(theirs[key]);
    if (!name) return undefined;
    named[key] = name;
  }
  // series_position is a real: a number past any series' length is a mistake, and past a real's range a 500.
  const okPosition = position === null || (typeof position === "number" && position >= 0 && position <= MAX_POSITION);
  if (!hardcoverId || !title || authors.some((a) => !a) || year === undefined || pages === undefined
    || coverUrl === undefined || series === undefined || !okPosition) return undefined;
  return {
    hardcoverId, title, authors: authors as string[], year, pages, coverUrl,
    series, position: series ? position as number | null : null, ...named,
  };
}

/**
 * The results checked for one add (task 5.55, D-250): 1 to MAX_PICKED of `{ use: bookId }` (a library book the
 * search or a list showed) or `{ hardcover }`, each with an optional `releaseDate` (a real `YYYY-MM-DD` with
 * its `releaseSource`, or null for *No date yet*; task 5.57), the day *Coming out* gives that book. Null when the list, or any item in it, is no good.
 */
export function parsePicked(raw: unknown): PickedItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_PICKED) return null;
  const out: PickedItem[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") return null;
    const i = v as Record<string, unknown>;
    const release = parseReleaseDay(i.releaseDate, i.releaseSource);
    // Neither key: the destination's day is this book's. One without the other is a mistake.
    if (!release && (i.releaseDate !== undefined || i.releaseSource !== undefined)) return null;
    const dated = release ? { release } : {};
    if ("use" in i) {
      const use = text(i.use);
      if (!use || use.length > MAX_ID) return null;
      out.push({ use, ...dated });
    } else if ("hardcover" in i) {
      const hardcover = parseHardcover(i.hardcover);
      if (!hardcover) return null;
      out.push({ hardcover, ...dated });
    } else return null;
  }
  return out;
}
