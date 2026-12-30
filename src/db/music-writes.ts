/**
 * Following an artist, *Not for me*, an album's tracks on first open (task 9.2, TASK-230, F-55; data model
 * 2.15, 2.21; D-43, D-64, D-75, D-217), and an album's status, listens and track marks (task 9.3, TASK-232).
 *
 * - **The follow** (`followArtist`): one artist read through `readArtist` (the artist and their release
 *   groups; no recording is asked), then one transaction: the catalog (`writeArtist`, which takes the catalog's
 *   advisory lock first, so nothing here locks a row before it), the artist's follow, a `to_listen`
 *   `album_status` row for each of the artist's albums of a kept release type that has no row, and the inbox
 *   note the follow came from (`resolveNote`, D-64). A new follow is `want`, with the types sent or studio
 *   albums alone. A re-follow updates the catalog, keeps the follow's state, and its types unless types are
 *   sent; it fills only what is empty (D-217 (3)), so an album already listened or *Not for me* stays so.
 *   Which albums a type keeps is `album_progress.release_type`, never mapped here.
 * - **Its undo** (`undoFollow`) deletes the status rows the follow wrote, puts the follow back as it was (or
 *   takes it away) and reopens the note. The catalog stays: MusicBrainz's facts, not the owner's.
 * - ***Not for me*** (`hideAlbums`) hides albums still to listen, one or several in one write (frame C18's trim
 *   on follow, C9's ⋯ later); its undo (`undoHide`) puts each back as it was.
 * - **Tracks on first open** (`loadAlbumTracks`): an album with tracks answers them; one without reads its
 *   canonical release through `readAlbumTracks` and writes them (`writeAlbumTracks`). One album at a time,
 *   never the whole discography, to stay inside MusicBrainz's request budget (D-75).
 * - **The status write** (`saveAlbumStatus`, `saveTrackMark`): to listen, listened or skipped, a rating and
 *   notes; every *listened* logs a listen and marks the album's unmarked tracks. One undo (`undoMusicStatus`).
 *
 * Every write to one artist's follow or its albums' status takes that artist's follow lock (`lockFollow`),
 * after the catalog's lock when it takes both; an undo reads everything before it writes, so a refusal
 * (false) has changed nothing. The reads of `album_progress` sit here, not in `music-queries.ts`, because they run
 * inside the follow's transaction.
 */
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { albumStatus, albumTracks, albumTrackStatus, albums, artistFollows, artists, db, listenEvents } from "./index";
import { writeAlbumTracks, writeArtist } from "./music-catalog";
import type { Tx } from "./write-base";
import { reopenNote, resolveNote } from "./inbox-writes";
import { isDay, isFuture, today } from "@/lib/finish-date";
import { noteId } from "@/lib/inbox";
import { readAlbumTracks, readArtist, type MbAlbum, type MbArtist, type MbFailure } from "@/lib/musicbrainz";
import { RATING_MAX, RATING_MIN, isRating } from "@/lib/rating";
import { isRowId } from "@/lib/row-id";

/** The release types a follow keeps, as `artist_follows_release_types_check` allows them, in the screen's order. */
export const RELEASE_TYPES = ["studio", "ep", "single", "live", "compilation"] as const;
export type ReleaseType = (typeof RELEASE_TYPES)[number];
export const FOLLOW_STATES = ["want", "listening"] as const;

/** A follow refused before anything is written: the route's 400. */
export class RefusedFollow extends Error {}
/** *Not for me* on an album that isn't live: the route's 404. */
export class NoSuchAlbum extends Error {
  constructor() {
    super("No such album.");
  }
}
/** *Not for me* on an album that isn't to listen any more: the route's 409. */
export class NotToListen extends Error {
  constructor() {
    super("Only an album still to listen can be hidden.");
  }
}

/** A type list a follow may store: one or more known types, each once, in `RELEASE_TYPES`' order; else undefined. */
export function releaseTypes(v: unknown): ReleaseType[] | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length > RELEASE_TYPES.length) return undefined;
  if (!v.every((t) => (RELEASE_TYPES as readonly unknown[]).includes(t)) || new Set(v).size !== v.length) return undefined;
  return RELEASE_TYPES.filter((t) => v.includes(t));
}

