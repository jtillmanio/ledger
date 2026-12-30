// The writes of the book shelves (6.79, D-282).
import { and, eq, inArray, isNotNull, isNull, like, ne, or, sql } from "drizzle-orm";
import { db, books, shelfBooks, shelfFollows, shelves } from "./index";
import { type Tx, textArray, addLock, shelfName } from "./write-base";
import { MAX_FIELD } from "@/lib/book-parse";
import { hasOnly, isId, isOrder, isRecord, isRemovalOrder, isStoredText } from "@/lib/field-checks";
import { freeIdNumbered, slug } from "@/lib/issue-slug";
import { moveTo } from "@/lib/order";

/**
 * Shelves (task 5.1, TASK-095; data model 2.5e). Every write to one shelf locks
 * its `shelves` row first (`lockShelf`), so two writes to a shelf never
 * interleave; a shelf is made under `addLock`, the lock every add takes, so a
 * name is checked and taken in one step. The order is authored and stored,
 * `ordinal` 1…N as the queue's (2.16); a note is the placement's, so the same
 * book on two shelves keeps two notes. What is read on a shelf is derived
 * (`shelf_progress`, `shelfList`), never written here.
 */

/** A new shelf, or the refusal: `name` is the shelf of yours that has the name already. */
export type NewShelf = { ok: true; shelf: { id: string; name: string } } | { ok: false; reason: "taken"; name: string };

/**
 * Your live book shelf already called `name` (as `shelfName` writes it), case and spacing aside;
 * null when none is. A deleted shelf's name is free (task 5.49, D-227); `except` is the shelf a
 * rename is renaming, which may keep its own name in another case.
 */
export async function shelfNamed(tx: Tx, userId: string, name: string, except?: string): Promise<string | null> {
  const [row] = await tx.select({ name: shelves.name }).from(shelves).where(and(
    eq(shelves.userId, userId), eq(shelves.kind, "books"), isNull(shelves.deletedAt),
    except === undefined ? undefined : ne(shelves.id, except),
    sql`lower(regexp_replace(btrim(${shelves.name}), '\\s+', ' ', 'g')) = lower(${name})`,
  )).orderBy(shelves.id).limit(1);
  return row?.name ?? null;
}

/**
 * Make an empty book shelf (called under `addLock`): refused when the name is
 * in use (owner, 2026-11-16: in the write, no index). Its id is the name's
 * slug, `-2`, `-3` while another shelf has it; never regenerated (as run ids).
 */
export async function newShelf(tx: Tx, userId: string, raw: string): Promise<NewShelf> {
  const name = shelfName(raw);
  if (!name) throw new Error("newShelf: a shelf needs a name");
  const taken = await shelfNamed(tx, userId, name);
  if (taken !== null) return { ok: false, reason: "taken", name: taken };
  const base = slug(name);
  const used = new Set((await tx.select({ id: shelves.id }).from(shelves)
    .where(or(eq(shelves.id, base), like(shelves.id, `${base}-%`)))).map((r) => r.id));
  const id = freeIdNumbered(base, used);
  await tx.insert(shelves).values({ id, name, userId, kind: "books" });
  return { ok: true, shelf: { id, name } };
}

/** *+ New shelf* (task 5.1): an empty book shelf, or the refusal when the name is in use, writing nothing. */
export async function createShelf(userId: string, name: string): Promise<NewShelf> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    return newShelf(tx, userId, name);
  });
}

/**
 * One of your book shelves, locked for this write; null when it is missing, another reader's, a
 * titles shelf or deleted (task 5.49: a deleted shelf takes no write). `deleted` locks a deleted
 * one instead, for the delete's undo alone. `deletedAt` is the stamp as Postgres prints it, so
 * comparing it is exact (a JS Date would drop the microseconds).
 */
export async function lockShelf(tx: Tx, userId: string, shelfId: string, { deleted = false } = {}) {
  const [shelf] = await tx.select({
    id: shelves.id, name: shelves.name, description: shelves.description,
    deletedAt: sql<string | null>`${shelves.deletedAt}::text`,
  }).from(shelves)
    .where(and(eq(shelves.id, shelfId), eq(shelves.userId, userId), eq(shelves.kind, "books"),
      deleted ? isNotNull(shelves.deletedAt) : isNull(shelves.deletedAt))).for("update");
  return shelf ?? null;
}

/**
 * Delete a shelf a write made, while it is still bare: no book on it (a
 * removed one included), no description and no follow. False, deleting
 * nothing, otherwise: those are the user's since.
 */
