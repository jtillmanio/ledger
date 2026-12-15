// Task 8.7, part 1 of 3 (TASK-195, F-53; D-40, D-65, D-179, D-213, FP-D12, MR-Q7) against the TEST database:
// the watch dashboard's reads. Now is the season in flight (and a film being watched, owner at the plan gate);
// Up next is shows and films oldest added first with no stored order, narrowed by kind and genre; Paused is a
// started show untouched for more than four weeks, which then sits in neither Now nor Up next; *2026 so far*
// counts each watch in the year, rewatches included. The page is TASK-196's and the Position card TASK-197's.
// The dashboard passes the Eastern day in, so every read here takes a fixed one.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { STAR_WARS, daysBefore, film, season, seedStarWars, show } from "./watch-fixtures";

const DAY = "2026-06-15";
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

const nowIds = async () => (await w.watchNow(DAY)).map((r) => r.id);
const nextIds = async (filter: Parameters<typeof w.watchUpNext>[0] = {}) =>
  (await w.watchUpNext(filter, 5, DAY)).rows.map((r) => r.id);
const pausedIds = async () => (await w.watchPaused(DAY)).map((r) => r.id);

describe("the Check's data clauses (AC-1)", () => {
  it("a show with season 1 watched and season 2 watching is once in Now and not in Up next", async () => {
    await show(sql, "tv-1", 3, { name: "Andor", network: "Disney+", year: 2022 });
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 5) });
    await season(sql, "tv-1", 2, "watching", { started: daysBefore(DAY, 2) });
    await show(sql, "tv-2", 2);

    const now = await w.watchNow(DAY);
    expect(now).toEqual([expect.objectContaining({
      kind: "tv", id: "tv-1", name: "Andor", season_id: "tv-1-s2", season_number: 2, network: "Disney+",
      episodes: 8, air_year: 2023, watched_seasons: 1, total_seasons: 3, started_on: daysBefore(DAY, 2),
    })]);
    expect(await nextIds()).toEqual(["tv-2"]);
  });

  it("a show with two seasons watching is still one row in Now, its lowest", async () => {
    await show(sql, "tv-1", 3);
    await season(sql, "tv-1", 2, "watching", { started: daysBefore(DAY, 4) });
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 1) });
    const now = await w.watchNow(DAY);
    expect(now.map((r) => [r.id, r.season_number])).toEqual([["tv-1", 1]]);
  });

  it("a show with every season watched is in neither Now nor Up next, ended or caught up", async () => {
    await show(sql, "tv-1", 2, { tmdbStatus: "Ended" });
    await show(sql, "tv-2", 2, { tmdbStatus: "Returning Series" });
    for (const id of ["tv-1", "tv-2"]) {
      await season(sql, id, 1, "watched", { watched: daysBefore(DAY, 3) });
      await season(sql, id, 2, "watched", { watched: daysBefore(DAY, 2) });
    }
    await film(sql, "movie-3");
    expect(await nowIds()).toEqual([]);
    expect(await nextIds()).toEqual(["movie-3"]);
  });

  it("a genre narrows Up next without changing its order, and its chips count the whole queue", async () => {
    await film(sql, "movie-1", { added: "2026-01-01", genres: ["Drama"] });
    await show(sql, "tv-2", 1, { added: "2026-01-02", genres: ["Comedy"] });
    await film(sql, "movie-3", { added: "2026-01-03", genres: ["Drama", "Thriller"] });
    await show(sql, "tv-4", 2, { added: "2026-01-04", genres: ["Comedy", "Drama"] });
    await film(sql, "movie-5", { added: "2026-01-05", genres: ["Thriller"] });
    await show(sql, "tv-6", 1, { added: "2026-01-06", genres: ["Drama"] });

    const all = await w.watchUpNext({}, 5, DAY);
    expect(all.rows.map((r) => r.id)).toEqual(["movie-1", "tv-2", "movie-3", "tv-4", "movie-5"]);
    expect(all.total).toBe(6);

    const drama = await w.watchUpNext({ genre: "Drama" }, 5, DAY);
    expect(drama.rows.map((r) => r.id)).toEqual(["movie-1", "movie-3", "tv-4", "tv-6"]);
    expect(drama.total).toBe(4);
    // The chips are the queue's before the genre narrows it, so choosing one never hides the others.
    expect(drama.genres).toEqual([
      { genre: "Drama", titles: 4 }, { genre: "Comedy", titles: 2 }, { genre: "Thriller", titles: 2 },
    ]);
    expect(drama.genres).toEqual(all.genres);
  });

  it("a show untouched for 29 days is Paused, and one touched yesterday or 28 days ago is not", async () => {
    await show(sql, "tv-1", 3, { name: "The Expanse" });
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 40) });
    await season(sql, "tv-1", 2, "watched", { watched: daysBefore(DAY, 29) });
    await show(sql, "tv-2", 2);
    await season(sql, "tv-2", 1, "watched", { watched: daysBefore(DAY, 1) });
    await show(sql, "tv-3", 2);
    await season(sql, "tv-3", 1, "watched", { watched: daysBefore(DAY, 28) });

    expect(await w.watchPaused(DAY)).toEqual([expect.objectContaining({
      id: "tv-1", name: "The Expanse", season_id: "tv-1-s3", season_number: 3, last_touched: daysBefore(DAY, 29),
    })]);
    expect(await nextIds()).toEqual(["tv-2", "tv-3"]);
  });

  it("the seeded Star Wars franchise reads 7 of 14, with Andor in Now", async () => {
    await seedStarWars(sql, DAY);
    const [row] = await sql`SELECT total_titles, watched_titles FROM franchise_progress WHERE franchise_id = ${STAR_WARS.id}`;
    expect(row).toEqual({ total_titles: STAR_WARS.total, watched_titles: STAR_WARS.watched });
    expect(await nowIds()).toEqual([STAR_WARS.andor]);
  });
});

