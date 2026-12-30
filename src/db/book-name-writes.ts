// The writes of a book's title and author (6.79, D-282).
import { and, eq, sql } from "drizzle-orm";
import { db, authors, books, bookSourceNames } from "./index";
import { SAME_BOOK } from "./query-parts";
import { type Tx, addLock, lockBook } from "./write-base";
import { normalizeLine } from "@/lib/bulk-parse";
import { isId } from "@/lib/field-checks";
import { slug } from "@/lib/issue-slug";

// ---------------------------------------------------------------------------
// your own title or author (task 5.56, D-251)
// ---------------------------------------------------------------------------

/** A book's name as a name write leaves it (task 5.56): its title and author, and which of the two you typed. */
export type BookName = { title: string; authorId: string | null; titleByHand: boolean; authorByHand: boolean };
/** A name write, for its undo: the book's name before it and after it. */
export type NameChange = { bookId: string; prior: BookName; now: BookName };

/** The undo's token, read field by field: only what `undoBookName` writes back. Null when anything in it is no good. */
export function parseNameChange(raw: unknown): NameChange | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { bookId, prior, now } = raw as Record<string, unknown>;
  const before = parseBookName(prior);
  const after = parseBookName(now);
  return isId(bookId) && before && after ? { bookId, prior: before, now: after } : null;
}

/** The title is capped only by what a book may already hold: a loaded one can be longer than a typed one. */
function parseBookName(raw: unknown): BookName | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { title, authorId, titleByHand, authorByHand } = raw as Record<string, unknown>;
  if (typeof title !== "string" || title === "" || !(authorId === null || isId(authorId))) return null;
  if (typeof titleByHand !== "boolean" || typeof authorByHand !== "boolean") return null;
  return { title, authorId, titleByHand, authorByHand };
}

/** A name write refused, writing nothing: another live book has that title and author (D-61). */
export type NameTaken = { taken: { bookId: string; title: string } };
/** A name write refused, writing nothing: the title or the author typed is empty. */
export type NameEmpty = { empty: "title" | "author" };
/** A name write refused, writing nothing: the author typed is the book's own, spelled another way (one slug, one author). */
export type NameSpelled = { spelled: string };
export type NameSource = "hardcover" | "calibre";

/** The book's name and Calibre id, read under its lock; null when it is missing or soft-deleted. */
async function lockName(tx: Tx, bookId: string) {
  if (!(await lockBook(tx, bookId))) return null;
  const [row] = await tx.select({
    title: books.title, authorId: books.authorId, titleByHand: books.titleByHand, authorByHand: books.authorByHand,
    calibreId: books.calibreId, hardcoverId: books.hardcoverId, author: authors.name,
  }).from(books).leftJoin(authors, eq(authors.id, books.authorId)).where(eq(books.id, bookId));
  return { ...row, author: row.author ?? "" };
}

/** The live book other than this one with the title and author, compared as an add compares them (D-61); null when none. */
async function nameTaken(tx: Tx, bookId: string, title: string, author: string): Promise<NameTaken | null> {
  const [hit] = await tx.execute<{ id: string; title: string }>(sql`
    SELECT b.id, b.title FROM (SELECT ${title}::text AS title, ${author}::text AS author) q
    CROSS JOIN books b JOIN authors a ON a.id = b.author_id
    WHERE b.deleted_at IS NULL AND b.id <> ${bookId} AND ${sql.raw(SAME_BOOK)}
    ORDER BY b.id LIMIT 1`);
  return hit ? { taken: { bookId: hit.id, title: hit.title } } : null;
}

/** The author an add by this name would reuse (one slug, one author), by the name they have; null when they are new. */
async function authorHad(tx: Tx, name: string): Promise<{ id: string; name: string } | null> {
  const [had] = await tx.select({ id: authors.id, name: authors.name }).from(authors).where(eq(authors.id, slug(name)));
  return had ?? null;
}

/** The author by this name, found or made as an add's is (`createBooks`: the name's slug is its id). */
async function authorNamed(tx: Tx, name: string): Promise<string> {
  const id = slug(name);
  await tx.insert(authors).values({ id, name }).onConflictDoNothing();
  return id;
}

