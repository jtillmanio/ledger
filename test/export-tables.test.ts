// The export is the exit ramp (D-17): every table in the database is in it, or
// deliberately left out. A new table that nobody adds to the list fails here (S-12).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { CATALOG_TABLES, NOT_EXPORTED, USER_TABLES } from "../src/db/export-tables";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let exportRoute: typeof import("../src/app/api/export/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  exportRoute = await import("../src/app/api/export/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

describe("GET /api/export table list", () => {
  it("names every table in the schema exactly once", async () => {
    const rows = await sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`;
    const inDb = rows.map((r) => r.table_name).sort();
    const listed = [...CATALOG_TABLES, ...USER_TABLES, ...NOT_EXPORTED].sort();
    expect(listed).toEqual(inDb);
  });

  it("scopes by user exactly the tables that have a user_id", async () => {
    const rows = await sql<{ table_name: string }[]>`
      SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND c.column_name = 'user_id'
        AND t.table_type = 'BASE TABLE'`;
    const withUser = rows.map((r) => r.table_name).sort();
    expect([...USER_TABLES].sort()).toEqual(withUser);
  });

  it("exports plan_acceptance whole: a stretch year carries no user_id (task 2.7, D-91, AC-6)", async () => {
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'plan_acceptance'`;
    expect(cols.map((c) => c.column_name).sort()).toEqual(["accepted_at", "accepted_total", "year"]);
    expect(CATALOG_TABLES).toContain("plan_acceptance");
  });

  it("exports book_copies whole: your copies carry no user_id, and neither does a read's copy (tasks 5.17, 5.53, D-91, D-249)", async () => {
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'book_copies'`;
    expect(cols.map((c) => c.column_name).sort()).toEqual(["book_id", "format", "id", "name", "state"]);
    expect(CATALOG_TABLES).toContain("book_copies");

    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO books (id, title) VALUES ('dune', 'Dune'), ('emma', 'Emma')`;
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune', 'physical'), ('dune', 'audio'), ('emma', 'audio')`;
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('emma', 'audio', 'Full cast', 'want')`;
    const res = await exportRoute.GET();
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, { book_id: string; format: string; name: string | null; state: string }[]>;
    const rows = body.book_copies.map((r) => `${r.book_id}:${r.format}:${r.name ?? "-"}:${r.state}`).sort();
    expect(rows).toEqual(["dune:audio:-:own", "dune:physical:-:own", "emma:audio:-:own", "emma:audio:Full cast:want"]);
  });

  it("exports listen_queue whole: the listen order carries no user_id (task 5.14, D-91, AC-4)", async () => {
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'listen_queue'`;
    expect(cols.map((c) => c.column_name).sort()).toEqual(["book_id", "position"]);
    expect(CATALOG_TABLES).toContain("listen_queue");

    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO books (id, title) VALUES ('dune', 'Dune'), ('emma', 'Emma')`;
    await sql`INSERT INTO listen_queue (book_id, position) VALUES ('emma', 1), ('dune', 2)`;
    const res = await exportRoute.GET();
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, { book_id: string; position: number }[]>;
    const rows = body.listen_queue.map((r) => `${r.book_id}:${r.position}`).sort();
    expect(rows).toEqual(["dune:2", "emma:1"]);
  });

  it("exports the Calibre sync's log and decisions whole, with no user_id (task 4.4, D-91, D-133, AC-5)", async () => {
    const cols = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('calibre_syncs', 'calibre_decisions')`;
    const of = (t: string) => cols.filter((c) => c.table_name === t).map((c) => c.column_name).sort();
    expect(of("calibre_syncs")).toEqual(["id", "ran_at", "report"]);
    expect(of("calibre_decisions")).toEqual(["book_id", "calibre_id", "decided_at", "decision"]);
    expect(CATALOG_TABLES).toContain("calibre_syncs");
    expect(CATALOG_TABLES).toContain("calibre_decisions");

    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO books (id, title) VALUES ('dune', 'Dune')`;
    await sql`INSERT INTO calibre_syncs (report) VALUES (${sql.json({ in: [], out: [] })})`;
    await sql`INSERT INTO calibre_decisions (calibre_id, decision, book_id) VALUES (7, 'merge', 'dune'), (8, 'separate', NULL)`;
    const res = await exportRoute.GET();
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, Record<string, unknown>[]>;
    expect(body.calibre_syncs.map((r) => r.report)).toEqual([{ in: [], out: [] }]);
    expect(body.calibre_decisions.map((r) => `${r.calibre_id}:${r.decision}:${r.book_id}`).sort())
      .toEqual(["7:merge:dune", "8:separate:null"]);
  });

  it("exports the music tables whole and leaves the MusicBrainz cache out (task 9.1, TASK-228, D-53, D-91, AC-1)", async () => {
    const music = ["artists", "albums", "album_tracks", "artist_follows", "album_status", "album_track_status", "listen_events"];
    for (const t of music) expect(CATALOG_TABLES).toContain(t);
    expect(NOT_EXPORTED).toContain("musicbrainz_cache");

    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO artists (id, mbid, name, sort_name) VALUES ('radiohead', 'mb-r', 'Radiohead', 'Radiohead')`;
    await sql`INSERT INTO albums (id, mbid, artist_id, title, primary_type, first_release_date)
      VALUES ('ok-computer', 'mb-ok', 'radiohead', 'OK Computer', 'Album', '1997-05-21')`;
    const [track] = await sql`INSERT INTO album_tracks (album_id, position, recording_mbid, title)
      VALUES ('ok-computer', 1, 'rec-1', 'Airbag') RETURNING id`;
    await sql`INSERT INTO artist_follows (artist_id, state) VALUES ('radiohead', 'listening')`;
    await sql`INSERT INTO album_status (album_id, status, rating) VALUES ('ok-computer', 'listened', 4.5)`;
    await sql`INSERT INTO album_track_status (track_id, status) VALUES (${track.id}, 'listened')`;
    await sql`INSERT INTO listen_events (album_id, listened_on) VALUES ('ok-computer', '2026-12-01')`;
    await sql`INSERT INTO musicbrainz_cache (key, body) VALUES ('release-group/mb-ok', ${sql.json({ id: "mb-ok" })})`;

    const res = await exportRoute.GET();
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, Record<string, unknown>[]>;
    for (const t of music) expect([t, body[t]?.length]).toEqual([t, 1]);
    expect(body.albums[0]).toMatchObject({ id: "ok-computer", artist_id: "radiohead", first_release_date: "1997-05-21" });
    expect(body.album_status[0]).toMatchObject({ album_id: "ok-computer", status: "listened", rating: 4.5 });
    expect(body.artist_follows[0]).toMatchObject({ artist_id: "radiohead", state: "listening", release_types: ["studio"] });
    expect(body).not.toHaveProperty("musicbrainz_cache");
  });
});
