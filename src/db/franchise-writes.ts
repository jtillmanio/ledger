import { and, asc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { db, franchises, franchiseTitles, titles } from "./index";
import { shelfName, type Tx } from "./writes";
import { upsertPeople } from "./watch-catalog";
import { isAddChange, lockAdd, undoAddIn, writeAdd, type AddChange } from "./watch-writes";
import { slug } from "@/lib/issue-slug";
import {
  readCollection, readTitle, type CollectionRef, type TmdbFailure, type TmdbTitle,
} from "@/lib/tmdb";

/*
 * Franchise writes (task 8.5, TASK-193; F-52; data model 2.5d; D-91). A franchise is a fact about the work: a
 * TMDB collection's films, or a hand-curated group of films and shows together (TMDB has no TV equivalent, and
 * nothing links films to shows). `parent_id` nests one level and no deeper. Nothing here carries a user_id
 * (D-91), and nothing derived is stored: combined progress is `franchise_progress` (etl/views.sql).
 *
 * A franchise's titles are `franchise_titles` rows. `release_ordinal` is contiguous 1…N; `chronology_ordinal`
 * is contiguous 1…M over the titles placed in story order, NULL for one *unplaced in chronology*. Every write of
 * them goes through `setMembers`, which keeps both contiguous. A membership is not a catalog row (D-168's rule
 * for a shelf's), so taking a title out deletes its row; the undo puts it back where it was.
 *
 * Every write answers a change that `undoFranchise` puts back while nothing has moved since; otherwise it
 * answers false and changes nothing (the route's 409).
 *
 * Locks, always in this order: a collection's (`lockCollection`), the tree's (`lockTree`: every write that
 * sets or reads a parent for nesting, or picks a new franchise's id), then a franchise's row (`FOR UPDATE`),
 * then a title's add lock (`writeAdd` / `undoAddIn`, in title id order), then the people a title credits (in
 * tmdb_id order). A collection's *Create* takes its films' add locks and people before it inserts its
 * franchise row, which no other write can see, let alone lock, until it commits.
 */

/** A write refused by what it asks or what is stored: nothing is written, and the route answers 400. */
export class RefusedFranchise extends Error {}

/** One title of a franchise: its place in release order and in story order (null: unplaced). */
export type Member = { titleId: string; release: number; chronology: number | null };

export type FranchiseRow = { id: string; name: string; parentId: string | null };

/** What an add's answer offers for a film in a TMDB collection (task 8.5): make its franchise, or join it. */
export type Offer =
  | { kind: "create"; collectionId: number; name: string }
  | { kind: "join"; collectionId: number; franchiseId: string; name: string };

export type FranchiseChange =
  /** A franchise made by hand: its undo deletes it while it is as made, holds nothing and has no children. */
  | { kind: "create"; franchise: FranchiseRow }
  /** A collection's *Create*: the franchise, its titles as the write left them, and the adds of the films the
   * Ledger didn't have. Its undo deletes the franchise and undoes those adds, while nothing has moved since. */
  | { kind: "collection"; franchise: FranchiseRow; collectionId: number; members: Member[]; adds: AddChange[] }
  | { kind: "rename"; id: string; before: string; after: string }
  | { kind: "nest"; id: string; before: string | null; after: string | null }
  /** Any write of a franchise's titles (add, join, remove, a release or story-order move): the whole list before
   * and after, since a move renumbers the others. */
  | { kind: "members"; id: string; before: Member[]; after: Member[] };

/** A collection's *Create* or *Join*, or TMDB's failure (nothing written). */
export type AcceptAnswer =
  | { status: "ok"; franchiseId: string; name: string; joined: boolean; change: FranchiseChange }
  | TmdbFailure;

/** Films a *Create* reads from TMDB at once: TMDB allows about 50 requests a second. */
const READS_AT_ONCE = 10;

/** A franchise's name as it is stored: `shelfName`'s rule (NFKC, trimmed, inner spaces one). */
export const franchiseName = shelfName;

const lockTree = (tx: Tx) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ledger:franchise-tree'))`);
const lockCollection = (tx: Tx, collectionId: number) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:franchise-collection:${collectionId}`}))`);

