// The writes of the copies you own or want (6.79, D-282).
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db, bookStatus, readEvents, bookCopies } from "./index";
import { type Tx, shelfName, lockBook } from "./write-base";
import { MAX_FIELD } from "@/lib/book-parse";
import { isId } from "@/lib/field-checks";
import { isRowId } from "@/lib/row-id";

/** The formats you can own a copy in (task 5.17, D-132). The ebook is `books.calibre_id`, never a row. */
export const OWNED_FORMATS = ["physical", "audio"] as const;
export type OwnedFormat = (typeof OWNED_FORMATS)[number];

/** A copy is one you own or one you want (task 5.54, D-249). */
export type CopyState = "own" | "want";

/** One copy of a book (task 5.53, D-249, D-255); `name` is null when it has none. */
export type BookCopy = { id: number; bookId: string; format: OwnedFormat; name: string | null; state: CopyState };

/**
 * What a copy's write changed, which its undo (`undoCopyChange`) takes back. A
 * remove carries the reads that named the copy, so they can name it again. An
 * add with `was` is a copy you wanted until then (`gotCopy`, task 5.54): its
 * undo makes it wanted again, under the name it had, takes away the Unlisted
 * status when the write gave the book one (`unlisted`), and puts back the
 * wanted copy with no name that getting a named one used up (`any`, its id).
 */
export type CopyChange =
  | { kind: "add"; copy: BookCopy; was?: CopyWas }
  | { kind: "rename"; copyId: number; prior: string | null; name: string | null }
  | { kind: "remove"; copy: BookCopy; reads: number[] };

export type CopyWas = { name: string | null; unlisted: boolean; any?: number };

/** A copy's write refused: the book has a copy of that format called `name` (null: one with no name) already, owned or
 * wanted as its `state` says. */
export type CopyTaken = { taken: Pick<BookCopy, "format" | "name" | "state"> };
/** Wanting a copy with no name refused: you own the format, so it has to say which one (task 5.54). */
export type CopyUnnamed = { unnamed: OwnedFormat };

export const COPY = {
  id: bookCopies.id, bookId: bookCopies.bookId, format: sql<OwnedFormat>`${bookCopies.format}`, name: bookCopies.name,
  state: sql<CopyState>`${bookCopies.state}`,
};

/** A copy's name as stored (task 5.53): a shelf's form (`shelfName`), and none when that leaves nothing. */
export const copyName = (raw: string | null): string | null => (raw === null ? null : shelfName(raw) || null);

const FORMATS: readonly string[] = OWNED_FORMATS;
export const isOwnedFormat = (v: unknown): v is OwnedFormat => FORMATS.includes(v as string);
/** A copy's name as a request may give it: none, or a text no longer than a field. */
export const isCopyName = (v: unknown): v is string | null => v === null || (typeof v === "string" && v.length <= MAX_FIELD);
/** A name as a write stores it: none, or `copyName`'s form. */
const isStoredName = (v: unknown): v is string | null => isCopyName(v) && copyName(v) === v;

/** More reads than one copy will have: an undo naming more is not one a write here answered. */
const MAX_READS = 1_000;

/** The change a write of these answered, checked whole and rebuilt, so nothing else in it reaches a write. */
export function parseCopyChange(v: unknown): CopyChange | null {
  if (typeof v !== "object" || v === null) return null;
  const c = v as Record<string, unknown>;
  if (c.kind === "rename") {
    const { copyId, prior, name } = c;
    return isRowId(copyId) && isStoredName(prior) && isStoredName(name) ? { kind: "rename", copyId, prior, name } : null;
  }
  const copy = parseCopy(c.copy);
  if (!copy) return null;
  if (c.kind === "add") {
    if (c.was === undefined) return { kind: "add", copy };
    const { name, unlisted, any } = (c.was ?? {}) as Record<string, unknown>;
    if (copy.state !== "own" || !isStoredName(name) || typeof unlisted !== "boolean") return null;
    if (any === undefined) return { kind: "add", copy, was: { name, unlisted } };
    return isRowId(any) ? { kind: "add", copy, was: { name, unlisted, any } } : null;
  }
  const { reads } = c;
  if (c.kind !== "remove" || !Array.isArray(reads) || reads.length > MAX_READS || !reads.every(isRowId)) return null;
  return { kind: "remove", copy, reads };
}

function parseCopy(v: unknown): BookCopy | null {
  // A page open since before 5.54 sends back a change with no state: every copy it wrote was owned.
  const { id, bookId, format, name, state = "own" } = (v ?? {}) as Record<string, unknown>;
  if (!isRowId(id) || !isId(bookId)) return null;
  return isOwnedFormat(format) && isStoredName(name) && (state === "own" || state === "want")
    ? { id, bookId, format, name, state } : null;
}

