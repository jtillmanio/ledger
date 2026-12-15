// Task 8.4, part 1 of 2 (TASK-191, F-29; design § 13, frames B20–B21) against the TEST database: the film and
// show sheets' read, `watchTitle`, and what the sheet and the page render from it. A film watched twice lists
// both watches with their days, the second a rewatch (AC-2); a show lists its seasons with their statuses (AC-3);
// a missing or soft-deleted id reads nothing (AC-4); a watched item whose stored day no logged watch carries
// (a seed or an import) reads that day as its first watch, with no backfill. Both routes render from the stored
// rows with `fetch` failing the test, so neither asks TMDB anything (AC-1's server half; the browser half, Back,
// the direct visit and the floor, is test/e2e/watch-detail.spec.ts).
// Part 2 (TASK-192): the season sheet's read, `watchSeason`, is `watchTitle` narrowed to one season (AC-1, AC-3):
// that season's own watches with the same first-and-rewatch rules, null for a number the show doesn't have, a
// film or a removed show; its sheet, page and `/watch/{id}/season/{n}` redirect render with fetch failing the test.
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => "/watch/title/movie-1",
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => "test-user",
}));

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

async function credit(titleId: string, personId: string, name: string, role: string, ordinal: number | null = null) {
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${personId}, ${Number(personId.replace(/\D/g, ""))}, ${name})
    ON CONFLICT (id) DO NOTHING`;
  await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES (${titleId}, ${personId}, ${role}, ${ordinal})`;
}

/** Arrival, watched on 1 Feb 2025 and again on 3 Mar 2025: two logged watches, the second a rewatch of the first. */
async function seedArrival() {
  await film(sql, "movie-1", { name: "Arrival", year: 2016, status: "watched", watched: ["2025-02-01", "2025-03-03"],
    genres: ["Drama", "Science Fiction"] });
  await sql`UPDATE titles SET overview = 'A linguist is recruited.', studios = ARRAY['FilmNation', 'Lava Bear'],
    tmdb_status = 'Released' WHERE id = 'movie-1'`;
  await credit("movie-1", "person-1", "Denis Villeneuve", "director");
  for (const [i, name] of ["Amy Adams", "Jeremy Renner", "Forest Whitaker", "Michael Stuhlbarg", "Tzi Ma", "Mark O'Brien"].entries()) {
    await credit("movie-1", `person-${10 + i}`, name, "cast", i + 1);
  }
}

/** Succession: three seasons, S1 watched (and rewatched), S2 under way, S3 not started. */
async function seedSuccession() {
  await show(sql, "tv-2", 3, { name: "Succession", network: "HBO", year: 2018 });
  await season(sql, "tv-2", 1, "watched", { watched: "2025-01-10" });
  const [first] = await sql<{ id: number }[]>`SELECT id FROM watch_events WHERE season_id = 'tv-2-s1'`;
  await sql`INSERT INTO watch_events (season_id, watched_on, rewatch_of) VALUES ('tv-2-s1', '2026-04-02', ${first.id})`;
  await season(sql, "tv-2", 2, "watching", { started: "2026-11-02" });
  await sql`UPDATE season_status SET rating = 4.5 WHERE season_id = 'tv-2-s1'`;
  await credit("tv-2", "person-2", "Jesse Armstrong", "creator");
}

