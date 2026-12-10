// Task 8.1, part 1 of 2 (TASK-182, F-51; data model 2.5b–2.5e, 2.20; D-74, D-91, D-105) against the
// TEST database: the watch tables' CHECKs, show_progress's states, counts and sums, franchise_progress,
// the export's table list and the franchise hue. A show's state is derived from its seasons and never
// stored: the only show-level statuses written are dropped and parked, which show_progress reads first.
// The TMDB client and its parsing are TASK-183's.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOG_TABLES } from "../src/db/export-tables";
import { franchiseHue } from "../src/lib/franchise-hue";
import { testSql, truncateAll } from "./db";

const sql = testSql();

const WATCH_TABLES = [
  "titles", "seasons", "franchises", "franchise_titles", "title_status", "season_status",
  "watch_events", "people", "title_credits", "shelf_titles", "title_providers", "title_provider_checks",
];

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await sql.end();
});

async function film(id: string, extra: { deleted?: boolean } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, deleted_at)
    VALUES (${id}, ${Number(id.replace(/\D/g, ""))}, 'movie', ${id}, ${extra.deleted ? sql`now()` : null})`;
}

/** A show with seasons 1…n of the given episode counts. */
async function show(id: string, episodes: number[], tmdbStatus: string | null = "Ended", extra: { deleted?: boolean } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, tmdb_status, deleted_at)
    VALUES (${id}, ${Number(id.replace(/\D/g, ""))}, 'tv', ${id}, ${tmdbStatus}, ${extra.deleted ? sql`now()` : null})`;
  for (const [i, n] of episodes.entries()) {
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count)
      VALUES (${`${id}-s${i + 1}`}, ${id}, ${i + 1}, ${n})`;
  }
}

async function season(showId: string, n: number, status: "to_watch" | "watching" | "watched") {
  await sql`INSERT INTO season_status (season_id, status) VALUES (${`${showId}-s${n}`}, ${status})`;
}

async function progress(id: string) {
  const rows = await sql`SELECT total_seasons, total_episodes, watched_seasons, next_season, state
    FROM show_progress WHERE title_id = ${id}`;
  return rows[0];
}

const CHECK = "23514";
const FOREIGN_KEY = "23503";

describe("title_status: a film's status is required, a show's is NULL, dropped or parked (AC-1, AC-2)", () => {
  it("refuses a film's row with a NULL status by the status CHECK", async () => {
    await film("movie-1");
    await expect(sql`INSERT INTO title_status (title_id, kind, status) VALUES ('movie-1', 'movie', NULL)`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_status_status_check" });
  });

  it("accepts a film at to_watch, watching, watched, dropped, and parked with its day", async () => {
    for (const [i, status] of ["to_watch", "watching", "watched", "dropped", "parked"].entries()) {
      await film(`movie-${i + 1}`);
      await sql`INSERT INTO title_status (title_id, kind, status, parked_on)
        VALUES (${`movie-${i + 1}`}, 'movie', ${status}, ${status === "parked" ? "2026-12-01" : null})`;
    }
    const rows = await sql`SELECT status FROM title_status ORDER BY title_id`;
    expect(rows.map((r) => r.status)).toEqual(["to_watch", "watching", "watched", "dropped", "parked"]);
  });

  it("refuses a show's row at watching, to_watch or watched, and any unknown status for a film", async () => {
    await show("tv-1", [8]);
    for (const status of ["watching", "to_watch", "watched", "caught_up"]) {
      await expect(sql`INSERT INTO title_status (title_id, kind, status) VALUES ('tv-1', 'tv', ${status})`)
        .rejects.toMatchObject({ code: CHECK, constraint_name: "title_status_status_check" });
    }
    await film("movie-1");
    await expect(sql`INSERT INTO title_status (title_id, kind, status) VALUES ('movie-1', 'movie', 'caught_up')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_status_status_check" });
  });

  it("accepts a show's row with a rating, notes and a NULL status, and a dropped or parked show", async () => {
    await show("tv-1", [8]);
    await show("tv-2", [8]);
    await show("tv-3", [8]);
    await sql`INSERT INTO title_status (title_id, kind, status, rating, notes) VALUES ('tv-1', 'tv', NULL, 4.5, 'Loved it')`;
    await sql`INSERT INTO title_status (title_id, kind, status) VALUES ('tv-2', 'tv', 'dropped')`;
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('tv-3', 'tv', 'parked', '2026-12-01')`;
    const rows = await sql`SELECT title_id, status, rating, notes FROM title_status ORDER BY title_id`;
    expect(rows).toEqual([
      { title_id: "tv-1", status: null, rating: 4.5, notes: "Loved it" },
      { title_id: "tv-2", status: "dropped", rating: null, notes: null },
      { title_id: "tv-3", status: "parked", rating: null, notes: null },
    ]);
  });

  it("pins the row's kind to the title's: a show's row can't claim to be a film's", async () => {
    await show("tv-1", [8]);
    await expect(sql`INSERT INTO title_status (title_id, kind, status) VALUES ('tv-1', 'movie', 'watching')`)
      .rejects.toMatchObject({ code: FOREIGN_KEY });
  });

  it("sets parked_on exactly while parked", async () => {
    await film("movie-1");
    await expect(sql`INSERT INTO title_status (title_id, kind, status) VALUES ('movie-1', 'movie', 'parked')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_status_parked_on_check" });
    await expect(sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('movie-1', 'movie', 'watched', '2026-12-01')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_status_parked_on_check" });
  });
});

