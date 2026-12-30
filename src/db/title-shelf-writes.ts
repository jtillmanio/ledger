import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { db, shelfFollows, shelfTitles, shelves, titles } from "./index";
import { addLock, shelfName, textArray, type Tx } from "./write-base";
import { MAX_FIELD } from "@/lib/book-parse";
import { hasOnly, isId, isOrder, isRecord, isRemovalOrder, isStoredText } from "@/lib/field-checks";
import { freeIdNumbered, slug } from "@/lib/issue-slug";
import { moveTo } from "@/lib/order";

/*
 * Title shelves' writes (task 8.6, TASK-201; F-34; data model 2.5e; D-91, D-159). A shelf of `kind = 'titles'`
 * holds films and shows in your own order, each with a note: `shelf_titles(shelf_id, title_id, ordinal, note)`,
 * as `shelf_books` is to a book shelf (the writes in src/db/book-shelf-writes.ts, task 5.1). Every write to one shelf locks
 * its `shelves` row first, so two writes to a shelf never interleave; a shelf is made under `addLock`, so a name
 * is checked and taken in one step. The order is authored and stored, `ordinal` 1…N; a note is the placement's,
 * so one title on two shelves keeps two notes. What is read on a shelf is derived (`titleShelfDetail`,
 * src/db/watch-queries.ts), never written here.
 *
 * A shelf holds books or titles, never both (2.5e: two narrow tables, no polymorphic key, so only the write
 * keeps them apart). A title is never put on a books shelf here, and a book add to a titles shelf is refused by
 * `refuseDestination` in book-add-writes.ts; both answer `wrong-kind` (the routes' 400). A name in use is refused within
 * your live title shelves only (D-159's rule, kept to its kind): a book shelf of the same name is no clash, and
 * a shelf's id, the name's slug, is still never another shelf's.
 *
 * Taking a title off closes the gap (5.1b). A title soft-deleted after it was shelved keeps its row and its
 * place, and every read leaves it out (hard rule 4), so it comes back if the title does.
 */

/** A shelf of yours that holds titles, live, locked for this write; null when it is none of those. */
async function lockTitleShelf(tx: Tx, userId: string, shelfId: string) {
  const [shelf] = await tx.select({ id: shelves.id, name: shelves.name, description: shelves.description })
    .from(shelves)
    .where(and(eq(shelves.id, shelfId), eq(shelves.userId, userId), eq(shelves.kind, "titles"), isNull(shelves.deletedAt)))
    .for("update");
  return shelf ?? null;
}

/** Your live title shelf already called `name` (as `shelfName` writes it), case and spacing aside; null when none is. */
async function titleShelfNamed(tx: Tx, userId: string, name: string): Promise<string | null> {
  const [row] = await tx.select({ name: shelves.name }).from(shelves).where(and(
    eq(shelves.userId, userId), eq(shelves.kind, "titles"), isNull(shelves.deletedAt),
    sql`lower(regexp_replace(btrim(${shelves.name}), '\\s+', ' ', 'g')) = lower(${name})`,
  )).orderBy(shelves.id).limit(1);
  return row?.name ?? null;
}

/** A new shelf, or the refusal: `name` is the title shelf of yours that has the name already. */
export type NewTitleShelf = { ok: true; shelf: { id: string; name: string } } | { ok: false; reason: "taken"; name: string };

/** Make an empty title shelf (called under `addLock`); its id is the name's slug, `-2`, `-3` while another shelf has it. */
async function newTitleShelf(tx: Tx, userId: string, raw: string): Promise<NewTitleShelf> {
  const name = shelfName(raw);
  if (!name) throw new Error("newTitleShelf: a shelf needs a name");
  const taken = await titleShelfNamed(tx, userId, name);
  if (taken !== null) return { ok: false, reason: "taken", name: taken };
  const base = slug(name);
  const used = new Set((await tx.select({ id: shelves.id }).from(shelves)
    .where(or(eq(shelves.id, base), like(shelves.id, `${base}-%`)))).map((r) => r.id));
  const id = freeIdNumbered(base, used);
  await tx.insert(shelves).values({ id, name, userId, kind: "titles" });
  return { ok: true, shelf: { id, name } };
}

