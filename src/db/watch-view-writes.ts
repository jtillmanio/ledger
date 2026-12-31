import { and, eq, isNull, like, ne, or, sql } from "drizzle-orm";
import { db, titles, watchViews, watchViewTitles } from "./index";
import { storedFilter, type WatchView } from "./watch-queries";
import { shelfName, type Tx } from "./write-base";
import { MAX_FIELD } from "@/lib/book-parse";
import { isId, isRecord } from "@/lib/field-checks";
import { freeIdNumbered, slug } from "@/lib/issue-slug";
import { watchFilterHref } from "@/lib/watch-filters";

/*
 * Saved views' writes (task 8.3, TASK-189; F-51; D-91). A view stores a name and the watch list's filters,
 * and the titles it holds by hand in `watch_view_titles`: `added` though no filter matches, `removed` though
 * one does. Its members are never stored (hard rule 2): `watchViewRows` (src/db/watch-queries.ts) works them
 * out on every read as *filter ∪ added − removed*. Nothing here touches a title, a status or the watch log,
 * and nothing carries a user_id (D-91).
 *
 * *Add* always stores `added` and *Remove* always stores `removed` (each replacing the other), and *Put back*
 * deletes a `removed` row. So a write never runs the filters: a matching title added by hand reads with no
 * *added* tag (the tag is derived: an `added` row the filters don't match), and removing it later still hides
 * it (TASK-189, AC-4's equivalent).
 *
 * Every write answers a change, which `undoWatchView` puts back while nothing has moved since; otherwise it
 * answers false and changes nothing (the route's 409).
 */

export type Hand = "added" | "removed";
const HANDS: readonly Hand[] = ["added", "removed"];

/** What *Add*, *Remove* and *Put back* ask of a title in a view. */
export type TitleVerb = "add" | "remove" | "put_back";

export type ViewChange =
  | { kind: "create"; view: WatchView }
  | { kind: "rename"; id: string; before: string; after: string }
  | { kind: "delete"; view: WatchView; titles: { titleId: string; hand: Hand }[] }
  | { kind: "title"; id: string; titleId: string; before: Hand | null; after: Hand | null };

/** A write that names a view: the change, or the refusal when the name is in use (`name` is that view's). */
export type NamedWrite = { ok: true; change: ViewChange } | { ok: false; reason: "taken"; name: string };

/** A view's name as it is stored: `shelfName`'s rule (NFKC, trimmed, inner spaces one). */
export const viewName = shelfName;

/** More titles than a view will hold by hand: a deleted view's change past this is not one. */
const MAX_TITLES = 10_000;

/** A name as a write stores it: `viewName`'s, never empty, at most MAX_FIELD. */
export const isViewName = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= MAX_FIELD && viewName(v) === v;
const isHand = (v: unknown): v is Hand => (HANDS as readonly unknown[]).includes(v);
const isView = (v: unknown) => isRecord(v) && isId(v.id) && isViewName(v.name) && isRecord(v.filters);

/** A change as a view write answered it. */
export function isViewChange(v: unknown): v is ViewChange {
  if (!isRecord(v)) return false;
  switch (v.kind) {
    case "create": return isView(v.view);
    case "rename": return isId(v.id) && isViewName(v.before) && isViewName(v.after);
    case "delete":
      return isView(v.view) && Array.isArray(v.titles) && v.titles.length <= MAX_TITLES
        && v.titles.every((t) => isRecord(t) && isId(t.titleId) && isHand(t.hand));
    case "title":
      return isId(v.id) && isId(v.titleId) && (v.before === null || isHand(v.before)) && (v.after === null || isHand(v.after));
    default: return false;
  }
}

/**
 * Name writes take this lock first, so two can't both find a name free (5.1's rule: refused in the write, not
 * by an index). So does every write that deletes a view, before the view's row lock: a delete that took the
 * row first would deadlock with a rename of the same view. It doesn't block reads or the title writes.
 */
async function nameLock(tx: Tx) {
  await tx.execute(sql`LOCK TABLE watch_views IN SHARE ROW EXCLUSIVE MODE`);
}