async function lockFranchise(tx: Tx, id: string): Promise<(FranchiseRow & { tmdbCollectionId: number | null }) | null> {
  const [row] = await tx.select({
    id: franchises.id, name: franchises.name, parentId: franchises.parentId, tmdbCollectionId: franchises.tmdbCollectionId,
  }).from(franchises).where(eq(franchises.id, id)).for("update");
  return row ?? null;
}

async function hasChildren(tx: Tx, id: string): Promise<boolean> {
  const [row] = await tx.select({ id: franchises.id }).from(franchises).where(eq(franchises.parentId, id)).limit(1);
  return Boolean(row);
}

/** A franchise's titles in release order. */
async function members(tx: Tx, id: string): Promise<Member[]> {
  return tx.select({
    titleId: franchiseTitles.titleId, release: sql<number>`${franchiseTitles.releaseOrdinal}`,
    chronology: franchiseTitles.chronologyOrdinal,
  }).from(franchiseTitles).where(eq(franchiseTitles.franchiseId, id))
    .orderBy(asc(franchiseTitles.releaseOrdinal), asc(franchiseTitles.titleId));
}

const sameMembers = (a: Member[], b: Member[]) => {
  const key = (m: Member[]) => JSON.stringify([...m].sort((x, y) => x.release - y.release)
    .map((r) => [r.titleId, r.release, r.chronology]));
  return key(a) === key(b);
};

/**
 * Number a list given in release order: release 1…N in that order, and the story order kept but closed up to
 * 1…M (a title with none stays unplaced).
 */
export function renumber(list: { titleId: string; chronology: number | null }[]): Member[] {
  const placed = list.filter((m) => m.chronology !== null).sort((a, b) => a.chronology! - b.chronology!);
  const story = new Map(placed.map((m, i) => [m.titleId, i + 1]));
  return list.map((m, i) => ({ titleId: m.titleId, release: i + 1, chronology: story.get(m.titleId) ?? null }));
}

/** Replace a franchise's titles with this list (already numbered). */
async function setMembers(tx: Tx, id: string, list: Member[]) {
  await tx.delete(franchiseTitles).where(eq(franchiseTitles.franchiseId, id));
  if (list.length === 0) return;
  await tx.insert(franchiseTitles).values(list.map((m) => ({
    franchiseId: id, titleId: m.titleId, releaseOrdinal: m.release, chronologyOrdinal: m.chronology,
  })));
}

