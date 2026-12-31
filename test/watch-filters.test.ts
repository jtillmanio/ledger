// Task 8.3, part 3 of 5 (TASK-188, F-51; D-110, D-179): the watch list's filters. The URL's one parser
// (src/lib/watch-filters.ts) is pure; the reads (`watchList(filter)`, `watchFacets`, `watchPeople`) run against
// the TEST database. The Check's two filter clauses: the person filter for a director narrows the list to titles
// crediting them as director, and the network filter *HBO* to titles listing HBO. The browser half (the chips,
// the rail, the reload) is test/e2e/watch-list.spec.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import {
  WATCH_LIST_PATH, bandRange, countedLabel, filterWords, isFiltered, lengthBands, parseSeasonNumber, parseWatchFilter, seasonHref,
  startHref, toggleGenre, watchFilterHref, withKind, withPerson, withValue, type WatchFilter,
} from "../src/lib/watch-filters";
import { NAV_ITEMS } from "../src/components/nav/items";
import { testSql, truncateAll } from "./db";
import { film, show } from "./watch-fixtures";

const sql = testSql();
let w: typeof import("../src/db/watch-queries");
let catalog: typeof import("../src/db/watch-catalog");
let db: typeof import("../src/db").db;
let tmdb: typeof import("../src/lib/tmdb");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/watch-queries");
  catalog = await import("../src/db/watch-catalog");
  tmdb = await import("../src/lib/tmdb");
  ({ db, sql: appSql } = await import("../src/db"));
});

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

const params = (qs: string) => new URLSearchParams(qs);

describe("the list's address (task 8.7, TASK-196, AC-4)", () => {
  it("is /watch/list: the constant, the nav's List item, and no other watch item sends the list to /watch", () => {
    expect(WATCH_LIST_PATH).toBe("/watch/list");
    const watch = NAV_ITEMS.filter((i) => i.medium === "watch");
    expect(watch.find((i) => i.id === "watch-list")).toMatchObject({ href: WATCH_LIST_PATH, enabled: true });
    // Only the media link and the dashboard are /watch itself; the dashboard is the watch dashboard now.
    expect(watch.filter((i) => i.href === "/watch").map((i) => i.id).sort()).toEqual(["watch", "watch-dash"]);
  });
});

