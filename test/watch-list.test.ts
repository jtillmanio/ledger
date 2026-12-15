// Task 8.3, part 2 of 5 (TASK-187, F-51; D-179, D-214) against the TEST database: the watch list's read and
// its wording. A row carries its year, its network (a show) or studio (a film), its length, the first director
// (a film) or creator (a show), and a show's totals, watched count, next season and derived state from
// show_progress, never a stored status (2.20); a film's status is its title_status row's, `to_watch` when it
// has none. Soft-deleted titles are in nothing (hard rule 4). The browser half (the rows, an inline mark and
// its Undo) is test/e2e/watch-list.spec.ts; the writes are TASK-186's (test/watch-status.test.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { seasonProgress, seasonsWords, runtimeWords } from "../src/lib/format";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";

const sql = testSql();
let w: typeof import("../src/db/watch-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/watch-queries");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

/** A person credited on a title: `role` director, creator or cast (cast takes a billing ordinal). */
async function credit(titleId: string, personId: string, name: string, role: string, ordinal: number | null = null) {
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${personId}, ${Number(personId.replace(/\D/g, ""))}, ${name})
    ON CONFLICT (id) DO NOTHING`;
  await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES (${titleId}, ${personId}, ${role}, ${ordinal})`;
}

/** The show the AC names: three seasons of 10, 10 and 8 episodes (28 in all), on HBO, season 1 watched. */
async function seedSuccession() {
  await show(sql, "tv-1", 3, { name: "Succession", network: "HBO", year: 2018 });
  await sql`UPDATE seasons SET episode_count = 10 WHERE title_id = 'tv-1' AND season_number IN (1, 2)`;
  await season(sql, "tv-1", 1, "watched", { watched: "2026-05-01" });
  await credit("tv-1", "person-1", "Jesse Armstrong", "creator");
}

/** The film the AC names: 169 minutes, by Paramount, directed by Christopher Nolan. */
async function seedInterstellar() {
  await film(sql, "movie-2", { name: "Interstellar", year: 2014 });
  await sql`UPDATE titles SET runtime = 169, studios = ARRAY['Paramount', 'Syncopy'] WHERE id = 'movie-2'`;
  await credit("movie-2", "person-2", "Christopher Nolan", "director");
  await credit("movie-2", "person-3", "Matthew McConaughey", "cast", 1);
}

describe("the wording (AC-2)", () => {
  it("a 169-minute film reads 2h 49m, and whole hours and short films read as they are", () => {
    expect(runtimeWords(169)).toBe("2h 49m");
    expect(runtimeWords(120)).toBe("2h");
    expect(runtimeWords(45)).toBe("45m");
    expect(runtimeWords(null)).toBeNull();
    expect(runtimeWords(0)).toBeNull();
  });

  it("a show's totals read 3 seasons · 28 episodes, singular for one, without episodes when none are known", () => {
    expect(seasonsWords(3, 28)).toBe("3 seasons · 28 episodes");
    expect(seasonsWords(1, 1)).toBe("1 season · 1 episode");
    expect(seasonsWords(2, 0)).toBe("2 seasons");
    expect(seasonsWords(0, 0)).toBeNull();
  });

  it("a show's progress reads 1 of 3 seasons", () => {
    expect(seasonProgress(1, 3)).toBe("1 of 3 seasons");
    expect(seasonProgress(0, 1)).toBe("0 of 1 season");
    expect(seasonProgress(0, 0)).toBeNull();
  });
});