describe("watchTitle: a film (AC-2)", () => {
  it("a film watched twice lists both watches with their days, the second a rewatch", async () => {
    await seedArrival();
    const t = (await w.watchTitle("movie-1"))!;
    expect(t.kind).toBe("movie");
    expect(t.history).toEqual([
      { id: expect.any(Number), season_number: null, watched_on: "2025-02-01", rewatch: false },
      { id: expect.any(Number), season_number: null, watched_on: "2025-03-03", rewatch: true },
    ]);
    // The status row keeps the first watch's day; the log holds both.
    expect(t.status).toBe("watched");
    expect(t.watched_on).toBe("2025-02-01");
  });

  it("reads its facts, its director and its top five cast in billing order, and nothing else's", async () => {
    await seedArrival();
    await film(sql, "movie-3", { name: "Other" });
    await credit("movie-3", "person-30", "Someone Else", "director");
    const t = (await w.watchTitle("movie-1"))!;
    expect(t).toMatchObject({
      id: "movie-1", name: "Arrival", release_year: 2016, runtime: 120, overview: "A linguist is recruited.",
      places: ["FilmNation", "Lava Bear"], genres: ["Drama", "Science Fiction"], tmdb_status: "Released",
      people: [{ id: "person-1", name: "Denis Villeneuve" }],
      cast: [
        { id: "person-10", name: "Amy Adams" }, { id: "person-11", name: "Jeremy Renner" },
        { id: "person-12", name: "Forest Whitaker" }, { id: "person-13", name: "Michael Stuhlbarg" },
        { id: "person-14", name: "Tzi Ma" },
      ],
      seasons: [], total_seasons: null,
    });
  });

  it("cast billed on one ordinal reads in a stable order, by ordinal and then name, and the cut at five follows it", async () => {
    await film(sql, "movie-2", { name: "Tied" });
    for (const [i, [name, ordinal]] of ([["Zoe", 1], ["Abe", 1], ["Cat", 2], ["Dan", 3], ["Fay", 4], ["Eve", 4]] as const).entries()) {
      await credit("movie-2", `person-${40 + i}`, name, "cast", ordinal);
    }
    expect((await w.watchTitle("movie-2"))!.cast.map((p) => p.name)).toEqual(["Abe", "Zoe", "Cat", "Dan", "Eve"]);
  });

  it("a watched film with no logged watch on its stored day reads that day as its first watch, and writes nothing", async () => {
    // A seed or an import: the status row says watched on 5 May 2025, the log has only a later rewatch, which the
    // write gave no rewatch_of because it found no watch before it.
    await film(sql, "movie-4", { name: "Heat", status: "watched", watched: ["2025-05-05"] });
    await sql`DELETE FROM watch_events WHERE title_id = 'movie-4'`;
    await sql`INSERT INTO watch_events (title_id, watched_on) VALUES ('movie-4', '2026-06-01')`;
    const t = (await w.watchTitle("movie-4"))!;
    expect(t.history).toEqual([
      { id: null, season_number: null, watched_on: "2025-05-05", rewatch: false },
      { id: expect.any(Number), season_number: null, watched_on: "2026-06-01", rewatch: true },
    ]);
    expect(await sql`SELECT count(*)::int AS n FROM watch_events WHERE title_id = 'movie-4'`).toEqual([{ n: 1 }]);
  });

  it("an undated watch reads first, as the status write orders them; a film never watched has no history", async () => {
    await film(sql, "movie-5", { name: "Undated", status: "watched", watched: [null, "2026-01-01"] });
    await film(sql, "movie-6", { name: "Fresh", status: "to_watch" });
    expect((await w.watchTitle("movie-5"))!.history.map((h) => [h.watched_on, h.rewatch]))
      .toEqual([[null, false], ["2026-01-01", true]]);
    const fresh = (await w.watchTitle("movie-6"))!;
    expect(fresh.history).toEqual([]);
    expect(fresh.status).toBe("to_watch");
  });
});