const nameOf = (b: BookName): BookName =>
  ({ title: b.title, authorId: b.authorId, titleByHand: b.titleByHand, authorByHand: b.authorByHand });

/**
 * Your own title or author on a book (task 5.56, D-251, amending D-87): the name is stored as typed (`normalizeLine`),
 * and marked as yours, so no sync, backfill or refresh replaces it. An author is found or made by name, as an add's is.
 * The book keeps its id (D-61) and everything else. On a book Calibre has whose name was all Calibre's until now, that
 * name is kept as its `calibre` row first, so the difference can be shown and taken back before the next sync. On one
 * with a Hardcover id that Calibre doesn't have yet, it is kept as the `hardcover` row (TASK-289), never over one the
 * add wrote: when Calibre has the book, the sync finds it by that name and makes no second one.
 *
 * Refuses, writing nothing: an empty title or author (`empty`), and a title and author another live book has
 * (`taken`, naming it, D-61), and the book's own author spelled another way (`spelled`, the name they have: a book
 * takes an author, it never renames one). `same` when it changes nothing; null when the book is missing or soft-deleted. Takes the
 * add lock, as the adds and the sync do, then the book's.
 */
export async function setBookName(
  bookId: string, input: { title?: string; author?: string },
): Promise<NameChange | NameTaken | NameEmpty | NameSpelled | { same: true } | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const was = await lockName(tx, bookId);
    if (!was) return null;
    const title = input.title === undefined ? was.title : normalizeLine(input.title);
    let author = input.author === undefined ? was.author : normalizeLine(input.author);
    if (!title) return { empty: "title" } as const;
    if (!author) return { empty: "author" } as const;
    const titleTyped = title !== was.title;
    const authorTyped = author !== was.author;
    if (!titleTyped && !authorTyped) return { same: true } as const;
    if (authorTyped) {
      // One author a slug: typed another way, it is the author already here, by the name they have.
      const had = await authorHad(tx, author);
      if (had && had.id === was.authorId) return { spelled: had.name } as const;
      if (had) author = had.name;
    }
    const taken = await nameTaken(tx, bookId, title, author);
    if (taken) return taken;
    if (was.calibreId !== null && !was.titleByHand && !was.authorByHand) {
      const calibre = { title: was.title, author: was.author };
      // A row left from an earlier name of yours is replaced: until now the book's name was Calibre's (D-87).
      await tx.insert(bookSourceNames).values({ bookId, source: "calibre", ...calibre }).onConflictDoUpdate({
        target: [bookSourceNames.bookId, bookSourceNames.source],
        set: {
          ...calibre,
          hidden: sql`${bookSourceNames.hidden} AND ${bookSourceNames.title} = excluded.title AND ${bookSourceNames.author} = excluded.author`,
        },
      });
    } else if (was.hardcoverId !== null && !was.titleByHand && !was.authorByHand) {
      await tx.insert(bookSourceNames).values({ bookId, source: "hardcover", title: was.title, author: was.author }).onConflictDoNothing();
    }
    const now: BookName = {
      title, authorId: authorTyped ? await authorNamed(tx, author) : was.authorId,
      titleByHand: was.titleByHand || titleTyped, authorByHand: was.authorByHand || authorTyped,
    };
    await tx.update(books).set(now).where(eq(books.id, bookId));
    return { bookId, prior: nameOf(was), now };
  });
}

/**
 * *Use Hardcover's* / *Use Calibre's* (task 5.56, D-251): the book takes that source's title, or its author (found or
 * made by name), and the name is no longer yours, so later syncs update it as they do today (D-87). Refuses, writing
 * nothing, a title and author another live book has (`taken`, naming it, D-61). Null, writing nothing, when the book
 * is missing or soft-deleted, has no name from that source (or, for the author, the source has none), or that field
 * isn't yours. `both` takes the title and the author in one write, with one undo (TASK-290), and needs both to be yours.
 */
