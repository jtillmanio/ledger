import { and, asc, between, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db, seasons, seasonStatus, titles, titleStatus, watchEvents } from "./index";
import { writeTitle } from "./watch-catalog";
import type { Tx } from "./write-base";
import { reopenNote, resolveNote } from "./inbox-writes";
import { isDay, isFuture, today } from "@/lib/finish-date";
import { noteId } from "@/lib/inbox";
import { RATING_MAX, RATING_MIN, isRating } from "@/lib/rating";
import { INT_MAX, isRowId } from "@/lib/row-id";
import { readTitle, type CollectionRef, type TitleAnswer, type TitleKind, type TmdbTitle } from "@/lib/tmdb";

/*
 * Watch status writes (task 8.3, TASK-186; data model 2.5b, 2.17, 2.20; D-67, D-91, D-213). A film's
 * status is its own `title_status` row. A show's state is derived from its seasons in `show_progress`,
 * never written: its own row takes only a rating, notes and `dropped` (parking is 8.8's). A season is
 * the unit watch counts (D-179). Every *watched* mark appends a `watch_events` row, the log as
 * `read_events` is for books; marking something already watched appends a rewatch whose `rewatch_of`
 * is the previous watch, and leaves the status row as it is. Nothing here carries a user_id (D-91).
 */

/** What a film's status write may set: `parked` only from `TITLE_PARKS_FROM` (task 8.8, TASK-200). */
const FILM_STATUSES: readonly string[] = ["to_watch", "watching", "watched", "dropped", "parked"];
/** A season's: never dropped or parked, which a show is (D-213). */
const SEASON_STATUSES: readonly string[] = ["to_watch", "watching", "watched"];
/** A show's own row: `dropped`, `parked`, or NULL to clear it. Its other states are its seasons' (2.20). */
const SHOW_STATUSES: readonly (string | null)[] = ["dropped", "parked", null];
/**
 * What a title may be parked from (task 8.8, TASK-200, D-105, D-213 (1)): a film's status, or a show's
 * `show_progress` state, To watch or Watching (frame F4: *Park on To watch, Watching*). Not a title watched,
 * caught up, dropped or with no season known; never a season. `titleParkable` in `src/lib/parked.ts` is the
 * browser's twin (test/watch-parked.test.ts keeps the two equal).
 */
export const TITLE_PARKS_FROM: readonly string[] = ["to_watch", "watching"];

/** Every status a stored row may hold, by kind, for an undo's prior row. */
const STORED_STATUSES: Record<WatchKind, readonly (string | null)[]> = {
  movie: FILM_STATUSES,
  tv: SHOW_STATUSES,
  season: SEASON_STATUSES,
};

export type WatchKind = "movie" | "tv" | "season";
export type WatchTarget = { titleId: string } | { seasonId: string };

export type WatchInput = {
  target: WatchTarget;
  /** undefined = leave it. NULL only for a show: clear its drop. */
  status?: string | null;
  /** The watch's Eastern day (D-67), only with `watched`: undefined = today, NULL = unknown. */
  watchedOn?: string | null;
  /** *Watched again*: log another watch of something already watched. */
  rewatch?: boolean;
  /** undefined = leave it; NULL clears it. */
  rating?: number | null;
  /** undefined = leave it; NULL clears it. */
  notes?: string | null;
};

/** A status row, a title's or a season's: `startedOn` is only a season's, `parkedOn` only a title's (NULL otherwise). */
export type WatchRow = {
  status: string | null;
  watchedOn: string | null;
  startedOn: string | null;
  rating: number | null;
  notes: string | null;
  parkedOn: string | null;
};

/** What a write changed, enough for its undo to put exactly that back. */
export type WatchChange = {
  target: WatchTarget;
  kind: WatchKind;
  /** The row before, or null when there was none. */
  prior: WatchRow | null;
  /** The row as this write left it: the undo refuses once it has changed. */
  after: WatchRow;
  /** The watch_events row this write appended. */
  appended: number | null;
};

const isKey = (v: unknown): v is string => typeof v === "string" && v !== "";