describe("the other CHECKs", () => {
  it("never parks or drops a season: season_status is to_watch, watching or watched", async () => {
    await show("tv-1", [8]);
    for (const status of ["dropped", "parked"]) {
      await expect(sql`INSERT INTO season_status (season_id, status) VALUES ('tv-1-s1', ${status})`)
        .rejects.toMatchObject({ code: CHECK, constraint_name: "season_status_status_check" });
    }
    await sql`INSERT INTO season_status (season_id, started_on) VALUES ('tv-1-s1', '2026-12-06')`;
    expect((await sql`SELECT status FROM season_status`)[0].status).toBe("to_watch");
  });

  it("caps cast at the top ten billed and allows only director, creator and cast", async () => {
    await film("movie-1");
    await sql`INSERT INTO people (id, tmdb_id, name) VALUES ('person-1', 1, 'A'), ('person-2', 2, 'B')`;
    await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES ('movie-1', 'person-1', 'cast', 10)`;
    await sql`INSERT INTO title_credits (title_id, person_id, role) VALUES ('movie-1', 'person-1', 'director')`;
    await expect(sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES ('movie-1', 'person-2', 'cast', 11)`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_credits_ordinal_check" });
    await expect(sql`INSERT INTO title_credits (title_id, person_id, role) VALUES ('movie-1', 'person-2', 'cast')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_credits_ordinal_check" });
    await expect(sql`INSERT INTO title_credits (title_id, person_id, role) VALUES ('movie-1', 'person-2', 'writer')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "title_credits_role_check" });
  });

  it("logs a watch of exactly one title or one season", async () => {
    await film("movie-1");
    await show("tv-1", [8]);
    await sql`INSERT INTO watch_events (title_id, watched_on) VALUES ('movie-1', '2026-12-06')`;
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES ('tv-1-s1', NULL)`;
    await expect(sql`INSERT INTO watch_events (title_id, season_id) VALUES ('movie-1', 'tv-1-s1')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "watch_events_one_item_check" });
    await expect(sql`INSERT INTO watch_events (note) VALUES ('nothing')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "watch_events_one_item_check" });
  });

  it("allows a title kind of movie or tv only, and a franchise hue of 1 to 8", async () => {
    await expect(sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES ('game-1', 1, 'game', 'G')`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "titles_kind_check" });
    await sql`INSERT INTO franchises (id, name, hue) VALUES ('a', 'A', 1), ('b', 'B', 8), ('c', 'C', NULL)`;
    await expect(sql`INSERT INTO franchises (id, name, hue) VALUES ('d', 'D', 9)`)
      .rejects.toMatchObject({ code: CHECK, constraint_name: "franchises_hue_check" });
  });

  it("indexes genres, networks and studios with GIN, for containment filters (D-74)", async () => {
    const rows = await sql`SELECT indexdef FROM pg_indexes WHERE tablename = 'titles' AND indexdef ILIKE '%using gin%'`;
    const defs = rows.map((r) => String(r.indexdef)).join("\n");
    for (const col of ["genres", "networks", "studios"]) expect(defs).toMatch(new RegExp(`gin \\(${col}\\)`));
  });
});

