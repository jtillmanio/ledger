// Task 8.5, part 2 of 2 (TASK-194, F-52; D-231) against the TEST database: what the franchise page reads
// (`franchiseDetail`: a franchise's own titles and its children's, each in release order with its story-order
// ordinal, a removed title left out), the index (`franchiseList`), the title sheet's franchises (`watchTitle`),
// and `franchise_tree_progress`, the parent's combined progress: its own titles and its children's counted once,
// a show watched through `show_progress`. The browser half is test/e2e/franchise.spec.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";

const sql = testSql();
let queries: typeof import("../src/db/franchise-queries");
let watch: typeof import("../src/db/watch-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  queries = await import("../src/db/franchise-queries");
  watch = await import("../src/db/watch-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
});

type Row = [id: string, release: number, chronology: number | null];

async function franchise(id: string, name: string, opts: { parent?: string; collection?: number; hue?: number } = {}, titles: Row[] = []) {
  await sql`INSERT INTO franchises (id, name, parent_id, tmdb_collection_id, hue)
    VALUES (${id}, ${name}, ${opts.parent ?? null}, ${opts.collection ?? null}, ${opts.hue ?? null})`;
  for (const [title, release, chronology] of titles) {
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal, chronology_ordinal)
      VALUES (${id}, ${title}, ${release}, ${chronology})`;
  }
}

/** A saga: two films (one watched), a show caught up, a show not started. */
async function saga() {
  await film(sql, "movie-1", { name: "First", year: 1977, status: "watched", watched: ["2026-01-02"] });
  await film(sql, "movie-2", { name: "Second", year: 1980, status: "to_watch" });
  await show(sql, "tv-3", 2, { name: "Spin-off", year: 2019, tmdbStatus: "Returning Series" });
  await season(sql, "tv-3", 1, "watched");
  await season(sql, "tv-3", 2, "watched");
  await show(sql, "tv-4", 1, { name: "Later Show", year: 2023 });
}

describe("franchiseDetail: a franchise's titles in release order, with the story-order ordinal (AC-2, AC-3)", () => {
  it("lists a film and a show together, each as the list row reads it, and the progress from franchise_progress", async () => {
    await saga();
    await franchise("saga", "Saga", { hue: 4 }, [["movie-1", 1, 2], ["movie-2", 2, 1], ["tv-3", 3, null], ["tv-4", 4, null]]);
    const d = (await queries.franchiseDetail("saga"))!;
    expect(d).toMatchObject({ id: "saga", name: "Saga", hue: 4, parent: null, fromTmdb: false, children: [] });
    expect(d.own.map((t) => [t.id, t.kind, t.release, t.chronology, t.status])).toEqual([
      ["movie-1", "movie", 1, 2, "watched"],
      ["movie-2", "movie", 2, 1, "to_watch"],
      ["tv-3", "tv", 3, null, "caught_up"],
      ["tv-4", "tv", 4, null, "to_watch"],
    ]);
    const [own] = await sql`SELECT watched_titles, total_titles FROM franchise_progress WHERE franchise_id = 'saga'`;
    expect([d.watched, d.total]).toEqual([own.watched_titles, own.total_titles]);
    expect([d.watched, d.total, d.films, d.shows]).toEqual([2, 4, 2, 2]);
  });

  it("leaves out a title removed since: its franchise_titles row stays, and it counts nowhere", async () => {
    await saga();
    await franchise("saga", "Saga", {}, [["movie-1", 1, null], ["movie-2", 2, null], ["tv-3", 3, null]]);
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'movie-2'`;
    const d = (await queries.franchiseDetail("saga"))!;
    expect(d.own.map((t) => t.id)).toEqual(["movie-1", "tv-3"]);
    expect([d.watched, d.total, d.films, d.shows]).toEqual([2, 2, 1, 1]);
  });

  it("groups a parent's children under their names, each with its own titles and its own progress", async () => {
    await saga();
    await franchise("saga", "Saga", {}, [["movie-1", 1, null]]);
    await franchise("saga-era", "The Era", { parent: "saga", collection: 77 }, [["tv-3", 1, 1], ["tv-4", 2, null]]);
    const d = (await queries.franchiseDetail("saga"))!;
    expect(d.own.map((t) => t.id)).toEqual(["movie-1"]);
    expect(d.children).toHaveLength(1);
    expect(d.children[0]).toMatchObject({ id: "saga-era", name: "The Era", watched: 1, total: 2 });
    expect(d.children[0].titles.map((t) => [t.franchiseId, t.id, t.chronology])).toEqual([
      ["saga-era", "tv-3", 1], ["saga-era", "tv-4", null],
    ]);
    // The page's own headline counts the children too (its three titles, two watched).
    expect([d.watched, d.total, d.films, d.shows]).toEqual([2, 3, 1, 2]);
    // A child names its parent, and says it came from TMDB.
    const child = (await queries.franchiseDetail("saga-era"))!;
    expect(child).toMatchObject({ parent: { id: "saga", name: "Saga" }, fromTmdb: true, children: [] });
  });

  it("answers null for a franchise that doesn't exist, and an empty one reads 0 of 0", async () => {
    expect(await queries.franchiseDetail("no-such")).toBeNull();
    await franchise("empty", "Empty");
    expect(await queries.franchiseDetail("empty")).toMatchObject({ own: [], children: [], watched: 0, total: 0, films: 0, shows: 0 });
  });
});