export async function useSourceName(
  bookId: string, source: NameSource, field: "title" | "author" | "both",
): Promise<NameChange | NameTaken | null> {
  const takes = { title: field !== "author", author: field !== "title" };
  return db.transaction(async (tx) => {
    await addLock(tx);
    const was = await lockName(tx, bookId);
    if (!was || (takes.title && !was.titleByHand) || (takes.author && !was.authorByHand)) return null;
    const [theirs] = await tx.select().from(bookSourceNames)
      .where(and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source)));
    // A source with no author ("") has no author to take.
    if (!theirs || (takes.author && !theirs.author)) return null;
    const title = takes.title ? theirs.title : was.title;
    // By the name that author has here, so the check below sees their books.
    const author = takes.author ? (await authorHad(tx, theirs.author))?.name ?? theirs.author : was.author;
    const taken = await nameTaken(tx, bookId, title, author);
    if (taken) return taken;
    const now: BookName = {
      title, titleByHand: was.titleByHand && !takes.title,
      authorId: author === was.author ? was.authorId : await authorNamed(tx, author), authorByHand: was.authorByHand && !takes.author,
    };
    await tx.update(books).set(now).where(eq(books.id, bookId));
    return { bookId, prior: nameOf(was), now };
  });
}

/**
 * A name write's undo (task 5.56): the book's name before it comes back, marks and all. False, changing nothing, once
 * the book's name has changed since (a sync, another name write) or another live book has taken the old title and
 * author (D-61); null when the book is missing or soft-deleted. A `calibre` or `hardcover` row the write kept
 * stays: it is the name the book has again, so the sync, which matches on it, finds the same book either way.
 */
export async function undoBookName(change: NameChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const is = await lockName(tx, change.bookId);
    if (!is) return null;
    const { now, prior } = change;
    if (is.title !== now.title || is.authorId !== now.authorId || is.titleByHand !== now.titleByHand || is.authorByHand !== now.authorByHand) {
      return false;
    }
    const [had] = prior.authorId === null ? [] : await tx.select({ name: authors.name }).from(authors).where(eq(authors.id, prior.authorId));
    if (prior.authorId !== null && !had) return false;
    if (had && (await nameTaken(tx, change.bookId, prior.title, had.name))) return false;
    await tx.update(books).set(nameOf(prior)).where(eq(books.id, change.bookId));
    return true;
  });
}

/**
 * *Keep mine* (task 5.56, TASK-290, D-251): what this source calls the book is no longer listed, on the sheet or in the
 * Inbox, until the source's name changes (the sync then clears `hidden`). `shown` is the name you were shown, the title,
 * the author or both: false, writing nothing, when the source calls the book something else by now, has no name for it,
 * or differs in a field that wasn't shown, so a press never hides a name you didn't see. True when it was hidden already;
 * null when the book is missing or soft-deleted. Your title and author are left as they are. Takes the add lock, as the
 * sync does, then the book's: the sync writes the source's row before the book's, so the book's alone could deadlock.
 */
export async function keepBookName(
  bookId: string, source: NameSource, shown: { title?: string; author?: string },
): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const book = await lockName(tx, bookId);
    if (!book) return null;
    const at = and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source));
    const [theirs] = await tx.select().from(bookSourceNames).where(at);
    if (!theirs) return false;
    const differs = (mine: boolean, yours: string, name: string) => mine && name !== "" && yours.toLowerCase() !== name.toLowerCase();
    const seen = (was: string | undefined, name: string, differsNow: boolean) => was === undefined ? !differsNow : was === name;
    if (!seen(shown.title, theirs.title, differs(book.titleByHand, book.title, theirs.title))
      || !seen(shown.author, theirs.author, differs(book.authorByHand, book.author, theirs.author))) return false;
    await tx.update(bookSourceNames).set({ hidden: true }).where(at);
    return true;
  });
}

/** *Keep mine*'s undo (TASK-290): the source's name is listed again. False when it has none; null when the book is gone. */
export async function unkeepBookName(bookId: string, source: NameSource): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockBook(tx, bookId))) return null;
    const back = await tx.update(bookSourceNames).set({ hidden: false })
      .where(and(eq(bookSourceNames.bookId, bookId), eq(bookSourceNames.source, source))).returning({ bookId: bookSourceNames.bookId });
    return back.length > 0;
  });
}
