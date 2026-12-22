/**
 * The books checked for one add (task 5.55, D-250), and what *Select all* checks
 * in a series' or author's list. No database: safe in the browser, and testable
 * without a screen.
 */
import type { HardcoverItem } from "@/db/writes";
import type { LibraryMatch } from "@/db/queries";
import type { Target } from "@/lib/book-add";
import type { HardcoverBook } from "@/lib/hardcover";

/** One checked book: what it is called, and what `POST /api/books/bulk` is sent for it. */
export type Chosen = {
  /** `lib:<bookId>` for a book you have, else `hc:<hardcoverId>`: one book checked in two places is one choice. */
  key: string;
  title: string;
  author: string | null;
  item: { use: string } | { hardcover: HardcoverItem };
};

/** *A*, *A and B*, *A, B and C*: every author Hardcover names. */
export const authorList = (names: string[]) =>
  (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** What a checkbox, and a remove button, call a book. */
export const bookName = (title: string, author: string | null) => (author ? `${title} by ${author}` : title);

/** A book your library has. */
export const chosenLibrary = (id: string, title: string, author: string | null): Chosen =>
  ({ key: `lib:${id}`, title, author, item: { use: id } });

/** A Hardcover book, a search's or a list's: yours when it says so, else only the fields the add saves. */
export function chosenOf(book: HardcoverBook & { library?: LibraryMatch | null }): Chosen {
  const author = authorList(book.authors);
  if (book.library) return chosenLibrary(book.library.id, book.title, author);
  const { hardcoverId, title, authors, year, pages, coverUrl, series, position } = book;
  return {
    key: `hc:${hardcoverId}`, title, author,
    item: { hardcover: { hardcoverId, title, authors, year, pages, coverUrl, series, position } },
  };
}

/** Statuses that are no obstacle: an add moves a book out of Unlisted (task 1.21, D-86) and Parked (task 5.15, D-105). */
const MOVABLE = new Set(["unlisted", "parked"]);

/** True when the destination has this book already, so *Select all* leaves it out. */
export function hasAlready(target: Target, library: LibraryMatch | null): boolean {
  if (!library) return false;
  const { status, owned, wanted, shelves, planned, releasing } = library;
  switch (target.kind) {
    case "owned": return owned.includes(target.format);
    case "want": return owned.includes(target.format) || wanted.includes(target.format);
    case "shelf": return shelves.includes(target.shelfId);
    case "someday": return status !== null && !MOVABLE.has(status);
    // A book planned already would get a second plan row.
    case "on_deck":
    case "period": return planned || (status !== null && status !== "to_read" && !MOVABLE.has(status));
    case "release": return status !== null || releasing;
    case "new_shelf": return false;
  }
}

/** Why a book was left as it was, in the destination's words: *3 already owned*. */
export function hadWords(target: Target): string {
  switch (target.kind) {
    case "owned": return "already owned";
    case "want": return "already owned or wanted";
    case "shelf": return `already on ${target.name}`;
    case "someday": return "already listed";
    case "on_deck":
    case "period": return "already planned or started";
    case "release": return "already in your library";
    case "new_shelf": return "already there";
  }
}

/**
 * What *Select all* checks: every book the destination doesn't have, and, for a copy you own, none that isn't
 * out yet (a year after `year`: you can't own it). The two counts are what it left.
 */
export function selectable<T extends { year: number | null; library: LibraryMatch | null }>(
  books: T[], target: Target, year: number,
): { picks: T[]; had: number; unreleased: number } {
  const picks: T[] = [];
  let had = 0;
  let unreleased = 0;
  for (const book of books) {
    if (hasAlready(target, book.library)) had++;
    else if (target.kind === "owned" && book.year !== null && book.year > year) unreleased++;
    else picks.push(book);
  }
  return { picks, had, unreleased };
}