/** The one title or season two sent fields name, or null when they name none, or both. */
export function watchTarget(titleId: unknown, seasonId: unknown): WatchTarget | null {
  if (titleId !== undefined && seasonId !== undefined) return null;
  if (isKey(titleId)) return { titleId };
  if (isKey(seasonId)) return { seasonId };
  return null;
}

const dayOrNull = (v: unknown) => v === null || isDay(v);
const textOrNull = (v: unknown) => v === null || typeof v === "string";

/** A stored row of this kind: a status it may hold, days or NULL, a rating on the scale or NULL, and the
 * parked day exactly while parked (title_status_parked_on_check), so a forged undo is a 400, never a 500. */
function isWatchRow(r: unknown, kind: WatchKind): r is WatchRow {
  if (typeof r !== "object" || r === null) return false;
  const { status, watchedOn, startedOn, rating, notes, parkedOn } = r as Record<string, unknown>;
  return STORED_STATUSES[kind].includes(status as string | null)
    && dayOrNull(watchedOn) && dayOrNull(startedOn) && dayOrNull(parkedOn) && textOrNull(notes)
    && (rating === null || isRating(rating))
    && (parkedOn !== null) === (status === "parked")
    && (kind === "season" ? parkedOn === null : startedOn === null);
}

/** A watch write's change as the write answered it. */
export function isWatchChange(c: unknown): c is WatchChange {
  if (typeof c !== "object" || c === null) return false;
  const { target, kind, prior, after, appended } = c as Record<string, unknown>;
  if (kind !== "movie" && kind !== "tv" && kind !== "season") return false;
  if (typeof target !== "object" || target === null) return false;
  const { titleId, seasonId } = target as Record<string, unknown>;
  const aimed = watchTarget(titleId, seasonId);
  if (!aimed || ("seasonId" in aimed) !== (kind === "season")) return false;
  if (!(prior === null || isWatchRow(prior, kind)) || !isWatchRow(after, kind)) return false;
  return appended === null || isRowId(appended);
}

/** A write refused by what it asks or what is stored: nothing is written, and the route answers 400. */
export class RefusedWatch extends Error {}

type Found = { kind: WatchKind; titleId: string | null; seasonId: string | null };

/** Lock the live title (a season's show) and say what the target is; null when it is missing or removed. */
async function lockTarget(tx: Tx, target: WatchTarget): Promise<Found | null> {
  if ("titleId" in target) {
    const [row] = await tx.select({ id: titles.id, kind: titles.kind }).from(titles)
      .where(and(eq(titles.id, target.titleId), isNull(titles.deletedAt))).for("no key update");
    return row ? { kind: row.kind as WatchKind, titleId: row.id, seasonId: null } : null;
  }
  const [row] = await tx.select({ id: seasons.id }).from(seasons)
    .innerJoin(titles, eq(titles.id, seasons.titleId))
    .where(and(eq(seasons.id, target.seasonId), isNull(titles.deletedAt)))
    .for("no key update", { of: titles });
  return row ? { kind: "season", titleId: null, seasonId: row.id } : null;
}

async function readRow(tx: Tx, found: Found): Promise<WatchRow | null> {
  if (found.seasonId !== null) {
    const [row] = await tx.select({
      status: seasonStatus.status, watchedOn: seasonStatus.watchedOn, startedOn: seasonStatus.startedOn,
      rating: seasonStatus.rating, notes: seasonStatus.notes,
    }).from(seasonStatus).where(eq(seasonStatus.seasonId, found.seasonId)).for("update");
    return row ? { ...row, parkedOn: null } : null;
  }
  const [row] = await tx.select({
    status: titleStatus.status, watchedOn: titleStatus.watchedOn,
    rating: titleStatus.rating, notes: titleStatus.notes, parkedOn: titleStatus.parkedOn,
  }).from(titleStatus).where(eq(titleStatus.titleId, found.titleId!)).for("update");
  return row ? { ...row, startedOn: null } : null;
}

async function writeRow(tx: Tx, found: Found, row: WatchRow) {
  const { status, watchedOn, startedOn, rating, notes, parkedOn } = row;
  if (found.seasonId !== null) {
    const set = { status: status!, watchedOn, startedOn, rating, notes };
    await tx.insert(seasonStatus).values({ seasonId: found.seasonId, ...set })
      .onConflictDoUpdate({ target: seasonStatus.seasonId, set });
    return;
  }
  const set = { status, watchedOn, rating, notes, parkedOn };
  await tx.insert(titleStatus).values({ titleId: found.titleId!, kind: found.kind, ...set })
    .onConflictDoUpdate({ target: titleStatus.titleId, set });
}

