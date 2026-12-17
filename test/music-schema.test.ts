// Task 9.1, part 1 of 2 (TASK-228, F-55; data model 2.21; D-43, D-53, D-75, D-91, D-105, D-244) against the
// TEST database: the music tables' CHECKs and foreign keys, album_progress and artist_progress, soft delete,
// and that no music table carries a user_id. An artist's and an album's progress are derived from the status
// and track rows, never stored (hard rule 2). The MusicBrainz client and its parsing are TASK-229's.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOG_TABLES, NOT_EXPORTED } from "../src/db/export-tables";
import { testSql, truncateAll } from "./db";

const sql = testSql();

const MUSIC_TABLES = [
  "artists", "albums", "album_tracks", "artist_follows", "album_status", "album_track_status", "listen_events",
];

const CHECK = "23514";
const FOREIGN_KEY = "23503";

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await sql.end();
});

async function artist(id: string, extra: { deleted?: boolean } = {}) {
  await sql`INSERT INTO artists (id, mbid, name, sort_name, deleted_at)
    VALUES (${id}, ${`mbid-${id}`}, ${id}, ${id}, ${extra.deleted ? sql`now()` : null})`;
}

type AlbumOpts = { primary?: string | null; secondary?: string[]; released?: string | null; deleted?: boolean };

async function album(id: string, artistId: string, o: AlbumOpts = {}) {
  await sql`INSERT INTO albums (id, mbid, artist_id, title, primary_type, secondary_types, first_release_date, deleted_at)
    VALUES (${id}, ${`mbid-${id}`}, ${artistId}, ${id}, ${o.primary === undefined ? "Album" : o.primary},
            ${o.secondary ?? []}, ${o.released ?? null}, ${o.deleted ? sql`now()` : null})`;
}

async function status(albumId: string, s: string, extra: { parkedOn?: string } = {}) {
  await sql`INSERT INTO album_status (album_id, status, parked_on) VALUES (${albumId}, ${s}, ${extra.parkedOn ?? null})`;
}

/** Tracks 1…n of an album; returns their ids in position order. */
async function tracks(albumId: string, n: number) {
  const ids: number[] = [];
  for (let p = 1; p <= n; p++) {
    const [row] = await sql`INSERT INTO album_tracks (album_id, position, recording_mbid, title)
      VALUES (${albumId}, ${p}, ${`rec-${albumId}-${p}`}, ${`Track ${p}`}) RETURNING id`;
    ids.push(row.id as number);
  }
  return ids;
}

async function artistProgress(id: string) {
  const rows = await sql`SELECT listed_albums, listened_albums FROM artist_progress WHERE artist_id = ${id}`;
  return rows[0];
}

async function albumProgress(id: string) {
  const rows = await sql`SELECT * FROM album_progress WHERE album_id = ${id}`;
  return rows[0];
}

describe("artist_progress: listened of listed, derived from album_status (AC-2)", () => {
  it("reports 1 of 2, then 1 of 1 once the to_listen album is soft-deleted, and counts a twice-logged album once", async () => {
    await artist("a");
    await album("a-1", "a");
    await album("a-2", "a");
    await status("a-1", "listened");
    await status("a-2", "to_listen");
    await sql`INSERT INTO listen_events (album_id, listened_on) VALUES ('a-1', '2026-12-01'), ('a-1', '2026-12-10')`;
    expect(await artistProgress("a")).toEqual({ listed_albums: 2, listened_albums: 1 });

    await sql`UPDATE albums SET deleted_at = now() WHERE id = 'a-2'`;
    expect(await artistProgress("a")).toEqual({ listed_albums: 1, listened_albums: 1 });
  });

  it("counts an album with no status row as to listen", async () => {
    await artist("a");
    await album("a-1", "a");
    await album("a-2", "a");
    await status("a-1", "listened");
    expect(await artistProgress("a")).toEqual({ listed_albums: 2, listened_albums: 1 });
    expect((await albumProgress("a-2")).status).toBe("to_listen");
  });

  it("leaves not_for_me out of the count, and keeps skipped and parked in it", async () => {
    await artist("a");
    for (const id of ["a-1", "a-2", "a-3", "a-4"]) await album(id, "a");
    await status("a-1", "listened");
    await status("a-2", "not_for_me");
    await status("a-3", "skipped");
    await status("a-4", "parked", { parkedOn: "2026-12-01" });
    expect(await artistProgress("a")).toEqual({ listed_albums: 3, listened_albums: 1 });
  });

  it("counts studio albums only with no follow, and the follow's release types with one", async () => {
    await artist("a");
    await album("a-lp", "a");
    await album("a-ep", "a", { primary: "EP" });
    await album("a-live", "a", { secondary: ["Live"] });
    await status("a-ep", "listened");
    expect(await artistProgress("a")).toEqual({ listed_albums: 1, listened_albums: 0 });

    await sql`INSERT INTO artist_follows (artist_id, state, release_types) VALUES ('a', 'listening', '{studio,ep}')`;
    expect(await artistProgress("a")).toEqual({ listed_albums: 2, listened_albums: 1 });

    await sql`UPDATE artist_follows SET release_types = '{studio,ep,live}' WHERE artist_id = 'a'`;
    expect(await artistProgress("a")).toEqual({ listed_albums: 3, listened_albums: 1 });
  });

  it("follows with studio albums by default", async () => {
    await artist("a");
    await sql`INSERT INTO artist_follows (artist_id, state) VALUES ('a', 'want')`;
    expect((await sql`SELECT release_types FROM artist_follows`)[0].release_types).toEqual(["studio"]);
  });

  it("lists live artists only, with 0 of 0 for one with no albums", async () => {
    await artist("a");
    await artist("gone", { deleted: true });
    await album("gone-1", "gone");
    const rows = await sql`SELECT artist_id, listed_albums, listened_albums FROM artist_progress ORDER BY artist_id`;
    expect(rows).toEqual([{ artist_id: "a", listed_albums: 0, listened_albums: 0 }]);
  });
});