describe("watchList: the rows and their facts (AC-1, AC-2, AC-4)", () => {
  it("a show row carries its season and episode totals, watched count and next season from show_progress", async () => {
    await seedSuccession();
    const [row] = await w.watchList();
    expect(row).toMatchObject({
      kind: "tv", id: "tv-1", name: "Succession", release_year: 2018, place: "HBO",
      total_seasons: 3, total_episodes: 28, watched_seasons: 1, next_season: 2, status: "watching",
      person: "Jesse Armstrong", person_id: "person-1",
    });
    expect(row.seasons.map((s) => [s.number, s.episodes, s.status])).toEqual([
      [1, 10, "watched"], [2, 10, "to_watch"], [3, 8, "to_watch"],
    ]);
    expect(seasonProgress(row.watched_seasons!, row.total_seasons!)).toBe("1 of 3 seasons");
    expect(seasonsWords(row.total_seasons!, row.total_episodes!)).toBe("3 seasons · 28 episodes");
  });

  it("a film row carries its runtime, its first studio and its director, never the cast", async () => {
    await seedInterstellar();
    const [row] = await w.watchList();
    expect(row).toMatchObject({
      kind: "movie", id: "movie-2", name: "Interstellar", release_year: 2014, place: "Paramount", runtime: 169,
      person: "Christopher Nolan", status: "to_watch", seasons: [], total_seasons: null, next_season: null,
    });
    expect(runtimeWords(row.runtime)).toBe("2h 49m");
  });

  it("the first director is the lowest ordinal, then the name; a title with no director or creator has none", async () => {
    await seedInterstellar();
    await credit("movie-2", "person-4", "Emma Thomas", "director");
    await film(sql, "movie-3", { name: "Arrival" });
    const rows = await w.watchList();
    expect(rows.map((r) => [r.id, r.person])).toEqual([["movie-3", null], ["movie-2", "Christopher Nolan"]]);
    await sql`UPDATE title_credits SET ordinal = 1 WHERE person_id = 'person-4'`;
    expect((await w.watchList()).find((r) => r.id === "movie-2")?.person).toBe("Emma Thomas");
  });

  it("every live film and show, by name; a removed title is in nothing", async () => {
    await seedSuccession();
    await seedInterstellar();
    await film(sql, "movie-4", { name: "Gone", deleted: true });
    await show(sql, "tv-5", 1, { name: "Also gone", deleted: true });
    expect((await w.watchList()).map((r) => r.name)).toEqual(["Interstellar", "Succession"]);
  });
});

describe("watchList: derived state, never a stored one (the Check's data clauses)", () => {
  it("every season watched reads watched with nothing in title_status; one of three, watching with next season 2", async () => {
    await show(sql, "tv-1", 3);
    await season(sql, "tv-1", 1, "watched");
    let [row] = await w.watchList();
    expect(row).toMatchObject({ status: "watching", watched_seasons: 1, next_season: 2 });
    await season(sql, "tv-1", 2, "watched");
    await season(sql, "tv-1", 3, "watched");
    [row] = await w.watchList();
    expect(row).toMatchObject({ status: "watched", watched_seasons: 3, next_season: null });
    expect(await sql`SELECT count(*)::int AS n FROM title_status`).toEqual([{ n: 0 }]);
  });

  it("a dropped show reads dropped, keeping its counts; a returning show caught up reads caught_up", async () => {
    await show(sql, "tv-1", 2, { dropped: true });
    await season(sql, "tv-1", 1, "watched");
    await show(sql, "tv-2", 1, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-2", 1, "watched");
    const rows = await w.watchList();
    expect(rows.map((r) => [r.id, r.status, r.watched_seasons])).toEqual([["tv-1", "dropped", 1], ["tv-2", "caught_up", 1]]);
  });

  it("a film reports from title_status: its status, rating and day; none reads to_watch", async () => {
    await film(sql, "movie-1", { status: "watched", watched: ["2026-04-02", "2026-05-03"] });
    await sql`UPDATE title_status SET rating = 4.5 WHERE title_id = 'movie-1'`;
    await film(sql, "movie-2");
    const rows = await w.watchList();
    expect(rows.map((r) => [r.id, r.status, r.rating, r.watched_on])).toEqual([
      ["movie-1", "watched", 4.5, "2026-04-02"], ["movie-2", "to_watch", null, null],
    ]);
  });

  it("a season's rating rides with it, and season 0 (Specials) is not listed", async () => {
    await show(sql, "tv-1", 2);
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES ('tv-1-s0', 'tv-1', 0, 3)`;
    await season(sql, "tv-1", 2, "watched");
    await sql`UPDATE season_status SET rating = 3.5 WHERE season_id = 'tv-1-s2'`;
    const [row] = await w.watchList();
    expect(row.seasons).toEqual([
      { id: "tv-1-s1", number: 1, episodes: 8, air_year: null, status: "to_watch", rating: null },
      { id: "tv-1-s2", number: 2, episodes: 8, air_year: null, status: "watched", rating: 3.5 },
    ]);
  });
});