describe("Paused (FP-D12, D-213 (3))", () => {
  it("takes a show out of Now when its watching season was started more than four weeks ago", async () => {
    await show(sql, "tv-1", 2);
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 35) });
    expect(await w.watchPaused(DAY)).toEqual([expect.objectContaining({ id: "tv-1", season_id: "tv-1-s1", season_number: 1 })]);
    expect(await nowIds()).toEqual([]);
    expect(await nextIds()).toEqual([]);
  });

  it("reads the last touch from the log too: a rewatch yesterday keeps a show out of Paused", async () => {
    await show(sql, "tv-1", 2);
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 90) });
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES ('tv-1-s1', ${daysBefore(DAY, 1)})`;
    expect(await pausedIds()).toEqual([]);
    expect(await nextIds()).toEqual(["tv-1"]);
  });

  it("never holds a caught-up show, a show never started, or a show with no known date", async () => {
    await show(sql, "tv-1", 1, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 90) });
    await show(sql, "tv-2", 2);
    await show(sql, "tv-3", 2);
    await season(sql, "tv-3", 1, "watched", { watched: null, event: false });
    expect(await pausedIds()).toEqual([]);
  });

  it("holds a season under way to the same 28 days: 28 stays in Now, 29 leaves Now and Up next", async () => {
    await show(sql, "tv-1", 2);
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 28) });
    await show(sql, "tv-2", 2);
    await season(sql, "tv-2", 1, "watching", { started: daysBefore(DAY, 29) });
    expect(await nowIds()).toEqual(["tv-1"]);
    expect(await pausedIds()).toEqual(["tv-2"]);
    expect(await nextIds()).toEqual([]);
  });

  it("counts a recent start as a touch, whatever was watched long ago", async () => {
    await show(sql, "tv-1", 3);
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 60) });
    await season(sql, "tv-1", 2, "watching", { started: daysBefore(DAY, 2) });
    expect(await nowIds()).toEqual(["tv-1"]);
    expect(await pausedIds()).toEqual([]);
  });

  it("lists the most recently touched first", async () => {
    for (const [id, ago] of [["tv-1", 60], ["tv-2", 30], ["tv-3", 45]] as const) {
      await show(sql, id, 2);
      await season(sql, id, 1, "watched", { watched: daysBefore(DAY, ago) });
    }
    expect(await pausedIds()).toEqual(["tv-2", "tv-3", "tv-1"]);
  });
});

describe("Up next (AC-2)", () => {
  it("lists films added on three days oldest first, and TV hides the films without reordering the shows", async () => {
    await film(sql, "movie-3", { added: "2026-03-03" });
    await show(sql, "tv-4", 1, { added: "2026-03-04" });
    await film(sql, "movie-1", { added: "2026-03-01" });
    await show(sql, "tv-2", 1, { added: "2026-03-02" });
    await film(sql, "movie-5", { added: "2026-03-05", status: "to_watch" });

    expect(await nextIds()).toEqual(["movie-1", "tv-2", "movie-3", "tv-4", "movie-5"]);
    expect(await nextIds({ kind: "tv" })).toEqual(["tv-2", "tv-4"]);
    expect(await nextIds({ kind: "movie" })).toEqual(["movie-1", "movie-3", "movie-5"]);
    expect((await w.watchUpNext({ kind: "tv" }, 5, DAY)).total).toBe(2);
  });

  it("counts the chips over the kind chosen", async () => {
    await film(sql, "movie-1", { genres: ["Drama"] });
    await film(sql, "movie-2", { genres: ["Drama", "Horror"] });
    await show(sql, "tv-3", 1, { genres: ["Drama", "Comedy"] });
    expect((await w.watchUpNext({ kind: "tv" }, 5, DAY)).genres).toEqual([
      { genre: "Comedy", titles: 1 }, { genre: "Drama", titles: 1 },
    ]);
    expect((await w.watchUpNext({ kind: "movie" }, 5, DAY)).genres).toEqual([
      { genre: "Drama", titles: 2 }, { genre: "Horror", titles: 1 },
    ]);
  });

  it("shows five rows and counts the rest", async () => {
    for (let n = 1; n <= 7; n++) await film(sql, `movie-${n}`, { added: `2026-02-0${n}` });
    const next = await w.watchUpNext({}, 5, DAY);
    expect(next.rows.map((r) => r.id)).toEqual(["movie-1", "movie-2", "movie-3", "movie-4", "movie-5"]);
    expect(next.total).toBe(7);
  });

  it("names the season a show starts on: 1 for a new show, the next one mid-show", async () => {
    await show(sql, "tv-1", 3, { added: "2026-01-01", network: "AMC", year: 2007 });
    await show(sql, "tv-2", 3, { added: "2026-01-02" });
    await season(sql, "tv-2", 1, "watched", { watched: daysBefore(DAY, 2) });
    await season(sql, "tv-2", 2, "watched", { watched: daysBefore(DAY, 1) });
    const rows = (await w.watchUpNext({}, 5, DAY)).rows;
    expect(rows.map((r) => [r.id, r.next_season])).toEqual([["tv-1", 1], ["tv-2", 3]]);
    expect(rows[0]).toEqual(expect.objectContaining({ kind: "tv", network: "AMC", release_year: 2007 }));
  });

  it("leaves out films being watched, watched or dropped, and shows with no season known", async () => {
    await film(sql, "movie-1", { status: "watching" });
    await film(sql, "movie-2", { status: "watched", watched: [daysBefore(DAY, 3)] });
    await film(sql, "movie-3", { status: "dropped" });
    await show(sql, "tv-4", 0);
    await film(sql, "movie-5");
    expect(await nextIds()).toEqual(["movie-5"]);
  });
});

describe("Now", () => {
  it("holds a film being watched, after the seasons (owner, at the plan gate)", async () => {
    await film(sql, "movie-1", { name: "Dune", status: "watching", year: 2024 });
    await show(sql, "tv-2", 2);
    await season(sql, "tv-2", 1, "watching", { started: daysBefore(DAY, 6) });
    const now = await w.watchNow(DAY);
    expect(now.map((r) => r.id)).toEqual(["tv-2", "movie-1"]);
    expect(now[1]).toEqual(expect.objectContaining({ kind: "movie", name: "Dune", season_id: null, release_year: 2024, runtime: 120 }));
  });

  it("puts the most recently started season first", async () => {
    for (const [id, ago] of [["tv-1", 9], ["tv-2", 2], ["tv-3", 5]] as const) {
      await show(sql, id, 2);
      await season(sql, id, 1, "watching", { started: daysBefore(DAY, ago) });
    }
    expect(await nowIds()).toEqual(["tv-2", "tv-3", "tv-1"]);
  });

  it("each row carries its title's US where-to-watch snapshot in the same statement (task 8.9, TASK-205)", async () => {
    await show(sql, "tv-1", 2, { name: "Andor" });
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 1) });
    await film(sql, "movie-2", { name: "Dune", status: "watching" });
    await film(sql, "movie-3", { name: "Unchecked", status: "watching" });
    await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at) VALUES
      ('tv-1', 'US', '2026-06-01T16:00:00Z'), ('movie-2', 'US', '2026-06-02T16:00:00Z'), ('movie-3', 'GB', now())`;
    await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at) VALUES
      ('tv-1', 'US', 'Disney+', 'flatrate', '2026-06-01T16:00:00Z'), ('movie-3', 'GB', 'Netflix', 'flatrate', now())`;
    const now = await w.watchNow(DAY);
    const by = new Map(now.map((r) => [r.id, r.where]));
    expect(by.get("tv-1")!.providers).toEqual([{ provider: "Disney+", kind: "flatrate" }]);
    expect(new Date(by.get("tv-1")!.checked_at!).toISOString()).toBe("2026-06-01T16:00:00.000Z");
    expect(by.get("movie-2")!.providers).toEqual([]);
    expect(by.get("movie-2")!.checked_at).not.toBeNull();
    expect(by.get("movie-3")).toEqual({ checked_at: null, providers: [] });
  });
});

describe("dropped and removed titles (AC-3)", () => {
  it("a dropped show is in none of Now, Up next and Paused", async () => {
    await show(sql, "tv-1", 3, { dropped: true });
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 60) });
    await season(sql, "tv-1", 2, "watching", { started: daysBefore(DAY, 1) });
    await show(sql, "tv-2", 2, { dropped: true });
    await show(sql, "tv-3", 2, { dropped: true });
    await season(sql, "tv-3", 1, "watched", { watched: daysBefore(DAY, 60) });
    expect(await nowIds()).toEqual([]);
    expect(await nextIds()).toEqual([]);
    expect(await pausedIds()).toEqual([]);
  });

  it("a parked film and a parked show are in none of Now, Up next and Paused (task 8.8, TASK-200 AC-2)", async () => {
    const park = (id: string, kind: "movie" | "tv") =>
      sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES (${id}, ${kind}, 'parked', ${daysBefore(DAY, 9)})
          ON CONFLICT (title_id) DO UPDATE SET status = 'parked', parked_on = EXCLUDED.parked_on`;
    // Each would be in a slot unparked: a film to watch (Up next), a show mid-season (Now), a show not started
    // (Up next), and a show untouched for 60 days (Paused).
    await film(sql, "movie-1", { status: "to_watch" });
    await show(sql, "tv-2", 3);
    await season(sql, "tv-2", 1, "watched", { watched: daysBefore(DAY, 20) });
    await season(sql, "tv-2", 2, "watching", { started: daysBefore(DAY, 1) });
    await show(sql, "tv-3", 2);
    await show(sql, "tv-4", 3);
    await season(sql, "tv-4", 1, "watched", { watched: daysBefore(DAY, 60) });
    expect(await nowIds()).toEqual(["tv-2"]);
    expect((await nextIds()).sort()).toEqual(["movie-1", "tv-3"]);
    expect(await pausedIds()).toEqual(["tv-4"]);

    await park("movie-1", "movie");
    for (const id of ["tv-2", "tv-3", "tv-4"]) await park(id, "tv");
    expect(await nowIds()).toEqual([]);
    expect(await nextIds()).toEqual([]);
    expect(await pausedIds()).toEqual([]);
  });

  it("a soft-deleted title is in nothing", async () => {
    await film(sql, "movie-1", { deleted: true });
    await film(sql, "movie-2", { deleted: true, status: "watching" });
    await show(sql, "tv-3", 2, { deleted: true });
    await season(sql, "tv-3", 1, "watching", { started: daysBefore(DAY, 1) });
    await show(sql, "tv-4", 2, { deleted: true });
    await season(sql, "tv-4", 1, "watched", { watched: daysBefore(DAY, 60) });
    expect(await nowIds()).toEqual([]);
    expect(await nextIds()).toEqual([]);
    expect(await pausedIds()).toEqual([]);
  });
});