describe("album_progress: an album's type, year and track counts", () => {
  it("counts its tracks, listened and skipped, from album_track_status", async () => {
    await artist("a");
    await album("a-1", "a", { released: "1997-05-21" });
    const [t1, t2, t3] = await tracks("a-1", 4);
    await sql`INSERT INTO album_track_status (track_id, status) VALUES (${t1}, 'listened'), (${t2}, 'listened'), (${t3}, 'skipped')`;
    await status("a-1", "to_listen");
    expect(await albumProgress("a-1")).toEqual({
      album_id: "a-1", artist_id: "a", release_type: "studio", release_year: 1997, status: "to_listen",
      total_tracks: 4, listened_tracks: 2, skipped_tracks: 1,
    });
  });

  it("names the release type: compilation, then live, then any other secondary type, then the primary type", async () => {
    await artist("a");
    const cases: [string, AlbumOpts, string][] = [
      ["lp", {}, "studio"],
      ["ep", { primary: "EP" }, "ep"],
      ["single", { primary: "Single" }, "single"],
      ["live", { secondary: ["Live"] }, "live"],
      ["comp", { secondary: ["Compilation"] }, "compilation"],
      ["live-comp", { secondary: ["Live", "Compilation"] }, "compilation"],
      ["soundtrack", { secondary: ["Soundtrack"] }, "other"],
      ["broadcast", { primary: "Broadcast" }, "other"],
      ["untyped", { primary: null }, "other"],
    ];
    for (const [id, opts] of cases) await album(id, "a", opts);
    for (const [id, , type] of cases) expect([id, (await albumProgress(id)).release_type]).toEqual([id, type]);
  });

  it("takes the year from a partial first-release date, and none from none", async () => {
    await artist("a");
    await album("y", "a", { released: "1969" });
    await album("ym", "a", { released: "1971-11" });
    await album("none", "a");
    expect((await albumProgress("y")).release_year).toBe(1969);
    expect((await albumProgress("ym")).release_year).toBe(1971);
    expect((await albumProgress("none")).release_year).toBeNull();
  });

  it("lists live albums of live artists only", async () => {
    await artist("a");
    await artist("gone", { deleted: true });
    await album("a-1", "a");
    await album("a-2", "a", { deleted: true });
    await album("gone-1", "gone");
    const rows = await sql`SELECT album_id FROM album_progress ORDER BY album_id`;
    expect(rows.map((r) => r.album_id)).toEqual(["a-1"]);
  });
});