/** One follow or follow undo, and one *Not for me* or its undo, of an artist's albums at a time. */
const lockFollow = (tx: Tx, artistId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:music-follow:${artistId}`}))`);

/** A list of values as SQL: `a, b, c`, each a parameter. */
const list = (values: readonly string[]): SQL => sql.join(values.map((v) => sql`${v}`), sql`, `);

/* ------------------------------------------------------------------ *
 * The follow
 * ------------------------------------------------------------------ */

export type FollowInput = {
  /** The artist's MusicBrainz id, from a search result. */
  mbid: string;
  /** The release types to keep; a new follow keeps studio albums alone, a re-follow its own, when left out. */
  types?: ReleaseType[];
  /** The inbox note the follow came from (D-64). */
  note?: number;
};

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A follow as a body sends it, or null when a field is missing or of the wrong kind. */
export function parseFollowInput(body: Record<string, unknown>): FollowInput | null {
  const { mbid, types, note } = body;
  if (typeof mbid !== "string" || !MBID.test(mbid)) return null;
  const kept = types === undefined ? undefined : releaseTypes(types);
  if (types !== undefined && !kept) return null;
  const n = note == null ? null : noteId(note);
  if (n === undefined) return null;
  return { mbid, ...(kept && { types: kept }), ...(n !== null && { note: n }) };
}

/** A follow row as stored. */
export type FollowRow = { state: string; releaseTypes: string[] };

/** What a follow wrote, enough for its undo to take exactly that out again. */
export type FollowChange = {
  artistId: string;
  /** The follow before (null: there was none) and as the follow left it. */
  before: FollowRow | null;
  after: FollowRow;
  /** The albums given a `to_listen` row by this follow. */
  albums: string[];
  /** The inbox note it resolved. */
  note: number | null;
};

/** One of the artist's albums, for the trim (frame C18): its type, year and where it stands. */
export type FollowedAlbum = { id: string; title: string; releaseType: string; releaseYear: number | null; status: string };

export type Followed = {
  artistId: string; name: string; disambiguation: string | null;
  /** A new follow (true), or a re-follow of an artist already followed. */
  created: boolean;
  state: string; releaseTypes: string[];
  /** Every live album of the artist's, in release order. */
  albums: FollowedAlbum[];
  note: number | null;
  change: FollowChange;
};

export type FollowAnswer = { status: "ok"; followed: Followed } | MbFailure;

/**
 * Follow an artist from a MusicBrainz result (task 9.2): one artist read, then one transaction (`writeFollow`).
 * A type list that is empty or names an unknown type throws `RefusedFollow` before MusicBrainz is asked (the
 * CHECK allows an empty list, which would read 0 of 0; TASK-228's schema review). A MusicBrainz failure is
 * answered as `readArtist` answers it, and nothing is written.
 */
export async function followArtist(userId: string, input: FollowInput): Promise<FollowAnswer> {
  const types = input.types === undefined ? undefined : releaseTypes(input.types);
  if (input.types !== undefined && !types) {
    throw new RefusedFollow(`types is one or more of ${RELEASE_TYPES.join(", ")}, each once`);
  }
  const read = await readArtist(input.mbid);
  if (read.status !== "ok") return read;
  const checked = { ...input, ...(types && { types }) };
  return db.transaction(async (tx) => ({ status: "ok", followed: await writeFollow(tx, userId, read.artist, read.albums, checked) }) as const);
}