describe("2026 so far (AC-4)", () => {
  it("two films and three seasons watched this year, and a film last year, read 2 films and 3 seasons", async () => {
    await film(sql, "movie-1", { status: "watched", watched: ["2026-02-01"] });
    await film(sql, "movie-2", { status: "watched", watched: ["2026-05-10"] });
    await film(sql, "movie-3", { status: "watched", watched: ["2025-12-31"] });
    await show(sql, "tv-4", 2);
    await season(sql, "tv-4", 1, "watched", { watched: "2026-01-05" });
    await season(sql, "tv-4", 2, "watched", { watched: "2026-03-05" });
    await show(sql, "tv-5", 3);
    await season(sql, "tv-5", 1, "watched", { watched: "2026-04-01" });
    expect(await w.watchYearSoFar(2026)).toEqual({ films: 2, seasons: 3, shows: 1 });
    expect(await w.watchYearSoFar(2025)).toEqual({ films: 1, seasons: 0, shows: 0 });
  });

  it("counts a rewatch in its own year (D-65's rule), and a show by the year its last season was finished", async () => {
    await film(sql, "movie-1", { status: "watched", watched: ["2025-06-01", "2026-06-01", "2026-06-10"] });
    await show(sql, "tv-2", 2, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-2", 1, "watched", { watched: "2025-11-01" });
    await season(sql, "tv-2", 2, "watched", { watched: "2026-01-20" });
    await show(sql, "tv-3", 1);
    await season(sql, "tv-3", 1, "watched", { watched: "2025-08-01" });
    expect(await w.watchYearSoFar(2026)).toEqual({ films: 2, seasons: 1, shows: 1 });
    expect(await w.watchYearSoFar(2025)).toEqual({ films: 1, seasons: 2, shows: 1 });
  });

  it("counts a season rewatched this year again, as a film's", async () => {
    await show(sql, "tv-1", 1);
    await season(sql, "tv-1", 1, "watched", { watched: "2026-01-10" });
    await sql`INSERT INTO watch_events (season_id, watched_on, rewatch_of)
      SELECT 'tv-1-s1', '2026-04-10', id FROM watch_events WHERE season_id = 'tv-1-s1'`;
    expect(await w.watchYearSoFar(2026)).toEqual({ films: 0, seasons: 2, shows: 1 });
  });

  it("counts no undated watch, removed title or Special, and a dropped show's seasons but not the show", async () => {
    await film(sql, "movie-1", { status: "watched", watched: [null] });
    await film(sql, "movie-2", { status: "watched", watched: ["2026-02-01"], deleted: true });
    await show(sql, "tv-3", 1, { dropped: true });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-02-02" });
    await sql`INSERT INTO seasons (id, title_id, season_number) VALUES ('tv-3-s0', 'tv-3', 0)`;
    await season(sql, "tv-3", 0, "watched", { watched: "2026-02-03" });
    expect(await w.watchYearSoFar(2026)).toEqual({ films: 0, seasons: 1, shows: 0 });
  });
});

describe("watchTracksAny: the first run is the search until a title is added (task 8.2, TASK-185, AC-5)", () => {
  it("is false with no title or only a removed one, true with a live film or show", async () => {
    expect(await w.watchTracksAny()).toBe(false);
    await film(sql, "movie-1", { deleted: true });
    await show(sql, "tv-2", 2, { deleted: true });
    expect(await w.watchTracksAny()).toBe(false);
    await show(sql, "tv-3", 2);
    expect(await w.watchTracksAny()).toBe(true);
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'tv-3'`;
    expect(await w.watchTracksAny()).toBe(false);
    await film(sql, "movie-4");
    expect(await w.watchTracksAny()).toBe(true);
  });
});

// TASK-197 (8.7, part 3 of 3; D-179, MR-D10): Position reads franchise → seasons for each show Now holds.
describe("Position: the franchise → seasons telescope's read", () => {
  it("gives Andor its two seasons and Star Wars' 14 titles in release order, 7 of 14 watched, in its hue", async () => {
    await seedStarWars(sql, DAY);
    const [row, ...rest] = await w.watchPosition(DAY);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ id: STAR_WARS.andor, name: "Andor", season_number: 2 });
    expect(row.seasons).toEqual([{ number: 1, status: "watched" }, { number: 2, status: "watching" }]);
    const f = row.franchise!;
    expect(f).toMatchObject({ id: STAR_WARS.id, name: "Star Wars", hue: 3, total: STAR_WARS.total, watched: STAR_WARS.watched });
    expect(f.titles.map((t) => t.name)).toEqual([
      "A New Hope", "The Empire Strikes Back", "Return of the Jedi", "The Phantom Menace", "Attack of the Clones",
      "Revenge of the Sith", "The Force Awakens", "Rogue One", "The Last Jedi", "Solo", "The Mandalorian",
      "The Rise of Skywalker", "Andor", "Ahsoka",
    ]);
    // A film is one unit, a show its seasons; watched as franchise_progress counts it.
    expect(f.titles.filter((t) => t.watched)).toHaveLength(STAR_WARS.watched);
    expect(f.titles.find((t) => t.name === "The Mandalorian")).toMatchObject({ kind: "tv", units: 3, watched: true });
    expect(f.titles.find((t) => t.name === "Andor")).toMatchObject({
      kind: "tv", units: 2, watched: false, watched_seasons: 1, total_seasons: 2,
    });
    expect(f.titles.find((t) => t.name === "Rogue One")).toMatchObject({ kind: "movie", units: 1, watched: false });
  });

  it("gives a show in no franchise its seasons and a null franchise (the 1-rail variant)", async () => {
    await show(sql, "tv-1", 5, { name: "Slow Horses" });
    for (const n of [1, 2, 3]) await season(sql, "tv-1", n, "watched", { watched: daysBefore(DAY, 20 - n) });
    await season(sql, "tv-1", 4, "watching", { started: daysBefore(DAY, 2) });
    const [row] = await w.watchPosition(DAY);
    expect(row).toMatchObject({ id: "tv-1", name: "Slow Horses", season_number: 4, franchise: null });
    expect(row.seasons.map((s) => s.status)).toEqual(["watched", "watched", "watched", "watching", "to_watch"]);
  });

  it("holds only the shows Now holds: not a Paused show, a show not started, or a film", async () => {
    await show(sql, "tv-1", 2);
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 35) });
    await show(sql, "tv-2", 2);
    await film(sql, "movie-3", { status: "watching" });
    expect(await w.watchPosition(DAY)).toEqual([]);
  });

  it("holds exactly the shows Now holds, at Now's season, beside a Paused one", async () => {
    for (const [id, started] of [["tv-1", 2], ["tv-2", 20], ["tv-3", 35]] as const) {
      await show(sql, id, 3);
      await season(sql, id, 1, "watched", { watched: daysBefore(DAY, started + 1) });
      await season(sql, id, 2, "watching", { started: daysBefore(DAY, started) });
    }
    await film(sql, "movie-4", { status: "watching" });
    const now = (await w.watchNow(DAY)).filter((r) => r.kind === "tv");
    const position = await w.watchPosition(DAY);
    expect(position.map((p) => [p.id, p.season_number]).sort()).toEqual(now.map((r) => [r.id, r.season_number]).sort());
    expect(position.map((p) => p.id).sort()).toEqual(["tv-1", "tv-2"]);
  });

  it("takes the nested franchise over its parent, and leaves a removed title out of the rail", async () => {
    await show(sql, "tv-1", 2, { name: "Andor" });
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(DAY, 1) });
    await film(sql, "movie-2", { name: "Rogue One" });
    await film(sql, "movie-3", { name: "Gone", deleted: true });
    await sql`INSERT INTO franchises (id, name) VALUES ('sw', 'Star Wars')`;
    await sql`INSERT INTO franchises (id, name, parent_id) VALUES ('rebels', 'The Rebellion', 'sw')`;
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES
      ('sw', 'tv-1', 1), ('rebels', 'movie-2', 1), ('rebels', 'movie-3', 2), ('rebels', 'tv-1', 3)`;
    const [row] = await w.watchPosition(DAY);
    expect(row.franchise).toMatchObject({ id: "rebels", hue: null, total: 2, watched: 0 });
    expect(row.franchise!.titles.map((t) => t.id)).toEqual(["movie-2", "tv-1"]);
  });
});