/** A free id for a franchise called `name`: its slug, `-2`, `-3` while taken. Never regenerated. */
async function freeId(tx: Tx, name: string): Promise<string> {
  const base = slug(name) || "franchise";
  const used = new Set((await tx.select({ id: franchises.id }).from(franchises)
    .where(or(eq(franchises.id, base), like(franchises.id, `${base}-%`)))).map((r) => r.id));
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Refuse a parent that would nest more than one level: none, itself, one with a parent, or a child that has children. */
async function checkParent(tx: Tx, id: string | null, parentId: string): Promise<"missing" | null> {
  if (id !== null && parentId === id) throw new RefusedFranchise("a franchise can't be nested under itself");
  const [parent] = await tx.select({ parentId: franchises.parentId }).from(franchises).where(eq(franchises.id, parentId));
  if (!parent) return "missing";
  if (parent.parentId !== null) throw new RefusedFranchise("franchises nest one level: that franchise is already nested");
  if (id !== null && (await hasChildren(tx, id))) {
    throw new RefusedFranchise("franchises nest one level: this franchise has franchises nested under it");
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * The offer (task 8.5): an add's answer for a film in a TMDB collection
 * ------------------------------------------------------------------ */

/**
 * What to offer after adding this film: *Join* the franchise its collection already has, *Create* it when there
 * is none, or nothing (null) when the film has no collection or is in that franchise already.
 */
export async function franchiseOffer(titleId: string, collection: CollectionRef | null): Promise<Offer | null> {
  if (!collection) return null;
  const [f] = await db.select({
    id: franchises.id, name: franchises.name,
    member: sql<boolean>`EXISTS (SELECT 1 FROM franchise_titles ft WHERE ft.franchise_id = ${franchises.id} AND ft.title_id = ${titleId})`,
  }).from(franchises).where(eq(franchises.tmdbCollectionId, collection.id));
  if (!f) return { kind: "create", collectionId: collection.id, name: collection.name };
  return f.member ? null : { kind: "join", collectionId: collection.id, franchiseId: f.id, name: f.name };
}

/** Where a title joins a list in release order: before the first title released in a later year; last when its
 * year is unknown or nothing is later. */
async function joinAt(tx: Tx, list: Member[], titleId: string): Promise<{ titleId: string; chronology: number | null }[]> {
  const ids = [...list.map((m) => m.titleId), titleId];
  const years = new Map((await tx.select({ id: titles.id, year: titles.releaseYear }).from(titles)
    .where(inArray(titles.id, ids))).map((r) => [r.id, r.year]));
  const year = years.get(titleId) ?? null;
  let at = list.length;
  if (year !== null) {
    const later = list.findIndex((m) => { const y = years.get(m.titleId); return y != null && y > year; });
    if (later !== -1) at = later;
  }
  const next: { titleId: string; chronology: number | null }[] = list.map((m) => ({ titleId: m.titleId, chronology: m.chronology }));
  next.splice(at, 0, { titleId, chronology: null });
  return next;
}

/** Add a live title to a locked franchise at its place in release order; no second row when it is there. */
async function joinIn(tx: Tx, id: string, titleId: string): Promise<FranchiseChange> {
  const before = await members(tx, id);
  if (before.some((m) => m.titleId === titleId)) return { kind: "members", id, before, after: before };
  const after = renumber(await joinAt(tx, before, titleId));
  await setMembers(tx, id, after);
  return { kind: "members", id, before, after };
}

/** A live title, locked against its removal for this write; null when it is missing or removed. */
async function liveTitle(tx: Tx, titleId: string) {
  const [row] = await tx.select({ id: titles.id, kind: titles.kind, tmdbCollectionId: titles.tmdbCollectionId })
    .from(titles).where(and(eq(titles.id, titleId), isNull(titles.deletedAt))).for("share");
  return row ?? null;
}

/**
 * Accept the offer an add made for this film (task 8.5): *Join* its collection's franchise when there is one
 * (this film only, at its place in release order; a film already in it adds no second row), else *Create* it.
 * The *Create* reads `/collection/{id}` and puts every film of the collection in the new franchise, in release
 * order, unplaced in story order; a film the Ledger doesn't have yet is added as an add with no status chosen
 * adds it (`writeAdd`: `to_watch`), one `/movie/{id}` read each. Any TMDB failure writes nothing.
 *
 * Null when the title is missing, removed or not a film; `RefusedFranchise` when it has no collection.
 */
export async function acceptOffer(userId: string, titleId: string): Promise<AcceptAnswer | null> {
  const [title] = await db.select({ kind: titles.kind, collectionId: titles.tmdbCollectionId }).from(titles)
    .where(and(eq(titles.id, titleId), isNull(titles.deletedAt)));
  if (!title || title.kind !== "movie") return null;
  const collectionId = title.collectionId;
  if (collectionId === null) throw new RefusedFranchise("this film is in no TMDB collection");

  const join = async (tx: Tx, f: FranchiseRow): Promise<AcceptAnswer | null> => {
    if (!(await lockFranchise(tx, f.id)) || !(await liveTitle(tx, titleId))) return null;
    return { status: "ok", franchiseId: f.id, name: f.name, joined: true, change: await joinIn(tx, f.id, titleId) };
  };
  const existing = async (tx: Tx | typeof db) => (await tx.select({
    id: franchises.id, name: franchises.name, parentId: franchises.parentId,
  }).from(franchises).where(eq(franchises.tmdbCollectionId, collectionId)))[0] ?? null;

  const found = await existing(db);
  if (found) return db.transaction((tx) => join(tx, found));

  const read = await readCollection(collectionId);
  if (read.status !== "ok") return read;
  const collection = read.collection;
  const partIds = collection.parts.map((p) => `movie-${p.tmdbId}`);
  const live = new Set((await db.select({ id: titles.id }).from(titles)
    .where(and(inArray(titles.id, partIds.length ? partIds : [""]), isNull(titles.deletedAt)))).map((r) => r.id));
  const missing = collection.parts.filter((p) => !live.has(`movie-${p.tmdbId}`));
  const parsed: TmdbTitle[] = [];
  for (let i = 0; i < missing.length; i += READS_AT_ONCE) {
    const reads = await Promise.all(missing.slice(i, i + READS_AT_ONCE).map((p) => readTitle("movie", p.tmdbId)));
    for (const r of reads) {
      if (r.status !== "ok") return r;
      parsed.push(r.title);
    }
  }

  return db.transaction(async (tx) => {
    await lockCollection(tx, collectionId);
    const now = await existing(tx); // made while TMDB answered: join it
    if (now) return join(tx, now);
    await lockTree(tx); // freeId's slug, as createFranchise reads it
    if (!(await liveTitle(tx, titleId))) return null;

    // Every film's add lock in id order, then every person they credit in one tmdb_id-ordered upsert, before
    // any film is written: an add takes its lock and then its people, so no order here can cross it (and two
    // Creates take both in the same order). Each writeAdd then re-enters a lock this transaction holds.
    const sorted = [...parsed].sort((a, b) => a.title.id.localeCompare(b.title.id));
    for (const t of sorted) await lockAdd(tx, t.title.id);
    await upsertPeople(tx, sorted.flatMap((t) => t.credits));
    const adds: AddChange[] = [];
    for (const t of sorted) {
      adds.push((await writeAdd(tx, userId, t, { kind: "movie", tmdbId: t.title.tmdbId })).change);
    }
    const name = franchiseName(collection.name);
    const franchise: FranchiseRow = { id: await freeId(tx, name), name, parentId: null };
    await tx.insert(franchises).values({
      ...franchise, tmdbCollectionId: collectionId, posterPath: collection.posterPath,
    });
    let list = renumber(partIds.map((id) => ({ titleId: id, chronology: null })));
    if (!partIds.includes(titleId)) list = renumber(await joinAt(tx, list, titleId)); // TMDB's list left it out
    await setMembers(tx, franchise.id, list);
    return {
      status: "ok", franchiseId: franchise.id, name, joined: false,
      change: { kind: "collection", franchise, collectionId, members: list, adds },
    } as const;
  });
}

/* ------------------------------------------------------------------ *
 * By hand: create, rename, nest, and a franchise's titles
 * ------------------------------------------------------------------ */

/** Make a franchise by hand, nested under `parentId` when given. Null when that parent is missing. */
export async function createFranchise(rawName: string, parentId: string | null = null): Promise<FranchiseChange | null> {
  const name = franchiseName(rawName);
  if (!name) throw new RefusedFranchise("a franchise needs a name");
  return db.transaction(async (tx) => {
    await lockTree(tx);
    if (parentId !== null && (await checkParent(tx, null, parentId)) === "missing") return null;
    const franchise: FranchiseRow = { id: await freeId(tx, name), name, parentId };
    await tx.insert(franchises).values(franchise);
    return { kind: "create", franchise };
  });
}

/** Rename a franchise; its id stays. Null when there is none. */
export async function renameFranchise(id: string, rawName: string): Promise<FranchiseChange | null> {
  const name = franchiseName(rawName);
  if (!name) throw new RefusedFranchise("a franchise needs a name");
  return db.transaction(async (tx) => {
    const f = await lockFranchise(tx, id);
    if (!f) return null;
    if (f.name !== name) await tx.update(franchises).set({ name }).where(eq(franchises.id, id));
    return { kind: "rename", id, before: f.name, after: name };
  });
}

/**
 * Nest a franchise under `parentId`, or take it out (null). One level only (2.5d): refuses (`RefusedFranchise`,
 * nothing written) a parent that has a parent, the franchise itself, and a franchise that has children. Null
 * when the franchise or the parent is missing.
 */
export async function nestFranchise(id: string, parentId: string | null): Promise<FranchiseChange | null> {
  return db.transaction(async (tx) => {
    await lockTree(tx);
    const f = await lockFranchise(tx, id);
    if (!f) return null;
    if (parentId !== null && (await checkParent(tx, id, parentId)) === "missing") return null;
    if (f.parentId !== parentId) await tx.update(franchises).set({ parentId }).where(eq(franchises.id, id));
    return { kind: "nest", id, before: f.parentId, after: parentId };
  });
}

/** What a write asks of a franchise's title. */
export type MemberVerb =
  | { verb: "add" }
  | { verb: "remove" }
  | { verb: "release"; to: number }
  | { verb: "chronology"; to: number | null };

/**
 * Write one of a franchise's titles (task 8.5): *add* a film or a show (at its place in release order, unplaced
 * in story order; one there already adds no second row), *remove* it (the rest close up), move it to position
 * `to` in release order, or place it at `to` in story order (null: unplaced). Null when the franchise is missing,
 * the title is missing or removed (an add), or not in the franchise (the rest); a position out of range is
 * `RefusedFranchise`.
 */
export async function writeMember(id: string, titleId: string, ask: MemberVerb): Promise<FranchiseChange | null> {
  return db.transaction(async (tx) => {
    if (!(await lockFranchise(tx, id))) return null;
    if (ask.verb === "add") return (await liveTitle(tx, titleId)) ? joinIn(tx, id, titleId) : null;

    const before = await members(tx, id);
    const at = before.findIndex((m) => m.titleId === titleId);
    if (at === -1) return null;
    const rest = before.filter((m) => m.titleId !== titleId).map((m) => ({ titleId: m.titleId, chronology: m.chronology }));
    let after: Member[];
    if (ask.verb === "remove") {
      after = renumber(rest);
    } else if (ask.verb === "release") {
      if (!Number.isInteger(ask.to) || ask.to < 1 || ask.to > before.length) {
        throw new RefusedFranchise(`release is a position from 1 to ${before.length}`);
      }
      rest.splice(ask.to - 1, 0, { titleId, chronology: before[at].chronology });
      after = renumber(rest);
    } else {
      const placed = rest.filter((m) => m.chronology !== null).length;
      if (ask.to !== null && (!Number.isInteger(ask.to) || ask.to < 1 || ask.to > placed + 1)) {
        throw new RefusedFranchise(`chronology is a position from 1 to ${placed + 1}, or null for unplaced`);
      }
      // Close the story order up without the title, then open a gap at `to` for it.
      const closed = renumber(rest);
      const shifted = closed.map((m) => ({
        titleId: m.titleId,
        chronology: m.chronology !== null && ask.to !== null && m.chronology >= ask.to ? m.chronology + 1 : m.chronology,
      }));
      shifted.splice(at, 0, { titleId, chronology: ask.to });
      after = renumber(shifted);
    }
    await setMembers(tx, id, after);
    return { kind: "members", id, before, after };
  });
}

/* ------------------------------------------------------------------ *
 * Undo
 * ------------------------------------------------------------------ */

/** The longest id or name a change may carry (`MAX_ID`, `MAX_FIELD`: 300). */
const MAX_TEXT = 300;
/** More titles than any franchise holds: a bound on what an undo may name. */
const MAX_MEMBERS = 500;
const INT_MAX = 2_147_483_647;

/** An id or a name: 1 to 300 characters, never a NUL (Postgres text refuses one: a 500, not a 400). */
export const isText = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= MAX_TEXT && !v.includes("\u0000");
const isParent = (v: unknown) => v === null || isText(v);
const isPositive = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= INT_MAX;

function isFranchiseRow(v: unknown): v is FranchiseRow {
  if (typeof v !== "object" || v === null) return false;
  const { id, name, parentId } = v as Record<string, unknown>;
  return isText(id) && isText(name) && isParent(parentId);
}

/** A franchise's titles as a write leaves them: each once, release 1…N, story order 1…M or null. */
export function isMembers(v: unknown): v is Member[] {
  if (!Array.isArray(v) || v.length > MAX_MEMBERS) return false;
  const ids = new Set<string>();
  const story: number[] = [];
  for (const m of v) {
    if (typeof m !== "object" || m === null) return false;
    const { titleId, release, chronology } = m as Record<string, unknown>;
    if (!isText(titleId) || ids.has(titleId) || !Number.isInteger(release)) return false;
    if (!(chronology === null || Number.isInteger(chronology))) return false;
    ids.add(titleId);
    if (chronology !== null) story.push(chronology as number);
  }
  const releases = v.map((m) => (m as Member).release).sort((a, b) => a - b);
  story.sort((a, b) => a - b);
  return releases.every((r, i) => r === i + 1) && story.every((c, i) => c === i + 1);
}

/** A change as a franchise write could have answered it, so a forged undo is a 400, never a 500. */
export function isFranchiseChange(c: unknown): c is FranchiseChange {
  if (typeof c !== "object" || c === null) return false;
  const v = c as Record<string, unknown>;
  switch (v.kind) {
    case "create": return isFranchiseRow(v.franchise);
    case "collection":
      return isFranchiseRow(v.franchise) && v.franchise.parentId === null && isPositive(v.collectionId)
        && isMembers(v.members) && Array.isArray(v.adds) && v.adds.length <= MAX_MEMBERS && v.adds.every(isAddChange)
        && v.adds.every((a) => (a as AddChange).kind === "movie");
    case "rename": return isText(v.id) && isText(v.before) && isText(v.after);
    case "nest": return isText(v.id) && isParent(v.before) && isParent(v.after);
    case "members": return isText(v.id) && isMembers(v.before) && isMembers(v.after);
    default: return false;
  }
}

/** Thrown inside an undo's transaction to roll back what it already wrote; `undoFranchise` answers false. */
class Moved extends Error {}

/**
 * Put back what a franchise write did, while nothing has moved since: true when it is undone, false (changing
 * nothing) when it can't be. A franchise made by hand goes while it has its name and parent, no titles and no
 * children; a collection's *Create* goes while its titles are as the write left them and it has no children, and
 * each film it added is taken out again by that add's undo (any refusal undoes nothing); a rename or a nesting
 * goes back while it is as the write left it (a nesting only where one level still holds); a titles write goes
 * back while the franchise's titles are exactly as it left them.
 */
export async function undoFranchise(userId: string, change: FranchiseChange): Promise<boolean> {
  try {
    return await db.transaction(async (tx) => {
      switch (change.kind) {
        case "create":
        case "collection": {
          if (change.kind === "collection") await lockCollection(tx, change.collectionId);
          await lockTree(tx);
          const f = await lockFranchise(tx, change.franchise.id);
          if (!f || f.name !== change.franchise.name || f.parentId !== change.franchise.parentId) return false;
          if (f.tmdbCollectionId !== (change.kind === "collection" ? change.collectionId : null)) return false;
          if (await hasChildren(tx, f.id)) return false;
          if (!sameMembers(await members(tx, f.id), change.kind === "collection" ? change.members : [])) return false;
          await tx.delete(franchises).where(eq(franchises.id, f.id));
          if (change.kind === "collection") {
            for (const add of [...change.adds].sort((a, b) => a.titleId.localeCompare(b.titleId))) {
              if (!(await undoAddIn(tx, userId, add))) throw new Moved();
            }
          }
          return true;
        }
        case "rename": {
          const f = await lockFranchise(tx, change.id);
          if (!f || f.name !== change.after) return false;
          await tx.update(franchises).set({ name: change.before }).where(eq(franchises.id, change.id));
          return true;
        }
        case "nest": {
          await lockTree(tx);
          const f = await lockFranchise(tx, change.id);
          if (!f || f.parentId !== change.after) return false;
          if (change.before !== null) {
            try {
              if ((await checkParent(tx, change.id, change.before)) === "missing") return false;
            } catch (e) {
              if (e instanceof RefusedFranchise) return false;
              throw e;
            }
          }
          await tx.update(franchises).set({ parentId: change.before }).where(eq(franchises.id, change.id));
          return true;
        }
        case "members": {
          if (!(await lockFranchise(tx, change.id))) return false;
          if (!sameMembers(await members(tx, change.id), change.after)) return false;
          const ids = change.before.map((m) => m.titleId);
          // Only a title that is still in the catalog can be put back (a removed one keeps its row, hard rule 4).
          const known = ids.length === 0 ? 0 : (await tx.select({ id: titles.id }).from(titles).where(inArray(titles.id, ids))).length;
          if (known !== new Set(ids).size) return false;
          await setMembers(tx, change.id, change.before);
          return true;
        }
      }
    });
  } catch (e) {
    if (e instanceof Moved) return false;
    throw e;
  }
}
