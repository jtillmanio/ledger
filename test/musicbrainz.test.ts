// Task 9.1 (TASK-229): the MusicBrainz client and the music catalog writes, against the TEST database,
// with MusicBrainz replaced by a stubbed fetch that replays answers recorded from it
// (test/fixtures/musicbrainz-*.json: a Genesis search; Fleet Foxes, whose 45 release groups hold
// studio albums, EPs, singles, live albums and a compilation; the 2008 album's releases, its two-disc
// edition with Sun Giant; and the Sun Giant EP, which shares three recordings with that second disc).
// The pace runs on a stubbed clock (`setClock`), so the test waits for nothing.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { MbAlbum, MbArtist, MbTrack } from "../src/lib/musicbrainz";
import { testSql, truncateAll } from "./db";

type Client = typeof import("../src/lib/musicbrainz");
type Catalog = typeof import("../src/db/music-catalog");

const fixture = (name: string) => JSON.parse(readFileSync(`test/fixtures/musicbrainz-${name}.json`, "utf8")) as unknown;
const FLEET_FOXES = "fa97dd36-1b82-43d7-a6e4-2adeafd59cef";
const DEBUT = "af9a5099-04c5-3aaf-b0d1-fa160bd92e02";          // Fleet Foxes (2008), the album
const SUN_GIANT = "5d48f82c-08c5-3df9-814c-2a4f8c1ad554";      // Sun Giant (2008), the EP
const TWO_DISC = "c7b8c819-13f1-3593-85e8-0435990df7a8";       // Fleet Foxes + Sun Giant, 2 CDs
const SUN_GIANT_RELEASE = "a1cdc0b6-8792-3b96-9cbe-0cd7f6508f46"; // its earliest official release
const CONTACT = "https://example.invalid/ledger";

/** What MusicBrainz answers, by the request's path after /ws/2/ (fmt=json taken off). */
const answers: Record<string, unknown> = {
  "artist?query=genesis&limit=10": fixture("search-genesis"),
  [`artist/${FLEET_FOXES}`]: fixture("artist-fleet-foxes"),
  [`release-group?artist=${FLEET_FOXES}&release-group-status=website-default&limit=100&offset=0`]: fixture("release-groups-fleet-foxes"),
  [`release?release-group=${DEBUT}&inc=media&limit=100&offset=0`]: fixture("releases-fleet-foxes"),
  [`release/${TWO_DISC}?inc=recordings`]: fixture("release-fleet-foxes-two-disc"),
  [`release?release-group=${SUN_GIANT}&inc=media&limit=100&offset=0`]: fixture("releases-sun-giant"),
  [`release/${SUN_GIANT_RELEASE}?inc=recordings`]: fixture("release-sun-giant"),
};

const sql = testSql();
let mb: Client;
let catalog: Catalog;
let db: typeof import("../src/db").db;
let appSql: { end: () => Promise<void> };

/** Every request that reached MusicBrainz: its key, its User-Agent, and the stubbed clock when it was sent. */
let calls: { key: string; userAgent: string | null; at: number; signal: boolean }[];
/** How MusicBrainz answers; the recorded answers by default. */
let respond: (key: string) => Response | Promise<Response>;
const replay = (key: string) => (key in answers ? Response.json(answers[key]) : Response.json({ artists: [] }));

/**
 * The stubbed clock: nothing moves it but a sleep, which ends `ms` after the time it began, as a timer
 * does. Sleeps that overlap don't add up: one that began at t and one that began at t + 1,000 both end
 * when the later one is due, so the spacing measured is the pace's, not the stub's arithmetic.
 */