async function deleteRow(tx: Tx, found: Found) {
  if (found.seasonId !== null) await tx.delete(seasonStatus).where(eq(seasonStatus.seasonId, found.seasonId));
  else await tx.delete(titleStatus).where(eq(titleStatus.titleId, found.titleId!));
}

/** The item's events: a film's or a season's. */
const ofItem = (found: Found) =>
  found.seasonId !== null ? eq(watchEvents.seasonId, found.seasonId) : eq(watchEvents.titleId, found.titleId!);

/** The watch a new one on `on` follows, in books' order (task 1.17c): the latest watched on or before it, an
 * undated watch first, two on one day the later logged. Its `rewatch_of`; null when it would be the first. */
async function watchBefore(tx: Tx, found: Found, on: string | null): Promise<number | null> {
  const before = on === null
    ? isNull(watchEvents.watchedOn)
    : or(isNull(watchEvents.watchedOn), sql`${watchEvents.watchedOn} <= ${on}::date`);
  const [row] = await tx.select({ id: watchEvents.id }).from(watchEvents)
    .where(and(ofItem(found), before))
    .orderBy(sql`${watchEvents.watchedOn} DESC NULLS LAST`, desc(watchEvents.id)).limit(1);
  return row?.id ?? null;
}

/** The item's newest event, the last logged: an undo deletes only the event that is still it. */
async function newestEvent(tx: Tx, found: Found): Promise<number | null> {
  const [row] = await tx.select({ id: watchEvents.id }).from(watchEvents)
    .where(ofItem(found)).orderBy(desc(watchEvents.id)).limit(1);
  return row?.id ?? null;
}

const allowed = (kind: WatchKind): readonly (string | null)[] =>
  kind === "movie" ? FILM_STATUSES : kind === "tv" ? SHOW_STATUSES : SEASON_STATUSES;

const blank = (kind: WatchKind): WatchRow => ({
  status: kind === "tv" ? null : "to_watch", watchedOn: null, startedOn: null, rating: null, notes: null, parkedOn: null,
});

/** A show's state as `show_progress` derives it (2.20), read under the title's lock. */
async function showState(tx: Tx, titleId: string): Promise<string | null> {
  const [row] = await tx.execute<{ state: string }>(sql`SELECT state FROM show_progress WHERE title_id = ${titleId}`);
  return row?.state ?? null;
}

/**
 * Set a film's, a show's or a season's status, watch day, rating or notes, in one transaction.
 *
 * - `watched` on something not watched sets the status and `watched_on` (`watchedOn`, today when left
 *   out, NULL when unknown) and appends a `watch_events` row, its `rewatch_of` the item's previous watch.
 * - `watched` with `rewatch` on something already watched is a rewatch: the event is appended the same way, and
 *   the status and `watched_on` stay as they are. Without `rewatch` it is the same mark sent again (a second tap,
 *   or a *Retry* after a lost answer): nothing is logged. Re-dating a watch is 8.4's sheet (TASK-191).
 * - A season entering `watching` stamps `started_on` with today, Eastern (D-213 (3)); staying keeps it.
 * - `parked` (task 8.8, TASK-200) stamps `parked_on` with today, Eastern, on a film or a show To watch or
 *   Watching (`TITLE_PARKS_FROM`, a show's by its `show_progress` state); from anything else it throws
 *   `RefusedWatch`. Any other status change clears `parked_on` (its CHECK); the undo puts back the day.
 * - A show takes only `dropped`, `parked` or NULL; a status its kind doesn't take, a watch day without `watched`
 *   or after today, or a rating off the scale throws `RefusedWatch`, and nothing is written.
 *
 * Answers null for a missing or soft-deleted title, or a season of one; otherwise the change.
 */