describe("a season's address (task 8.4, TASK-192)", () => {
  it("*Start S3* opens the season's own sheet, under the title's (D-223); a film's, or a show with no next season, its sheet", () => {
    expect(startHref({ kind: "tv", id: "tv-1396", next_season: 3 })).toBe("/watch/title/tv-1396/season/3");
    expect(seasonHref("tv-1396", 2)).toBe("/watch/title/tv-1396/season/2");
    expect(startHref({ kind: "movie", id: "movie-27205", next_season: null })).toBe("/watch/title/movie-27205");
    expect(startHref({ kind: "tv", id: "tv-1396", next_season: null })).toBe("/watch/title/tv-1396");
  });

  it("a route's [n] is a whole number from 1 and nothing else: no sign, zero, leading zero, fraction or text", () => {
    expect(["1", "2", "10", "123456"].map(parseSeasonNumber)).toEqual([1, 2, 10, 123456]);
    for (const bad of ["", "0", "02", "-1", "+1", "1.5", "1e3", "x", "2x", " 2", "1234567"]) {
      expect(parseSeasonNumber(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("the URL: one parser, one builder (D-110)", () => {
  it("every key reads and writes back as the same link, in one fixed order", () => {
    const filter = parseWatchFilter(params("length=2-4&role=creator&person=person-525&studio=A24&network=HBO&genre=Drama&genre=Thriller&kind=tv"));
    expect(filter).toEqual({
      kind: "tv", genres: ["Drama", "Thriller"], network: "HBO", studio: "A24", person: "person-525", role: "creator", length: "2-4",
    });
    const href = watchFilterHref(filter);
    expect(href).toBe("/watch/list?kind=tv&genre=Drama&genre=Thriller&network=HBO&studio=A24&person=person-525&role=creator&length=2-4");
    expect(parseWatchFilter(params(href.split("?")[1]))).toEqual(filter);
  });

  it("nothing set is the bare path, and the parser reads the page's searchParams object as it reads URLSearchParams", () => {
    expect(watchFilterHref({})).toBe(WATCH_LIST_PATH);
    expect(isFiltered({})).toBe(false);
    expect(isFiltered({ kind: "movie" })).toBe(true);
    expect(parseWatchFilter({ kind: "movie", genre: ["Drama", "Drama", "Thriller"], studio: "A24" }))
      .toEqual({ kind: "movie", genres: ["Drama", "Thriller"], studio: "A24" });
    expect(parseWatchFilter({})).toEqual({});
  });

  it("a value it doesn't know is dropped, never an error", () => {
    expect(parseWatchFilter(params("kind=book&genre=&network=%20&person=nobody&role=director&length=huge"))).toEqual({});
    expect(parseWatchFilter(params(`network=${"x".repeat(200)}`))).toEqual({});
    expect(parseWatchFilter(params("person=person-1&role=writer"))).toEqual({ person: "person-1" });
  });

  it("a role needs a person, and a length band needs the kind it belongs to", () => {
    expect(parseWatchFilter(params("role=director"))).toEqual({});
    expect(parseWatchFilter(params("length=under-2h"))).toEqual({});
    expect(parseWatchFilter(params("kind=tv&length=under-2h"))).toEqual({ kind: "tv" });
    expect(parseWatchFilter(params("kind=movie&length=5-plus"))).toEqual({ kind: "movie" });
    expect(parseWatchFilter(params("kind=movie&length=under-2h"))).toEqual({ kind: "movie", length: "under-2h" });
    // The builder leaves out what the parser would drop.
    expect(watchFilterHref({ length: "2-4", role: "cast" })).toBe("/watch/list");
    expect(watchFilterHref({ kind: "movie", length: "2-4" })).toBe("/watch/list?kind=movie");
    // Not a property of the bands table itself.
    expect(bandRange("movie", "toString" as never)).toBeNull();
  });

  it("choosing the other kind drops the length band; the other filters stay", () => {
    const filter: WatchFilter = { kind: "movie", genres: ["Drama"], studio: "A24", length: "over-3h" };
    expect(withKind(filter, "tv")).toEqual({ kind: "tv", genres: ["Drama"], studio: "A24" });
    expect(withKind(filter, undefined)).toEqual({ genres: ["Drama"], studio: "A24" });
  });

  it("a genre toggles on and off; one value and one person are set and cleared", () => {
    let f: WatchFilter = toggleGenre({ kind: "tv" }, "Drama");
    f = toggleGenre(f, "Thriller");
    expect(f).toEqual({ kind: "tv", genres: ["Drama", "Thriller"] });
    expect(toggleGenre(toggleGenre(f, "Drama"), "Thriller")).toEqual({ kind: "tv" });
    expect(withValue({ network: "HBO" }, "network", undefined)).toEqual({});
    expect(withValue({}, "studio", "A24")).toEqual({ studio: "A24" });
    const p = withPerson({ kind: "movie" }, { id: "person-2", role: "director" });
    expect(p).toEqual({ kind: "movie", person: "person-2", role: "director" });
    expect(withPerson(p)).toEqual({ kind: "movie" });
  });

  it("the bands a kind offers, in order, and a chip's count", () => {
    expect(lengthBands("movie").map((b) => b.words)).toEqual(["Under 2h", "2–3h", "Over 3h"]);
    expect(lengthBands("tv").map((b) => b.words)).toEqual(["One season", "2–4 seasons", "5+ seasons"]);
    expect(countedLabel("Genre", 2)).toBe("Genre · 2");
    expect(countedLabel("Genre", 0)).toBe("Genre");
  });
});

/** A person credited on a title: `role` director, creator or cast (cast takes a billing ordinal). */
async function credit(titleId: string, personId: string, name: string, role: string, ordinal: number | null = null) {
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${personId}, ${Number(personId.replace(/\D/g, ""))}, ${name})
    ON CONFLICT (id) DO NOTHING`;
  await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES (${titleId}, ${personId}, ${role}, ${ordinal})`;
}

const ids = async (filter: WatchFilter) => (await w.watchList(filter)).map((r) => r.id);

describe("watchList(filter): the Check's two clauses (AC-1)", () => {
  it("a person filter with role director lists only titles crediting them as director; the same person cast elsewhere is left out", async () => {
    await film(sql, "movie-1", { name: "Interstellar" });
    await film(sql, "movie-2", { name: "Insomnia" });
    await film(sql, "movie-3", { name: "Tenet" });
    await film(sql, "movie-4", { name: "Other" });
    await credit("movie-1", "person-10", "Christopher Nolan", "director");
    await credit("movie-3", "person-10", "Christopher Nolan", "director");
    // Nolan is only cast here, and someone else directed it.
    await credit("movie-2", "person-10", "Christopher Nolan", "cast", 3);
    await credit("movie-2", "person-11", "Another Director", "director");
    await credit("movie-4", "person-11", "Another Director", "director");
    expect(await ids({ person: "person-10", role: "director" })).toEqual(["movie-1", "movie-3"]);
    // With no role, any credit counts.
    expect(await ids({ person: "person-10" })).toEqual(["movie-2", "movie-1", "movie-3"]);
    expect(await ids({ person: "person-10", role: "cast" })).toEqual(["movie-2"]);
  });

  it("a show's creator is found by the person filter with role creator", async () => {
    await show(sql, "tv-1", 2, { name: "Succession" });
    await show(sql, "tv-2", 2, { name: "Other" });
    await credit("tv-1", "person-12", "Jesse Armstrong", "creator");
    expect(await ids({ person: "person-12", role: "creator" })).toEqual(["tv-1"]);
    expect(await ids({ person: "person-12", role: "director" })).toEqual([]);
  });

  it("the network filter HBO lists only titles listing HBO, among several networks too", async () => {
    await show(sql, "tv-1", 2, { name: "Succession", network: "HBO" });
    await show(sql, "tv-2", 2, { name: "Severance", network: "Apple TV+" });
    await show(sql, "tv-3", 2, { name: "Mad Men" });
    await sql`UPDATE titles SET networks = ARRAY['AMC', 'HBO'] WHERE id = 'tv-3'`;
    await film(sql, "movie-4", { name: "A film" });
    expect(await ids({ network: "HBO" })).toEqual(["tv-3", "tv-1"]);
    expect(await ids({ network: "hbo" })).toEqual([]);
  });
});

describe("watchList(filter): kind, genre, studio, length (AC-2, AC-3)", () => {
  it("film + a studio shows only that studio's films, never a show listing it", async () => {
    await film(sql, "movie-1", { name: "Civil War" });
    await film(sql, "movie-2", { name: "Past Lives" });
    await film(sql, "movie-3", { name: "Oppenheimer" });
    await show(sql, "tv-4", 1, { name: "An A24 show" });
    await sql`UPDATE titles SET studios = ARRAY['A24'] WHERE id IN ('movie-1', 'movie-2', 'tv-4')`;
    await sql`UPDATE titles SET studios = ARRAY['Universal', 'Syncopy'] WHERE id = 'movie-3'`;
    expect(await ids({ kind: "movie", studio: "A24" })).toEqual(["movie-1", "movie-2"]);
    // By name: An A24 show, Civil War, Past Lives.
    expect(await ids({ studio: "A24" })).toEqual(["tv-4", "movie-1", "movie-2"]);
    expect(await ids({ kind: "movie", studio: "Syncopy" })).toEqual(["movie-3"]);
    expect(await ids({ kind: "tv" })).toEqual(["tv-4"]);
  });

  it("several genres narrow it together: a title must carry every one", async () => {
    await film(sql, "movie-1", { name: "A", genres: ["Drama", "Thriller"] });
    await film(sql, "movie-2", { name: "B", genres: ["Drama"] });
    await film(sql, "movie-3", { name: "C" });
    expect(await ids({ genres: ["Drama"] })).toEqual(["movie-1", "movie-2"]);
    expect(await ids({ genres: ["Drama", "Thriller"] })).toEqual(["movie-1"]);
    expect(await ids({ genres: ["Comedy"] })).toEqual([]);
  });

  it("length bands: 1h50, 2h30 and 3h10 films, and 1, 3 and 6 season shows", async () => {
    await film(sql, "movie-1", { name: "Short" });
    await film(sql, "movie-2", { name: "Middle" });
    await film(sql, "movie-3", { name: "Long" });
    await film(sql, "movie-4", { name: "No runtime" });
    await sql`UPDATE titles SET runtime = CASE id WHEN 'movie-1' THEN 110 WHEN 'movie-2' THEN 150 WHEN 'movie-3' THEN 190 ELSE NULL END
      WHERE kind = 'movie'`;
    await show(sql, "tv-1", 1, { name: "One" });
    await show(sql, "tv-2", 3, { name: "Three" });
    await show(sql, "tv-3", 6, { name: "Six" });
    expect(await ids({ kind: "movie", length: "under-2h" })).toEqual(["movie-1"]);
    expect(await ids({ kind: "movie", length: "2-3h" })).toEqual(["movie-2"]);
    expect(await ids({ kind: "movie", length: "over-3h" })).toEqual(["movie-3"]);
    expect(await ids({ kind: "tv", length: "1" })).toEqual(["tv-1"]);
    expect(await ids({ kind: "tv", length: "2-4" })).toEqual(["tv-2"]);
    expect(await ids({ kind: "tv", length: "5-plus" })).toEqual(["tv-3"]);
  });

  it("the band edges: 119 is under 2h, 120 and 180 are 2–3h, 181 is over 3h; 4 seasons is 2–4, 5 is 5+", async () => {
    for (const n of [1, 2, 3, 4]) await film(sql, `movie-${n}`, { name: `F${n}` });
    await sql`UPDATE titles SET runtime = CASE id WHEN 'movie-1' THEN 119 WHEN 'movie-2' THEN 120 WHEN 'movie-3' THEN 180 ELSE 181 END`;
    await show(sql, "tv-1", 4, { name: "Four" });
    await show(sql, "tv-2", 5, { name: "Five" });
    expect(await ids({ kind: "movie", length: "under-2h" })).toEqual(["movie-1"]);
    expect(await ids({ kind: "movie", length: "2-3h" })).toEqual(["movie-2", "movie-3"]);
    expect(await ids({ kind: "movie", length: "over-3h" })).toEqual(["movie-4"]);
    expect(await ids({ kind: "tv", length: "2-4" })).toEqual(["tv-1"]);
    expect(await ids({ kind: "tv", length: "5-plus" })).toEqual(["tv-2"]);
  });

  it("filters combine, a removed title is in none, and no filter is the whole list", async () => {
    await film(sql, "movie-1", { name: "Kept", genres: ["Drama"] });
    await film(sql, "movie-2", { name: "Gone", genres: ["Drama"], deleted: true });
    await show(sql, "tv-3", 1, { name: "Show", genres: ["Drama"] });
    expect(await ids({ kind: "movie", genres: ["Drama"] })).toEqual(["movie-1"]);
    expect(await ids({})).toEqual(["movie-1", "tv-3"]);
    expect(await ids({ kind: "movie", genres: ["Drama"], studio: "Nobody" })).toEqual([]);
  });
});

describe("watchFacets: what the chips offer", () => {
  it("counts the live titles and lists each genre, network and studio, most titles first", async () => {
    await film(sql, "movie-1", { name: "A", genres: ["Drama", "Thriller"] });
    await film(sql, "movie-2", { name: "B", genres: ["Drama"] });
    await film(sql, "movie-3", { name: "Gone", genres: ["Horror"], deleted: true });
    await show(sql, "tv-4", 1, { name: "C", genres: ["Drama", "Comedy"], network: "HBO" });
    await sql`UPDATE titles SET studios = ARRAY['A24'] WHERE id IN ('movie-1', 'movie-2')`;
    await credit("movie-1", "person-10", "Christopher Nolan", "director");
    const f = await w.watchFacets("person-10");
    expect(f).toMatchObject({ total: 3, films: 2, shows: 1, person: "Christopher Nolan" });
    expect(f.genres).toEqual([{ name: "Drama", titles: 3 }, { name: "Comedy", titles: 1 }, { name: "Thriller", titles: 1 }]);
    expect(f.networks).toEqual([{ name: "HBO", titles: 1 }]);
    expect(f.studios).toEqual([{ name: "A24", titles: 2 }]);
    expect((await w.watchFacets()).person).toBeNull();
    expect((await w.watchFacets("person-999")).person).toBeNull();
  });
});

describe("watchPeople: the person field's matches (AC-4)", () => {
  it("offers each (person, role) pair whose name matches, with its titles, a prefix first", async () => {
    await film(sql, "movie-1", { name: "A" });
    await film(sql, "movie-2", { name: "B" });
    await film(sql, "movie-3", { name: "Gone", deleted: true });
    await credit("movie-1", "person-10", "Christopher Nolan", "director");
    await credit("movie-2", "person-10", "Christopher Nolan", "director");
    await credit("movie-3", "person-10", "Christopher Nolan", "director");
    await credit("movie-2", "person-10", "Christopher Nolan", "cast", 4);
    await credit("movie-1", "person-11", "Nolan Hart", "cast", 2);
    await credit("movie-1", "person-12", "Someone Else", "cast", 1);
    const found = await w.watchPeople("nolan");
    expect(found).toEqual([
      { id: "person-11", name: "Nolan Hart", role: "cast", titles: 1 },
      { id: "person-10", name: "Christopher Nolan", role: "director", titles: 2 },
      { id: "person-10", name: "Christopher Nolan", role: "cast", titles: 1 },
    ]);
    expect(await w.watchPeople("zzz")).toEqual([]);
  });

  it("a wildcard in the text matches itself, nothing else", async () => {
    await film(sql, "movie-1", { name: "A" });
    await credit("movie-1", "person-10", "Christopher Nolan", "director");
    expect(await w.watchPeople("%%")).toEqual([]);
    expect(await w.watchPeople("c_r")).toEqual([]);
  });

  it("an actor billed in a show's top ten is offered and lists that show; an eleventh in TMDB's answer is never stored, so never offered", async () => {
    const cast = Array.from({ length: 11 }, (_, i) => ({ id: 7000 + i, name: `Actor ${i + 1}`, order: i }));
    const parsed = tmdb.toTitle("tv", {
      id: 4001, name: "Big Cast", first_air_date: "2020-01-01", status: "Ended",
      seasons: [{ season_number: 1, episode_count: 8 }], created_by: [{ id: 6999, name: "The Creator" }],
      credits: { cast },
    });
    expect(parsed).not.toBeNull();
    const id = await db.transaction((tx) => catalog.writeTitle(tx, parsed!));

    const tenth = await w.watchPeople("Actor 10");
    expect(tenth).toEqual([{ id: "person-7009", name: "Actor 10", role: "cast", titles: 1 }]);
    expect(await ids({ person: tenth[0].id, role: "cast" })).toEqual([id]);

    // The eleventh is billed, but TMDB's top ten is all the add stores.
    expect(await w.watchPeople("Actor 11")).toEqual([]);
    expect(await sql`SELECT count(*)::int AS n FROM title_credits WHERE role = 'cast'`).toEqual([{ n: 10 }]);
    // "Actor 1" matches Actor 1 and Actor 10, and not Actor 11.
    expect((await w.watchPeople("Actor 1")).map((p) => p.name)).toEqual(["Actor 1", "Actor 10"]);
  });
});

/** A title's US snapshot as a refresh leaves it (TASK-204): its check row, and a row per provider and kind. */
async function snapshot(titleId: string, providers: [string, string][], region = "US") {
  await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at) VALUES (${titleId}, ${region}, now())`;
  for (const [provider, kind] of providers) {
    await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at)
      VALUES (${titleId}, ${region}, ${provider}, ${kind}, now())`;
  }
}

describe("where to watch: the list's filter (task 8.9, TASK-205; AC-1, AC-4)", () => {
  it("the URL's provider key reads and writes back, a saved view's stored filters hold it, and it says its name", () => {
    const filter = parseWatchFilter(params("provider=Netflix&kind=movie&studio=A24"));
    expect(filter).toEqual({ kind: "movie", studio: "A24", provider: "Netflix" });
    expect(watchFilterHref(filter)).toBe("/watch/list?kind=movie&studio=A24&provider=Netflix");
    expect(parseWatchFilter(params(`provider=${"x".repeat(200)}`))).toEqual({});
    expect(parseWatchFilter(params("provider=%20"))).toEqual({});
    expect(withValue({ kind: "tv" }, "provider", "Max")).toEqual({ kind: "tv", provider: "Max" });
    expect(withValue({ provider: "Max" }, "provider", undefined)).toEqual({});
    expect(isFiltered({ provider: "Max" })).toBe(true);
    expect(w.storedFilter({ kind: "tv", provider: "Max" })).toEqual({ kind: "tv", provider: "Max" });
    expect(filterWords({ kind: "movie", studio: "A24", provider: "Netflix", length: "under-2h" })).toBe("Film · A24 · Netflix · Under 2h");
  });

  it("the Netflix filter shows only titles whose latest snapshot lists Netflix (the Check)", async () => {
    await film(sql, "movie-1", { name: "Glass Onion" });
    await film(sql, "movie-2", { name: "Rent Only" });
    await show(sql, "tv-3", 2, { name: "Stranger Things" });
    await show(sql, "tv-4", 2, { name: "Severance" });
    await film(sql, "movie-5", { name: "Gone", deleted: true });
    await film(sql, "movie-6", { name: "Never Checked" });
    await film(sql, "movie-7", { name: "Ad tier" });
    await snapshot("movie-1", [["Netflix", "flatrate"], ["Apple TV", "rent"]]);
    // Netflix rents it, but streams nothing: the filter is where it streams (flatrate, free, ads).
    await snapshot("movie-2", [["Netflix", "rent"], ["Netflix", "buy"]]);
    await snapshot("tv-3", [["Netflix", "flatrate"]]);
    await snapshot("tv-4", [["Apple TV+", "flatrate"]]);
    // A removed title keeps its rows (TASK-204), and is in nothing (hard rule 4).
    await snapshot("movie-5", [["Netflix", "flatrate"]]);
    await snapshot("movie-7", [["Netflix", "ads"]]);
    // A snapshot for another region is not the US one.
    await snapshot("movie-6", [["Netflix", "flatrate"]], "GB");
    expect(await ids({ provider: "Netflix" })).toEqual(["movie-7", "movie-1", "tv-3"]);
    expect(await ids({ provider: "Apple TV+" })).toEqual(["tv-4"]);
    expect(await ids({ provider: "netflix" })).toEqual([]);
    // It combines with film or TV.
    expect(await ids({ provider: "Netflix", kind: "movie" })).toEqual(["movie-7", "movie-1"]);
    expect(await ids({ provider: "Netflix", kind: "tv" })).toEqual(["tv-3"]);
  });

  it("a refresh that drops Netflix takes the title out: the filter reads the latest snapshot, not an old one", async () => {
    await film(sql, "movie-1", { name: "Moved" });
    await snapshot("movie-1", [["Netflix", "flatrate"]]);
    expect(await ids({ provider: "Netflix" })).toEqual(["movie-1"]);
    const { saveProviders } = await import("../src/db/watch-providers");
    await saveProviders("movie-1", "US", [{ provider: "Max", kind: "flatrate" }]);
    expect(await ids({ provider: "Netflix" })).toEqual([]);
    expect(await ids({ provider: "Max" })).toEqual(["movie-1"]);
  });

  it("the filter offers only providers some live title streams on in the US, most titles first", async () => {
    await film(sql, "movie-1", { name: "A" });
    await film(sql, "movie-2", { name: "B" });
    await show(sql, "tv-3", 2, { name: "C" });
    await film(sql, "movie-4", { name: "Gone", deleted: true });
    await film(sql, "movie-5", { name: "Elsewhere" });
    await snapshot("movie-1", [["Netflix", "flatrate"], ["Apple TV", "buy"]]);
    await snapshot("movie-2", [["Netflix", "flatrate"], ["Tubi", "free"]]);
    await snapshot("tv-3", [["Max", "flatrate"], ["Amazon Video", "rent"]]);
    await snapshot("movie-4", [["Peacock", "flatrate"]]);
    await snapshot("movie-5", [["BBC iPlayer", "flatrate"]], "GB");
    const f = await w.watchFacets();
    expect(f.providers).toEqual([{ name: "Netflix", titles: 2 }, { name: "Max", titles: 1 }, { name: "Tubi", titles: 1 }]);
  });
});

describe("filterWords: a saved view's filters as its lede reads them (task 8.3, 5 of 5)", () => {
  it("joins kind, genres, network, studio, person and length in the chips' order, and says nothing for no filter", () => {
    expect(filterWords({})).toBeNull();
    expect(filterWords({ kind: "movie", studio: "Pixar" })).toBe("Film · Pixar");
    expect(filterWords({ kind: "tv", genres: ["Drama", "Crime"], network: "HBO", length: "1" })).toBe("TV · Drama, Crime · HBO · One season");
    expect(filterWords({ kind: "movie", person: "person-1", role: "director", length: "under-2h" }, "Greta Gerwig")).toBe("Film · Greta Gerwig · Under 2h");
    // A person whose name didn't load is left out rather than shown as an id; a length without a kind has no words.
    expect(filterWords({ person: "person-1", role: "cast" }, null)).toBeNull();
    expect(filterWords({ genres: ["Comedy"], length: "under-2h" })).toBe("Comedy");
  });
});