/** The book's copy of this format with this name, case aside and no name counting as one, wanted or owned; null when
 * none has it. The unique index holds the same rule. `except` is the copy a rename is renaming. */
async function copyNamed(tx: Tx, bookId: string, format: OwnedFormat, name: string | null, except?: number) {
  const [row] = await tx.select(COPY).from(bookCopies).where(and(
    eq(bookCopies.bookId, bookId), eq(bookCopies.format, format),
    sql`lower(coalesce(${bookCopies.name}, '')) = lower(coalesce(${name}::text, ''))`,
    except === undefined ? undefined : ne(bookCopies.id, except))).limit(1);
  return row ?? null;
}

/** A copy, owned or wanted, read under its book's lock; null when it is gone or the book is soft-deleted. */
async function lockCopy(tx: Tx, copyId: number): Promise<BookCopy | null> {
  const [at] = await tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(eq(bookCopies.id, copyId));
  if (!at || !(await lockBook(tx, at.bookId))) return null;
  const [copy] = await tx.select(COPY).from(bookCopies).where(eq(bookCopies.id, copyId));
  return copy ?? null;
}

/** The copies you own of a book in one format, under any name. */
const ownedOf = (tx: Tx, bookId: string, format: OwnedFormat) => tx.select(COPY).from(bookCopies)
  .where(and(eq(bookCopies.bookId, bookId), eq(bookCopies.format, format), eq(bookCopies.state, "own")));

/**
 * Whether the book having this copy would leave a wanted copy with no name beside one you own in the format (task
 * 5.54): no name means any copy will do, so owning one is having got it. Each undo that would is refused.
 */
async function besideAny(tx: Tx, copy: Omit<BookCopy, "id">): Promise<boolean> {
  if (copy.state === "own") return (await copyNamed(tx, copy.bookId, copy.format, null))?.state === "want";
  return copy.name === null && (await ownedOf(tx, copy.bookId, copy.format)).length > 0;
}

/**
 * A wanted copy made one you own (task 5.54), called `name`: the one write behind *Got it*, the toggle and *Add a
 * copy*. A book with no status becomes Unlisted with it (D-152), which takes it off *Coming out* (D-185); any
 * status it has is kept. Another copy wanted in the format with no name goes (`besideAny`): no read names a wanted
 * copy, so its id is all its undo needs. Under the book's lock.
 */
export async function makeOwned(tx: Tx, userId: string, copy: BookCopy, name: string | null): Promise<CopyChange> {
  await tx.update(bookCopies).set({ state: "own", name }).where(eq(bookCopies.id, copy.id));
  const [any] = await tx.delete(bookCopies).where(and(
    eq(bookCopies.bookId, copy.bookId), eq(bookCopies.format, copy.format), eq(bookCopies.state, "want"), isNull(bookCopies.name),
  )).returning({ id: bookCopies.id });
  const unlisted = await tx.insert(bookStatus).values({ userId, bookId: copy.bookId, status: "unlisted" })
    .onConflictDoNothing().returning({ bookId: bookStatus.bookId });
  return {
    kind: "add", copy: { ...copy, state: "own", name },
    was: { name: copy.name, unlisted: unlisted.length > 0, ...(any && { any: any.id }) },
  };
}

/** Delete the copy's row: it is no catalog row (D-152). Every read that named it stays, naming none. */
async function dropCopy(tx: Tx, copy: BookCopy): Promise<CopyChange & { kind: "remove" }> {
  const reads = (await tx.select({ id: readEvents.id }).from(readEvents).where(eq(readEvents.copyId, copy.id))
    .orderBy(readEvents.id)).map((r) => r.id);
  await tx.delete(bookCopies).where(eq(bookCopies.id, copy.id));
  return { kind: "remove", copy, reads };
}

/**
 * I own it on paper / I own the audiobook (task 5.17, D-132): one toggle is one
 * write. `owned` true adds an unnamed copy unless you own the format already,
 * under any name (5.53), so a second add changes nothing; false deletes the
 * format's one copy, leaving the other format alone. `prior` is whether the
 * book had the format before, which the undo sends back as `owned`. Where that
 * would take back more or less than the toggle did, it answers its `change`
 * too, for `undoCopyChange`: an add, whose copy may have been named since, and
 * a drop of one that had a name or a read naming it. With several
 * copies a toggle can't say which to drop: `copies` is how many, and nothing
 * is written. A copy you wanted with no name becomes the one you own
 * (`makeOwned`, 5.54). `null`, writing nothing, when the book is missing or
 * soft-deleted. Under the book's lock, as every copy write. Touches no plan or
 * capacity, and no status but as `makeOwned` does.
 */