export async function saveWatchStatus(input: WatchInput, now = new Date()): Promise<WatchChange | null> {
  const { target, status, watchedOn, rewatch, rating, notes } = input;
  if (rating !== undefined && rating !== null && !isRating(rating)) {
    throw new RefusedWatch(`rating is ${RATING_MIN} to ${RATING_MAX} in half steps`);
  }
  if (watchedOn !== undefined && status !== "watched") throw new RefusedWatch("a watch day goes with watched");
  if (rewatch && status !== "watched") throw new RefusedWatch("a rewatch goes with watched");
  if (watchedOn && isFuture(watchedOn, now)) throw new RefusedWatch("a watch day can't be after today");

  return db.transaction(async (tx) => {
    const found = await lockTarget(tx, target);
    if (!found) return null;
    if (status !== undefined && !allowed(found.kind).includes(status)) {
      throw new RefusedWatch(found.kind === "tv"
        ? "a show's own status is only dropped: its other states are its seasons'"
        : `status must be one of ${allowed(found.kind).join(", ")}`);
    }
    const prior = await readRow(tx, found);
    const after: WatchRow = { ...(prior ?? blank(found.kind)) };
    let appended: number | null = null;
    if (status === "parked" && after.status !== "parked") {
      const from = found.kind === "tv" ? await showState(tx, found.titleId!) : after.status;
      if (!TITLE_PARKS_FROM.includes(from as string)) {
        throw new RefusedWatch("only a film or a show to watch or being watched can be parked");
      }
    }

    if (status === "watched" && prior?.status === "watched" && !rewatch) {
      // Already so: the mark that did it logged the watch.
    } else if (status === "watched") {
      const on = watchedOn === undefined ? today(now) : watchedOn;
      // A rewatch leaves the status row as it is; a first watch (or one after leaving watched) sets it.
      if (prior?.status !== "watched") {
        after.status = "watched";
        after.watchedOn = on;
      }
      const [row] = await tx.insert(watchEvents)
        .values({ titleId: found.titleId, seasonId: found.seasonId, watchedOn: on, rewatchOf: await watchBefore(tx, found, on) })
        .returning({ id: watchEvents.id });
      appended = row.id;
    } else if (status !== undefined) {
      if (found.kind === "season" && status === "watching" && prior?.status !== "watching") after.startedOn = today(now);
      after.status = status;
    }
    // Set exactly while parked (title_status_parked_on_check): stamped on entering it, cleared on leaving it.
    if (found.kind !== "season" && after.status !== (prior ?? blank(found.kind)).status) {
      after.parkedOn = after.status === "parked" ? today(now) : null;
    }
    if (rating !== undefined) after.rating = rating;
    if (notes !== undefined) after.notes = notes;

    await writeRow(tx, found, after);
    return { target, kind: found.kind, prior, after, appended };
  });
}

const sameRow = (a: WatchRow, b: WatchRow) =>
  a.status === b.status && a.watchedOn === b.watchedOn && a.startedOn === b.startedOn
  && a.rating === b.rating && a.notes === b.notes && a.parkedOn === b.parkedOn;

/**
 * Undo one watch write: delete the event it appended and put the row back as it was, or delete the row it
 * made. Refuses, changing nothing, when the target is gone or another kind, the row is no longer as the
 * write left it, or another event has been logged since the one it appended.
 */
export async function undoWatchStatus(change: WatchChange): Promise<boolean> {
  return db.transaction(async (tx) => {
    const found = await lockTarget(tx, change.target);
    if (!found || found.kind !== change.kind) return false;
    const now = await readRow(tx, found);
    if (!now || !sameRow(now, change.after)) return false;
    if (change.appended !== null && (await newestEvent(tx, found)) !== change.appended) return false;

    if (change.appended !== null) await tx.delete(watchEvents).where(eq(watchEvents.id, change.appended));
    if (change.prior) await writeRow(tx, found, change.prior);
    else await deleteRow(tx, found);
    return true;
  });
}

/* ------------------------------------------------------------------
 * The parked review's *Off the watchlist* (task 8.8, TASK-200, D-182; frame F4: "removed, history kept")
 * ------------------------------------------------------------------ */

/** What *Off the watchlist* did: the title it removed and the moment, which its undo must still find. */
export type RemoveChange = { titleId: string; removedAt: string };