describe("watchTitle: a show (AC-3)", () => {
  it("lists its three seasons with their statuses, days and ratings, and its derived state, never a stored one", async () => {
    await seedSuccession();
    const t = (await w.watchTitle("tv-2"))!;
    expect(t.seasons.map((s) => [s.number, s.status, s.started_on, s.watched_on, s.rating, s.episodes])).toEqual([
      [1, "watched", null, "2025-01-10", 4.5, 8],
      [2, "watching", "2026-11-02", null, null, 8],
      [3, "to_watch", null, null, null, 8],
    ]);
    expect(t).toMatchObject({
      kind: "tv", status: "watching", places: ["HBO"], people: [{ id: "person-2", name: "Jesse Armstrong" }],
      total_seasons: 3, total_episodes: 24, watched_seasons: 1, next_season: 2, watched_on: null,
    });
    // Derived (2.20): the show has no status row of its own.
    expect(await sql`SELECT count(*)::int AS n FROM title_status WHERE title_id = 'tv-2'`).toEqual([{ n: 0 }]);
  });

  it("its history is every season's watches, each season's first a first watch and the rest rewatches", async () => {
    await seedSuccession();
    // A season watched with no logged watch (an import): its stored day is its first watch.
    await sql`UPDATE season_status SET status = 'to_watch', started_on = NULL WHERE season_id = 'tv-2-s2'`;
    await season(sql, "tv-2", 3, "watched", { watched: "2026-08-08", event: false });
    const t = (await w.watchTitle("tv-2"))!;
    expect(t.history.map((h) => [h.season_number, h.watched_on, h.rewatch])).toEqual([
      [1, "2025-01-10", false],
      [1, "2026-04-02", true],
      [3, "2026-08-08", false],
    ]);
  });

  it("a show's season 0, TMDB's Specials, is not listed, nor its watches in the history, as show_progress doesn't count it", async () => {
    await seedSuccession();
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES ('tv-2-s0', 'tv-2', 0, 3)`;
    // Watched, with a logged watch and a stored day: neither may reach the history.
    await season(sql, "tv-2", 0, "watched", { watched: "2024-12-24" });
    const t = (await w.watchTitle("tv-2"))!;
    expect(t.seasons.map((s) => s.number)).toEqual([1, 2, 3]);
    expect(t.history.map((h) => [h.season_number, h.watched_on])).toEqual([[1, "2025-01-10"], [1, "2026-04-02"]]);
  });
});

describe("watchTitle: not found (AC-4)", () => {
  it("reads null for a missing id and for a soft-deleted title", async () => {
    await film(sql, "movie-7", { name: "Gone", status: "watched", watched: ["2026-01-01"], deleted: true });
    await show(sql, "tv-8", 2, { name: "Gone too", deleted: true });
    expect(await w.watchTitle("movie-404")).toBeNull();
    expect(await w.watchTitle("movie-7")).toBeNull();
    expect(await w.watchTitle("tv-8")).toBeNull();
  });
});

describe("watchTitle: where to watch (task 8.9, TASK-205)", () => {
  it("reads the US snapshot, its rows and its check's time; nothing listed is checked with no rows; never checked has neither", async () => {
    await seedSuccession();
    await seedArrival();
    await film(sql, "movie-3", { name: "Unchecked" });
    await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at) VALUES
      ('tv-2', 'US', '2026-10-03T16:00:00Z'), ('movie-1', 'US', '2026-11-01T16:00:00Z'), ('movie-3', 'GB', now())`;
    await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at) VALUES
      ('tv-2', 'US', 'Max', 'flatrate', '2026-10-03T16:00:00Z'), ('tv-2', 'US', 'Apple TV', 'buy', '2026-10-03T16:00:00Z'),
      ('movie-3', 'GB', 'Netflix', 'flatrate', now())`;
    const succession = (await w.watchTitle("tv-2"))!;
    expect(new Date(succession.where.checked_at!).toISOString()).toBe("2026-10-03T16:00:00.000Z");
    expect(succession.where.providers).toEqual([{ provider: "Max", kind: "flatrate" }, { provider: "Apple TV", kind: "buy" }]);
    expect((await w.watchTitle("movie-1"))!.where).toMatchObject({ providers: [] });
    expect((await w.watchTitle("movie-1"))!.where.checked_at).not.toBeNull();
    // Another region's snapshot isn't the US one.
    expect((await w.watchTitle("movie-3"))!.where).toEqual({ checked_at: null, providers: [] });
  });
});

describe("watchSeason: one season of a show (TASK-192, AC-1, AC-3)", () => {
  it("reads the season's facts and record, and only its own watches, the first a first watch and the rest rewatches", async () => {
    await seedSuccession();
    await sql`UPDATE seasons SET name = 'Season 1', overview = 'The family fights for the company.' WHERE id = 'tv-2-s1'`;
    await sql`UPDATE season_status SET notes = 'The funeral.' WHERE season_id = 'tv-2-s1'`;
    const s1 = (await w.watchSeason("tv-2", 1))!;
    expect(s1.title).toMatchObject({ id: "tv-2", name: "Succession" });
    expect(s1.season).toMatchObject({
      id: "tv-2-s1", number: 1, episodes: 8, status: "watched", watched_on: "2025-01-10", started_on: null, rating: 4.5,
      overview: "The family fights for the company.", notes: "The funeral.",
    });
    expect(s1.history.map((h) => [h.season_number, h.watched_on, h.rewatch])).toEqual([[1, "2025-01-10", false], [1, "2026-04-02", true]]);
    // Season 2, under way: no watch, its start on the record; season 3, never started: a to_watch with nothing.
    const s2 = (await w.watchSeason("tv-2", 2))!;
    expect(s2.season).toMatchObject({ number: 2, status: "watching", started_on: "2026-11-02", rating: null, notes: null });
    expect(s2.history).toEqual([]);
    const s3 = (await w.watchSeason("tv-2", 3))!;
    expect(s3.season).toMatchObject({ number: 3, status: "to_watch", started_on: null, watched_on: null });
  });

  it("a season watched with no logged watch reads its stored day as its first watch, and writes nothing", async () => {
    await show(sql, "tv-5", 2, { name: "Imported" });
    await season(sql, "tv-5", 2, "watched", { watched: "2026-08-08", event: false });
    expect((await w.watchSeason("tv-5", 2))!.history).toEqual([{ id: null, season_number: 2, watched_on: "2026-08-08", rewatch: false }]);
    expect(await sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = 'tv-5-s2'`).toEqual([{ n: 0 }]);
  });

  it("reads null for a season the show doesn't have, season 0, a film, a missing id and a removed show", async () => {
    await seedSuccession();
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES ('tv-2-s0', 'tv-2', 0, 3)`;
    await seedArrival();
    await show(sql, "tv-8", 2, { name: "Gone too", deleted: true });
    for (const [id, n] of [["tv-2", 4], ["tv-2", 0], ["tv-2", -1], ["movie-1", 1], ["tv-404", 1], ["tv-8", 1]] as const) {
      expect(await w.watchSeason(id, n), `${id} S${n}`).toBeNull();
    }
  });
});

describe("the sheet and the page render from the stored rows, asking TMDB nothing (AC-1)", () => {
  const calls: string[] = [];
  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      calls.push(url);
      throw new Error(`a sheet render reached the network: ${url}`);
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  async function html(element: Promise<ReactElement>) {
    const { UndoProvider } = await import("../src/components/Undo");
    return renderToStaticMarkup(createElement(UndoProvider, null, await element));
  }

  it("the sheet over the list and the full page draw a show's seasons and history from titles and seasons", async () => {
    await seedSuccession();
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/page")).default;
    const page = (await import("../src/app/watch/title/[id]/page")).default;
    for (const out of [await html(sheet(params("tv-2"))), await html(page(params("tv-2")))]) {
      expect(out).toContain("Succession");
      expect(out).toContain("Season 1");
      expect(out).toContain("Season 3");
      expect(out).toContain("Jesse Armstrong");
      expect(out).toContain("Rewatch");
    }
    expect(calls).toEqual([]);
  });

  it("the sheet draws where to watch from the stored snapshot, with its date and *Check now*, asking TMDB nothing (TASK-205)", async () => {
    await seedSuccession();
    await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at) VALUES ('tv-2', 'US', now() - interval '1 day')`;
    await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at)
      VALUES ('tv-2', 'US', 'Max', 'flatrate', now() - interval '1 day')`;
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/page")).default;
    const out = await html(sheet(params("tv-2")));
    expect(out).toContain("Where to watch");
    expect(out).toContain("Max");
    expect(out).toMatch(/as of \d{1,2} [A-Z][a-z]{2}/);
    expect(out).toContain(">Check now</button>");
    expect(calls).toEqual([]);
  });

  it("a film's sheet draws both watches; a missing id is not found, with nothing fetched", async () => {
    await seedArrival();
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/page")).default;
    const out = await html(sheet(params("movie-1")));
    expect(out).toContain("Arrival");
    expect(out).toContain("First watch");
    expect(out).toContain("Rewatch");
    expect(out).toContain("3 Mar 2025");
    await expect(sheet(params("movie-404"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    expect(calls).toEqual([]);
  });

  it("/watch/{id} sends a title id to /watch/title/{id}, and anything else is not found", async () => {
    const redirect = (await import("../src/app/watch/[id]/page")).default;
    // Next carries a redirect's target in the thrown error's digest.
    await expect(redirect(params("tv-1396"))).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/watch\/title\/tv-1396;/) });
    await expect(redirect(params("movie-27205"))).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/watch\/title\/movie-27205;/) });
    for (const id of ["nope", "tv-", "person-1", "tv-1396x"]) {
      await expect(redirect(params(id)), id).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    }
    expect(calls).toEqual([]);
  });

  const seasonParams = (id: string, n: string) => ({ params: Promise.resolve({ id, n }) });

  it("the season sheet and its full page draw the season, its watches and its way back from the stored rows (TASK-192, AC-1)", async () => {
    await seedSuccession();
    await sql`UPDATE seasons SET overview = 'The family fights.' WHERE id = 'tv-2-s1'`;
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/season/[n]/page")).default;
    const page = (await import("../src/app/watch/title/[id]/season/[n]/page")).default;
    for (const out of [await html(sheet(seasonParams("tv-2", "1"))), await html(page(seasonParams("tv-2", "1")))]) {
      expect(out).toContain("Season 1");
      expect(out).toContain("8 episodes");
      expect(out).toContain("The family fights.");
      expect(out).toContain("First watch");
      expect(out).toContain("Rewatch");
      expect(out).toContain("10 Jan 2025");
      // The way back is a real link to the show, named for it.
      expect(out).toMatch(/<a (?=[^>]*href="\/watch\/title\/tv-2")(?=[^>]*aria-label="Back to Succession")[^>]*>/);
      // The write is the season's, with its own button.
      expect(out).toContain("Mark season 1 watched again");
    }
    expect(calls).toEqual([]);
  });

  it("a season under way has no watch yet, and its footer marks it watched", async () => {
    await seedSuccession();
    const page = (await import("../src/app/watch/title/[id]/season/[n]/page")).default;
    const out = await html(page(seasonParams("tv-2", "2")));
    expect(out).toContain("since 2 Nov");
    expect(out).toContain("Mark season 2 watched");
    expect(out).not.toContain("Mark season 2 watched again");
    expect(calls).toEqual([]);
  });

  it("a season the show doesn't have, a number that isn't one and a film are not found, on the sheet and the page", async () => {
    await seedSuccession();
    await seedArrival();
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/season/[n]/page")).default;
    const page = (await import("../src/app/watch/title/[id]/season/[n]/page")).default;
    for (const [id, n] of [["tv-2", "9"], ["tv-2", "0"], ["tv-2", "x"], ["tv-2", "1.5"], ["tv-2", "02x"], ["movie-1", "1"]] as const) {
      await expect(sheet(seasonParams(id, n)), `sheet ${id}/${n}`).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
      await expect(page(seasonParams(id, n)), `page ${id}/${n}`).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    }
    expect(calls).toEqual([]);
  });

  it("/watch/{id}/season/{n} sends a show's id and a season number on, and anything else is not found", async () => {
    const redirect = (await import("../src/app/watch/[id]/season/[n]/page")).default;
    await expect(redirect(seasonParams("tv-1396", "2"))).rejects
      .toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/watch\/title\/tv-1396\/season\/2;/) });
    for (const [id, n] of [["movie-27205", "1"], ["nope", "1"], ["tv-1396", "x"], ["tv-1396", "2x"], ["tv-1396", ""]] as const) {
      await expect(redirect(seasonParams(id, n)), `${id}/${n}`).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    }
    expect(calls).toEqual([]);
  });
});
