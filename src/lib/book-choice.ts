/**
 * The books checked for one add (task 5.55, D-250), and what *Select all* checks
 * in a series' or author's list. No database: safe in the browser, and testable
 * without a screen.
 */
import type { HardcoverItem } from "@/db/book-add-writes";
import type { LibraryMatch } from "@/db/book-add-queries";
import type { Target } from "@/lib/book-add";
import type { HardcoverBook } from "@/lib/hardcover";

/** One checked book: what it is called, and what `POST /api/books/bulk` is sent for it. */
export type Chosen = {
  /** `lib:<bookId>` for a book you have, else `hc:<hardcoverId>`: one book checked in two places is one choice. */
  key: string;
  title: string;
  author: string | null;
  item: { use: string } | { hardcover: HardcoverItem };
  /** Hardcover's release date for it, when it showed one (task 5.57): *Coming out*'s, until you choose another. */
  releaseDate?: string;
};

/** *A*, *A and B*, *A, B and C*: every author Hardcover names. */
export const authorList = (names: string[]) =>
  (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** What a checkbox, and a remove button, call a book. */
export const bookName = (title: string, author: string | null) => (author ? `${title} by ${author}` : title);

/** A book your library has. */
export const chosenLibrary = (id: string, title: string, author: string | null): Chosen =>
  ({ key: `lib:${id}`, title, author, item: { use: id } });

/** A title and author you typed over a Hardcover result's (task 5.56), and the book you have by that name, if any. */
export type TypedName = {
  title: string; author: string; mine: { id: string; title: string } | null;
  /** The author is your library's spelling of Hardcover's, not one you typed: nothing of theirs is kept beside it. */
  spelling?: boolean;
};

/** A Hardcover result with, once you typed over it, Hardcover's own title or first author kept beside yours. */
export type NamedBook = HardcoverBook & Pick<HardcoverItem, "hardcoverTitle" | "hardcoverAuthor">;

/**
 * A Hardcover result under the title and author you typed (task 5.56, D-251). A field that is Hardcover's again is not
 * yours, so nothing is kept beside it. Safe to apply twice: it always starts from Hardcover's own.
 */
export function renamed<T extends HardcoverItem>(book: T, name: Pick<TypedName, "title" | "author" | "spelling"> | undefined): T {
  if (!name) return book;
  const theirs = { title: book.hardcoverTitle ?? book.title, author: book.hardcoverAuthor ?? book.authors[0] };
  const out: T = { ...book, title: name.title, authors: [name.author, ...book.authors.slice(1)] };
  delete out.hardcoverTitle;
  delete out.hardcoverAuthor;
  if (name.title !== theirs.title) out.hardcoverTitle = theirs.title;
  if (name.author !== theirs.author && !name.spelling) out.hardcoverAuthor = theirs.author;
  return out;
}

/** A checked Hardcover book under your name for it; any other choice as it is. */
export function renamedChoice(c: Chosen, name: Pick<TypedName, "title" | "author" | "spelling"> | undefined): Chosen {
  if (!name || !("hardcover" in c.item)) return c;
  const hardcover = renamed(c.item.hardcover, name);
  return { ...c, title: hardcover.title, author: authorList(hardcover.authors), item: { hardcover } };
}

/**
 * The fields of a Hardcover book an add saves, its series and place among them: one builder for a result's own button and
 * the checked books' bar, so both save the same (task 5.55b).
 */
export function hardcoverItem(book: NamedBook): HardcoverItem {
  const { hardcoverId, title, authors, year, pages, coverUrl, series, position, hardcoverTitle, hardcoverAuthor } = book;
  return {
    hardcoverId, title, authors, year, pages, coverUrl, series, position,
    ...(hardcoverTitle !== undefined && { hardcoverTitle }), ...(hardcoverAuthor !== undefined && { hardcoverAuthor }),
  };
}

/** A Hardcover book, a search's or a list's: yours when it says so, else only the fields the add saves. */
export function chosenOf(book: NamedBook & { library?: LibraryMatch | null }): Chosen {
  const author = authorList(book.authors);
  const dated = book.releaseDate ? { releaseDate: book.releaseDate } : {};
  if (book.library) return { ...chosenLibrary(book.library.id, book.title, author), ...dated };
  return { key: `hc:${book.hardcoverId}`, title: book.title, author, ...dated, item: { hardcover: hardcoverItem(book) } };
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