export function isRemoveChange(c: unknown): c is RemoveChange {
  if (!c || typeof c !== "object") return false;
  const { titleId, removedAt } = c as Record<string, unknown>;
  return typeof titleId === "string" && titleId.length > 0 && typeof removedAt === "string"
    && !Number.isNaN(Date.parse(removedAt));
}

/**
 * *Off the watchlist*: a parked film or show leaves the Ledger as a soft delete (hard rule 4), so it is in no
 * list, tab, slot, shelf, view or count, while its status row, ratings, notes and watches stay for its Undo
 * and its history. Only a parked title: any other throws `RefusedWatch`. Takes the title's add lock, so an
 * add can't read it live meanwhile. Null for a missing or already removed title.
 */
export async function removeParkedTitle(titleId: string, now = new Date()): Promise<RemoveChange | null> {
  return db.transaction(async (tx) => {
    await lockAdd(tx, titleId);
    const found = await lockTarget(tx, { titleId });
    if (!found) return null;
    const row = await readRow(tx, found);
    if (row?.status !== "parked") throw new RefusedWatch("only a parked title can be taken off the watchlist");
    await tx.update(titles).set({ deletedAt: now }).where(eq(titles.id, titleId));
    return { titleId, removedAt: now.toISOString() };
  });
}

/**
 * *Off the watchlist*'s undo: the title is live again, parked as it was. Refuses, changing nothing, unless the
 * title is still removed by that write (an add since brought it back, or it was removed again) and still parked.
 */
export async function undoRemoveParkedTitle(change: RemoveChange): Promise<boolean> {
  // The moment as the remove wrote it (ISO, milliseconds): any string Date.parse took reaches Postgres in one form.
  const removedAt = new Date(change.removedAt).toISOString();
  return db.transaction(async (tx) => {
    await lockAdd(tx, change.titleId);
    const [title] = await tx.select({ id: titles.id }).from(titles)
      .where(and(eq(titles.id, change.titleId), sql`${titles.deletedAt} = ${removedAt}::timestamptz`))
      .for("no key update");
    if (!title) return false;
    const [own] = await tx.select({ status: titleStatus.status }).from(titleStatus).where(eq(titleStatus.titleId, change.titleId));
    if (own?.status !== "parked") return false;
    await tx.update(titles).set({ deletedAt: null }).where(eq(titles.id, change.titleId));
    return true;
  });
}

/* ------------------------------------------------------------------ *
 * The add (task 8.2, TASK-184; data model 2.15, 2.20; D-28, D-64, D-217)
 * ------------------------------------------------------------------ */

/** What a film may be added as: *Dropped* and *Parked* are later choices (8.3, 8.8). */
export const ADD_FILM_STATUSES: readonly string[] = ["to_watch", "watching", "watched"];

export type AddInput = {
  kind: TitleKind;
  tmdbId: number;
  /** A film's status at the add; `to_watch` when left out. A show takes none. */
  status?: string;
  /** A show's *Watched through S{n}*: seasons 1…n are watched. 0 or left out is *none*. A film takes none. */
  watchedThrough?: number;
  /** The inbox note the add came from (D-64). */
  note?: number;
};

/** An add as a body sends it, or null when a field is missing or of the wrong kind. */
export function parseAddInput(body: Record<string, unknown>): AddInput | null {
  const { kind, tmdbId, status, watchedThrough, note } = body;
  if ((kind !== "movie" && kind !== "tv") || !isRowId(tmdbId)) return null;
  if (!(status === undefined || typeof status === "string")) return null;
  if (!(watchedThrough === undefined || Number.isInteger(watchedThrough))) return null;
  const n = note == null ? null : noteId(note);
  if (n === undefined) return null;
  return {
    kind, tmdbId,
    ...(status !== undefined && { status }),
    ...(watchedThrough !== undefined && { watchedThrough: watchedThrough as number }),
    ...(n !== null && { note: n }),
  };
}

/** What an add wrote, enough for its undo to take exactly that out again. */
export type AddChange = {
  titleId: string;
  kind: TitleKind;
  /** The add made the title, or brought a removed one back: its undo removes it again. */
  created: boolean;
  /** The status rows and watches the title held before the add (none for a new one; a removed one may
   * keep some): an undo that removes the title refuses once it holds more than these and the add's. */
  had: { rows: number; events: number };
  /** The film's `title_status` row as the add wrote it, with the watch it logged; null when it wrote none. */
  film: { row: WatchRow; event: number | null } | null;
  /** The seasons the add marked watched, each with the watch it logged. */
  seasons: { seasonId: string; event: number }[];
  /** The inbox note the add resolved. */
  note: number | null;
};