/** *+ New shelf* for titles: an empty title shelf, or the refusal when the name is in use, writing nothing. */
export async function createTitleShelf(userId: string, name: string): Promise<NewTitleShelf> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    return newTitleShelf(tx, userId, name);
  });
}

/** The shelf has no follow. */
async function unfollowed(tx: Tx, shelfId: string): Promise<boolean> {
  const followed = await tx.select({ shelfId: shelfFollows.shelfId }).from(shelfFollows).where(eq(shelfFollows.shelfId, shelfId)).limit(1);
  return followed.length === 0;
}

/** Delete a shelf a write made, while it is still bare: no title on it (a gone one included), no description, no follow. */
async function dropBareTitleShelf(tx: Tx, shelfId: string, description: string | null): Promise<boolean> {
  if (description !== null || !(await unfollowed(tx, shelfId))) return false;
  const held = await tx.select({ titleId: shelfTitles.titleId }).from(shelfTitles).where(eq(shelfTitles.shelfId, shelfId)).limit(1);
  if (held.length > 0) return false;
  await tx.delete(shelves).where(eq(shelves.id, shelfId));
  return true;
}

/**
 * *+ New shelf*'s undo for titles: the shelf goes while it is bare. Null when it isn't one of your title
 * shelves; false, changing nothing, when it has gained a title, a description or a follow.
 */
export async function undoCreateTitleShelf(userId: string, shelfId: string): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    await addLock(tx);
    const shelf = await lockTitleShelf(tx, userId, shelfId);
    if (!shelf) return null;
    return dropBareTitleShelf(tx, shelfId, shelf.description);
  });
}

const placementRow = (shelfId: string, titleId: string) =>
  and(eq(shelfTitles.shelfId, shelfId), eq(shelfTitles.titleId, titleId));

/** Every row on the shelf in order, a gone title's included. */
async function shelfOrder(tx: Tx, shelfId: string): Promise<string[]> {
  return (await tx.select({ titleId: shelfTitles.titleId }).from(shelfTitles).where(eq(shelfTitles.shelfId, shelfId))
    .orderBy(shelfTitles.ordinal, shelfTitles.titleId)).map((r) => r.titleId);
}

/** Number the shelf 1…N in `order`, which names each of its rows once. */
async function setShelfOrder(tx: Tx, shelfId: string, order: string[]) {
  await tx.update(shelfTitles).set({ ordinal: sql`array_position(${textArray(order)}, ${shelfTitles.titleId})` })
    .where(eq(shelfTitles.shelfId, shelfId));
}

/** Where *Add these to a shelf…* writes: a title shelf of yours, or one made in the same write. */
export type TitleShelfDestination = { shelfId: string } | { newShelf: string };

/**
 * What an add did, and all its undo needs: the shelf, whether the add made it, and the titles it added, in the
 * order it added them (a title already there, or gone, is not among them).
 */
export type TitleShelfAddChange = { shelfId: string; name: string; created: boolean; added: string[] };

/** More titles than one add will take: a list or an undo past this is not one a screen sends. */
export const MAX_TITLES = 5_000;
/** The titles an add names, or added: none is a list too. */
export const isTitleIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_TITLES && v.every(isId);

/** An add's change as it was answered, on any shelf; undefined for anything else. */
export function parseTitleShelfAddChange(raw: unknown): TitleShelfAddChange | undefined {
  if (!isRecord(raw) || !hasOnly(raw, "shelfId", "name", "created", "added")) return undefined;
  return isId(raw.shelfId) && typeof raw.name === "string" && raw.name.length <= MAX_FIELD
    && typeof raw.created === "boolean" && isTitleIds(raw.added)
    ? { shelfId: raw.shelfId, name: raw.name, created: raw.created, added: raw.added } : undefined;
}

/** An add's answer: its change, the titles the shelf already had, and the ids that are no live title. */
export type TitleShelfAdd = TitleShelfAddChange & { already: string[]; gone: string[] };

export type AddTitlesResult =
  | ({ ok: true } & TitleShelfAdd)
  | { ok: false; reason: "no-shelf" | "wrong-kind" }
  | { ok: false; reason: "taken"; name: string };

