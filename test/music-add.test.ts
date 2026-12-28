// Task 9.2, part 1 of 2 (TASK-230, F-55; data model 2.15, 2.21; D-28, D-43, D-64, D-75, D-217) against the
// TEST database, with MusicBrainz replaced by a stubbed fetch that counts its requests and the pace on a
// stubbed clock (`setClock`), so nothing waits. The routes: the search (POST /api/music/search), the
// follow and its undo (POST/DELETE /api/music/artists), *Not for me* and its undo (POST/DELETE
// /api/music/not-for-me) and an album's tracks on first open (POST /api/music/tracks). A follow reads the
// artist and their release groups (no recording) and writes, in one transaction, the catalog, a `want`
// follow, a to-listen row for each album of the kept types and the inbox note it came from. The screen
// and *Save to inbox* in the browser are TASK-231's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const CONTACT = "https://example.invalid/ledger";
const MB = "https://musicbrainz.org/ws/2/";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const ARTIST = "11111111-1111-4111-8111-111111111111";
const OTHER = "11111111-1111-4111-8111-222222222222";
const group = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
const RELEASE = "33333333-3333-4333-8333-333333333333";
const recording = (n: number) => `44444444-4444-4444-8444-${String(n).padStart(12, "0")}`;

type Group = Record<string, unknown>;
const rg = (n: number, title: string, primary: string, secondary: string[] = []): Group => ({
  id: group(n), title, "primary-type": primary, "secondary-types": secondary, "first-release-date": `${1969 + n}-03-01`,
});
/** 12 release groups: 8 studio albums, 2 EPs and 2 live albums. */
const GROUPS: Group[] = [
  ...Array.from({ length: 8 }, (_, i) => rg(i + 1, `Studio ${i + 1}`, "Album")),
  rg(9, "First EP", "EP"), rg(10, "Second EP", "EP"),
  rg(11, "Live One", "Album", ["Live"]), rg(12, "Live Two", "Album", ["Live"]),
];

/** What MusicBrainz answers, by the request's path after /ws/2/ (fmt=json taken off); rebuilt per test. */
let answers: Record<string, unknown>;
function recorded(groups: Group[] = GROUPS): Record<string, unknown> {
  return {
    "artist?query=genesis&limit=10": {
      artists: [
        { id: ARTIST, name: "Genesis", "sort-name": "Genesis", disambiguation: "UK rock band", area: { name: "United Kingdom" }, "life-span": { begin: "1967" } },
        { id: OTHER, name: "Genesis", "sort-name": "Genesis", disambiguation: "US hardcore band" },
      ],
    },
    [`artist/${ARTIST}`]: { id: ARTIST, name: "Genesis", "sort-name": "Genesis", disambiguation: "UK rock band", area: { name: "United Kingdom" } },
    [`release-group?artist=${ARTIST}&release-group-status=website-default&limit=100&offset=0`]: { "release-groups": groups, "release-group-count": groups.length },
    [`release?release-group=${group(1)}&inc=media&limit=100&offset=0`]: {
      releases: [{ id: RELEASE, status: "Official", date: "1970-03-01", media: [{ "track-count": 2 }] }], "release-count": 1,
    },
    [`release/${RELEASE}?inc=recordings`]: {
      media: [{ position: 1, tracks: [
        { position: 1, title: "Opening", length: 200_000, recording: { id: recording(1) } },
        { position: 2, title: "Closing", length: 300_000, recording: { id: recording(2) } },
      ] }],
    },
  };
}

const sql = testSql();
let mb: typeof import("../src/lib/musicbrainz");
let searchApi: typeof import("../src/app/api/music/search/route");
let artistsApi: typeof import("../src/app/api/music/artists/route");
let hideApi: typeof import("../src/app/api/music/not-for-me/route");
let tracksApi: typeof import("../src/app/api/music/tracks/route");
let queries: typeof import("../src/db/music-queries");
let appSql: { end: () => Promise<void> };

/** Every request that reached MusicBrainz, by its key. */
let calls: string[];
let respond: (key: string) => Response | Promise<Response>;
const replay = (key: string) => (key in answers ? Response.json(answers[key]) : Response.json({ error: "Not Found" }, { status: 404 }));