/** `collection`: the film's TMDB collection, which the route turns into a *Create* or *Join* offer (task 8.5). */
export type Added = {
  titleId: string; kind: TitleKind; name: string; created: boolean; note: number | null; change: AddChange;
  collection: CollectionRef | null;
};
export type AddAnswer = { status: "ok"; added: Added } | Exclude<TitleAnswer, { status: "ok" }>;

/** More seasons than any show has: a bound on what an undo may name. */
const MAX_SEASONS = 500;
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= INT_MAX;

/**
 * An add's change as the add could have written it, so a forged undo is a 400, never a 500 (task 8.2; also a
 * collection *Create*'s adds, task 8.5): a film's row is one of the rows an add writes (a status it takes, every
 * other field empty), with its watch exactly when it is `watched`; seasons are the title's own, a show's alone.
 */
export function isAddChange(c: unknown): c is AddChange {
  if (typeof c !== "object" || c === null) return false;
  const { titleId, kind, created, had, film, seasons, note } = c as Record<string, unknown>;
  if (kind !== "movie" && kind !== "tv") return false;
  if (typeof titleId !== "string" || !new RegExp(`^${kind}-\\d{1,10}$`).test(titleId)) return false;
  if (typeof created !== "boolean" || !(note === null || noteId(note) !== undefined)) return false;
  if (typeof had !== "object" || had === null) return false;
  const { rows, events } = had as Record<string, unknown>;
  if (!isCount(rows) || !isCount(events)) return false;

  if (film !== null) {
    if (kind !== "movie" || typeof film !== "object") return false;
    const { row, event } = film as Record<string, unknown>;
    if (typeof row !== "object" || row === null) return false;
    const { status, watchedOn, startedOn, rating, notes, parkedOn } = row as Record<string, unknown>;
    if (typeof status !== "string" || !ADD_FILM_STATUSES.includes(status)) return false;
    if ([watchedOn, startedOn, rating, notes, parkedOn].some((v) => v !== null)) return false;
    if (status === "watched" ? !isRowId(event) : event !== null) return false;
  }
  if (!Array.isArray(seasons) || seasons.length > MAX_SEASONS || (kind === "movie" && seasons.length > 0)) return false;
  return seasons.every((s) => {
    if (typeof s !== "object" || s === null) return false;
    const { seasonId, event } = s as Record<string, unknown>;
    return typeof seasonId === "string" && new RegExp(`^${titleId}-s\\d{1,4}$`).test(seasonId) && isRowId(event);
  });
}

/** A season or a film marked watched at the add: seen before, its day unknown (D-217). */
const WATCHED_AT_ADD: WatchRow = { status: "watched", watchedOn: null, startedOn: null, rating: null, notes: null, parkedOn: null };

/** One add or undo of a title at a time: two adds of a new title must not both think they made it. A write
 * that removes a title (none yet) takes it too, or an add could read it live and restore nothing. */
export const lockAdd = (tx: Tx, titleId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:add-title:${titleId}`}))`);

/** How many status rows (the title's own and its seasons') and watches a title holds. */
async function held(tx: Tx, titleId: string): Promise<{ rows: number; events: number }> {
  const ofTitle = tx.select({ id: seasons.id }).from(seasons).where(eq(seasons.titleId, titleId));
  const [{ n: own }] = await tx.select({ n: sql<number>`count(*)::int` }).from(titleStatus).where(eq(titleStatus.titleId, titleId));
  const [{ n: marks }] = await tx.select({ n: sql<number>`count(*)::int` }).from(seasonStatus)
    .where(inArray(seasonStatus.seasonId, ofTitle));
  const [{ n: events }] = await tx.select({ n: sql<number>`count(*)::int` }).from(watchEvents)
    .where(or(eq(watchEvents.titleId, titleId), inArray(watchEvents.seasonId, ofTitle)));
  return { rows: own + marks, events };
}