/**
 * *Add these to a shelf…* (task 8.6): the titles a list shows, in the list's order, onto the end of a title
 * shelf (or a new one) in one write with one undo. `titleIds` is what the screen shows, in its order; nothing
 * here runs a filter, so the shelf doesn't follow it afterwards. A title already on the shelf records no second
 * row, an id that is no live title is skipped (`gone`), and each id counts once, at its first place. Also the
 * single *Add to shelf*: a list of one. Refused, writing nothing, when the shelf isn't one of your title shelves
 * (`no-shelf`; one of your book shelves is `wrong-kind`) or a new shelf's name is in use.
 */
export async function addTitlesToShelf(userId: string, to: TitleShelfDestination, titleIds: string[]): Promise<AddTitlesResult> {
  const ids = [...new Set(titleIds)];
  return db.transaction(async (tx) => {
    let shelf: { id: string; name: string };
    let created = false;
    if ("newShelf" in to) {
      await addLock(tx);
      const made = await newTitleShelf(tx, userId, to.newShelf);
      if (!made.ok) return made;
      shelf = made.shelf;
      created = true;
    } else {
      const [row] = await tx.select({ id: shelves.id, name: shelves.name, kind: shelves.kind }).from(shelves)
        .where(and(eq(shelves.id, to.shelfId), eq(shelves.userId, userId), isNull(shelves.deletedAt))).for("update");
      if (!row) return { ok: false, reason: "no-shelf" };
      if (row.kind !== "titles") return { ok: false, reason: "wrong-kind" };
      shelf = row;
    }
    // FOR SHARE: a title can't be soft-deleted between this check and the insert.
    const live = new Set(ids.length === 0 ? [] : (await tx.select({ id: titles.id }).from(titles)
      .where(and(inArray(titles.id, ids), isNull(titles.deletedAt))).for("share")).map((r) => r.id));
    const there = new Set(live.size === 0 ? [] : (await tx.select({ titleId: shelfTitles.titleId }).from(shelfTitles)
      .where(and(eq(shelfTitles.shelfId, shelf.id), inArray(shelfTitles.titleId, [...live])))).map((r) => r.titleId));
    const gone = ids.filter((id) => !live.has(id));
    const already = ids.filter((id) => there.has(id));
    const added = ids.filter((id) => live.has(id) && !there.has(id));
    if (added.length > 0) {
      const [{ top }] = await tx.select({ top: sql<number>`COALESCE(MAX(${shelfTitles.ordinal}), 0)::int` })
        .from(shelfTitles).where(eq(shelfTitles.shelfId, shelf.id));
      await tx.insert(shelfTitles).values(added.map((titleId, i) => ({ shelfId: shelf.id, titleId, ordinal: top + 1 + i })));
    }
    return { ok: true, shelfId: shelf.id, name: shelf.name, created, added, already, gone };
  });
}

/**
 * An add's undo: the rows it added go and the rest close up, while each is still there with no note written
 * since; a shelf the add made goes with them, while it is bare. Null when the shelf isn't one of your title
 * shelves; false, changing nothing, when anything has changed since.
 */
export async function undoAddTitles(userId: string, change: TitleShelfAddChange): Promise<boolean | null> {
  const { shelfId, created, added } = change;
  return db.transaction(async (tx) => {
    await addLock(tx); // a shelf the add made is dropped under it, as it was made
    const shelf = await lockTitleShelf(tx, userId, shelfId);
    if (!shelf) return null;
    const rows = added.length === 0 ? [] : await tx.select({ titleId: shelfTitles.titleId, note: shelfTitles.note })
      .from(shelfTitles).where(and(eq(shelfTitles.shelfId, shelfId), inArray(shelfTitles.titleId, added)));
    if (rows.length !== new Set(added).size || rows.some((r) => r.note !== null)) return false;
    const order = await shelfOrder(tx, shelfId);
    const rest = order.filter((id) => !added.includes(id));
    // A shelf the add made goes only while it is bare, checked before anything is deleted: a refusal writes nothing.
    if (created && (rest.length > 0 || shelf.description !== null || !(await unfollowed(tx, shelfId)))) return false;
    if (added.length > 0) await tx.delete(shelfTitles).where(and(eq(shelfTitles.shelfId, shelfId), inArray(shelfTitles.titleId, added)));
    if (created) {
      await tx.delete(shelves).where(eq(shelves.id, shelfId));
      return true;
    }
    if (rest.length > 0 && added.length > 0) await setShelfOrder(tx, shelfId, rest);
    return true;
  });
}