/** A follow's writes inside the caller's transaction: the artist already read. */
export async function writeFollow(tx: Tx, userId: string, artist: MbArtist, albumRows: MbAlbum[], input: FollowInput): Promise<Followed> {
  const { artistId, albumIds } = await writeArtist(tx, artist, albumRows);
  await lockFollow(tx, artistId);
  const [before] = await tx.select({ state: artistFollows.state, releaseTypes: artistFollows.releaseTypes })
    .from(artistFollows).where(eq(artistFollows.artistId, artistId));
  const after: FollowRow = { state: before?.state ?? "want", releaseTypes: input.types ?? before?.releaseTypes ?? ["studio"] };
  await tx.insert(artistFollows).values({ artistId, ...after })
    .onConflictDoUpdate({ target: artistFollows.artistId, set: { releaseTypes: after.releaseTypes } });

  const kept = albumIds.length === 0 ? [] : await tx.execute<{ album_id: string }>(sql`
    SELECT album_id FROM album_progress
    WHERE album_id IN (${list(albumIds)}) AND release_type IN (${list(after.releaseTypes)})`);
  const written = kept.length === 0 ? [] : await tx.insert(albumStatus)
    .values(kept.map((k) => ({ albumId: k.album_id, status: "to_listen" })))
    .onConflictDoNothing()
    .returning({ albumId: albumStatus.albumId });

  const note = input.note === undefined ? null : await resolveNote(tx, userId, input.note, { artistId });
  const listed = await tx.execute<{ id: string; title: string; release_type: string; release_year: number | null; status: string }>(sql`
    SELECT ap.album_id AS id, al.title, ap.release_type, ap.release_year, ap.status
    FROM album_progress ap JOIN albums al ON al.id = ap.album_id
    WHERE ap.artist_id = ${artistId}
    ORDER BY al.first_release_date, al.title, al.id`);
  const change: FollowChange = {
    artistId, before: before ? { state: before.state, releaseTypes: before.releaseTypes } : null, after,
    albums: written.map((w) => w.albumId).sort(), note,
  };
  return {
    artistId, name: artist.name, disambiguation: artist.disambiguation, created: !before,
    state: after.state, releaseTypes: after.releaseTypes,
    albums: listed.map((r) => ({ id: r.id, title: r.title, releaseType: r.release_type, releaseYear: r.release_year, status: r.status })),
    note, change,
  };
}

const sameRow = (a: FollowRow, b: FollowRow) =>
  a.state === b.state && a.releaseTypes.length === b.releaseTypes.length && a.releaseTypes.every((t, i) => t === b.releaseTypes[i]);

/**
 * A follow's undo: deletes the `to_listen` rows it wrote, puts the follow back as it was (deletes it when there
 * was none) and reopens the note it resolved (`reopenNote`, D-64). Refuses, changing nothing, once the follow
 * is no longer as the follow left it or a row it wrote has changed (listened, hidden, rated, noted).
 */
export async function undoFollow(userId: string, change: FollowChange): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockFollow(tx, change.artistId);
    const [now] = await tx.select({ state: artistFollows.state, releaseTypes: artistFollows.releaseTypes })
      .from(artistFollows).where(eq(artistFollows.artistId, change.artistId)).for("update");
    if (!now || !sameRow(now, change.after)) return false;
    if (change.albums.length > 0) {
      const rows = await tx.select({ albumId: albumStatus.albumId }).from(albumStatus)
        .innerJoin(albums, eq(albums.id, albumStatus.albumId))
        .where(and(inArray(albumStatus.albumId, change.albums), eq(albums.artistId, change.artistId),
          eq(albumStatus.status, "to_listen"), isNull(albumStatus.rating), isNull(albumStatus.notes)))
        .for("update", { of: albumStatus });
      if (rows.length !== change.albums.length) return false;
      await tx.delete(albumStatus).where(inArray(albumStatus.albumId, change.albums));
    }
    if (change.before) {
      await tx.update(artistFollows).set(change.before).where(eq(artistFollows.artistId, change.artistId));
    } else {
      await tx.delete(artistFollows).where(eq(artistFollows.artistId, change.artistId));
    }
    if (change.note !== null) await reopenNote(tx, userId, change.note, { artistId: change.artistId });
    return true;
  });
}

/**
 * An id the catalog writes: a slug (`writeArtist`'s and its albums'). One cut at its 120 characters can end in a
 * hyphen, and `freeId` then adds another, so neither is refused.
 */
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const isSlug = (v: unknown): v is string => typeof v === "string" && v.length <= 300 && SLUG.test(v);
/** More albums than any artist has: a bound on what an undo may name. */
const MAX_ALBUMS = 2_000;

function isFollowRow(v: unknown): v is FollowRow {
  if (typeof v !== "object" || v === null) return false;
  const { state, releaseTypes: types } = v as Record<string, unknown>;
  return (FOLLOW_STATES as readonly unknown[]).includes(state) && releaseTypes(types) !== undefined;
}