export async function dropBareShelf(tx: Tx, userId: string, shelfId: string): Promise<boolean> {
  const shelf = await lockShelf(tx, userId, shelfId);
  if (!shelf || shelf.description !== null) return false;
  const [held, followed] = await Promise.all([
    tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(eq(shelfBooks.shelfId, shelfId)).limit(1),
    tx.select({ shelfId: shelfFollows.shelfId }).from(shelfFollows).where(eq(shelfFollows.shelfId, shelfId)).limit(1),
  ]);
  if (held.length + followed.length > 0) return false;
  await tx.delete(shelves).where(eq(shelves.id, shelfId));
  return true;
}

/**
 * *+ New shelf*'s undo: the shelf goes while it is bare (`dropBareShelf`).
 * Null when it isn't one of your book shelves; false, changing nothing, when
 * it has gained a book, a description or a follow.
 */
export async function undoCreateShelf(userId: string, shelfId: string): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    return dropBareShelf(tx, userId, shelfId);
  });
}

const placementRow = (shelfId: string, bookId: string) => and(eq(shelfBooks.shelfId, shelfId), eq(shelfBooks.bookId, bookId));

/** A move on a shelf: its whole order before and after (removed books' rows too), which its undo puts back. */
export type ShelfMove = { shelfId: string; bookId: string; before: string[]; after: string[] };

/** Every row on the shelf in order, a removed book's included. */
async function shelfOrder(tx: Tx, shelfId: string): Promise<string[]> {
  return (await tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(eq(shelfBooks.shelfId, shelfId))
    .orderBy(shelfBooks.ordinal, shelfBooks.bookId)).map((r) => r.bookId);
}

/** Number the shelf 1…N in `order`, which names each of its rows once. */
async function setShelfOrder(tx: Tx, shelfId: string, order: string[]) {
  await tx.update(shelfBooks).set({ ordinal: sql`array_position(${textArray(order)}, ${shelfBooks.bookId})` })
    .where(eq(shelfBooks.shelfId, shelfId));
}

/**
 * Move a book to place `to` among the shelf's live books (clamped to 1…N),
 * the books between closing up behind it: *Move to…*, *Move up*, *Move down*
 * and a drop. A removed book's row keeps its place among its neighbours (it
 * comes back there if the book does), and every row is renumbered 1…N. Null,
 * writing nothing, when the shelf isn't one of your book shelves or the book
 * isn't a live book on it.
 */
export async function moveOnShelf(userId: string, shelfId: string, bookId: string, to: number): Promise<ShelfMove | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const before = await shelfOrder(tx, shelfId);
    if (before.length === 0) return null;
    const live = new Set((await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, before), isNull(books.deletedAt)))).map((r) => r.id));
    const after = moveTo(before, bookId, to, live);
    if (!after) return null;
    await setShelfOrder(tx, shelfId, after);
    return { shelfId, bookId, before, after };
  });
}

/**
 * A move's undo: the order before it, exactly, while the shelf is still in
 * the order the move left. Null when the shelf isn't one of yours; false,
 * changing nothing, when anything has moved, joined or left since.
 */
export async function undoShelfMove(userId: string, move: ShelfMove): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, move.shelfId))) return null;
    const now = await shelfOrder(tx, move.shelfId);
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
    if (!same(now, move.after) || !same([...move.before].sort(), [...now].sort())) return false;
    await setShelfOrder(tx, move.shelfId, move.before);
    return true;
  });
}

/**
 * A book taken off a shelf (task 5.1b, TASK-124): its note, and the shelf's
 * whole order before and after (removed books' rows too), which its undo puts back.
 */
export type ShelfRemoval = { shelfId: string; bookId: string; note: string | null; before: string[]; after: string[] };

/**
 * *Remove from shelf* (task 5.1b, TASK-124): the book's `shelf_books` row is
 * deleted and the rows after it close up, so the shelf stays 1…N. A
 * placement is the owner's opinion, not a catalog row (as `book_copies` and
 * a plan row), so it goes rather than being soft-deleted; the book, its
 * status, its plan and its place on any other shelf are untouched. Null,
 * writing nothing, when the shelf isn't one of your book shelves or the book
 * isn't a live book on it.
 */
export async function takeOffShelf(userId: string, shelfId: string, bookId: string): Promise<ShelfRemoval | null> {
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row) return null;
    const before = await shelfOrder(tx, shelfId);
    const after = before.filter((id) => id !== bookId);
    await tx.delete(shelfBooks).where(placementRow(shelfId, bookId));
    if (after.length > 0) await setShelfOrder(tx, shelfId, after);
    return { shelfId, bookId, note: row.note, before, after };
  });
}

/**
 * A removal's undo: the row comes back with its note at its old place, and
 * every other row where it was, while the shelf is still in the order the
 * removal left and the book is still live. Null when the shelf isn't one of
 * yours; false, changing nothing, when anything has moved, joined or left since.
 */