/** A move on a shelf: its whole order before and after (gone titles' rows too), which its undo puts back. */
export type TitleShelfMove = { shelfId: string; titleId: string; before: string[]; after: string[] };

/**
 * Move a title to place `to` among the shelf's live titles (clamped to 1…N), the titles between closing up
 * behind it. A gone title's row keeps its place among its neighbours (it comes back there if the title does),
 * and every row is renumbered 1…N. Null, writing nothing, when the shelf isn't one of your title shelves or the
 * title isn't a live title on it.
 */
export async function moveOnTitleShelf(userId: string, shelfId: string, titleId: string, to: number): Promise<TitleShelfMove | null> {
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, shelfId))) return null;
    const before = await shelfOrder(tx, shelfId);
    if (before.length === 0) return null;
    const live = new Set((await tx.select({ id: titles.id }).from(titles)
      .where(and(inArray(titles.id, before), isNull(titles.deletedAt)))).map((r) => r.id));
    const after = moveTo(before, titleId, to, live);
    if (!after) return null;
    await setShelfOrder(tx, shelfId, after);
    return { shelfId, titleId, before, after };
  });
}

/** A move's undo: the order before it, exactly, while the shelf is still in the order the move left. */
export async function undoTitleShelfMove(userId: string, move: TitleShelfMove): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, move.shelfId))) return null;
    const now = await shelfOrder(tx, move.shelfId);
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
    if (!same(now, move.after) || !same([...move.before].sort(), [...now].sort())) return false;
    await setShelfOrder(tx, move.shelfId, move.before);
    return true;
  });
}

/** The title's place on the shelf, while the title is live. */
async function placementNote(tx: Tx, shelfId: string, titleId: string) {
  const [row] = await tx.select({ note: shelfTitles.note }).from(shelfTitles)
    .innerJoin(titles, and(eq(titles.id, shelfTitles.titleId), isNull(titles.deletedAt)))
    .where(placementRow(shelfId, titleId));
  return row ?? null;
}

/** A title taken off a shelf: its note, and the shelf's whole order before and after, which its undo puts back. */
export type TitleShelfRemoval = { shelfId: string; titleId: string; note: string | null; before: string[]; after: string[] };

/**
 * *Remove from shelf*: the title's `shelf_titles` row is deleted and the rows after it close up, so the shelf
 * stays 1…N. A placement is your opinion, not a catalog row, so it goes rather than being soft-deleted; the
 * title, its status and its place on any other shelf are untouched. Null, writing nothing, when the shelf isn't
 * one of your title shelves or the title isn't a live title on it.
 */
export async function takeOffTitleShelf(userId: string, shelfId: string, titleId: string): Promise<TitleShelfRemoval | null> {
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, titleId);
    if (!row) return null;
    const before = await shelfOrder(tx, shelfId);
    const after = before.filter((id) => id !== titleId);
    await tx.delete(shelfTitles).where(placementRow(shelfId, titleId));
    if (after.length > 0) await setShelfOrder(tx, shelfId, after);
    return { shelfId, titleId, note: row.note, before, after };
  });
}

/**
 * A removal's undo: the row comes back with its note at its old place, and every other row where it was, while
 * the shelf is still in the order the removal left and the title is still live.
 */
export async function undoTakeOffTitleShelf(userId: string, removal: TitleShelfRemoval): Promise<boolean | null> {
  const { shelfId, titleId, note, before, after } = removal;
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, shelfId))) return null;
    const now = await shelfOrder(tx, shelfId);
    if (now.length !== after.length || !now.every((id, i) => id === after[i])) return false;
    const [live] = await tx.select({ id: titles.id }).from(titles).where(and(eq(titles.id, titleId), isNull(titles.deletedAt)));
    if (!live) return false;
    await tx.insert(shelfTitles).values({ shelfId, titleId, ordinal: now.length + 1, note });
    await setShelfOrder(tx, shelfId, before);
    return true;
  });
}

/** A note write on a shelf, as `saveTitleShelfNote` made it: the note before and the note written. */
export type TitleShelfNoteChange = { shelfId: string; titleId: string; prior: string | null; note: string | null };