const slugList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_ALBUMS && v.every(isSlug) && new Set(v).size === v.length;

/** A follow's change as a follow could have written it, so a forged undo is a 400, never a 500. */
export function isFollowChange(c: unknown): c is FollowChange {
  if (typeof c !== "object" || c === null) return false;
  const { artistId, before, after, albums: ids, note } = c as Record<string, unknown>;
  return isSlug(artistId) && (before === null || isFollowRow(before)) && isFollowRow(after)
    && slugList(ids) && (note === null || noteId(note) !== undefined);
}

/**
 * The search's *Open*, not *Add* (frame C17): of these MusicBrainz ids, the live artists that are followed,
 * each with its id and the follow's state.
 */
export async function followedArtists(mbids: string[]): Promise<Map<string, { artistId: string; state: string }>> {
  if (mbids.length === 0) return new Map();
  const rows = await db.select({ mbid: artists.mbid, artistId: artists.id, state: artistFollows.state }).from(artists)
    .innerJoin(artistFollows, eq(artistFollows.artistId, artists.id))
    .where(and(inArray(artists.mbid, mbids), isNull(artists.deletedAt)));
  return new Map(rows.map((r) => [r.mbid, { artistId: r.artistId, state: r.state }]));
}

/* ------------------------------------------------------------------ *
 * Not for me
 * ------------------------------------------------------------------ */

/** What *Not for me* changed: each album, and whether it had a status row before (else it had none). */
export type HideChange = { albums: { albumId: string; had: boolean }[] };

/** The artists of these live albums (of live artists), one entry per album found. */
async function liveAlbums(tx: Tx, ids: string[]) {
  return tx.select({ id: albums.id, artistId: albums.artistId }).from(albums)
    .innerJoin(artists, and(eq(artists.id, albums.artistId), isNull(artists.deletedAt)))
    .where(and(inArray(albums.id, ids), isNull(albums.deletedAt)));
}

/** Each artist's follow lock, in id order, so two writes over the same artists can't wait on each other. */
async function lockArtists(tx: Tx, found: { artistId: string }[]) {
  for (const a of [...new Set(found.map((f) => f.artistId))].sort()) await lockFollow(tx, a);
}

/**
 * *Not for me* (task 9.2): hides albums still to listen (a `to_listen` row, or none), so they leave the artist's
 * to-listen list and count (`artist_progress`). All or nothing: an album that isn't live throws `NoSuchAlbum`,
 * one that is anything but to listen `NotToListen`, and nothing is written.
 */
export async function hideAlbums(albumIds: string[]): Promise<HideChange> {
  const ids = [...new Set(albumIds)];
  return db.transaction(async (tx) => {
    const found = await liveAlbums(tx, ids);
    if (found.length !== ids.length) throw new NoSuchAlbum();
    await lockArtists(tx, found);
    const rows = await tx.select({ albumId: albumStatus.albumId, status: albumStatus.status }).from(albumStatus)
      .where(inArray(albumStatus.albumId, ids)).for("update");
    if (rows.some((r) => r.status !== "to_listen")) throw new NotToListen();
    await tx.insert(albumStatus).values(ids.map((albumId) => ({ albumId, status: "not_for_me" })))
      .onConflictDoUpdate({ target: albumStatus.albumId, set: { status: "not_for_me" } });
    const had = new Set(rows.map((r) => r.albumId));
    return { albums: ids.map((albumId) => ({ albumId, had: had.has(albumId) })) };
  });
}

/**
 * *Not for me*'s undo: each album back to listen as it was, its row's status put back to `to_listen` (its
 * rating and notes untouched), or the row taken away when it had none. Refuses, changing nothing, once one of
 * them is no longer `not_for_me` or no longer live, or a row the hide created has gained a rating or notes
 * since (taking it away would drop them).
 */