export async function setOwned(
  userId: string, bookId: string, format: OwnedFormat, owned: boolean,
): Promise<{ prior: boolean; change?: CopyChange } | { copies: number } | null> {
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const have = await ownedOf(tx, bookId, format);
    const prior = have.length > 0;
    if (owned) {
      if (prior) return { prior };
      const wanted = await copyNamed(tx, bookId, format, null);
      if (wanted) return { prior, change: await makeOwned(tx, userId, wanted, null) };
      const [copy] = await tx.insert(bookCopies).values({ bookId, format }).onConflictDoNothing().returning(COPY);
      return copy ? { prior, change: { kind: "add", copy } } : { prior };
    }
    if (have.length > 1) return { copies: have.length };
    if (!prior) return { prior };
    const change = await dropCopy(tx, have[0]);
    return change.copy.name === null && change.reads.length === 0 ? { prior } : { prior, change };
  });
}

/**
 * *Add a copy* (task 5.53, D-249): a copy you own of one format, its name
 * stored as `copyName` writes it. Refused, writing nothing, when the book has a
 * copy of that format with the name, owned or wanted; one with no name may sit
 * beside a named one. A copy you wanted with no name becomes this one, whatever
 * its name (`makeOwned`, 5.54). Null, writing nothing, when the book is missing
 * or soft-deleted.
 */
export async function addCopy(
  userId: string, bookId: string, format: OwnedFormat, raw: string | null,
): Promise<CopyChange | CopyTaken | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    const any = await copyNamed(tx, bookId, format, null);
    const taken = name === null ? any : await copyNamed(tx, bookId, format, name);
    if (taken && !(taken.state === "want" && taken.name === null)) return { taken };
    if (any?.state === "want") return makeOwned(tx, userId, any, name);
    const [copy] = await tx.insert(bookCopies).values({ bookId, format, name }).returning(COPY);
    return { kind: "add" as const, copy };
  });
}

/**
 * *Want it* (task 5.54, D-249): a copy you'd like, its name stored as `copyName`
 * writes it. Wanting one isn't wanting to read it: no status, plan or count
 * changes. Refused, writing nothing, when the book has a copy of that format
 * with the name, owned or wanted, or when it has no name and you own the format
 * under any: a nicer edition says which. Null, writing nothing, when the book is
 * missing or soft-deleted.
 */
export async function wantCopy(
  bookId: string, format: OwnedFormat, raw: string | null,
): Promise<CopyChange | CopyTaken | CopyUnnamed | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    if (!(await lockBook(tx, bookId))) return null;
    if (await besideAny(tx, { bookId, format, name, state: "want" })) return { unnamed: format };
    const taken = await copyNamed(tx, bookId, format, name);
    if (taken) return { taken };
    const [copy] = await tx.insert(bookCopies).values({ bookId, format, name, state: "want" }).returning(COPY);
    return { kind: "add" as const, copy };
  });
}

/** *Got it* (task 5.54): `makeOwned`, keeping its name. Null, writing nothing, when it isn't a copy you want of a live book. */
export async function gotCopy(userId: string, copyId: number): Promise<CopyChange | null> {
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    return copy?.state === "want" ? makeOwned(tx, userId, copy, copy.name) : null;
  });
}

/**
 * Rename a copy you own (task 5.53), or take its name off (null): refused,
 * writing nothing, when another copy of the format has the name; it may keep
 * its own in another case. Its id stays, so a read that names it still does.
 * Null, writing nothing, when it isn't a copy you own of a live book.
 */
export async function renameCopy(copyId: number, raw: string | null): Promise<CopyChange | CopyTaken | null> {
  const name = copyName(raw);
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    if (copy?.state !== "own") return null;
    const taken = await copyNamed(tx, copy.bookId, copy.format, name, copyId);
    if (taken) return { taken };
    await tx.update(bookCopies).set({ name }).where(eq(bookCopies.id, copyId));
    return { kind: "rename" as const, copyId, prior: copy.name, name };
  });
}

/** Remove a copy you own (task 5.53) or want (5.54): `dropCopy`. Null, writing nothing, when it isn't a copy of a live book. */
export async function removeCopy(copyId: number): Promise<CopyChange | null> {
  return db.transaction(async (tx) => {
    const copy = await lockCopy(tx, copyId);
    return copy && dropCopy(tx, copy);
  });
}