export async function undoTakeOffShelf(userId: string, removal: ShelfRemoval): Promise<boolean | null> {
  const { shelfId, bookId, note, before, after } = removal;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const now = await shelfOrder(tx, shelfId);
    if (now.length !== after.length || !now.every((id, i) => id === after[i])) return false;
    const [live] = await tx.select({ id: books.id }).from(books).where(and(eq(books.id, bookId), isNull(books.deletedAt)));
    if (!live) return false;
    await tx.insert(shelfBooks).values({ shelfId, bookId, ordinal: now.length + 1, note });
    await setShelfOrder(tx, shelfId, before);
    return true;
  });
}

/** A note write on a shelf, as `saveShelfNote` made it: the note before and the note written. */
export type ShelfNoteChange = { shelfId: string; bookId: string; prior: string | null; note: string | null };

/** The book's place on the shelf, while the book is live. */
async function placementNote(tx: Tx, shelfId: string, bookId: string) {
  const [row] = await tx.select({ note: shelfBooks.note }).from(shelfBooks)
    .innerJoin(books, and(eq(books.id, shelfBooks.bookId), isNull(books.deletedAt)))
    .where(and(eq(shelfBooks.shelfId, shelfId), eq(shelfBooks.bookId, bookId)));
  return row ?? null;
}

/**
 * Why a book is on a shelf (task 5.1): trimmed, and an empty note clears it
 * (NULL). The note is this placement's alone; the same book on another shelf
 * keeps its own. Null, writing nothing, when the shelf isn't one of your book
 * shelves or the book isn't a live book on it.
 */
export async function saveShelfNote(userId: string, shelfId: string, bookId: string, text: string): Promise<ShelfNoteChange | null> {
  const note = text.trim() || null;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row) return null;
    await tx.update(shelfBooks).set({ note }).where(placementRow(shelfId, bookId));
    return { shelfId, bookId, prior: row.note, note };
  });
}

/** Undo one note write: the note before comes back, unless the note has changed since. Null when the shelf isn't yours. */
export async function undoShelfNote(userId: string, change: ShelfNoteChange): Promise<boolean | null> {
  const { shelfId, bookId, prior, note } = change;
  return db.transaction(async (tx) => {
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, bookId);
    if (!row || row.note !== note) return false;
    await tx.update(shelfBooks).set({ note: prior }).where(placementRow(shelfId, bookId));
    return true;
  });
}

/** A description write, as `saveShelfDescription` made it. */
export type ShelfDescriptionChange = { shelfId: string; prior: string | null; description: string | null };

/** What a shelf is for (task 5.1): trimmed, an empty one NULL. Null, writing nothing, when the shelf isn't one of your book shelves. */
export async function saveShelfDescription(userId: string, shelfId: string, text: string): Promise<ShelfDescriptionChange | null> {
  const description = text.trim() || null;
  return db.transaction(async (tx) => {
    const shelf = await lockShelf(tx, userId, shelfId);
    if (!shelf) return null;
    await tx.update(shelves).set({ description }).where(eq(shelves.id, shelfId));
    return { shelfId, prior: shelf.description, description };
  });
}

/** Undo one description write, unless it has changed since. Null when the shelf isn't yours. */
export async function undoShelfDescription(userId: string, change: ShelfDescriptionChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    const shelf = await lockShelf(tx, userId, change.shelfId);
    if (!shelf) return null;
    if (shelf.description !== change.description) return false;
    await tx.update(shelves).set({ description: change.prior }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

/** A rename, as `renameShelf` made it: the name before and the name written (both as `shelfName` stores them). */
export type ShelfRename = { shelfId: string; prior: string; name: string };

/** A rename refused: `name` is your live shelf that has the name already (5.1's rule). */
export type RenameRefused = { taken: string };

/**
 * *Rename* (task 5.49, D-227): the shelf's name, stored as `shelfName` writes it. The id stays:
 * it is the slug made at creation, never regenerated. Under `addLock`, as `newShelf`, so a name
 * is checked and taken in one step. Refused, writing nothing, when another live shelf of yours
 * has the name, case and spacing aside; the shelf may keep its own name in another case. Null,
 * writing nothing, when the shelf isn't one of your live book shelves. `raw` must not be empty
 * once stored (the route answers that 400).
 */
export async function renameShelf(userId: string, shelfId: string, raw: string): Promise<ShelfRename | RenameRefused | null> {
  const name = shelfName(raw);
  if (!name) throw new Error("renameShelf: a shelf needs a name");
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, shelfId);
    if (!shelf) return null;
    const taken = await shelfNamed(tx, userId, name, shelfId);
    if (taken !== null) return { taken };
    await tx.update(shelves).set({ name }).where(eq(shelves.id, shelfId));
    return { shelfId, prior: shelf.name, name };
  });
}

/**
 * A rename's undo: the name before comes back, unless the name has changed since, or another live
 * shelf of yours has taken the old name meanwhile (false, changing nothing). Null when the shelf
 * isn't one of your live book shelves.
 */
