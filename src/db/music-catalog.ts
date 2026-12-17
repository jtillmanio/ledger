/**
 * The music catalog's writes (task 9.1, F-55; data model 2.21; D-75): MusicBrainz's answers, parsed by
 * `src/lib/musicbrainz.ts`, become `artists`, `albums` and `album_tracks` rows.
 *
 * `writeArtist` takes an artist read (the artist and every release group) and upserts the artist and its
 * albums, keyed on `mbid`, so adding an artist again updates the rows and never adds a second (9.2's add
 * relies on this). It asks for no recording: tracks load when an album is first opened or ranked (9.2).
 * An album's `artist_id` is never moved, and an existing row keeps its id. `writeAlbumTracks` writes one
 * album's tracks from its canonical release, in place by `(album_id, position)`, since a delete and
 * re-insert would cascade the track marks (`album_track_status`), and records the release picked in
 * `albums.release_mbid`. Catalog only: neither writes a follow or a status row (the add's, TASK-230).
 * Neither touches `deleted_at`.
 */
import { and, eq, gt, inArray, like, sql } from "drizzle-orm";
import { slug } from "@/lib/issue-slug";
import type { MbAlbum, MbArtist, MbTrack } from "@/lib/musicbrainz";
import { albumTracks, albums, artists, db } from "./index";
import type { Tx } from "./writes";

/** The first of these ids nobody holds: the slug, then with `-x` added for as long as it is taken (as `bookId`). */
function freeId(candidates: string[], taken: ReadonlySet<string>): string {
  const free = candidates.find((c) => !taken.has(c));
  if (free) return free;
  let id = candidates[candidates.length - 1];
  while (taken.has(id)) id += "-x";
  return id;
}

/**
 * Whether a name has anything `slug` keeps. A name wholly in another script (日本語, Кино) slugs to nothing, so
 * its id is built from the mbid instead: otherwise an album's would be its artist's id alone, and an artist's
 * `unknown`.
 */
const sluggable = (s: string) => /[a-zA-Z0-9]/.test(s.normalize("NFKD").replace(/[^\x00-\x7f]/g, ""));

/** Every id in `table` that is `prefix` or starts with it (slugs hold only a-z, 0-9 and hyphens, so LIKE needs no escape). */
async function idsLike(tx: Tx, table: typeof artists | typeof albums, prefix: string): Promise<Set<string>> {
  const rows = await tx.select({ id: table.id }).from(table).where(like(table.id, `${prefix}%`));
  return new Set(rows.map((r) => r.id));
}

/**
 * `saveArtist` inside a transaction the caller holds, so an add (TASK-230) writes the catalog and the follow as
 * one. Answers the artist's id and the ids of the albums that are theirs: a release group already in the
 * catalog under another artist stays there (its `artist_id` never moves) and is left out of `albumIds`.
 */
export async function writeArtist(tx: Tx, artist: MbArtist, albumRows: MbAlbum[]): Promise<{ artistId: string; albumIds: string[] }> {
  // New ids are chosen by reading which are taken, so two adds at once must not choose together.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('music-catalog'))`);
  const fields = {
    name: artist.name, sortName: artist.sortName, disambiguation: artist.disambiguation,
    area: artist.area, beginYear: artist.beginYear,
  };
  const [known] = await tx.select({ id: artists.id }).from(artists).where(eq(artists.mbid, artist.mbid));
  const base = sluggable(artist.name) ? slug(artist.name) : `artist-${artist.mbid.slice(0, 8)}`;
  const newId = known ? known.id : freeId([base], await idsLike(tx, artists, base));
  const [{ id: artistId }] = await tx.insert(artists)
    .values({ id: newId, mbid: artist.mbid, ...fields })
    .onConflictDoUpdate({ target: artists.mbid, set: fields })
    .returning({ id: artists.id });

  if (albumRows.length === 0) return { artistId, albumIds: [] };
  const existing = new Map((await tx.select({ id: albums.id, mbid: albums.mbid }).from(albums)
    .where(inArray(albums.mbid, albumRows.map((a) => a.mbid)))).map((r) => [r.mbid, r.id]));
  const taken = await idsLike(tx, albums, artistId);
  const rows = albumRows.map((a) => {
    let id = existing.get(a.mbid);
    if (!id) {
      const year = a.firstReleaseDate?.slice(0, 4);
      id = freeId(sluggable(a.title)
        ? [slug(artistId, a.title), ...(year ? [slug(artistId, a.title, year)] : [])]
        : [`${artistId}-${a.mbid.slice(0, 8)}`], taken);
      taken.add(id);
    }
    return {
      id, mbid: a.mbid, artistId, title: a.title, primaryType: a.primaryType, secondaryTypes: a.secondaryTypes,
      firstReleaseDate: a.firstReleaseDate, coverUrl: a.coverUrl,
    };
  });
  const written = await tx.insert(albums).values(rows)
    .onConflictDoUpdate({
      target: albums.mbid,
      set: {
        title: sql`excluded.title`, primaryType: sql`excluded.primary_type`, secondaryTypes: sql`excluded.secondary_types`,
        firstReleaseDate: sql`excluded.first_release_date`, coverUrl: sql`excluded.cover_url`,
      },
    })
    .returning({ id: albums.id, mbid: albums.mbid, artistId: albums.artistId });
  const ids = new Map(written.filter((r) => r.artistId === artistId).map((r) => [r.mbid, r.id]));
  return { artistId, albumIds: albumRows.flatMap((a) => ids.get(a.mbid) ?? []) };
}

/** Write one artist and all their albums, in its own transaction. */
export async function saveArtist(artist: MbArtist, albumRows: MbAlbum[]) {
  return db.transaction((tx) => writeArtist(tx, artist, albumRows));
}

/**
 * One album's tracks from its canonical release, in place: each position's row is updated (its marks
 * stay), new positions are added, and positions past the release's last track go. The release picked is
 * kept in `albums.release_mbid`, so a re-read reads the same one. Marks follow the position, so this is for
 * the release already stored (or the first pick): moving an album to another release would need its marks
 * mapped by recording, which nothing does yet.
 */
export async function writeAlbumTracks(tx: Tx, albumId: string, releaseMbid: string, tracks: MbTrack[]): Promise<void> {
  if (tracks.length === 0) return;
  await tx.insert(albumTracks)
    .values(tracks.map((t) => ({ albumId, position: t.position, recordingMbid: t.recordingMbid, title: t.title, lengthMs: t.lengthMs })))
    .onConflictDoUpdate({
      target: [albumTracks.albumId, albumTracks.position],
      set: { recordingMbid: sql`excluded.recording_mbid`, title: sql`excluded.title`, lengthMs: sql`excluded.length_ms` },
    });
  await tx.delete(albumTracks).where(and(eq(albumTracks.albumId, albumId), gt(albumTracks.position, tracks.length)));
  await tx.update(albums).set({ releaseMbid }).where(eq(albums.id, albumId));
}

/** `writeAlbumTracks` in its own transaction. */
export async function saveAlbumTracks(albumId: string, releaseMbid: string, tracks: MbTrack[]) {
  return db.transaction((tx) => writeAlbumTracks(tx, albumId, releaseMbid, tracks));
}