export async function undoHide(change: HideChange): Promise<boolean> {
  const ids = change.albums.map((a) => a.albumId);
  return db.transaction(async (tx) => {
    const found = await liveAlbums(tx, ids);
    if (found.length !== ids.length) return false;
    await lockArtists(tx, found);
    const rows = await tx.select({ albumId: albumStatus.albumId, rating: albumStatus.rating, notes: albumStatus.notes })
      .from(albumStatus)
      .where(and(inArray(albumStatus.albumId, ids), eq(albumStatus.status, "not_for_me"))).for("update");
    if (rows.length !== ids.length) return false;
    const had = change.albums.filter((a) => a.had).map((a) => a.albumId);
    const none = change.albums.filter((a) => !a.had).map((a) => a.albumId);
    const created = new Set(none);
    if (rows.some((r) => created.has(r.albumId) && (r.rating !== null || r.notes !== null))) return false;
    if (had.length) await tx.update(albumStatus).set({ status: "to_listen" }).where(inArray(albumStatus.albumId, had));
    if (none.length) await tx.delete(albumStatus).where(inArray(albumStatus.albumId, none));
    return true;
  });
}

/** *Not for me*'s change as it could have been written, so a forged undo is a 400. */
export function isHideChange(c: unknown): c is HideChange {
  if (typeof c !== "object" || c === null) return false;
  const { albums: list } = c as Record<string, unknown>;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_ALBUMS) return false;
  const ok = list.every((a) => typeof a === "object" && a !== null
    && isSlug((a as Record<string, unknown>).albumId) && typeof (a as Record<string, unknown>).had === "boolean");
  return ok && new Set(list.map((a) => (a as { albumId: string }).albumId)).size === list.length;
}

/** An album id a request names: a slug, or undefined. */
export const albumParam = (v: unknown): string | undefined => (isSlug(v) ? v : undefined);

/* ------------------------------------------------------------------ *
 * Tracks on first open
 * ------------------------------------------------------------------ */

export type AlbumTrack = { id: number; position: number; title: string; lengthMs: number | null; recordingMbid: string };
export type TracksLoaded = {
  status: "ok"; albumId: string; releaseMbid: string | null; tracks: AlbumTrack[];
  /** MusicBrainz was asked (the album's first open), or the tracks were already stored. */
  loaded: boolean;
};

async function storedTracks(albumId: string): Promise<AlbumTrack[]> {
  return db.select({
    id: albumTracks.id, position: albumTracks.position, title: albumTracks.title, lengthMs: albumTracks.lengthMs,
    recordingMbid: albumTracks.recordingMbid,
  }).from(albumTracks).where(eq(albumTracks.albumId, albumId)).orderBy(albumTracks.position);
}

/**
 * One album's tracks, for 9.3's album sheet and 9.4's ranker: the stored ones when the album has any (no
 * call), else its canonical release read now (`readAlbumTracks`, reusing a stored `release_mbid`) and written.
 * Null when the album isn't live. A MusicBrainz failure is answered as the client answers it, writing nothing.
 */
export async function loadAlbumTracks(albumId: string): Promise<TracksLoaded | MbFailure | null> {
  const [album] = await db.select({ mbid: albums.mbid, releaseMbid: albums.releaseMbid }).from(albums)
    .innerJoin(artists, and(eq(artists.id, albums.artistId), isNull(artists.deletedAt)))
    .where(and(eq(albums.id, albumId), isNull(albums.deletedAt)));
  if (!album) return null;
  const have = await storedTracks(albumId);
  if (have.length > 0) return { status: "ok", albumId, releaseMbid: album.releaseMbid, tracks: have, loaded: false };

  const read = await readAlbumTracks(album.mbid, album.releaseMbid);
  if (read.status !== "ok") return read;
  await db.transaction((tx) => writeAlbumTracks(tx, albumId, read.releaseMbid, read.tracks));
  return { status: "ok", albumId, releaseMbid: read.releaseMbid, tracks: await storedTracks(albumId), loaded: true };
}

/* ------------------------------------------------------------------ *
 * Listened, rated, logged (task 9.3, TASK-232; data model 2.21; D-65, D-67, D-244)
 * ------------------------------------------------------------------ */