/** Log a watch whose day is unknown, chained to the item's watch before, as 8.3's mark with no day. */
async function logUnknownWatch(tx: Tx, found: Found): Promise<number> {
  const [row] = await tx.insert(watchEvents)
    .values({ titleId: found.titleId, seasonId: found.seasonId, watchedOn: null, rewatchOf: await watchBefore(tx, found, null) })
    .returning({ id: watchEvents.id });
  return row.id;
}

/**
 * Add a film or a show from TMDB (task 8.2): one `/movie|tv/{id}` read (`readTitle`), then one
 * transaction writing the catalog (`writeTitle`: the title, its seasons, its credits), the status chosen
 * and the inbox note the add came from (`resolveNote`, D-64).
 *
 * - Keyed on `(tmdb_id, kind)`: a re-add updates the title and its seasons rather than adding a second,
 *   and a removed title comes back as the same row, live again (hard rule 4).
 * - A re-add fills only what is empty (D-217): a film's status is written only when it has no
 *   `title_status` row, a season only when it has no `season_status` row. Changing a status is 8.3's.
 * - A film is added as `to_watch` (the default), `watching` or `watched`. A show's `watchedThrough` n
 *   marks seasons 1…n watched (Specials, season 0, never). Each watched mark logs a `watch_events` row
 *   whose day is unknown (D-217): seen before, dated later on 8.4's sheet.
 * - `watchedThrough` past the show's last season, a show's status or a film's `watchedThrough` throws
 *   `RefusedWatch` before anything is written; so does a status outside `ADD_FILM_STATUSES`.
 *
 * A TMDB failure is answered as `readTitle` answers it, and nothing is written.
 */
export async function addTitle(userId: string, input: AddInput): Promise<AddAnswer> {
  const { kind, tmdbId, status, watchedThrough = 0 } = input;
  if (kind === "tv" && status !== undefined) throw new RefusedWatch("a show's status at the add is its Watched through");
  if (kind === "movie" && watchedThrough !== 0) throw new RefusedWatch("only a show is watched through a season");
  if (status !== undefined && !ADD_FILM_STATUSES.includes(status)) {
    throw new RefusedWatch(`a film is added as one of ${ADD_FILM_STATUSES.join(", ")}`);
  }
  if (!Number.isInteger(watchedThrough) || watchedThrough < 0) throw new RefusedWatch("watchedThrough is a season number");

  const read = await readTitle(kind, tmdbId);
  if (read.status !== "ok") return read;
  const parsed = read.title;
  const last = Math.max(0, ...parsed.seasons.map((s) => s.seasonNumber));
  if (watchedThrough > last) throw new RefusedWatch(`this show has ${last} season${last === 1 ? "" : "s"}`);

  return db.transaction(async (tx) => ({ status: "ok", added: await writeAdd(tx, userId, parsed, input) }) as const);
}

/**
 * An add's writes inside the caller's transaction (`addTitle`'s, and a collection's *Create*, task 8.5): the
 * input already checked and the title already read. Takes the title's add lock first.
 */
export async function writeAdd(tx: Tx, userId: string, parsed: TmdbTitle, input: AddInput): Promise<Added> {
  const { kind, status, watchedThrough = 0, note } = input;
  await lockAdd(tx, parsed.title.id);
  const [before] = await tx.select({ deletedAt: titles.deletedAt }).from(titles)
    .where(and(eq(titles.tmdbId, parsed.title.tmdbId), eq(titles.kind, kind)));
  const titleId = await writeTitle(tx, parsed);
  const created = !before || before.deletedAt !== null;
  if (before?.deletedAt) await tx.update(titles).set({ deletedAt: null }).where(eq(titles.id, titleId));
  const had = created ? await held(tx, titleId) : { rows: 0, events: 0 };

  let film: AddChange["film"] = null;
  const marked: AddChange["seasons"] = [];
  if (kind === "movie") {
    const found: Found = { kind, titleId, seasonId: null };
    if (!(await readRow(tx, found))) {
      const row = status === "watched" ? WATCHED_AT_ADD : { ...blank(kind), status: status ?? "to_watch" };
      await writeRow(tx, found, row);
      film = { row, event: row.status === "watched" ? await logUnknownWatch(tx, found) : null };
    }
  } else if (watchedThrough > 0) {
    const empty = await tx.select({ id: seasons.id }).from(seasons)
      .leftJoin(seasonStatus, eq(seasonStatus.seasonId, seasons.id))
      .where(and(eq(seasons.titleId, titleId), between(seasons.seasonNumber, 1, watchedThrough), isNull(seasonStatus.seasonId)))
      .orderBy(asc(seasons.seasonNumber));
    for (const { id } of empty) {
      const found: Found = { kind: "season", titleId: null, seasonId: id };
      await writeRow(tx, found, WATCHED_AT_ADD);
      marked.push({ seasonId: id, event: await logUnknownWatch(tx, found) });
    }
  }

  const resolved = note === undefined ? null : await resolveNote(tx, userId, note, { titleId });
  const change: AddChange = { titleId, kind, created, had, film, seasons: marked, note: resolved };
  return { titleId, kind, name: parsed.title.name, created, note: resolved, change, collection: parsed.collection };
}