let now: number;
const clock = {
  now: () => now,
  sleep: async (ms: number) => {
    const due = now + ms;
    await Promise.resolve();
    now = Math.max(now, due);
  },
};

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  mb = await import("../src/lib/musicbrainz");
  catalog = await import("../src/db/music-catalog");
  ({ db, sql: appSql } = await import("../src/db"));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  mb.setClock(null);
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.MUSICBRAINZ_CONTACT = CONTACT;
  calls = [];
  respond = replay;
  now = Date.now();
  mb.setClock(clock);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (!url.href.startsWith("https://musicbrainz.org/ws/2/")) throw new Error(`unexpected fetch ${url}`);
    expect(url.searchParams.get("fmt")).toBe("json");
    url.searchParams.delete("fmt");
    const key = url.href.slice("https://musicbrainz.org/ws/2/".length).replace(/\?$/, "");
    calls.push({ key, userAgent: new Headers(init?.headers).get("user-agent"), at: now, signal: init?.signal instanceof AbortSignal });
    return respond(key);
  }));
  await truncateAll(sql);
});

const count = async (table: string) => (await sql.unsafe(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
/** A request that asks for recordings: a release browse or a release read. */
const recordingCalls = () => calls.filter((c) => /^release[/?]/.test(c.key));

/** The catalog's two writes, each in a transaction of its own; the app's callers write more in theirs. */
const writeArtist = (artist: MbArtist, albums: MbAlbum[]) => db.transaction((tx) => catalog.writeArtist(tx, artist, albums));
const writeAlbumTracks = (albumId: string, releaseMbid: string, tracks: MbTrack[]) =>
  db.transaction((tx) => catalog.writeAlbumTracks(tx, albumId, releaseMbid, tracks));

async function addFleetFoxes() {
  const read = await mb.readArtist(FLEET_FOXES);
  if (read.status !== "ok") throw new Error(`readArtist: ${JSON.stringify(read)}`);
  return writeArtist(read.artist, read.albums);
}

describe("the parse (AC-1, the roadmap Check)", () => {
  it("a recorded release-group browse parses into albums with their types", () => {
    const albums = mb.toAlbums([fixture("release-groups-fleet-foxes")]);
    expect(albums).toHaveLength(45);
    const by = (title: string) => albums.find((a) => a.title === title)!;
    expect(by("Helplessness Blues")).toMatchObject({ primaryType: "Album", secondaryTypes: [], firstReleaseDate: "2011-04-29" });
    expect(by("Sun Giant")).toMatchObject({ mbid: SUN_GIANT, primaryType: "EP", secondaryTypes: [] });
    expect(by("Live on Boston Harbor")).toMatchObject({ primaryType: "Album", secondaryTypes: ["Live"] });
    expect(by("First Collection: 2006–2009")).toMatchObject({ primaryType: "Album", secondaryTypes: ["Compilation"] });
    expect(by("Mykonos")).toMatchObject({ primaryType: "Single", firstReleaseDate: "2008" });
    // MusicBrainz gives some no date (an empty string) and one no primary type.
    expect(by("2008-07-25: Portland, OR, USA").firstReleaseDate).toBeNull();
    expect(by("2011-05-30: Bataclan, Paris, France")).toMatchObject({ primaryType: null, secondaryTypes: ["Live"] });
    expect(by("Crack‐Up").coverUrl).toBe("https://coverartarchive.org/release-group/0a35f45c-c89c-418a-93e5-e29ed1d34caf/front-500");
  });

  it("a release fixture parses into tracks in position order, 1…n across both discs", () => {
    const tracks = mb.toTracks(fixture("release-fleet-foxes-two-disc"));
    expect(tracks.map((t) => t.position)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(tracks[0]).toEqual({ position: 1, recordingMbid: "e7683202-ac4b-4381-9eaf-546be6214d61", title: "Sun It Rises", lengthMs: 191493 });
    expect(tracks[10].title).toBe("Oliver James");
    expect(tracks[11]).toMatchObject({ position: 12, title: "Sun Giant", recordingMbid: "0b2b0fde-ed5d-4905-8347-44c5ada90672" });
    expect(tracks[15].title).toBe("Isles");
  });

  it("reads the discs in order even when the answer lists them backwards", () => {
    const body = fixture("release-fleet-foxes-two-disc") as { media: unknown[] };
    const tracks = mb.toTracks({ ...body, media: [...body.media].reverse() });
    expect(tracks.map((t) => t.title).slice(0, 2)).toEqual(["Sun It Rises", "White Winter Hymnal"]);
    expect(tracks[11].title).toBe("Sun Giant");
  });

  it("the canonical release is the earliest official one; a tie goes to the fewest tracks, then the lowest mbid", () => {
    // Four official releases came out 2008-06-03: two digital (11 tracks), a CD (11) and a 2×LP with Sun Giant (16).
    expect(mb.pickRelease(fixture("releases-fleet-foxes"))).toBe("094e6aee-daf3-4f51-aaf4-da3676907868");
    expect(mb.pickRelease(fixture("releases-sun-giant"))).toBe(SUN_GIANT_RELEASE);
    const r = (id: string, status: string | null, date: string) => ({ id, status, date, media: [{ "track-count": 5 }] });
    const a = "00000000-0000-4000-8000-00000000000a";
    const b = "00000000-0000-4000-8000-00000000000b";
    expect(mb.pickRelease({ releases: [r(a, "Bootleg", "1999"), r(b, "Official", "2001")] })).toBe(b);
    expect(mb.pickRelease({ releases: [r(a, "Bootleg", "2001"), r(b, "Promotion", "1999")] })).toBe(b);
    expect(mb.pickRelease({ releases: [r(a, "Official", ""), r(b, "Official", "2001")] })).toBe(b);
    // Out the same day, the plain edition wins over the one with a bonus disc, whatever their mbids.
    const deluxe = { id: a, status: "Official", date: "2001-05-01", media: [{ "track-count": 10 }, { "track-count": 6 }] };
    const plain = { id: b, status: "Official", date: "2001-05-01", media: [{ "track-count": 10 }] };
    expect(mb.pickRelease({ releases: [deluxe, plain] })).toBe(b);
    // The same day and the same tracks: the lowest mbid, whatever order the answer lists them in.
    expect(mb.pickRelease({ releases: [{ ...plain, id: b }, { ...plain, id: a }] })).toBe(a);
  });

  it.each([
    ["the same day, no media", { date: "2001", media: [] }],
    ["earlier, a count of 0", { date: "2000", media: [{ "track-count": 0 }] }],
    ["earlier, media absent", { date: "2000" }],
  ])("a release listed with no tracks never wins over one with some: %s (the code audit, MUS-2)", (_, empty) => {
    const a = { id: "00000000-0000-4000-8000-00000000000a", status: "Official", ...empty };
    const b = { id: "00000000-0000-4000-8000-00000000000b", status: "Official", date: "2001", media: [{ "track-count": 10 }] };
    expect(mb.pickRelease({ releases: [a, b] })).toBe(b.id);
    expect(mb.pickRelease({ releases: [a] })).toBe(a.id);
  });

  it("reads every page of an album's releases before picking: the earliest can be on the last", async () => {
    const group = "00000000-0000-4000-8000-0000000000aa";
    const release = (i: number, date: string) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, status: "Official", date, media: [{ "track-count": 9 }],
    });
    const earliest = release(500, "1990-01-01");
    answers[`release?release-group=${group}&inc=media&limit=100&offset=0`] = {
      "release-count": 101, releases: Array.from({ length: 100 }, (_, i) => release(i + 1, "2000-01-01")),
    };
    answers[`release?release-group=${group}&inc=media&limit=100&offset=100`] = { "release-count": 101, releases: [earliest] };
    answers[`release/${earliest.id}?inc=recordings`] = fixture("release-sun-giant");
    const read = await mb.readAlbumTracks(group);
    expect(read).toMatchObject({ status: "ok", releaseMbid: earliest.id });
    expect(calls.map((c) => c.key)).toEqual([
      `release?release-group=${group}&inc=media&limit=100&offset=0`,
      `release?release-group=${group}&inc=media&limit=100&offset=100`,
      `release/${earliest.id}?inc=recordings`,
    ]);
  });

  it("a search parses into artists with their disambiguation, best match first", () => {
    const artists = mb.toArtists(fixture("search-genesis"));
    expect(artists).toHaveLength(10);
    expect(artists[0]).toEqual({
      mbid: "8e3fcd7d-bda1-4ca0-b987-b8528d2ee74e", name: "Genesis", sortName: "Genesis",
      disambiguation: "English rock band", area: "United Kingdom", beginYear: 1967,
    });
    expect(artists.find((a) => a.name === "Tommy Genesis")).toMatchObject({ sortName: "Genesis, Tommy", disambiguation: "rapper" });
  });
});

describe("the artist and albums write (AC-2)", () => {
  it("writes one artist and one album per release group with its types, and a second add changes no count and reads no recording", async () => {
    const first = await addFleetFoxes();
    expect(first.artistId).toBe("fleet-foxes");
    expect(await count("artists")).toBe(1);
    expect(await count("albums")).toBe(45);
    expect(await sql`SELECT name, sort_name, area, begin_year FROM artists`)
      .toEqual([{ name: "Fleet Foxes", sort_name: "Fleet Foxes", area: "United States", begin_year: 2006 }]);
    const types = await sql`SELECT title, primary_type, secondary_types FROM albums
                            WHERE mbid IN (${SUN_GIANT}, '669c756a-9a99-4224-91d5-5bdab8fb6e66', 'ac7d5622-0c62-49b9-bda5-1bf187b8b683')
                            ORDER BY title`;
    expect(types).toEqual([
      { title: "First Collection: 2006–2009", primary_type: "Album", secondary_types: ["Compilation"] },
      { title: "Live on Boston Harbor", primary_type: "Album", secondary_types: ["Live"] },
      { title: "Sun Giant", primary_type: "EP", secondary_types: [] },
    ]);
    expect(calls.map((c) => c.key)).toEqual([`artist/${FLEET_FOXES}`, `release-group?artist=${FLEET_FOXES}&release-group-status=website-default&limit=100&offset=0`]);

    // The second add, from a fresh read (the cache emptied), updates the rows in place.
    await sql`DELETE FROM musicbrainz_cache`;
    await sql`UPDATE albums SET title = 'Old title' WHERE mbid = ${SUN_GIANT}`;
    const second = await addFleetFoxes();
    expect(second.artistId).toBe("fleet-foxes");
    expect(second.albumIds).toEqual(first.albumIds);
    expect(await count("artists")).toBe(1);
    expect(await count("albums")).toBe(45);
    expect(await sql`SELECT title FROM albums WHERE mbid = ${SUN_GIANT}`).toEqual([{ title: "Sun Giant" }]);
    expect(recordingCalls()).toEqual([]);
    expect(await count("album_tracks")).toBe(0);
  });

  it("adding an artist again updates every fact MusicBrainz has changed, on the same row", async () => {
    const artist = {
      mbid: "00000000-0000-4000-8000-0000000000e1", name: "The Band", sortName: "Band, The", disambiguation: null, area: null, beginYear: null,
    };
    await writeArtist(artist, []);
    const again = await writeArtist({
      ...artist, name: "The Band (renamed)", sortName: "Band (renamed), The", disambiguation: "Canadian rock group", area: "Canada", beginYear: 1967,
    }, []);
    expect(again.artistId).toBe("the-band");
    expect(await sql`SELECT id, name, sort_name, disambiguation, area, begin_year FROM artists`).toEqual([{
      id: "the-band", name: "The Band (renamed)", sort_name: "Band (renamed), The", disambiguation: "Canadian rock group", area: "Canada", begin_year: 1967,
    }]);
  });

  it("gives two albums of one title separate ids, and never moves an album to another artist", async () => {
    const { albumIds } = await addFleetFoxes();
    // The 2008 album and a 2008 EP are both called Fleet Foxes: the second listed takes its year.
    const ids = await sql`SELECT id, mbid FROM albums WHERE title IN ('Fleet Foxes') ORDER BY id`;
    expect(ids.map((r) => r.id)).toEqual(["fleet-foxes-fleet-foxes", "fleet-foxes-fleet-foxes-2008"]);
    expect(new Set(albumIds).size).toBe(45);

    await sql`INSERT INTO artists (id, mbid, name, sort_name) VALUES ('other', '00000000-0000-4000-8000-000000000001', 'Other', 'Other')`;
    await sql`UPDATE albums SET artist_id = 'other' WHERE mbid = ${SUN_GIANT}`;
    const again = await addFleetFoxes();
    expect(await sql`SELECT artist_id FROM albums WHERE mbid = ${SUN_GIANT}`).toEqual([{ artist_id: "other" }]);
    // The add answers only the albums that are the artist's: Sun Giant is the other artist's now.
    const [sunGiant] = await sql`SELECT id FROM albums WHERE mbid = ${SUN_GIANT}`;
    expect(albumIds).toContain(sunGiant.id);
    expect(again.albumIds).toHaveLength(44);
    expect(again.albumIds).not.toContain(sunGiant.id);
  });

  it("names an artist or an album written wholly in another script by its mbid, and a later add of more such albums still writes", async () => {
    const artist = {
      mbid: "00000000-0000-4000-8000-0000000000b1", name: "キノ", sortName: "キノ", disambiguation: null, area: null, beginYear: null,
    };
    const album = (n: number, title: string, firstReleaseDate: string | null) => ({
      mbid: `00000000-0000-4000-8000-0000000000c${n}`, title, primaryType: "Album", secondaryTypes: [], firstReleaseDate,
      coverUrl: `https://coverartarchive.org/release-group/x${n}/front-500`,
    });
    const first = await writeArtist(artist, [album(1, "日本語", null)]);
    expect(first.artistId).toBe("artist-00000000");
    expect(first.albumIds).toEqual(["artist-00000000-00000000"]);
    // A second add lists more of them: each must take a free id, or the write fails on the primary key.
    const second = await writeArtist(artist, [album(1, "日本語", null), album(2, "Группа крови", null), album(3, "Ελλάδα", "1988")]);
    expect(second.albumIds).toEqual(["artist-00000000-00000000", "artist-00000000-00000000-x", "artist-00000000-00000000-x-x"]);
    expect(await count("albums")).toBe(3);
  });

  it("an artist whose name another artist's id holds gets an id of their own", async () => {
    await sql`INSERT INTO artists (id, mbid, name, sort_name) VALUES ('fleet-foxes', '00000000-0000-4000-8000-000000000002', 'Fleet Foxes', 'Fleet Foxes')`;
    const { artistId } = await addFleetFoxes();
    expect(artistId).toBe("fleet-foxes-x");
    expect(await count("artists")).toBe(2);
  });
});

describe("the tracks write (AC-3)", () => {
  it("the two-disc release's tracks run 1…n across both discs, each with its recording and length", async () => {
    const { albumIds } = await addFleetFoxes();
    const debut = (await sql`SELECT id FROM albums WHERE mbid = ${DEBUT}`)[0].id as string;
    expect(albumIds).toContain(debut);

    const read = await mb.readAlbumTracks(DEBUT, TWO_DISC);
    if (read.status !== "ok") throw new Error(JSON.stringify(read));
    await writeAlbumTracks(debut, read.releaseMbid, read.tracks);
    const rows = await sql`SELECT position, recording_mbid, title, length_ms FROM album_tracks WHERE album_id = ${debut} ORDER BY position`;
    expect(rows.map((r) => r.position)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(rows[0]).toEqual({ position: 1, recording_mbid: "e7683202-ac4b-4381-9eaf-546be6214d61", title: "Sun It Rises", length_ms: 191493 });
    expect(rows[11]).toEqual({ position: 12, recording_mbid: "0b2b0fde-ed5d-4905-8347-44c5ada90672", title: "Sun Giant", length_ms: 135413 });
    expect(rows.every((r) => r.recording_mbid && r.length_ms > 0)).toBe(true);
    expect(await sql`SELECT release_mbid FROM albums WHERE id = ${debut}`).toEqual([{ release_mbid: TWO_DISC }]);
  });

  it("the same recording on a second album's release is a second row with the same recording_mbid", async () => {
    await addFleetFoxes();
    const id = async (mbid: string) => (await sql`SELECT id FROM albums WHERE mbid = ${mbid}`)[0].id as string;
    const debut = await id(DEBUT);
    const ep = await id(SUN_GIANT);
    const two = await mb.readAlbumTracks(DEBUT, TWO_DISC);
    if (two.status !== "ok") throw new Error(JSON.stringify(two));
    await writeAlbumTracks(debut, two.releaseMbid, two.tracks);

    // No release stored for the EP: it is picked now, the earliest official one.
    const sg = await mb.readAlbumTracks(SUN_GIANT);
    if (sg.status !== "ok") throw new Error(JSON.stringify(sg));
    expect(sg.releaseMbid).toBe(SUN_GIANT_RELEASE);
    await writeAlbumTracks(ep, sg.releaseMbid, sg.tracks);

    const shared = await sql`SELECT recording_mbid, array_agg(album_id ORDER BY album_id) AS albums
                             FROM album_tracks GROUP BY recording_mbid HAVING count(*) > 1 ORDER BY recording_mbid`;
    expect(shared).toEqual([
      { recording_mbid: "0b2b0fde-ed5d-4905-8347-44c5ada90672", albums: [debut, ep].sort() },
      { recording_mbid: "8bd9a830-4322-4a5c-ac56-e2a391c33e20", albums: [debut, ep].sort() },
      { recording_mbid: "df973b7e-9b3a-4e27-bcc9-b21d41fde083", albums: [debut, ep].sort() },
    ]);
    expect(await count("album_tracks")).toBe(21);
  });

  it("a re-read updates each position in place, so a track's mark stays, and drops positions past the end", async () => {
    await addFleetFoxes();
    const debut = (await sql`SELECT id FROM albums WHERE mbid = ${DEBUT}`)[0].id as string;
    const two = await mb.readAlbumTracks(DEBUT, TWO_DISC);
    if (two.status !== "ok") throw new Error(JSON.stringify(two));
    await writeAlbumTracks(debut, two.releaseMbid, two.tracks);
    const [first] = await sql`SELECT id FROM album_tracks WHERE album_id = ${debut} AND position = 1`;
    await sql`INSERT INTO album_track_status (track_id, status) VALUES (${first.id}, 'listened')`;

    await writeAlbumTracks(debut, two.releaseMbid, two.tracks.slice(0, 11));
    expect(await sql`SELECT max(position)::int AS n FROM album_tracks WHERE album_id = ${debut}`).toEqual([{ n: 11 }]);
    expect(await sql`SELECT track_id, status FROM album_track_status`).toEqual([{ track_id: first.id, status: "listened" }]);
  });

  it("a re-read writes what MusicBrainz has changed about a track onto its row", async () => {
    await addFleetFoxes();
    const debut = (await sql`SELECT id FROM albums WHERE mbid = ${DEBUT}`)[0].id as string;
    const track = (position: number, title: string) => ({ position, title, recordingMbid: `rec-${position}`, lengthMs: 100_000 });
    await writeAlbumTracks(debut, TWO_DISC, [track(1, "Sun It Rises"), track(2, "White Winter Hymnal")]);
    const rows = () => sql`SELECT id, position, title, recording_mbid, length_ms FROM album_tracks ORDER BY position`;
    const [first, second] = await rows();

    await writeAlbumTracks(debut, TWO_DISC, [
      { position: 1, title: "Sun It Rises (remastered)", recordingMbid: "rec-1b", lengthMs: 191_493 }, track(2, "White Winter Hymnal"),
    ]);
    expect(await rows()).toEqual([
      { id: first.id, position: 1, title: "Sun It Rises (remastered)", recording_mbid: "rec-1b", length_ms: 191_493 }, second,
    ]);
  });

  it("a stored release is read again without picking, and makes one request", async () => {
    const read = await mb.readAlbumTracks(DEBUT, TWO_DISC);
    expect(read.status).toBe("ok");
    expect(calls.map((c) => c.key)).toEqual([`release/${TWO_DISC}?inc=recordings`]);
  });
});

describe("the pace, the cache and the failures (AC-4, D-53, D-75)", () => {
  it("three requests issued at once are sent at least 1,000 ms apart", async () => {
    const answers = await Promise.all(["one", "two", "three"].map((q) => mb.searchArtists(q)));
    expect(answers.map((a) => a.status)).toEqual(["ok", "ok", "ok"]);
    expect(calls).toHaveLength(3);
    const at = calls.map((c) => c.at).sort((a, b) => a - b);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(1000);
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(1000);
  });

  it("an artist read follows the release-group browse page by page, until its count is read", async () => {
    const artist = "00000000-0000-4000-8000-0000000000d1";
    const group = (i: number) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, title: `Album ${i}`,
      "primary-type": "Album", "secondary-types": [], "first-release-date": "2001",
    });
    answers[`artist/${artist}`] = { id: artist, name: "Paged", "sort-name": "Paged" };
    answers[`release-group?artist=${artist}&release-group-status=website-default&limit=100&offset=0`] = {
      "release-group-count": 102, "release-groups": Array.from({ length: 100 }, (_, i) => group(i + 1)),
    };
    answers[`release-group?artist=${artist}&release-group-status=website-default&limit=100&offset=100`] = { "release-group-count": 102, "release-groups": [group(101), group(102)] };
    const read = await mb.readArtist(artist);
    expect(read.status === "ok" && read.albums.map((a) => a.title).slice(-2)).toEqual(["Album 101", "Album 102"]);
    expect(read.status === "ok" && read.albums).toHaveLength(102);
    expect(calls.map((c) => c.key)).toEqual([
      `artist/${artist}`,
      `release-group?artist=${artist}&release-group-status=website-default&limit=100&offset=0`,
      `release-group?artist=${artist}&release-group-status=website-default&limit=100&offset=100`,
    ]);
  });

  it("an artist read of a lookup and a page is two requests a second apart", async () => {
    await mb.readArtist(FLEET_FOXES);
    expect(calls).toHaveLength(2);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(1000);
  });

  it("a slot another instance holds is waited for", async () => {
    // Another instance was handed the slot 3 seconds from now.
    await sql`INSERT INTO musicbrainz_cache (key, body, fetched_at) VALUES ('pace', '{}', ${new Date(now + 3000).toISOString()}::timestamptz)`;
    const start = now;
    await mb.searchArtists("genesis");
    expect(calls).toHaveLength(1);
    expect(calls[0].at - start).toBeGreaterThanOrEqual(4000);
  });

  it("a slot more than 10 seconds off answers rate_limited and asks nothing", async () => {
    await sql`INSERT INTO musicbrainz_cache (key, body, fetched_at) VALUES ('pace', '{}', ${new Date(now + 20_000).toISOString()}::timestamptz)`;
    const answer = await mb.searchArtists("genesis");
    expect(answer).toEqual({ status: "rate_limited", retryIn: 21 });
    expect(calls).toEqual([]);
    // Refusing claims nothing: the slot is where it was.
    const [row] = await sql`SELECT fetched_at FROM musicbrainz_cache WHERE key = 'pace'`;
    expect((row.fetched_at as Date).getTime()).toBe(now + 20_000);
  });

  it("a cached answer younger than 7 days is served with no call; an older one is asked again", async () => {
    await mb.searchArtists("Genesis");
    expect(calls).toHaveLength(1);
    await sql`UPDATE musicbrainz_cache SET fetched_at = now() - interval '6 days' WHERE key <> 'pace'`;
    const again = await mb.searchArtists("  genesis ");
    expect(calls).toHaveLength(1);
    expect(again.status === "ok" && again.artists[0].disambiguation).toBe("English rock band");

    await sql`UPDATE musicbrainz_cache SET fetched_at = now() - interval '8 days' WHERE key <> 'pace'`;
    await mb.searchArtists("genesis");
    expect(calls).toHaveLength(2);
    expect(await sql`SELECT count(*)::int AS n FROM musicbrainz_cache WHERE key <> 'pace' AND fetched_at > now() - interval '1 minute'`)
      .toEqual([{ n: 1 }]);
  });

  it("a 503 answers rate_limited with its Retry-After, writes no answer, and holds the next slot past it", async () => {
    respond = () => new Response("busy", { status: 503, headers: { "Retry-After": "5" } });
    const at = now;
    expect(await mb.searchArtists("genesis")).toEqual({ status: "rate_limited", retryIn: 5 });
    expect(await sql`SELECT key FROM musicbrainz_cache`).toEqual([{ key: "pace" }]);
    const [row] = await sql`SELECT fetched_at FROM musicbrainz_cache WHERE key = 'pace'`;
    expect((row.fetched_at as Date).getTime()).toBeGreaterThanOrEqual(at + 5000);

    respond = replay;
    await mb.searchArtists("genesis");
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(5000);
  });

  it("a timeout answers error and writes no answer", async () => {
    respond = () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    };
    expect(await mb.searchArtists("genesis")).toEqual({ status: "error", reason: "failed" });
    expect(calls[0].signal).toBe(true);
    expect(await sql`SELECT key FROM musicbrainz_cache`).toEqual([{ key: "pace" }]);
  });

  it("a 404 answers not_found, and an id that is no mbid asks nothing", async () => {
    respond = () => new Response("{}", { status: 404 });
    expect(await mb.readArtist("00000000-0000-4000-8000-000000000003")).toEqual({ status: "error", reason: "not_found" });
    expect(await mb.readArtist("fleet-foxes")).toEqual({ status: "error", reason: "not_found" });
    expect(await mb.readAlbumTracks("nope")).toEqual({ status: "error", reason: "not_found" });
    expect(calls).toHaveLength(1);
  });

  it("a name with Lucene's special characters is asked for as text", async () => {
    await mb.searchArtists("AC/DC");
    // The slash escaped (\/), so it doesn't open a regular expression.
    expect(calls.map((c) => c.key)).toEqual(["artist?query=ac%5C%2Fdc&limit=10"]);
  });

  it("an empty search asks nothing, and the pace row is never served as an answer", async () => {
    expect(await mb.searchArtists("   ")).toEqual({ status: "ok", artists: [] });
    expect(calls).toEqual([]);
  });

  it("is not exported", async () => {
    const { NOT_EXPORTED } = await import("../src/db/export-tables");
    expect(NOT_EXPORTED).toContain("musicbrainz_cache");
  });
});