export async function undoShelfRename(userId: string, change: ShelfRename): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, change.shelfId);
    if (!shelf) return null;
    if (shelf.name !== change.name) return false;
    if ((await shelfNamed(tx, userId, change.prior, change.shelfId)) !== null) return false;
    await tx.update(shelves).set({ name: change.prior }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

/** A delete, as `deleteShelf` made it: the stamp it wrote, as Postgres prints it, so its undo knows it is this delete. */
export type ShelfDelete = { shelfId: string; deletedAt: string };

/** One write to a book shelf, as its undo sends it back. */
export type ShelfUndo =
  | { kind: "move"; move: ShelfMove }
  | { kind: "note"; note: ShelfNoteChange }
  | { kind: "remove"; removal: ShelfRemoval }
  | { kind: "description"; description: ShelfDescriptionChange }
  | { kind: "rename"; rename: ShelfRename }
  | { kind: "delete"; deletion: ShelfDelete };

/** A shelf's name as a write stores it: `shelfName`'s form, 1 to MAX_FIELD characters. */
const isStoredName = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_FIELD && shelfName(v) === v;

/** A write's answer sent back for its undo, on this shelf; undefined for anything else. */
export function parseShelfUndo(raw: unknown, shelfId: string): ShelfUndo | undefined {
  if (!isRecord(raw)) return undefined;
  const c = raw;
  if (c.shelfId !== shelfId) return undefined;
  if (hasOnly(c, "shelfId", "bookId", "before", "after")) {
    return isId(c.bookId) && isOrder(c.before) && isOrder(c.after)
      ? { kind: "move", move: { shelfId, bookId: c.bookId, before: c.before, after: c.after } } : undefined;
  }
  if (hasOnly(c, "shelfId", "bookId", "note", "before", "after")) {
    return isId(c.bookId) && isStoredText(c.note) && isOrder(c.before) && isRemovalOrder(c.bookId, c.before, c.after)
      ? { kind: "remove", removal: { shelfId, bookId: c.bookId, note: c.note, before: c.before, after: c.after } } : undefined;
  }
  if (hasOnly(c, "shelfId", "bookId", "prior", "note")) {
    return isId(c.bookId) && isStoredText(c.prior) && isStoredText(c.note)
      ? { kind: "note", note: { shelfId, bookId: c.bookId, prior: c.prior, note: c.note } } : undefined;
  }
  if (hasOnly(c, "shelfId", "prior", "name")) {
    return isStoredName(c.prior) && isStoredName(c.name)
      ? { kind: "rename", rename: { shelfId, prior: c.prior, name: c.name } } : undefined;
  }
  if (hasOnly(c, "shelfId", "deletedAt")) {
    return typeof c.deletedAt === "string" && c.deletedAt.length > 0 && c.deletedAt.length <= 64
      ? { kind: "delete", deletion: { shelfId, deletedAt: c.deletedAt } } : undefined;
  }
  if (hasOnly(c, "shelfId", "prior", "description")) {
    return isStoredText(c.prior) && isStoredText(c.description)
      ? { kind: "description", description: { shelfId, prior: c.prior, description: c.description } } : undefined;
  }
  return undefined;
}

/**
 * *Delete shelf* (task 5.49, D-227): a soft delete (hard rule 4). `deleted_at` is set and nothing
 * else: its `shelf_books` rows (order and notes) and its follow stay, so the undo brings the shelf
 * back exactly as it was, and every read leaves it out meanwhile. Its name is free from now on.
 * Null, writing nothing, when the shelf isn't one of your live book shelves.
 */
export async function deleteShelf(userId: string, shelfId: string): Promise<ShelfDelete | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    if (!(await lockShelf(tx, userId, shelfId))) return null;
    const [row] = await tx.update(shelves).set({ deletedAt: sql`now()` }).where(eq(shelves.id, shelfId))
      .returning({ deletedAt: sql<string>`${shelves.deletedAt}::text` });
    return { shelfId, deletedAt: row.deletedAt };
  });
}

/**
 * A delete's undo: `deleted_at` is cleared, while the shelf is still deleted by this delete and no
 * live shelf of yours has taken its name meanwhile (false, changing nothing: a new shelf may take a
 * deleted shelf's name). Under `addLock`, so the name is checked and taken back in one step. Null
 * when it isn't one of your book shelves.
 */
export async function undoDeleteShelf(userId: string, change: ShelfDelete): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockShelf(tx, userId, change.shelfId, { deleted: true });
    if (!shelf) return (await lockShelf(tx, userId, change.shelfId)) ? false : null;
    if (shelf.deletedAt !== change.deletedAt) return false;
    if ((await shelfNamed(tx, userId, shelf.name, change.shelfId)) !== null) return false;
    await tx.update(shelves).set({ deletedAt: null }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}