let now: number;
const clock = { now: () => now, sleep: async (ms: number) => { now += ms; } };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  mb = await import("../src/lib/musicbrainz");
  searchApi = await import("../src/app/api/music/search/route");
  artistsApi = await import("../src/app/api/music/artists/route");
  hideApi = await import("../src/app/api/music/not-for-me/route");
  tracksApi = await import("../src/app/api/music/tracks/route");
  queries = await import("../src/db/music-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  mb.setClock(null);
  delete process.env.MUSICBRAINZ_CONTACT;
  await appSql?.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.MUSICBRAINZ_CONTACT = CONTACT;
  answers = recorded();
  calls = [];
  respond = replay;
  now = Date.now();
  mb.setClock(clock);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (!url.href.startsWith(MB)) throw new Error(`unexpected fetch ${url}`);
    url.searchParams.delete("fmt");
    const key = url.href.slice(MB.length).replace(/\?$/, "");
    calls.push(key);
    return respond(key);
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

type Answer = { status: number; body: Record<string, unknown>; headers: Headers };
type Api = { POST: (r: Request) => Promise<Response>; DELETE?: (r: Request) => Promise<Response> };

async function send(api: Api, method: "POST" | "DELETE", body: unknown): Promise<Answer> {
  const req = new Request("http://localhost/api/music", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = method === "POST" ? await api.POST(req) : await api.DELETE!(req);
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const search = (q: unknown) => send(searchApi, "POST", { q });
const follow = (body: Record<string, unknown> = {}) => send(artistsApi, "POST", { mbid: ARTIST, ...body });
const unfollow = (change: unknown) => send(artistsApi, "DELETE", { change });
const hide = (albumIds: unknown) => send(hideApi, "POST", { albumIds });
const unhide = (change: unknown) => send(hideApi, "DELETE", { change });
const tracks = (albumId: unknown) => send(tracksApi, "POST", { albumId });

const count = async (table: string) => (await sql.unsafe(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;
/** A request that reads recordings: a release browse or a release read (`release?…`, `release/…`). */
const recordingCalls = () => calls.filter((k) => /^release[/?]/.test(k));
const statuses = async () => Object.fromEntries((await sql`
  SELECT al.title, st.status FROM album_status st JOIN albums al ON al.id = st.album_id ORDER BY al.title`)
  .map((r) => [r.title as string, r.status as string]));
const albumId = async (title: string) => (await sql`SELECT id FROM albums WHERE title = ${title}`)[0].id as string;
const listed = async () => (await sql`SELECT listed_albums FROM artist_progress`)[0]?.listed_albums as number | undefined;

async function note(text: string) {
  const [row] = await sql`INSERT INTO inbox (user_id, raw_text, kind) VALUES (${USER}, ${text}, 'music') RETURNING id`;
  return row.id as number;
}
const noteRow = async (id: number) => (await sql`SELECT resolved_at, artist_id, title_id FROM inbox WHERE id = ${id}`)[0];

describe("a follow writes the artist's discography from release groups alone (AC-1, the roadmap Check)", () => {
  it("adding an artist with 12 release groups creates 12 albums and makes no recording requests", async () => {
    const a = await follow();
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, artistId: "genesis", name: "Genesis", created: true });
    expect(await count("artists")).toBe(1);
    expect(await count("albums")).toBe(12);
    expect(await count("album_tracks")).toBe(0);
    expect(calls).toEqual([`artist/${ARTIST}`, `release-group?artist=${ARTIST}&release-group-status=website-default&limit=100&offset=0`]);
    expect(recordingCalls()).toEqual([]);
    expect((a.body.albums as unknown[]).length).toBe(12);
  });

  it("adding them again updates without duplicating", async () => {
    await follow();
    const before = await sql`SELECT id, mbid FROM albums ORDER BY mbid`;
    answers = recorded(GROUPS.map((g) => (g.id === group(3) ? { ...g, title: "Studio 3 (Remastered)" } : g)));
    // A week later, so the cached answers are stale and asked again.
    await sql`UPDATE musicbrainz_cache SET fetched_at = now() - interval '8 days' WHERE key <> 'pace'`;
    const again = await follow();
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ok: true, artistId: "genesis", created: false });
    expect(await count("artists")).toBe(1);
    expect(await count("albums")).toBe(12);
    expect(await count("artist_follows")).toBe(1);
    expect(await count("album_status")).toBe(8);
    expect(await sql`SELECT id, mbid FROM albums ORDER BY mbid`).toEqual(before);
    expect((await sql`SELECT title FROM albums WHERE mbid = ${group(3)}`)[0].title).toBe("Studio 3 (Remastered)");
    expect(recordingCalls()).toEqual([]);
  });

  it("a MusicBrainz failure answers 502 and writes nothing, which the screen meets with Save to inbox (TASK-231)", async () => {
    respond = () => new Response("boom", { status: 500 });
    const a = await follow();
    expect(a.status).toBe(502);
    expect(a.body).toEqual({ status: "error", reason: "failed" });
    expect(await count("artists")).toBe(0);
    expect(await count("albums")).toBe(0);
    expect(await count("artist_follows")).toBe(0);
  });
});

describe("the follow, its release types and its undo (AC-2)", () => {
  it("the defaults write one want follow and 8 to-listen albums", async () => {
    await follow();
    expect(await sql`SELECT artist_id, state, release_types FROM artist_follows`)
      .toEqual([{ artist_id: "genesis", state: "want", release_types: ["studio"] }]);
    const st = await statuses();
    expect(Object.keys(st)).toEqual(Array.from({ length: 8 }, (_, i) => `Studio ${i + 1}`));
    expect(Object.values(st).every((s) => s === "to_listen")).toBe(true);
    expect(await listed()).toBe(8);
  });

  it("EPs on as well writes 10", async () => {
    await follow({ types: ["studio", "ep"] });
    expect((await sql`SELECT release_types FROM artist_follows`)[0].release_types).toEqual(["studio", "ep"]);
    expect(await count("album_status")).toBe(10);
    expect(Object.keys(await statuses())).toEqual(expect.arrayContaining(["First EP", "Second EP"]));
    expect(await listed()).toBe(10);
  });

  it("the undo removes the follow and every status row it wrote, and leaves the catalog rows", async () => {
    const a = await follow();
    const u = await unfollow(a.body.change);
    expect(u.status).toBe(200);
    expect(await count("artist_follows")).toBe(0);
    expect(await count("album_status")).toBe(0);
    expect(await count("artists")).toBe(1);
    expect(await count("albums")).toBe(12);
  });

  it("a re-follow's undo puts the follow back as it was and removes only what the re-follow wrote", async () => {
    await follow();
    await sql`UPDATE artist_follows SET state = 'listening'`;
    const again = await follow({ types: ["studio", "ep"] });
    expect(await sql`SELECT state, release_types FROM artist_follows`).toEqual([{ state: "listening", release_types: ["studio", "ep"] }]);
    expect(await count("album_status")).toBe(10);
    expect((await unfollow(again.body.change)).status).toBe(200);
    expect(await sql`SELECT state, release_types FROM artist_follows`).toEqual([{ state: "listening", release_types: ["studio"] }]);
    expect(await count("album_status")).toBe(8);
  });

  it("a re-follow without types keeps the follow's types", async () => {
    await follow({ types: ["studio", "live"] });
    await follow();
    expect((await sql`SELECT release_types FROM artist_follows`)[0].release_types).toEqual(["studio", "live"]);
  });

  it("the undo refuses, changing nothing, once a row it wrote has changed", async () => {
    const a = await follow();
    await sql`UPDATE album_status SET status = 'listened' WHERE album_id = ${await albumId("Studio 2")}`;
    const u = await unfollow(a.body.change);
    expect(u.status).toBe(409);
    expect(await count("artist_follows")).toBe(1);
    expect(await count("album_status")).toBe(8);
  });

  it.each([
    ["a rating", { rating: 4.5, notes: null }],
    ["notes", { rating: null, notes: "the one with the flute" }],
  ])("the undo refuses, keeping every row, once an album it wrote has %s, though it is still to listen", async (_, kept) => {
    const a = await follow();
    const id = await albumId("Studio 2");
    await sql`UPDATE album_status SET rating = ${kept.rating}, notes = ${kept.notes} WHERE album_id = ${id}`;
    expect((await unfollow(a.body.change)).status).toBe(409);
    expect(await sql`SELECT status, rating, notes FROM album_status WHERE album_id = ${id}`).toEqual([{ status: "to_listen", ...kept }]);
    expect(await count("album_status")).toBe(8);
    expect(await count("artist_follows")).toBe(1);
  });

  it("the undo refuses, changing nothing, once the follow itself has changed", async () => {
    const a = await follow();
    await sql`UPDATE artist_follows SET state = 'listening'`;
    expect((await unfollow(a.body.change)).status).toBe(409);
    expect(await sql`SELECT state, release_types FROM artist_follows`).toEqual([{ state: "listening", release_types: ["studio"] }]);
    expect(await count("album_status")).toBe(8);
  });

  it("answers the albums in release order, not their ids' order", async () => {
    answers = recorded([rg(5, "Abacab", "Album"), rg(1, "Trespass", "Album"), rg(3, "Foxtrot", "Album")]);
    const a = await follow();
    const albums = a.body.albums as { id: string; title: string }[];
    expect(albums.map((x) => x.title)).toEqual(["Trespass", "Foxtrot", "Abacab"]);
    expect(albums.map((x) => x.id)).toEqual(["genesis-trespass", "genesis-foxtrot", "genesis-abacab"]);
  });

  it("an empty or unknown type list is refused before MusicBrainz is asked, and a forged undo is a 400", async () => {
    expect((await follow({ types: [] })).status).toBe(400);
    expect((await follow({ types: ["studio", "bootleg"] })).status).toBe(400);
    expect((await send(artistsApi, "POST", { mbid: "not-an-mbid" })).status).toBe(400);
    expect(calls).toEqual([]);
    expect((await unfollow({ artistId: "genesis" })).status).toBe(400);
    expect((await unfollow({ artistId: "genesis", before: null, albums: ["x"], note: "7" })).status).toBe(400);
  });
});

describe("Not for me (AC-3)", () => {
  it("takes a to-listen album off the artist's to-listen list, and its undo puts it back", async () => {
    await follow();
    const id = await albumId("Studio 4");
    const h = await hide([id]);
    expect(h.status).toBe(200);
    expect((await statuses())["Studio 4"]).toBe("not_for_me");
    expect(await listed()).toBe(7);
    expect((await unhide(h.body.change)).status).toBe(200);
    expect((await statuses())["Studio 4"]).toBe("to_listen");
    expect(await listed()).toBe(8);
  });

  it("several at once (the trim on follow), each put back by one undo, an album with no row left with none", async () => {
    await follow();
    const live = await albumId("Live One");
    const studio = await albumId("Studio 1");
    const h = await hide([live, studio]);
    expect(h.status).toBe(200);
    expect(await statuses()).toMatchObject({ "Live One": "not_for_me", "Studio 1": "not_for_me" });
    expect((await unhide(h.body.change)).status).toBe(200);
    expect((await statuses())["Studio 1"]).toBe("to_listen");
    expect((await statuses())["Live One"]).toBeUndefined();
  });

  it("the undo refuses, keeping the row, once a hidden album that had no row has been rated or noted since", async () => {
    await follow();
    const live = await albumId("Live Two");
    const h = await hide([live]);
    expect(h.body.change).toEqual({ albums: [{ albumId: live, had: false }] });
    await sql`UPDATE album_status SET rating = 2.5, notes = 'not my era' WHERE album_id = ${live}`;
    expect((await unhide(h.body.change)).status).toBe(409);
    expect(await sql`SELECT status, rating, notes FROM album_status WHERE album_id = ${live}`)
      .toEqual([{ status: "not_for_me", rating: 2.5, notes: "not my era" }]);
  });

  it("re-following the artist does not bring a hidden album back", async () => {
    await follow();
    await hide([await albumId("Studio 4")]);
    await follow({ types: ["studio", "ep"] });
    expect((await statuses())["Studio 4"]).toBe("not_for_me");
    expect(await listed()).toBe(9);
  });

  it("one listened album among several refuses them all, changing none", async () => {
    await follow();
    const open = await albumId("Studio 1");
    const heard = await albumId("Studio 2");
    await sql`UPDATE album_status SET status = 'listened' WHERE album_id = ${heard}`;
    const before = await statuses();
    expect((await hide([open, heard])).status).toBe(409);
    expect(await statuses()).toEqual(before);
    expect(before).toMatchObject({ "Studio 1": "to_listen", "Studio 2": "listened" });
  });

  it("the undo of several refuses, changing none, once one of them has moved on", async () => {
    await follow();
    const h = await hide([await albumId("Studio 1"), await albumId("Studio 2")]);
    await sql`UPDATE album_status SET status = 'listened' WHERE album_id = ${await albumId("Studio 2")}`;
    expect((await unhide(h.body.change)).status).toBe(409);
    expect(await statuses()).toMatchObject({ "Studio 1": "not_for_me", "Studio 2": "listened" });
  });

  it("refuses an album that isn't to listen, or isn't there, and its undo refuses once the album has moved on", async () => {
    await follow();
    const id = await albumId("Studio 5");
    await sql`UPDATE album_status SET status = 'listened' WHERE album_id = ${id}`;
    expect((await hide([id])).status).toBe(409);
    expect((await hide(["no-such-album"])).status).toBe(404);
    expect((await hide([])).status).toBe(400);

    const other = await albumId("Studio 6");
    const h = await hide([other]);
    await sql`UPDATE album_status SET status = 'listened' WHERE album_id = ${other}`;
    expect((await unhide(h.body.change)).status).toBe(409);
    expect((await statuses())["Studio 6"]).toBe("listened");
    expect((await unhide({ albums: [{ albumId: other, had: "yes" }] })).status).toBe(400);
  });
});

describe("tracks on first open (AC-4)", () => {
  it("the first request makes one release read and writes its tracks; a second makes no call", async () => {
    await follow();
    const id = await albumId("Studio 1");
    calls = [];
    const first = await tracks(id);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, albumId: id, releaseMbid: RELEASE });
    expect((first.body.tracks as { title: string }[]).map((t) => t.title)).toEqual(["Opening", "Closing"]);
    // The release-group browse that picks the canonical release, then the one release read.
    expect(calls).toEqual([`release?release-group=${group(1)}&inc=media&limit=100&offset=0`, `release/${RELEASE}?inc=recordings`]);
    expect(await sql`SELECT position, title FROM album_tracks ORDER BY position`)
      .toEqual([{ position: 1, title: "Opening" }, { position: 2, title: "Closing" }]);
    expect((await sql`SELECT release_mbid FROM albums WHERE id = ${id}`)[0].release_mbid).toBe(RELEASE);

    calls = [];
    const second = await tracks(id);
    expect(second.status).toBe(200);
    expect(second.body.tracks).toEqual(first.body.tracks);
    expect(calls).toEqual([]);
    expect(await count("album_tracks")).toBe(2);
  });

  it("404s a removed album, asking MusicBrainz nothing and writing no track", async () => {
    await follow();
    const id = await albumId("Studio 1");
    await sql`UPDATE albums SET deleted_at = now() WHERE id = ${id}`;
    calls = [];
    expect((await tracks(id)).status).toBe(404);
    expect(calls).toEqual([]);
    expect(await count("album_tracks")).toBe(0);
  });

  it("loads only the album asked for, 404s an unknown one, and a failure writes no track", async () => {
    await follow();
    expect((await tracks("no-such-album")).status).toBe(404);
    respond = () => new Response("boom", { status: 500 });
    const a = await tracks(await albumId("Studio 2"));
    expect(a.status).toBe(502);
    expect(await count("album_tracks")).toBe(0);
  });
});