describe("the User-Agent and the client guard (AC-5)", () => {
  it("every request carries the User-Agent naming the app and the contact", async () => {
    await mb.searchArtists("genesis");
    await mb.readArtist(FLEET_FOXES);
    await mb.readAlbumTracks(SUN_GIANT);
    expect(calls).toHaveLength(5);
    expect(new Set(calls.map((c) => c.userAgent))).toEqual(new Set([`Ledger/1.0 ( ${CONTACT} )`]));
  });

  it("without a contact it answers unconfigured and asks nothing", async () => {
    delete process.env.MUSICBRAINZ_CONTACT;
    expect(await mb.searchArtists("genesis")).toEqual({ status: "error", reason: "unconfigured" });
    expect(await mb.readArtist(FLEET_FOXES)).toEqual({ status: "error", reason: "unconfigured" });
    expect(await mb.readAlbumTracks(SUN_GIANT)).toEqual({ status: "error", reason: "unconfigured" });
    expect(calls).toEqual([]);
  });

  it("the client is server-only, and no client component imports it or the catalog write", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
      const path = join(dir, f);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
    expect(readFileSync("src/lib/musicbrainz.ts", "utf8")).toMatch(/^import "server-only";$/m);
    const sources = files("src").map((f) => [f, readFileSync(f, "utf8")] as const);
    // A type import is erased; a value import would put the module, and its process.env read, in the bundle.
    expect(sources.filter(([, text]) => /^["']use client["']/.test(text)
      && /^import\s+(?!type\b)[^;]*from\s+["']@\/(lib\/musicbrainz|db\/music-catalog)["']/m.test(text)).map(([f]) => f)).toEqual([]);
    expect(sources.filter(([, text]) => /NEXT_PUBLIC_\w*MUSICBRAINZ/i.test(text)).map(([f]) => f)).toEqual([]);
  });
});