describe("the database refuses what the model doesn't allow (AC-3)", () => {
  it("refuses an album status outside the approved values", async () => {
    await artist("a");
    await album("a-1", "a");
    for (const s of ["listening", "dropped", "watched", ""]) {
      await expect(status("a-1", s)).rejects.toMatchObject({ code: CHECK, constraint_name: "album_status_status_check" });
    }
    for (const [i, s] of ["to_listen", "listened", "skipped", "not_for_me"].entries()) {
      await album(`ok-${i}`, "a");
      await status(`ok-${i}`, s);
    }
  });

  it("refuses an artist follow outside want and listening", async () => {
    await artist("a");
    for (const state of ["tracking", "reading", "off"]) {
      await expect(sql`INSERT INTO artist_follows (artist_id, state) VALUES ('a', ${state})`)
        .rejects.toMatchObject({ code: CHECK, constraint_name: "artist_follows_state_check" });
    }
  });

  it("refuses a listen of an album that doesn't exist", async () => {
    await expect(sql`INSERT INTO listen_events (album_id, listened_on) VALUES ('nope', '2026-12-01')`)
      .rejects.toMatchObject({ code: FOREIGN_KEY });
  });

  it("sets parked_on exactly while parked", async () => {
    await artist("a");
    await album("a-1", "a");
    await expect(status("a-1", "parked")).rejects.toMatchObject({ code: CHECK, constraint_name: "album_status_parked_on_check" });
    await expect(status("a-1", "listened", { parkedOn: "2026-12-01" }))
      .rejects.toMatchObject({ code: CHECK, constraint_name: "album_status_parked_on_check" });
    await status("a-1", "parked", { parkedOn: "2026-12-01" });
  });

  it("rates 0.5 to 5 in half steps, or not at all (D-244)", async () => {
    await artist("a");
    for (const [i, r] of [0.5, 3, 4.5, 5, null].entries()) {
      await album(`ok-${i}`, "a");
      await sql`INSERT INTO album_status (album_id, rating) VALUES (${`ok-${i}`}, ${r})`;
    }
    for (const [i, r] of [0, 0.25, 5.5, 3.7, -1].entries()) {
      await album(`bad-${i}`, "a");
      await expect(sql`INSERT INTO album_status (album_id, rating) VALUES (${`bad-${i}`}, ${r})`)
        .rejects.toMatchObject({ code: CHECK, constraint_name: "album_status_rating_check" });
    }
  });

  it("allows only the five release types on a follow", async () => {
    await artist("a");
    await expect(sql`INSERT INTO artist_follows (artist_id, state, release_types) VALUES ('a', 'want', '{studio,remix}')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "artist_follows_release_types_check" });
    await sql`INSERT INTO artist_follows (artist_id, state, release_types) VALUES ('a', 'want', '{studio,ep,single,live,compilation}')`;
  });

  it("marks a track listened or skipped only, and numbers tracks from 1, once each", async () => {
    await artist("a");
    await album("a-1", "a");
    const [t1] = await tracks("a-1", 1);
    await expect(sql`INSERT INTO album_track_status (track_id, status) VALUES (${t1}, 'next')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "album_track_status_status_check" });
    await expect(sql`INSERT INTO album_tracks (album_id, position, recording_mbid, title) VALUES ('a-1', 0, 'r', 'T')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "album_tracks_position_check" });
    await expect(sql`INSERT INTO album_tracks (album_id, position, recording_mbid, title) VALUES ('a-1', 1, 'r', 'T')`)
      .rejects.toMatchObject({ code: "23505", constraint_name: "album_tracks_album_id_position_key" });
  });

  it("keeps a first-release date to MusicBrainz's YYYY, YYYY-MM or YYYY-MM-DD", async () => {
    await artist("a");
    for (const [i, d] of ["1969", "1971-11", "1997-05-21"].entries()) await album(`ok-${i}`, "a", { released: d });
    for (const [i, d] of ["69", "1997/05/21", "1997-5", "May 1997"].entries()) {
      await expect(album(`bad-${i}`, "a", { released: d }))
        .rejects.toMatchObject({ code: CHECK, constraint_name: "albums_first_release_date_check" });
    }
  });

  it("keeps one row per MusicBrainz id", async () => {
    await artist("a");
    await expect(sql`INSERT INTO artists (id, mbid, name, sort_name) VALUES ('b', 'mbid-a', 'B', 'B')`)
      .rejects.toMatchObject({ code: "23505" });
    await album("a-1", "a");
    await expect(sql`INSERT INTO albums (id, mbid, artist_id, title) VALUES ('a-2', 'mbid-a-1', 'a', 'X')`)
      .rejects.toMatchObject({ code: "23505" });
  });

  it("sets a relisten's link to NULL when the listen it points at goes", async () => {
    await artist("a");
    await album("a-1", "a");
    const [first] = await sql`INSERT INTO listen_events (album_id, listened_on) VALUES ('a-1', '2026-12-01') RETURNING id`;
    await sql`INSERT INTO listen_events (album_id, listened_on, relisten_of) VALUES ('a-1', '2026-12-10', ${first.id})`;
    await sql`DELETE FROM listen_events WHERE id = ${first.id}`;
    expect((await sql`SELECT relisten_of FROM listen_events`)[0].relisten_of).toBeNull();
  });
});

describe("single-user and exported (AC-4, D-91, hard rule 7)", () => {
  it("gives no music table a user_id, lists each in the export's catalog tables, and leaves the cache out", async () => {
    const rows = await sql`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY(${[...MUSIC_TABLES, "musicbrainz_cache"]})`;
    expect(new Set(rows.map((r) => r.table_name))).toEqual(new Set([...MUSIC_TABLES, "musicbrainz_cache"]));
    expect(rows.filter((r) => r.column_name === "user_id")).toEqual([]);
    for (const t of MUSIC_TABLES) expect(CATALOG_TABLES).toContain(t);
    expect(NOT_EXPORTED).toContain("musicbrainz_cache");
    expect(CATALOG_TABLES).not.toContain("musicbrainz_cache");
  });
});
