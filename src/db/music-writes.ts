/**
 * Following an artist, *Not for me* and an album's tracks on first open (task 9.2, TASK-230, F-55; data model
 * 2.15, 2.21; D-43, D-64, D-75, D-217).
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
 *
 * Every write to one artist's follow or its albums' status takes that artist's follow lock (`lockFollow`),
 * after the catalog's lock when it takes both; an undo reads everything before it writes, so a refusal
 * (false) has changed nothing. The reads of `album_progress` sit here, not in `queries.ts`, because they run
 * inside the follow's transaction.
 */
import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { albumStatus, albumTracks, albums, artistFollows, artists, db } from "./index";
import { writeAlbumTracks, writeArtist } from "./music-catalog";
import { reopenNote, resolveNote, type Tx } from "./writes";
import { noteId } from "@/lib/inbox";
import { readAlbumTracks, readArtist, type MbAlbum, type MbArtist, type MbFailure } from "@/lib/musicbrainz";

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

/** An id the catalog writes: a slug (`writeArtist`'s and its albums'). */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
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