/** What a status write sets. *Not for me* is `hideAlbums`' and `parked` is *Park*'s (TASK-234). */
export const ALBUM_STATUSES = ["to_listen", "listened", "skipped"] as const;
export type AlbumStatus = (typeof ALBUM_STATUSES)[number];
/** Every status a row may hold (`album_status_status_check`), for an undo's rows. */
const STORED_ALBUM_STATUSES: readonly string[] = [...ALBUM_STATUSES, "parked", "not_for_me"];
/** A track's mark; none (no row) is unmarked. */
export const TRACK_MARKS = ["listened", "skipped"] as const;
export type TrackMark = (typeof TRACK_MARKS)[number];

export type AlbumInput = {
  albumId: string;
  /** undefined = leave it. */
  status?: AlbumStatus;
  /** The listen's Eastern day (D-67), only with `listened`: undefined = today, NULL = unknown. */
  listenedOn?: string | null;
  /** undefined = leave it; NULL clears it. */
  rating?: number | null;
  /** undefined = leave it; NULL clears it. */
  notes?: string | null;
};

/** An `album_status` row. */
export type AlbumRow = { status: string; rating: number | null; notes: string | null; parkedOn: string | null };

/** Everything a status write can change on one album: its row, its newest listen and its tracks' marks. */
export type AlbumState = {
  row: AlbumRow | null;
  /** The last listen logged (the highest id), or null. */
  event: number | null;
  /** The marked tracks' ids, ascending. */
  listened: number[]; skipped: number[];
};

/** What a write changed, enough for its undo to put exactly that back, and the album as the write left it. */
export type AlbumChange = {
  kind: "album"; albumId: string;
  /** The row before, or null when there was none. */
  prior: AlbumRow | null;
  /** The `listen_events` row this write appended. */
  appended: number | null;
  /** The unmarked tracks this write marked listened. */
  marked: number[];
  after: AlbumState;
};
export type TrackChange = {
  kind: "track"; albumId: string; trackId: number;
  /** The mark before, or null for unmarked. */
  prior: TrackMark | null;
  after: AlbumState;
};
export type MusicChange = AlbumChange | TrackChange;

/** A status write refused by what it asks or what is stored: nothing is written, and the route answers 400. */
export class RefusedAlbum extends Error {}

/** Take a live album's lock (its artist's follow lock), or answer false when it isn't live. */
async function lockAlbum(tx: Tx, albumId: string): Promise<boolean> {
  const found = await liveAlbums(tx, [albumId]);
  await lockArtists(tx, found);
  return found.length === 1;
}

async function albumState(tx: Tx, albumId: string): Promise<AlbumState> {
  const [row] = await tx.select({
    status: albumStatus.status, rating: albumStatus.rating, notes: albumStatus.notes, parkedOn: albumStatus.parkedOn,
  }).from(albumStatus).where(eq(albumStatus.albumId, albumId)).for("update");
  const [last] = await tx.select({ id: listenEvents.id }).from(listenEvents)
    .where(eq(listenEvents.albumId, albumId)).orderBy(desc(listenEvents.id)).limit(1);
  const marked = await tx.select({ id: albumTrackStatus.trackId, status: albumTrackStatus.status }).from(albumTrackStatus)
    .innerJoin(albumTracks, eq(albumTracks.id, albumTrackStatus.trackId))
    .where(eq(albumTracks.albumId, albumId)).orderBy(albumTrackStatus.trackId);
  const ids = (mark: TrackMark) => marked.filter((m) => m.status === mark).map((m) => m.id);
  return { row: row ?? null, event: last?.id ?? null, listened: ids("listened"), skipped: ids("skipped") };
}

/** The listen a new one on `on` follows, its `relisten_of`, in watch's order (`watchBefore`, 8.3): the latest on or
 * before that day, an undated listen first, two on one day the later logged; null when it would be the first. */
async function listenBefore(tx: Tx, albumId: string, on: string | null): Promise<number | null> {
  const undated = isNull(listenEvents.listenedOn);
  const [row] = await tx.select({ id: listenEvents.id }).from(listenEvents)
    .where(and(eq(listenEvents.albumId, albumId), on === null ? undated : or(undated, sql`${listenEvents.listenedOn} <= ${on}::date`)))
    .orderBy(sql`${listenEvents.listenedOn} DESC NULLS LAST`, desc(listenEvents.id)).limit(1);
  return row?.id ?? null;
}