/**
 * Why a title is on a shelf: trimmed, and an empty note clears it (NULL). The note is this placement's alone.
 * Null, writing nothing, when the shelf isn't one of your title shelves or the title isn't a live title on it.
 */
export async function saveTitleShelfNote(userId: string, shelfId: string, titleId: string, text: string): Promise<TitleShelfNoteChange | null> {
  const note = text.trim() || null;
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, titleId);
    if (!row) return null;
    await tx.update(shelfTitles).set({ note }).where(placementRow(shelfId, titleId));
    return { shelfId, titleId, prior: row.note, note };
  });
}

/** Undo one note write: the note before comes back, unless the note has changed since. Null when the shelf isn't yours. */
export async function undoTitleShelfNote(userId: string, change: TitleShelfNoteChange): Promise<boolean | null> {
  const { shelfId, titleId, prior, note } = change;
  return db.transaction(async (tx) => {
    if (!(await lockTitleShelf(tx, userId, shelfId))) return null;
    const row = await placementNote(tx, shelfId, titleId);
    if (!row || row.note !== note) return false;
    await tx.update(shelfTitles).set({ note: prior }).where(placementRow(shelfId, titleId));
    return true;
  });
}

/** A description write, as `saveTitleShelfDescription` made it. */
export type TitleShelfDescriptionChange = { shelfId: string; prior: string | null; description: string | null };

/** One write to a title shelf, as its undo sends it back. */
export type TitleShelfUndo =
  | { kind: "move"; move: TitleShelfMove }
  | { kind: "note"; note: TitleShelfNoteChange }
  | { kind: "remove"; removal: TitleShelfRemoval }
  | { kind: "description"; description: TitleShelfDescriptionChange };

/** A write's answer sent back for its undo, on this shelf; undefined for anything else. */
export function parseTitleShelfUndo(raw: unknown, shelfId: string): TitleShelfUndo | undefined {
  if (!isRecord(raw)) return undefined;
  const c = raw;
  if (c.shelfId !== shelfId) return undefined;
  if (hasOnly(c, "shelfId", "titleId", "before", "after")) {
    return isId(c.titleId) && isOrder(c.before) && isOrder(c.after)
      ? { kind: "move", move: { shelfId, titleId: c.titleId, before: c.before, after: c.after } } : undefined;
  }
  if (hasOnly(c, "shelfId", "titleId", "note", "before", "after")) {
    return isId(c.titleId) && isStoredText(c.note) && isOrder(c.before) && isRemovalOrder(c.titleId, c.before, c.after)
      ? { kind: "remove", removal: { shelfId, titleId: c.titleId, note: c.note, before: c.before, after: c.after } } : undefined;
  }
  if (hasOnly(c, "shelfId", "titleId", "prior", "note")) {
    return isId(c.titleId) && isStoredText(c.prior) && isStoredText(c.note)
      ? { kind: "note", note: { shelfId, titleId: c.titleId, prior: c.prior, note: c.note } } : undefined;
  }
  if (hasOnly(c, "shelfId", "prior", "description")) {
    return isStoredText(c.prior) && isStoredText(c.description)
      ? { kind: "description", description: { shelfId, prior: c.prior, description: c.description } } : undefined;
  }
  return undefined;
}

/** What a shelf is for: trimmed, an empty one NULL. Null, writing nothing, when the shelf isn't one of your title shelves. */
export async function saveTitleShelfDescription(userId: string, shelfId: string, text: string): Promise<TitleShelfDescriptionChange | null> {
  const description = text.trim() || null;
  return db.transaction(async (tx) => {
    const shelf = await lockTitleShelf(tx, userId, shelfId);
    if (!shelf) return null;
    await tx.update(shelves).set({ description }).where(eq(shelves.id, shelfId));
    return { shelfId, prior: shelf.description, description };
  });
}

/** Undo one description write, unless it has changed since. Null when the shelf isn't one of your title shelves. */
export async function undoTitleShelfDescription(userId: string, change: TitleShelfDescriptionChange): Promise<boolean | null> {
  return db.transaction(async (tx) => {
    const shelf = await lockTitleShelf(tx, userId, change.shelfId);
    if (!shelf) return null;
    if (shelf.description !== change.description) return false;
    await tx.update(shelves).set({ description: change.prior }).where(eq(shelves.id, change.shelfId));
    return true;
  });
}