/** The view other than `except` already called `name` (as `viewName` writes it), case and spacing aside. */
async function viewNamed(tx: Tx, name: string, except?: string): Promise<string | null> {
  const [row] = await tx.select({ name: watchViews.name }).from(watchViews).where(and(
    sql`lower(regexp_replace(btrim(${watchViews.name}), '\\s+', ' ', 'g')) = lower(${name})`,
    except === undefined ? undefined : ne(watchViews.id, except),
  )).orderBy(watchViews.id).limit(1);
  return row?.name ?? null;
}

/** Two filters are the same when they make the same link (`watchFilterHref` writes keys in one order). Filters
 * are stored as `storedFilter` leaves them, the parser's canonical object. */
const sameFilters = (a: unknown, b: unknown) => watchFilterHref(storedFilter(a)) === watchFilterHref(storedFilter(b));

/** One view, locked for this write; null when there is none. */
async function lockView(tx: Tx, id: string) {
  const [row] = await tx.select().from(watchViews).where(eq(watchViews.id, id)).for("update");
  return row ?? null;
}

/**
 * *Save view* and *New view*: a view with `name` and `filters` (none makes a view that holds only what is added
 * to it). Refused when another view has the name, writing nothing. Its id is the name's slug, `-2`, `-3` while
 * another view has it; never regenerated.
 */
export async function createWatchView(rawName: string, rawFilters: unknown = {}): Promise<NamedWrite> {
  const name = viewName(rawName);
  if (!name) throw new Error("createWatchView: a view needs a name");
  const filters = storedFilter(rawFilters);
  return db.transaction(async (tx) => {
    await nameLock(tx);
    const taken = await viewNamed(tx, name);
    if (taken !== null) return { ok: false, reason: "taken", name: taken };
    const base = slug(name);
    const used = new Set((await tx.select({ id: watchViews.id }).from(watchViews)
      .where(or(eq(watchViews.id, base), like(watchViews.id, `${base}-%`)))).map((r) => r.id));
    const id = freeIdNumbered(base, used);
    await tx.insert(watchViews).values({ id, name, filters });
    return { ok: true, change: { kind: "create", view: { id, name, filters } } };
  });
}

/** Rename a view: null when there is none; refused when another view has the name. Its id stays. */
export async function renameWatchView(id: string, rawName: string): Promise<NamedWrite | null> {
  const name = viewName(rawName);
  if (!name) throw new Error("renameWatchView: a view needs a name");
  return db.transaction(async (tx) => {
    await nameLock(tx);
    const view = await lockView(tx, id);
    if (!view) return null;
    const taken = await viewNamed(tx, name, id);
    if (taken !== null) return { ok: false, reason: "taken", name: taken };
    await tx.update(watchViews).set({ name }).where(eq(watchViews.id, id));
    return { ok: true, change: { kind: "rename", id, before: view.name, after: name } };
  });
}

/** Delete a view and the titles it held by hand. No title, status or watch changes. Null when there is none. */
export async function deleteWatchView(id: string): Promise<ViewChange | null> {
  return db.transaction(async (tx) => {
    await nameLock(tx); // before the row: a rename takes them in this order (no deadlock between the two)
    const view = await lockView(tx, id);
    if (!view) return null;
    const held = await tx.select({ titleId: watchViewTitles.titleId, hand: watchViewTitles.kind }).from(watchViewTitles)
      .where(eq(watchViewTitles.viewId, id)).orderBy(watchViewTitles.titleId);
    await tx.delete(watchViews).where(eq(watchViews.id, id));
    return {
      kind: "delete",
      view: { id, name: view.name, filters: storedFilter(view.filters) },
      titles: held.map((r) => ({ titleId: r.titleId, hand: r.hand as Hand })),
    };
  });
}

/** The title's row in the view, locked; null with none. */
async function handOf(tx: Tx, id: string, titleId: string): Promise<Hand | null> {
  const [row] = await tx.select({ kind: watchViewTitles.kind }).from(watchViewTitles)
    .where(and(eq(watchViewTitles.viewId, id), eq(watchViewTitles.titleId, titleId))).for("update");
  return (row?.kind as Hand | undefined) ?? null;
}