/**
 * Set an album's status, rating or notes, in one transaction under its artist's follow lock.
 *
 * - `listened` appends a `listen_events` row on `listenedOn` (today when left out, NULL when unknown), its
 *   `relisten_of` the listen before it, and marks the album's unmarked tracks listened, a skipped one staying
 *   skipped (MR-Q9). On an album already listened it is a relisten: the status row stays as it is.
 * - Any other status leaves the log and the tracks alone; leaving `parked` clears its day (the row's CHECK).
 * - A status outside `ALBUM_STATUSES`, any status on an album *Not for me* (bringing one back is 9.9's, D-248),
 *   a listen day without `listened` or after today, or a rating off the scale (D-244) throws
 *   `RefusedAlbum`, and nothing is written.
 *
 * Answers null for an album that isn't live; otherwise the change.
 */
export async function saveAlbumStatus(input: AlbumInput, now = new Date()): Promise<AlbumChange | null> {
  const { albumId, status, listenedOn, rating, notes } = input;
  if (status !== undefined && !ALBUM_STATUSES.includes(status)) {
    throw new RefusedAlbum(`status must be one of ${ALBUM_STATUSES.join(", ")}`);
  }
  if (rating !== undefined && rating !== null && !isRating(rating)) {
    throw new RefusedAlbum(`rating is ${RATING_MIN} to ${RATING_MAX} in half steps`);
  }
  if (listenedOn !== undefined && status !== "listened") throw new RefusedAlbum("a listen day goes with listened");
  if (listenedOn && isFuture(listenedOn, now)) throw new RefusedAlbum("a listen day can't be after today");

  return db.transaction(async (tx) => {
    if (!(await lockAlbum(tx, albumId))) return null;
    const { row: prior } = await albumState(tx, albumId);
    if (status !== undefined && prior?.status === "not_for_me") {
      throw new RefusedAlbum("an album marked Not for me has no status to set");
    }
    const row: AlbumRow = { ...(prior ?? { status: "to_listen", rating: null, notes: null, parkedOn: null }) };
    if (status !== undefined) Object.assign(row, { status, parkedOn: null });
    if (rating !== undefined) row.rating = rating;
    if (notes !== undefined) row.notes = notes;
    await tx.insert(albumStatus).values({ albumId, ...row }).onConflictDoUpdate({ target: albumStatus.albumId, set: row });

    let appended: number | null = null;
    let marked: number[] = [];
    if (status === "listened") {
      const on = listenedOn === undefined ? today(now) : listenedOn;
      const [event] = await tx.insert(listenEvents)
        .values({ albumId, listenedOn: on, relistenOf: await listenBefore(tx, albumId, on) })
        .returning({ id: listenEvents.id });
      appended = event.id;
      const ids = await tx.select({ trackId: albumTracks.id }).from(albumTracks).where(eq(albumTracks.albumId, albumId));
      marked = ids.length === 0 ? [] : (await tx.insert(albumTrackStatus)
        .values(ids.map(({ trackId }) => ({ trackId, status: "listened" })))
        .onConflictDoNothing()
        .returning({ id: albumTrackStatus.trackId })).map((m) => m.id);
    }
    return { kind: "album", albumId, prior, appended, marked, after: await albumState(tx, albumId) };
  });
}

const setMark = (tx: Tx, trackId: number, mark: TrackMark | null) => mark === null
  ? tx.delete(albumTrackStatus).where(eq(albumTrackStatus.trackId, trackId))
  : tx.insert(albumTrackStatus).values({ trackId, status: mark })
    .onConflictDoUpdate({ target: albumTrackStatus.trackId, set: { status: mark } });

/**
 * Mark one track listened or skipped, or NULL to unmark it. It never changes its album's status and logs no
 * listen: *Mark <album> listened* does. Null for a track whose album isn't live.
 */