/**
 * Undo one copy's write (task 5.53). Null when there is nothing to put back (a
 * renamed copy has gone, or a removed one's book has); false, changing nothing,
 * when something moved on:
 * - an add's copy goes, unless it is gone, renamed, got or named by a read since;
 * - a copy you wanted until you got it (`was`, task 5.54) is wanted again, under
 *   the name it had, with the one with no name it used up, and an Unlisted status
 *   the write gave the book goes. Refused as an add's is, or when that name has
 *   been taken, that status has changed or the book has a read;
 * - a rename's earlier name comes back, unless the copy has been renamed again
 *   or another has taken the name;
 * - a removed copy comes back with its id, and each read that named it names it
 *   again unless it names another copy now or has gone. Refused when the copy
 *   is there already, its name has been taken, or no copy has had that id yet
 *   (it would collide with a later one).
 * None leaves a wanted copy with no name beside one you own (`besideAny`).
 */
export async function undoCopyChange(userId: string, change: CopyChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    if (change.kind === "remove") {
      const { copy, reads } = change;
      if (!(await lockBook(tx, copy.bookId))) return null;
      if (!(await idWasACopys(tx, copy.id)) || (await copyNamed(tx, copy.bookId, copy.format, copy.name)) || (await besideAny(tx, copy))) return false;
      const back = await tx.insert(bookCopies).values(copy).onConflictDoNothing().returning({ id: bookCopies.id });
      if (back.length === 0) return false;
      if (reads.length) {
        await tx.update(readEvents).set({ copyId: copy.id }).where(and(
          inArray(readEvents.id, reads), eq(readEvents.userId, userId), eq(readEvents.bookId, copy.bookId), isNull(readEvents.copyId)));
      }
      return true;
    }
    const copy = await lockCopy(tx, change.kind === "add" ? change.copy.id : change.copyId);
    if (change.kind === "add") {
      if (!copy || copy.name !== change.copy.name || copy.state !== change.copy.state) return false;
      const listened = await tx.select({ id: readEvents.id }).from(readEvents).where(eq(readEvents.copyId, copy.id)).limit(1);
      if (listened.length) return false;
      return change.was ? wantAgain(tx, userId, copy, change.was) : Boolean(await dropCopy(tx, copy));
    }
    if (copy?.state !== "own") return null;
    if (copy.name !== change.name) return false;
    if (await copyNamed(tx, copy.bookId, copy.format, change.prior, copy.id)) return false;
    await tx.update(bookCopies).set({ name: change.prior }).where(eq(bookCopies.id, copy.id));
    return true;
  });
}

/** Whether a copy has had this id: one past the sequence would collide with a copy added later. */
async function idWasACopys(tx: Tx, id: number): Promise<boolean> {
  const [{ last }] = await tx.execute<{ last: number }>(
    sql`SELECT coalesce(pg_sequence_last_value(pg_get_serial_sequence('book_copies', 'id')::regclass), 0)::int AS last`);
  return id <= last;
}

/** `makeOwned` taken back (task 5.54); false, changing nothing, when the name, the format or the status has moved on. */
export async function wantAgain(tx: Tx, userId: string, copy: BookCopy, was: CopyWas): Promise<boolean> {
  const { bookId, format } = copy;
  if (await copyNamed(tx, bookId, format, was.name, copy.id)) return false;
  // A copy with no name comes back only where this one, going back to wanted, is all you own of the format.
  if ((was.name === null || was.any !== undefined) && (await ownedOf(tx, bookId, format)).some((c) => c.id !== copy.id)) return false;
  if (was.any !== undefined) {
    if (was.name === null || !(await idWasACopys(tx, was.any)) || (await copyNamed(tx, bookId, format, null, copy.id))) return false;
    const [there] = await tx.select({ id: bookCopies.id }).from(bookCopies).where(eq(bookCopies.id, was.any));
    if (there) return false;
  }
  if (was.unlisted) {
    // The status as the write left it, and no read: anything on it since is yours. The conditions are its delete's, and
    // nothing is written yet.
    const gone = await tx.delete(bookStatus).where(and(
      eq(bookStatus.userId, userId), eq(bookStatus.bookId, bookId), eq(bookStatus.status, "unlisted"),
      isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn), isNull(bookStatus.startedOn),
      isNull(bookStatus.positionPercent),
      sql`NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = ${bookId})`,
    )).returning({ bookId: bookStatus.bookId });
    if (gone.length === 0) return false;
  }
  await tx.update(bookCopies).set({ state: "want", name: was.name }).where(eq(bookCopies.id, copy.id));
  if (was.any !== undefined) await tx.insert(bookCopies).values({ id: was.any, bookId, format, state: "want" });
  return true;
}