/**
 * An add's undo (task 8.2): deletes the watches it logged and the status rows it wrote, removes the
 * title again when the add made it or brought it back (a soft delete, hard rule 4), and reopens the
 * note it resolved (`reopenNote`, D-64). The catalog's update stays: TMDB's facts, not the owner's.
 *
 * Refuses, changing nothing, when the title is gone or another kind, a row the add wrote is no longer as
 * it left it, a watch has been logged on one of its items since, or a title the add made has gained a
 * status row or a watch the add didn't write.
 */
export async function undoAddTitle(userId: string, change: AddChange): Promise<boolean> {
  return db.transaction((tx) => undoAddIn(tx, userId, change));
}

/**
 * An add's undo inside the caller's transaction (`undoAddTitle`'s, and a collection *Create*'s undo, task 8.5).
 * It reads everything before it writes anything, so a refusal (false) has changed nothing.
 */
export async function undoAddIn(tx: Tx, userId: string, change: AddChange): Promise<boolean> {
  await lockAdd(tx, change.titleId);
  const [title] = await tx.select({ kind: titles.kind }).from(titles)
    .where(and(eq(titles.id, change.titleId), isNull(titles.deletedAt))).for("no key update");
  if (!title || title.kind !== change.kind) return false;

  const filmFound: Found = { kind: change.kind, titleId: change.titleId, seasonId: null };
  if (change.film) {
    const now = await readRow(tx, filmFound);
    if (!now || !sameRow(now, change.film.row)) return false;
    if (change.film.event !== null && (await newestEvent(tx, filmFound)) !== change.film.event) return false;
  }
  const seasonIds = change.seasons.map((s) => s.seasonId);
  const own = seasonIds.length === 0 ? [] : await tx.select({ id: seasons.id }).from(seasons)
    .where(and(inArray(seasons.id, seasonIds), eq(seasons.titleId, change.titleId)));
  if (own.length !== new Set(seasonIds).size || own.length !== seasonIds.length) return false;
  for (const { seasonId, event } of change.seasons) {
    const found: Found = { kind: "season", titleId: null, seasonId };
    const now = await readRow(tx, found);
    if (!now || !sameRow(now, WATCHED_AT_ADD) || (await newestEvent(tx, found)) !== event) return false;
  }

  const events = [
    ...(change.film && change.film.event !== null ? [change.film.event] : []), ...change.seasons.map((s) => s.event),
  ];
  if (change.created) {
    // A title the add made goes again only while it holds nothing but what it held before and the add wrote.
    const now = await held(tx, change.titleId);
    const wrote = change.seasons.length + (change.film ? 1 : 0);
    if (now.rows !== change.had.rows + wrote || now.events !== change.had.events + events.length) return false;
  }

  if (events.length) await tx.delete(watchEvents).where(inArray(watchEvents.id, events));
  if (seasonIds.length) await tx.delete(seasonStatus).where(inArray(seasonStatus.seasonId, seasonIds));
  if (change.film) await deleteRow(tx, filmFound);
  if (change.created) await tx.update(titles).set({ deletedAt: sql`now()` }).where(eq(titles.id, change.titleId));
  if (change.note !== null) await reopenNote(tx, userId, change.note, { titleId: change.titleId });
  return true;
}
