import type { NameDifference } from "@/db/collection-queries";

/**
 * What Calibre or Hardcover calls a book whose title or author you typed (task 5.56, TASK-290, D-251): one line a book
 * and source, for the book's sheet, the Calibre page's list and the Inbox. No database: safe in the browser.
 */

export const SOURCES = { hardcover: "Hardcover", calibre: "Calibre" } as const;

/** One source's names for one book, only the fields that differ from yours: what *Keep mine* hides together. */
export type SourceLine = Pick<NameDifference, "bookId" | "title" | "source"> & { theirs: { title?: string; author?: string } };

/** The differences as one line a book and source, in the order given. */
export function sourceLines(rows: readonly Pick<NameDifference, "bookId" | "title" | "source" | "field" | "theirs">[]): SourceLine[] {
  const lines = new Map<string, SourceLine>();
  for (const { bookId, title, source, field, theirs } of rows) {
    const key = lineKey({ bookId, source });
    const line = lines.get(key) ?? { bookId, title, source, theirs: {} };
    line.theirs[field] = theirs;
    lines.set(key, line);
  }
  return [...lines.values()];
}

export const lineKey = (l: Pick<SourceLine, "bookId" | "source">) => `${l.source}:${l.bookId}`;

/** *Calibre calls this “…”*, with *by …* when the author differs too; an author alone is *Calibre has the author as “…”*. */
export function callsIt({ source, theirs: { title, author } }: Pick<SourceLine, "source" | "theirs">): string {
  if (title === undefined) return `${SOURCES[source]} has the author as “${author}”`;
  return `${SOURCES[source]} calls this “${title}”${author === undefined ? "" : ` by ${author}`}`;
}

/** Where the Inbox's *Book names* row goes: the list on the Calibre page. */
export const NAMES_ID = "named-differently";
export const NAMES_HREF = `/settings/calibre#${NAMES_ID}`;

/**
 * The Inbox's *Book names* row (D-105: a plain fact): how many books, each once however many sources differ, and
 * *2 books are named differently in Calibre*, *in Hardcover*, or *in Calibre or Hardcover* when both have one.
 */
export function namesWaiting(rows: readonly Pick<NameDifference, "bookId" | "source">[]): { books: number; line: string } {
  const books = new Set(rows.map((r) => r.bookId)).size;
  const where = (["calibre", "hardcover"] as const).filter((s) => rows.some((r) => r.source === s)).map((s) => SOURCES[s]).join(" or ");
  return { books, line: `${books.toLocaleString("en-US")} ${books === 1 ? "book is" : "books are"} named differently in ${where}` };
}