/** Set (or, with null, delete) the title's row in the view. */
async function setHand(tx: Tx, id: string, titleId: string, hand: Hand | null) {
  if (hand === null) {
    await tx.delete(watchViewTitles).where(and(eq(watchViewTitles.viewId, id), eq(watchViewTitles.titleId, titleId)));
    return;
  }
  await tx.insert(watchViewTitles).values({ viewId: id, titleId, kind: hand })
    .onConflictDoUpdate({ target: [watchViewTitles.viewId, watchViewTitles.titleId], set: { kind: hand } });
}

/**
 * *Add to view*, *Remove from this view* and *Put back*: `add` stores `added`, `remove` stores `removed`, and
 * `put_back` deletes a `removed` row (a title not removed is left as it is). Null, writing nothing, when there
 * is no such view or no live title.
 */
export async function setWatchViewTitle(id: string, titleId: string, verb: TitleVerb): Promise<ViewChange | null> {
  return db.transaction(async (tx) => {
    if (!(await lockView(tx, id))) return null;
    const [title] = await tx.select({ id: titles.id }).from(titles)
      .where(and(eq(titles.id, titleId), isNull(titles.deletedAt))).for("share");
    if (!title) return null;
    const before = await handOf(tx, id, titleId);
    const after: Hand | null = verb === "add" ? "added" : verb === "remove" ? "removed" : before === "removed" ? null : before;
    if (after !== before) await setHand(tx, id, titleId, after);
    return { kind: "title", id, titleId, before, after };
  });
}

/**
 * Put back what a change did, while nothing has moved since: true when it is undone, false (changing nothing)
 * when it can't be. A new view goes while it has its name and filters and holds no title by hand; a rename goes
 * back while the view has the new name and the old one is free; a deleted view comes back, with the titles it
 * held, while its id and name are free; a title's row goes back while it is as the change left it.
 */
export async function undoWatchView(change: ViewChange): Promise<boolean> {
  return db.transaction(async (tx) => {
    switch (change.kind) {
      case "create": {
        await nameLock(tx); // a delete: the table before the row, as every write that deletes or renames a view
        const view = await lockView(tx, change.view.id);
        if (!view || view.name !== change.view.name || !sameFilters(view.filters, change.view.filters)) return false;
        const [held] = await tx.select({ titleId: watchViewTitles.titleId }).from(watchViewTitles)
          .where(eq(watchViewTitles.viewId, view.id)).limit(1);
        if (held) return false;
        await tx.delete(watchViews).where(eq(watchViews.id, view.id));
        return true;
      }
      case "rename": {
        await nameLock(tx);
        const view = await lockView(tx, change.id);
        if (!view || view.name !== change.after) return false;
        if ((await viewNamed(tx, change.before, change.id)) !== null) return false;
        await tx.update(watchViews).set({ name: change.before }).where(eq(watchViews.id, change.id));
        return true;
      }
      case "delete": {
        await nameLock(tx);
        if (await lockView(tx, change.view.id)) return false;
        if ((await viewNamed(tx, change.view.name)) !== null) return false;
        await tx.insert(watchViews).values({ id: change.view.id, name: change.view.name, filters: storedFilter(change.view.filters) });
        for (const { titleId, hand } of change.titles) {
          // A title gone from the catalog since (never, while titles are soft-deleted) has nothing to hold.
          await tx.execute(sql`
            INSERT INTO watch_view_titles (view_id, title_id, kind)
            SELECT ${change.view.id}, id, ${hand} FROM titles WHERE id = ${titleId}`);
        }
        return true;
      }
      case "title": {
        if (!(await lockView(tx, change.id))) return false;
        if ((await handOf(tx, change.id, change.titleId)) !== change.after) return false;
        if (change.before !== null) {
          const [title] = await tx.select({ id: titles.id }).from(titles).where(eq(titles.id, change.titleId)).for("share");
          if (!title) return false;
        }
        if (change.before !== change.after) await setHand(tx, change.id, change.titleId, change.before);
        return true;
      }
    }
  });
}
