/**
 * The *Paste a list* review for books (task 1.4): what each pasted line will
 * do, why, and what is still yours to decide, before anything is written. Pure,
 * like the issue review: the screen hands it the parsed lines, what the
 * library check answered and the choices so far, and gets back the rows the
 * shared `ReviewTable` draws, the writes, and the real count.
 *
 * Only the same title and author is the same book (D-25). A title within
 * `pg_trgm` similarity 0.4 of a book you have is flagged with that book and
 * defaults to *Create new*: nothing is merged without your *Use that*. A new
 * book lands at Someday (D-37); a book you have keeps the status it has, except
 * an Unlisted one, which joins Someday as a book with no status does (task 1.21).
 *
 * To a format you own (`owned`, task 5.17) a book you have is marked owned
 * whatever its status, and a new one is created Unlisted (D-152). A book that
 * owns that format already is *already owned*: skipped, and not counted, so
 * *Add N books* counts only the rows the paste writes (task 5.17b).
 *
 * To a copy you want (`want`, task 5.54) a book you have gets that format's wanted copy whatever its status, and a
 * new one is created with no status. A book that owns the format (*already owned*) or wants it, under any name
 * (*already wanted*), is skipped and not counted.
 */
import type { OwnedFormat } from "@/db/writes";
import { bookKey, type BookCells, type BookLine } from "./book-parse";
import type { Group, Option } from "./bulk-review";

/**
 * A library book, as the check names it. `status` is yours, null when it has none; `owned` the formats you own it
 * in (task 5.17b), none when absent.
 */
export type LibraryBook = {
  bookId: string; title: string; author: string | null; status: string | null; owned?: OwnedFormat[];
  /** The formats you want it in, under any name (task 5.54). */
  wanted?: OwnedFormat[];
};

/** What the library check said about one title and author. */
export type BookAnswer = {
  /** The same title and author. */
  match: LibraryBook | null;
  /** Otherwise, the closest title at similarity ≥ 0.4. */
  near: (LibraryBook & { similarity: number }) | null;
};

/** Answers keyed by `bookKey`; a key not there hasn't been checked. */
export type BookAnswers = Map<string, BookAnswer>;

/** A line to create (or, if the library has it by now, reuse), or a library book to point it at. */
export type BookWrite =
  | { line: number; title: string; author: string; series: string | null; position: number | null }
  | { line: number; use: string };

export type BookRow = {
  key: string;
  line: number;
  kind: "ok" | "choice" | "error";
  text: string;
  why: string;
  /** What the Title and Author cells show (task 1.4e). */
  cells: BookCells;
  /** The reason an empty Author cell gives, worded for the cell; "" when it has an author. */
  authorWhy: string;
  check: string;
  groups: Group[];
  invalid: boolean;
  needsChoice: boolean;
};

export type BookReview = {
  rows: BookRow[];
  /** What the confirm sends, one per line that writes. */
  writes: BookWrite[];
  /** What *Add N books* counts: books created, and books of yours that join Someday. */
  count: number;
  /** Rows still waiting on a choice. */
  unresolved: number;
  /** Title and author pairs the library hasn't been asked about, once each. */
  unchecked: { title: string; author: string | null }[];
};

export type Choices = Record<string, string>;

export const THRESHOLD = 0.4;

const STATUS: Record<string, string> = {
  to_read: "to read", reading: "reading", listening: "listening", read: "read", dnf: "did not finish",
};
const ADD: Option = { id: "add", label: "Add" };
const CREATE: Option = { id: "create", label: "Create new" };
const USE: Option = { id: "use", label: "Use that" };
const SKIP: Option = { id: "skip", label: "Skip" };
const DROP: Option = { id: "drop", label: "Drop", destructive: true };

/** A row's key: the line and the text as pasted, so it holds while its cells are edited. */
export const rowKey = (line: { line: number; text: string }) => `${line.line}:${line.text}`;

const NO_AUTHOR = "No author. Type one in this cell.";
const NO_AUTHOR_NEW = "No author, so it can't be added as new: type one, or use your book.";

const named = (b: { title: string; author: string | null }) => (b.author ? `${b.title} - ${b.author}` : b.title);

/** What a book you have does on its way to a format you own (task 5.17). */
const MARKS: Record<OwnedFormat, string> = {
  physical: "In your library: marks it as owned on paper.",
  audio: "In your library: marks the audiobook as yours.",
};

/** What a book you have does on its way to a copy you want (task 5.54). */
const WANTS: Record<OwnedFormat, string> = {
  physical: "In your library: adds its paper copy to Want.",
  audio: "In your library: adds its audiobook to Want.",
};

/** A book you have that wants the format already (task 5.54): nothing to write. */
const WANTED_ALREADY: Record<OwnedFormat, string> = {
  physical: "Already wanted on paper.",
  audio: "Already want the audiobook.",
};

/** A book you have that owns the format already (task 5.17b): nothing to write. */
const OWNED_ALREADY: Record<OwnedFormat, string> = {
  physical: "Already owned on paper.",
  audio: "Already own the audiobook.",
};