describe("show_progress: a show's state is derived from its seasons (AC-1)", () => {
  it("counts the show's seasons and sums their episodes, leaving out specials (season 0)", async () => {
    await show("tv-1", [8, 10, 9]);
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES ('tv-1-s0', 'tv-1', 0, 4)`;
    expect(await progress("tv-1")).toEqual({
      total_seasons: 3, total_episodes: 27, watched_seasons: 0, next_season: 1, state: "to_watch",
    });
  });

  it("reports dropped for a show with a dropped row, even with seasons watched", async () => {
    await show("tv-1", [8, 10]);
    await season("tv-1", 1, "watched");
    await season("tv-1", 2, "watched");
    await sql`INSERT INTO title_status (title_id, kind, status) VALUES ('tv-1', 'tv', 'dropped')`;
    expect((await progress("tv-1")).state).toBe("dropped");
  });

  it("reports parked for a parked show, whatever its seasons", async () => {
    await show("tv-1", [8, 10]);
    await season("tv-1", 1, "watched");
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('tv-1', 'tv', 'parked', '2026-12-01')`;
    expect((await progress("tv-1")).state).toBe("parked");
  });

  it("is caught_up for a returning show with every season watched, and watched for an ended one", async () => {
    await show("tv-1", [8, 10], "Returning Series");
    await show("tv-2", [8, 10], "Ended");
    for (const id of ["tv-1", "tv-2"]) {
      await season(id, 1, "watched");
      await season(id, 2, "watched");
    }
    expect(await progress("tv-1")).toEqual({
      total_seasons: 2, total_episodes: 18, watched_seasons: 2, next_season: null, state: "caught_up",
    });
    expect((await progress("tv-2")).state).toBe("watched");
  });

  it("is watching with a season watched or one under way, and names the next season", async () => {
    await show("tv-1", [8, 10, 9]);
    await season("tv-1", 1, "watched");
    await show("tv-2", [8, 10]);
    await season("tv-2", 1, "watching");
    expect(await progress("tv-1")).toMatchObject({ watched_seasons: 1, next_season: 2, state: "watching" });
    expect(await progress("tv-2")).toMatchObject({ watched_seasons: 0, next_season: 1, state: "watching" });
  });

  it("is unknown with no seasons, and a rating with a NULL status leaves the seasons' state", async () => {
    await show("tv-1", []);
    await show("tv-2", [8], "Canceled");
    await season("tv-2", 1, "watched");
    await sql`INSERT INTO title_status (title_id, kind, status, rating) VALUES ('tv-2', 'tv', NULL, 5)`;
    expect(await progress("tv-1")).toEqual({
      total_seasons: 0, total_episodes: 0, watched_seasons: 0, next_season: null, state: "unknown",
    });
    expect((await progress("tv-2")).state).toBe("watched");
  });

  it("lists live shows only: no film, no soft-deleted show", async () => {
    await film("movie-1");
    await show("tv-1", [8]);
    await show("tv-2", [8], "Ended", { deleted: true });
    const rows = await sql`SELECT title_id FROM show_progress ORDER BY title_id`;
    expect(rows.map((r) => r.title_id)).toEqual(["tv-1"]);
  });
});

describe("franchise_progress: films and shows together", () => {
  it("counts live titles, and a watched film or a watched or caught-up show as watched", async () => {
    await film("movie-1");
    await film("movie-2");
    await film("movie-3", { deleted: true });
    await show("tv-1", [8], "Returning Series");
    await show("tv-2", [8], "Ended");
    await season("tv-1", 1, "watched");
    await sql`INSERT INTO title_status (title_id, kind, status) VALUES ('movie-1', 'movie', 'watched'), ('movie-3', 'movie', 'watched')`;
    await sql`INSERT INTO franchises (id, name) VALUES ('sw', 'Star Wars'), ('empty', 'Empty')`;
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES
      ('sw', 'movie-1', 1), ('sw', 'movie-2', 2), ('sw', 'movie-3', 3), ('sw', 'tv-1', 4), ('sw', 'tv-2', 5)`;
    const rows = await sql`SELECT franchise_id, name, total_titles, watched_titles FROM franchise_progress ORDER BY franchise_id`;
    expect(rows).toEqual([
      { franchise_id: "empty", name: "Empty", total_titles: 0, watched_titles: 0 },
      { franchise_id: "sw", name: "Star Wars", total_titles: 4, watched_titles: 2 },
    ]);
  });
});

describe("single-user and exported (AC-3, D-91, hard rule 7)", () => {
  it("gives no watch table a user_id, and lists each one in the export's catalog tables", async () => {
    const rows = await sql`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY(${WATCH_TABLES})`;
    expect(new Set(rows.map((r) => r.table_name))).toEqual(new Set(WATCH_TABLES));
    expect(rows.filter((r) => r.column_name === "user_id")).toEqual([]);
    for (const t of WATCH_TABLES) expect(CATALOG_TABLES).toContain(t);
  });
});

describe("franchiseHue (AC-4)", () => {
  it("resolves a NULL hue to the same one of --t1…--t8 on every call for the same id", () => {
    const first = franchiseHue({ id: "star-wars", hue: null });
    expect(first).toMatch(/^--t[1-8]$/);
    for (let i = 0; i < 5; i++) expect(franchiseHue({ id: "star-wars", hue: null })).toBe(first);
  });

  it("spreads ids over the palette, not one fixed hue", () => {
    const hues = new Set(Array.from({ length: 40 }, (_, i) => franchiseHue({ id: `franchise-${i}`, hue: null })));
    expect(hues.size).toBeGreaterThanOrEqual(6);
  });

  it("lets a set hue win", () => {
    expect(franchiseHue({ id: "star-wars", hue: 3 })).toBe("--t3");
    expect(franchiseHue({ id: "star-wars", hue: 8 })).toBe("--t8");
  });
});
