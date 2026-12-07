import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db, seasons, seasonStatus, titles, titleStatus, watchEvents } from "./index";
import type { Tx } from "./writes";
import { isFuture, today } from "@/lib/finish-date";

/*
 * Watch status writes (task 8.3, TASK-186; data model 2.5b, 2.17, 2.20; D-67, D-91, D-213). A film's
 * status is its own `title_status` row. A show's state is derived from its seasons in `show_progress`,
 * never written: its own row takes only a rating, notes and `dropped` (parking is 8.8's). A season is
 * the unit watch counts (D-179). Every *watched* mark appends a `watch_events` row, the log as
 * `read_events` is for books; marking something already watched appends a rewatch whose `rewatch_of`
 * is the previous watch, and leaves the status row as it is. Nothing here carries a user_id (D-91).
 */

/** What a film's status write may set (parking is 8.8's, TASK-200). */
export const FILM_STATUSES: readonly string[] = ["to_watch", "watching", "watched", "dropped"];
/** A season's: never dropped or parked, which a show is (D-213). */
export const SEASON_STATUSES: readonly string[] = ["to_watch", "watching", "watched"];
/** A show's own row: `dropped`, or NULL to clear it. Its other states are its seasons' (2.20). */
export const SHOW_STATUSES: readonly (string | null)[] = ["dropped", null];

/** Every status a stored row may hold, by kind, for an undo's prior row (`parked` included: 8.8 writes it). */
export const STORED_STATUSES: Record<WatchKind, readonly (string | null)[]> = {
  movie: [...FILM_STATUSES, "parked"],
  tv: [...SHOW_STATUSES, "parked"],
  season: SEASON_STATUSES,
};

/** A watch rating (owner, TASK-186's plan gate): 0.5 to 5 in half steps. NULL is no rating. */
export const RATING_MIN = 0.5;
export const RATING_MAX = 5;

export function isRating(r: unknown): r is number {
  return typeof r === "number" && Number.isFinite(r) && r >= RATING_MIN && r <= RATING_MAX && Number.isInteger(r * 2);
}

export type WatchKind = "movie" | "tv" | "season";
export type WatchTarget = { titleId: string } | { seasonId: string };

export type WatchInput = {
  target: WatchTarget;
  /** undefined = leave it. NULL only for a show: clear its drop. */
  status?: string | null;
  /** The watch's Eastern day (D-67), only with `watched`: undefined = today, NULL = unknown. */
  watchedOn?: string | null;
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

/**
 * Set a film's, a show's or a season's status, watch day, rating or notes, in one transaction.
 *
 * - `watched` on something not watched sets the status and `watched_on` (`watchedOn`, today when left
 *   out, NULL when unknown) and appends a `watch_events` row, its `rewatch_of` the item's previous watch.
 * - `watched` on something already watched is a rewatch: the event is appended the same way, and the
 *   status and `watched_on` stay as they are. Re-dating a watch is 8.4's sheet (TASK-191).
 * - A season entering `watching` stamps `started_on` with today, Eastern (D-213 (3)); staying keeps it.
 * - A title's status change clears `parked_on` (its CHECK): parking is 8.8's.
 * - A show takes only `dropped` or NULL; a status its kind doesn't take, a watch day without `watched`
 *   or after today, or a rating off the scale throws `RefusedWatch`, and nothing is written.
 *
 * Answers null for a missing or soft-deleted title, or a season of one; otherwise the change.
 */
export async function saveWatchStatus(input: WatchInput, now = new Date()): Promise<WatchChange | null> {
  const { target, status, watchedOn, rating, notes } = input;
  if (rating !== undefined && rating !== null && !isRating(rating)) {
    throw new RefusedWatch(`rating is ${RATING_MIN} to ${RATING_MAX} in half steps`);
  }
  if (watchedOn !== undefined && status !== "watched") throw new RefusedWatch("a watch day goes with watched");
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

    if (status === "watched") {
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
    if (found.kind !== "season" && after.status !== (prior ?? blank(found.kind)).status) after.parkedOn = null;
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