export function buildBookReview(
  lines: BookLine[],
  { answers, choices, owned = null, want = null }: {
    answers: BookAnswers; choices: Choices; owned?: OwnedFormat | null; want?: OwnedFormat | null;
  },
): BookReview {
  /**
   * A book you have joins the destination: for a format you own, unless it owns it already (task 5.17b); for a copy
   * you want, unless it owns or wants the format (task 5.54); else only with no status or Unlisted.
   */
  const joins = (b: LibraryBook) => (owned !== null ? !b.owned?.includes(owned)
    : want !== null ? !b.owned?.includes(want) && !b.wanted?.includes(want) : !b.status || b.status === "unlisted");
  /** Why a book that doesn't join is skipped. */
  const skipped = (b: LibraryBook) => (owned !== null ? OWNED_ALREADY[owned]
    : want !== null ? (b.owned?.includes(want) ? OWNED_ALREADY[want] : WANTED_ALREADY[want])
      : `Already in your library (${STATUS[b.status!] ?? b.status}).`);
  const unchecked = new Map<string, { title: string; author: string | null }>();
  const writes: BookWrite[] = [];
  const seen = new Map<string, number>(); // book key → the line that writes or keeps it
  const used = new Set<string>(); // library books already counted
  let count = 0;

  const rows = lines.map((line): BookRow => {
    const key = rowKey(line);
    const row: BookRow = {
      key, line: line.line, kind: "ok", text: line.text, why: "", cells: line.cells, authorWhy: "", check: "unverified",
      groups: [], invalid: false, needsChoice: false,
    };
    const decide = (options: Option[], fallback: string | null) => {
      const picked = choices[key];
      const choice = options.some((o) => o.id === picked) ? picked : fallback;
      row.groups.push({ key, name: "Decision", options, choice });
      if (choice === null) row.needsChoice = true;
      return choice;
    };

    if (line.flag === "no_title" || line.flag === "too_long") {
      row.kind = "error";
      row.invalid = true;
      row.check = "malformed";
      row.why = line.flag === "no_title" ? "No title before the author." : "Longer than any title or author: check the line.";
      decide([DROP], "drop");
      return row;
    }

    const bk = bookKey(line.title, line.author);
    if (seen.has(bk)) {
      row.why = `Also on line ${seen.get(bk)}.`;
      row.check = "repeat";
      decide([SKIP], "skip");
      return row;
    }

    const answer = answers.get(bk);
    if (answer === undefined) {
      if (!unchecked.has(bk)) unchecked.set(bk, { title: line.title, author: line.author });
      if (line.flag === "no_author") {
        row.kind = "choice";
        row.authorWhy = NO_AUTHOR;
      } else {
        row.why = "Not checked against your library yet.";
      }
      return row;
    }

    const { match, near } = answer;
    if (match) {
      row.check = "in library";
      seen.set(bk, line.line);
      // An Unlisted book (task 1.21) is in your library but not on your list: it joins Someday.
      if (!joins(match)) {
        row.why = skipped(match);
        decide([SKIP], "skip");
      } else {
        row.why = owned ? MARKS[owned] : want ? WANTS[want] : "In your library, not on your list yet: adds it to Someday.";
        if (decide([ADD, DROP], "add") === "add") {
          writes.push({ line: line.line, use: match.bookId });
          if (!used.has(match.bookId)) count++;
          used.add(match.bookId);
        } else seen.delete(bk);
      }
      return row;
    }

    row.check = near ? `similar ${near.similarity.toFixed(2)}` : "new";
    const why: string[] = [];
    if (line.flag === "no_author") row.authorWhy = NO_AUTHOR_NEW;
    if (near) {
      row.kind = "choice";
      why.push(`Close to ${named(near)} in your library (similarity ${near.similarity.toFixed(2)}).`);
    } else if (line.flag === "no_author") {
      row.kind = "choice";
    } else {
      why.push(`New: creates the book${line.series ? `, in ${line.series} at #${line.position}` : ""}${owned ? ", Unlisted" : want ? ", with no status" : ""}.`);
    }
    row.why = why.join(" ");

    const options = line.flag === "no_author" ? (near ? [USE, DROP] : [DROP])
      : near ? [CREATE, USE, DROP] : [ADD, DROP];
    const choice = decide(options, line.flag === "no_author" ? null : near ? "create" : "add");
    if ((choice === "add" || choice === "create") && line.author !== null) {
      writes.push({ line: line.line, title: line.title, author: line.author, series: line.series, position: line.position });
      count++;
      seen.set(bk, line.line);
    } else if (choice === "use" && near) {
      writes.push({ line: line.line, use: near.bookId });
      if (joins(near) && !used.has(near.bookId)) count++;
      used.add(near.bookId);
      seen.set(bk, line.line);
    }
    return row;
  });

  return {
    rows, writes, count,
    unresolved: rows.filter((r) => r.needsChoice).length,
    unchecked: [...unchecked.values()],
  };
}