describe("franchise_tree_progress: a parent's progress includes its children's titles, each once", () => {
  const tree = async (id: string) => (await sql`SELECT watched_titles, total_titles FROM franchise_tree_progress WHERE franchise_id = ${id}`)[0];

  it("a title in both the parent and a child counts once; a show caught up counts as watched", async () => {
    await saga();
    await franchise("saga", "Saga", {}, [["movie-1", 1, null], ["tv-3", 2, null]]);
    await franchise("kid", "Kid", { parent: "saga" }, [["tv-3", 1, null], ["movie-2", 2, null]]);
    expect(await tree("saga")).toEqual({ watched_titles: 2, total_titles: 3 });
    // franchise_progress is untouched: the parent's own two, the child's own two.
    const own = await sql`SELECT franchise_id, watched_titles, total_titles FROM franchise_progress ORDER BY franchise_id`;
    expect(own).toEqual([
      { franchise_id: "kid", watched_titles: 1, total_titles: 2 },
      { franchise_id: "saga", watched_titles: 2, total_titles: 2 },
    ]);
  });

  it("a franchise with no children reads what franchise_progress reads; a child reads its own", async () => {
    await saga();
    await franchise("saga", "Saga", {}, [["movie-1", 1, null], ["movie-2", 2, null], ["tv-3", 3, null]]);
    await franchise("kid", "Kid", { parent: "saga" }, [["tv-4", 1, null]]);
    await franchise("solo", "Solo", {}, [["movie-1", 1, null], ["movie-2", 2, null]]);
    expect(await tree("solo")).toEqual({ watched_titles: 1, total_titles: 2 });
    expect(await tree("kid")).toEqual({ watched_titles: 0, total_titles: 1 });
    expect(await tree("saga")).toEqual({ watched_titles: 2, total_titles: 4 });
  });
});

describe("franchiseList: the Franchises page and the picker", () => {
  it("lists every franchise by name with its tree progress, its series, its films and shows", async () => {
    await saga();
    await franchise("saga", "Saga", { hue: 4 }, [["movie-1", 1, null]]);
    await franchise("saga-era", "The Era", { parent: "saga", collection: 5 }, [["tv-3", 1, null], ["tv-4", 2, null]]);
    await franchise("alpha", "Alpha");
    const list = await queries.franchiseList();
    expect(list.map((f) => f.id)).toEqual(["alpha", "saga", "saga-era"]);
    expect(list.find((f) => f.id === "saga")).toMatchObject({
      name: "Saga", parentId: null, hue: 4, series: 1, films: 1, shows: 2, watched: 2, total: 3, fromTmdb: false,
    });
    expect(list.find((f) => f.id === "saga-era")).toMatchObject({ parentId: "saga", parentName: "Saga", fromTmdb: true });
    expect(list.find((f) => f.id === "alpha")).toMatchObject({ series: 0, films: 0, shows: 0, watched: 0, total: 0 });
  });
});

describe("watchTitle names the franchises a title is in (the sheet's Franchises row)", () => {
  it("each franchise it is in, by name; none for a title in none", async () => {
    await saga();
    await franchise("saga", "Saga", {}, [["movie-1", 1, null]]);
    await franchise("kid", "Kid", { parent: "saga" }, [["movie-1", 1, null]]);
    const t = (await watch.watchTitle("movie-1"))!;
    expect(t.franchises).toEqual([{ id: "kid", name: "Kid" }, { id: "saga", name: "Saga" }]);
    expect((await watch.watchTitle("movie-2"))!.franchises).toEqual([]);
  });
});