describe("the inbox's Music note and MusicBrainz's failures (AC-5)", () => {
  it("a follow sent with an open Music note's id resolves it and links the artist; the follow's Undo reopens it", async () => {
    const id = await note("genesis");
    const a = await follow({ note: id });
    expect(a.status).toBe(200);
    expect(a.body.note).toBe(id);
    const resolved = await noteRow(id);
    expect(resolved.resolved_at).not.toBeNull();
    expect(resolved).toMatchObject({ artist_id: "genesis", title_id: null });
    expect((await unfollow(a.body.change)).status).toBe(200);
    expect(await noteRow(id)).toMatchObject({ resolved_at: null, artist_id: null });
  });

  it("MusicBrainz failing answers an error status with no row written, and the note stays open", async () => {
    const id = await note("genesis");
    respond = () => new Response("boom", { status: 500 });
    const a = await follow({ note: id });
    expect(a.status).toBe(502);
    expect(a.body).toEqual({ status: "error", reason: "failed" });
    expect(await count("artists")).toBe(0);
    expect(await count("artist_follows")).toBe(0);
    expect(await noteRow(id)).toMatchObject({ resolved_at: null, artist_id: null });
  });

  it("rate-limited answers 429 with the retry seconds, on the follow and the search", async () => {
    respond = () => new Response("slow down", { status: 503, headers: { "Retry-After": "7" } });
    const a = await follow();
    expect(a.status).toBe(429);
    expect(a.body).toEqual({ status: "rate_limited", retryIn: 7 });
    expect(a.headers.get("Retry-After")).toBe("7");
    expect(await count("artists")).toBe(0);
    const s = await search("Dredg");
    expect(s.status).toBe(429);
    expect(s.headers.get("Retry-After")).toBeTruthy();
  });

  it("no MUSICBRAINZ_CONTACT answers 503 and asks nothing", async () => {
    delete process.env.MUSICBRAINZ_CONTACT;
    expect((await follow()).status).toBe(503);
    expect((await search("genesis")).status).toBe(503);
    expect(calls).toEqual([]);
  });

  it("a note links one thing, and only once it is resolved (inbox's CHECKs)", async () => {
    await follow();
    await expect(sql`INSERT INTO inbox (user_id, raw_text, kind, artist_id) VALUES (${USER}, 'x', 'music', 'genesis')`)
      .rejects.toThrow(/inbox_linked_resolved_check/);
    await sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES ('movie-1', 1, 'movie', 'A Film')`;
    await expect(sql`INSERT INTO inbox (user_id, raw_text, kind, resolved_at, artist_id, title_id)
      VALUES (${USER}, 'x', 'music', now(), 'genesis', 'movie-1')`).rejects.toThrow(/inbox_one_link_check/);
    await expect(sql`INSERT INTO inbox (user_id, raw_text, kind) VALUES (${USER}, 'x', 'podcasts')`)
      .rejects.toThrow(/inbox_kind_check/);
  });
});

describe("what /music asks before it shows the first run (musicFollowsAny, TASK-231)", () => {
  it("is false until an artist is followed, and again once that artist is removed", async () => {
    expect(await queries.musicFollowsAny()).toBe(false);
    await follow();
    expect(await queries.musicFollowsAny()).toBe(true);
    await sql`UPDATE artists SET deleted_at = now()`;
    expect(await queries.musicFollowsAny()).toBe(false);
  });
});

describe("the search (the roadmap's disambiguation)", () => {
  it("answers each artist with its disambiguation, and a followed one with its follow", async () => {
    const s = await search("Genesis");
    expect(s.status).toBe(200);
    expect(s.body).toMatchObject({ query: "Genesis", status: "ok" });
    expect(s.body.artists).toEqual([
      { mbid: ARTIST, name: "Genesis", disambiguation: "UK rock band", area: "United Kingdom", beginYear: 1967, followed: null },
      { mbid: OTHER, name: "Genesis", disambiguation: "US hardcore band", area: null, beginYear: null, followed: null },
    ]);
    await follow();
    const again = await search("Genesis");
    expect((again.body.artists as { followed: unknown }[]).map((a) => a.followed))
      .toEqual([{ artistId: "genesis", state: "want" }, null]);
    expect(await count("artists")).toBe(1);
  });

  it("a followed artist since removed answers as not followed", async () => {
    await follow();
    await sql`UPDATE artists SET deleted_at = now()`;
    const s = await search("Genesis");
    expect((s.body.artists as { mbid: string; followed: unknown }[]).map((a) => [a.mbid, a.followed])).toEqual([[ARTIST, null], [OTHER, null]]);
  });

  it("an empty or overlong query is a 400 and asks nothing", async () => {
    expect((await search("  ")).status).toBe(400);
    expect((await search("x".repeat(201))).status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe("an album whose title is cut to make its id (the code audit, MUS-1)", () => {
  // Cut at 120 characters, this one's id ends in a hyphen, which the routes took for no id at all.
  const LONG = "The Boy Bands Have Won, and All the Copyists and the Tribute Bands and that TV Talent Show Producers Have Won, If We Allow Our Culture to Be Shaped by Mimicry";
  let change: unknown;
  beforeEach(async () => {
    answers = recorded([rg(1, LONG, "Album"), rg(2, "Anarchy", "Album")]);
    const a = await follow();
    expect(a.status).toBe(200);
    change = a.body.change;
    expect(await albumId(LONG)).toMatch(/-$/);
  });

  it("its follow undoes", async () => {
    expect((await unfollow(change)).status).toBe(200);
    expect(await count("artist_follows")).toBe(0);
  });

  it("its tracks load", async () => {
    expect((await tracks(await albumId(LONG))).status).toBe(200);
    expect(await count("album_tracks")).toBe(2);
  });

  it("it can be trimmed, and that undone", async () => {
    const h = await hide([await albumId(LONG), await albumId("Anarchy")]);
    expect(h.status).toBe(200);
    expect((await unhide(h.body.change)).status).toBe(200);
  });
});