export async function saveTrackMark(trackId: number, mark: TrackMark | null): Promise<TrackChange | null> {
  return db.transaction(async (tx) => {
    const [track] = await tx.select({ albumId: albumTracks.albumId }).from(albumTracks).where(eq(albumTracks.id, trackId));
    if (!track || !(await lockAlbum(tx, track.albumId))) return null;
    const before = await albumState(tx, track.albumId);
    const prior = before.listened.includes(trackId) ? "listened" : before.skipped.includes(trackId) ? "skipped" : null;
    await setMark(tx, trackId, mark);
    return { kind: "track", albumId: track.albumId, trackId, prior, after: await albumState(tx, track.albumId) };
  });
}

const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const sameAlbumRow = (a: AlbumRow | null, b: AlbumRow | null) => (a === null || b === null ? a === b
  : a.status === b.status && a.rating === b.rating && a.notes === b.notes && a.parkedOn === b.parkedOn);
const sameState = (a: AlbumState, b: AlbumState) => sameAlbumRow(a.row, b.row) && a.event === b.event
  && sameIds(a.listened, b.listened) && sameIds(a.skipped, b.skipped);

/**
 * Undo one status write or track mark: puts back exactly what it changed (the row, or none; the listen it
 * logged; the tracks it marked). Refuses, changing nothing, once the album is gone or anything on it (its row,
 * its newest listen, any track's mark) is no longer as the write left it.
 */
export async function undoMusicStatus(change: MusicChange): Promise<boolean> {
  const { albumId } = change;
  return db.transaction(async (tx) => {
    if (!(await lockAlbum(tx, albumId)) || !sameState(await albumState(tx, albumId), change.after)) return false;
    if (change.kind === "track") {
      // A mark names a track of this album, or there is nothing here to put back.
      const [track] = await tx.select({ albumId: albumTracks.albumId }).from(albumTracks).where(eq(albumTracks.id, change.trackId));
      if (track?.albumId !== albumId) return false;
      await setMark(tx, change.trackId, change.prior);
      return true;
    }
    if (change.appended !== null) await tx.delete(listenEvents).where(eq(listenEvents.id, change.appended));
    if (change.marked.length) await tx.delete(albumTrackStatus).where(inArray(albumTrackStatus.trackId, change.marked));
    if (change.prior) await tx.update(albumStatus).set(change.prior).where(eq(albumStatus.albumId, albumId));
    else await tx.delete(albumStatus).where(eq(albumStatus.albumId, albumId));
    return true;
  });
}

/** More tracks than any album has: a bound on what an undo may name. */
const MAX_TRACKS = 2_000;
const idList = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length <= MAX_TRACKS && v.every(isRowId) && new Set(v).size === v.length;

/** A track id a request names, or undefined. */
export const trackParam = (v: unknown): number | undefined => (isRowId(v) ? v : undefined);
export const isTrackMark = (v: unknown): v is TrackMark | null => v === null || (TRACK_MARKS as readonly unknown[]).includes(v);

function isAlbumRow(v: unknown): v is AlbumRow {
  if (typeof v !== "object" || v === null) return false;
  const { status, rating, notes, parkedOn } = v as Record<string, unknown>;
  return STORED_ALBUM_STATUSES.includes(status as string) && (rating === null || isRating(rating))
    && (notes === null || typeof notes === "string")
    && (status === "parked" ? isDay(parkedOn) : parkedOn === null);
}

function isAlbumState(v: unknown): v is AlbumState {
  if (typeof v !== "object" || v === null) return false;
  const { row, event, listened, skipped } = v as Record<string, unknown>;
  return (row === null || isAlbumRow(row)) && (event === null || isRowId(event)) && idList(listened) && idList(skipped);
}

/** A status write's change as it could have been written, so a forged undo is a 400, never a 500. */
export function isMusicChange(c: unknown): c is MusicChange {
  if (typeof c !== "object" || c === null) return false;
  const { kind, albumId, prior, after, appended, marked, trackId } = c as Record<string, unknown>;
  if (!isSlug(albumId) || !isAlbumState(after)) return false;
  if (kind === "track") return isRowId(trackId) && isTrackMark(prior);
  if (kind !== "album" || after.row === null || !(prior === null || isAlbumRow(prior))) return false;
  // A listen it logged is the album's newest, and the tracks it marked are listened.
  return (appended === null || (isRowId(appended) && appended === after.event))
    && idList(marked) && marked.every((id) => after.listened.includes(id));
}
