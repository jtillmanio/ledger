// Task 5.58, part 2 (TASK-295; F-65, D-253): the planning sheet by genre, tag, length, what you own, and standalone or
// series, read against the TEST database. One parser (src/lib/plan-filters.ts) reads the filters for three routes:
// GET /api/plan/suggestions (the groups, *Recommended*, and *Everything that matches*, the rest of your To read and
// Unlisted books, 20 at a time), GET /api/plan/search, and GET /api/plan/filters (how many books each choice leaves).
// plan_sheet (etl/views.sql) lists the groups and the rest by one held rule (2.10c), and plan_suggestions is its groups
// alone. The answers with no filter are test/plan-suggestions, plan-recommended and plan-search.test.ts, unchanged.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { NO_PLAN_FILTERS, parsePlanFilters, planLengthOf, type PlanFilters } from "../src/lib/plan-filters";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const Q2 = "2027-Q2";
const TODAY = "2026-12-20";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/finish-date")>()),
  today: () => "2026-12-20",
}));

const sql = testSql();
let q: typeof import("../src/db/queries");
let suggestionsRoute: typeof import("../src/app/api/plan/suggestions/route");
let searchRoute: typeof import("../src/app/api/plan/search/route");
let filtersRoute: typeof import("../src/app/api/plan/filters/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/queries");
  suggestionsRoute = await import("../src/app/api/plan/suggestions/route");
  searchRoute = await import("../src/app/api/plan/search/route");
  filtersRoute = await import("../src/app/api/plan/filters/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`TRUNCATE book_universes, book_subseries, reading_settings CASCADE`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author')`;
});

type BookOpts = {
  title?: string; words?: number | null; status?: string | null; genres?: string[]; tags?: string[];
  series?: string; position?: number; own?: ("physical" | "audio")[]; want?: ("physical" | "audio")[]; calibre?: number;
};

/** A live book by one author, To read unless told. A series is made on first use. */
async function book(id: string, x: BookOpts = {}) {
  if (x.series) await sql`INSERT INTO book_series (id, name) VALUES (${x.series}, ${"Series " + x.series}) ON CONFLICT DO NOTHING`;
  await sql`INSERT INTO books (id, title, author_id, word_count, word_count_source, subjects, series_id, series_position, calibre_id)
    VALUES (${id}, ${x.title ?? "Title " + id}, 'au', ${x.words ?? null}, ${x.words == null ? null : "stated"}, ${x.tags ?? null},
            ${x.series ?? null}, ${x.position ?? null}, ${x.calibre ?? null})`;
  const status = x.status === undefined ? "to_read" : x.status;
  if (status === "read") {
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${USER}, ${id}, 'read', '2026-03-01', 'exact')`;
  } else if (status === "parked") {
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, ${id}, 'parked', '2026-11-01')`;
  } else if (status) {
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, ${status})`;
  }
  for (const genre of x.genres ?? []) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${genre})`;
  for (const f of x.own ?? []) await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${id}, ${f}, 'own')`;
  for (const f of x.want ?? []) await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${id}, ${f}, 'want')`;
}

async function plan(id: string, period: string, ordinal: number | null = null) {
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
}

/** The Check's To read books: A, B (with its unread book 2) and C. */
async function checkFixture() {
  await book("a", { title: "Qx A", genres: ["Fantasy.Epic Fantasy"], words: 60_000, own: ["physical"] });
  await book("b", { title: "Qx B", genres: ["Horror"], words: 200_000, series: "s", position: 1 });
  await book("b2", { title: "Qx B2", genres: ["Horror"], words: 200_000, series: "s", position: 2 });
  await book("c", { title: "Qx C", genres: ["Fantasy"], words: 200_000, tags: ["heist"] });
}

/**
 * Nothing suggests a To read book for its length or its genre: a target of 1 word of room, and a read this year in
 * both genres. So the fixture's books are in no group, and only *Everything that matches* can list them.
 */
async function noGroups() {
  await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, suggest_author_years) VALUES (${USER}, 1, 1, 1)`;
  await sql`INSERT INTO authors (id, name) VALUES ('other', 'Other')`;
  await book("seen", { genres: ["Fantasy", "Horror"], status: "read" });
  await sql`UPDATE books SET author_id = 'other' WHERE id = 'seen'`;
}

/**
 * *Waiting longest* (task 5.59, TASK-297) lists the ten oldest To read books no other group lists, so it would take the
 * fixture's. Ten older books that no filter here matches (no genre, tag, copy, length or series) fill it, and the
 * fixture's books are left to *Everything that matches*, as before.
 */
async function waitingFull() {
  for (let i = 0; i < 10; i++) await book(`old-${i}`);
  await sql`UPDATE books SET published_year = 1000 WHERE id LIKE 'old-%'`;
}

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
const sorted = (rows: { id: string }[]) => ids(rows).sort();
const only = (f: Partial<PlanFilters>): PlanFilters => ({ ...NO_PLAN_FILTERS, ...f });

const get = {
  suggestions: (query: string) => suggestionsRoute.GET(new Request(`http://test/api/plan/suggestions?target=${Q2}${query}`)),
  search: (query: string) => searchRoute.GET(new Request(`http://test/api/plan/search?target=${Q2}&q=qx${query}`)),
  filters: (query: string) => filtersRoute.GET(new Request(`http://test/api/plan/filters?target=${Q2}${query}`)),
};

/** Every book the sheet lists under the filters, the groups' then the rest. */
async function listed(query: string): Promise<string[]> {
  const body = await (await get.suggestions(query)).json();
  return sorted([...body.suggestions, ...body.everything.books]);
}

/** The Check's clauses: the filters, and the books they leave. */
const CLAUSES: [string, string, string[]][] = [
  ["Genre: Fantasy", "&genre=Fantasy", ["a", "c"]],
  ["Genre: Fantasy, Short", "&genre=Fantasy&length=short", ["a"]],
  ["Tag: heist", "&tag=heist", ["c"]],
  ["Own it: Paper", "&own=physical", ["a"]],
];

describe("the Check's filters (AC-1)", () => {
  it.each(CLAUSES)("%s, in the suggestions and the search", async (_name, query, left) => {
    await checkFixture();
    const body = await (await get.suggestions(query)).json();
    expect(sorted(body.suggestions)).toEqual(left);
    expect(body.everything).toEqual({ books: [], total: 0 });
    expect(sorted((await (await get.search(query)).json()).hits)).toEqual(left);
  });

  it.each(CLAUSES)("%s, in Everything that matches when no group lists them", async (_name, query, left) => {
    await checkFixture();
    await noGroups();
    await waitingFull();
    const body = await (await get.suggestions(query)).json();
    // Since task 5.59 A, owned on paper, is Owned and unread's; every other book left is Everything's.
    const owned: string[] = left.filter((id) => id === "a");
    expect(body.suggestions.map((r: { id: string; reason: string }) => [r.id, r.reason]))
      .toEqual(owned.map((id) => [id, "owned_unread"]));
    expect(sorted(body.everything.books)).toEqual(left.filter((id) => !owned.includes(id)));
    expect(body.everything.total).toBe(left.length - owned.length);
  });

  it("In a series leaves B and not its unread book 2; Standalone leaves A and C, in the groups and in the rest", async () => {
    await checkFixture();
    expect(await listed("&series=series")).toEqual(["b"]);
    expect(await listed("&series=standalone")).toEqual(["a", "c"]);
    await noGroups();
    expect(await listed("&series=series")).toEqual(["b"]);
    expect(await listed("&series=standalone")).toEqual(["a", "c"]);
  });

  it("filters Recommended too", async () => {
    await checkFixture();
    await plan("a", "on_deck", 1);
    await plan("b", "on_deck", 2);
    const body = await (await get.suggestions("&genre=fantasy")).json();
    expect(ids(body.recommended)).toEqual(["a"]);
  });

  it.each([["in the groups", false], ["in the rest", true]])("each choice's count is the books it leaves, %s", async (_n, rest) => {
    await checkFixture();
    await book("un", { title: "Qx U", genres: ["Fantasy"], words: 30_000, status: "unlisted", calibre: 7, own: ["audio"] });
    await book("none", { title: "Qx N", genres: ["Horror.Cosmic"], tags: ["Heist", "sea"] });
    if (rest) await noGroups();
    for (const force of ["", "&genre=Fantasy", "&length=short", "&own=physical", "&tag=heist&series=standalone"]) {
      const c = await (await get.filters(force)).json();
      const params = new URLSearchParams(force);
      const query = (key: string, value: string) => {
        const p = new URLSearchParams(params);
        p.set(key, value);
        return `&${p}`;
      };
      const left = async (key: string, value: string) => (await listed(query(key, value))).length;
      for (const g of c.genres) expect(await left("genre", g.genre), `${force} genre ${g.genre}`).toBe(g.count);
      for (const t of c.tags) expect(await left("tag", t.tag), `${force} tag ${t.tag}`).toBe(t.count);
      for (const l of ["short", "medium", "long"]) expect(await left("length", l), `${force} ${l}`).toBe(c.length[l]);
      for (const o of ["physical", "audio", "ebook"]) expect(await left("own", o), `${force} ${o}`).toBe(c.own[o]);
      for (const s of ["standalone", "series"]) expect(await left("series", s), `${force} ${s}`).toBe(c.series[s]);
      if (force) expect((await listed(force)).length, force).toBe(c.total);
    }
  });

  it("counts by name: genres at every level beneath their parent, the most books first, and To read and Unlisted alike", async () => {
    await checkFixture();
    await book("un", { genres: ["Fantasy"], words: 30_000, status: "unlisted" });
    await noGroups();
    const c = await (await get.filters("")).json();
    expect(c).toEqual({
      genres: [
        { genre: "Fantasy", name: "Fantasy", depth: 1, count: 3 },
        { genre: "Fantasy.Epic Fantasy", name: "Epic Fantasy", depth: 2, count: 1 },
        { genre: "Horror", name: "Horror", depth: 1, count: 1 },
      ],
      tags: [{ tag: "heist", count: 1 }],
      length: { short: 2, medium: 0, long: 2, unknown: 0 },
      own: { physical: 1, audio: 0, ebook: 0 },
      series: { standalone: 3, series: 1 },
      total: 4,
    });
  });

  it("a book of unknown length is in no length, and is counted as unknown", async () => {
    await book("x", { words: null });
    for (const length of ["short", "medium", "long"]) expect(await listed(`&length=${length}`)).toEqual([]);
    expect((await (await get.filters("")).json()).length).toEqual({ short: 0, medium: 0, long: 0, unknown: 1 });
  });

  it("the lengths' edges: under 80k is short, 80k to 150k medium, over 150k long, an estimate included", async () => {
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 250)`;
    for (const [id, words] of [["w1", 79_999], ["w2", 80_000], ["w3", 150_000], ["w4", 150_001]] as const) await book(id, { words });
    // 400 pages at 250 words a page is 100,000; 49 pages is a picture-book edition's count, so unknown (D-94).
    await sql`INSERT INTO books (id, title, author_id, page_count) VALUES ('est', 'Estimated', 'au', 400), ('thin', 'Thin', 'au', 49)`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'est', 'to_read'), (${USER}, 'thin', 'to_read')`;
    expect(await listed("&length=short")).toEqual(["w1"]);
    expect(await listed("&length=medium")).toEqual(["est", "w2", "w3"]);
    expect(await listed("&length=long")).toEqual(["w4"]);
    expect([79_999, 80_000, 150_000, 150_001, null].map(planLengthOf)).toEqual(["short", "medium", "medium", "long", null]);
    // The search reads a length as the groups do.
    expect(ids((await q.planSearch(USER, Q2, "Estimated", only({ length: "medium" }))))).toEqual(["est"]);
    expect(await q.planSearch(USER, Q2, "Thin", only({ length: "short" }))).toEqual([]);
  });

  it("what you own: a wanted copy isn't owned, an audiobook and Calibre's ebook are", async () => {
    await book("want", { want: ["physical"] });
    await book("aud", { own: ["audio"] });
    await book("ebk", { calibre: 3 });
    expect(await listed("&own=physical")).toEqual([]);
    expect(await listed("&own=audio")).toEqual(["aud"]);
    expect(await listed("&own=ebook")).toEqual(["ebk"]);
  });
});

describe("the search under a filter", () => {
  it("still finds book 2 of an unread series, which the suggestions and the rest hold back (2.10c)", async () => {
    await checkFixture();
    expect(sorted((await (await get.search("&series=series")).json()).hits)).toEqual(["b", "b2"]);
    expect(sorted((await (await get.search("&series=standalone")).json()).hits)).toEqual(["a", "c"]);
  });
});

describe("two filters, and any case (AC-3)", () => {
  it("a book must meet both", async () => {
    await checkFixture();
    expect(await listed("&genre=Fantasy&tag=heist")).toEqual(["c"]);
    expect(await listed("&genre=Horror&own=physical")).toEqual([]);
    expect(await listed("&length=long&series=standalone")).toEqual(["c"]);
  });

  it("a genre or a tag in another case finds the same books, and a subgenre only its own", async () => {
    await checkFixture();
    expect(await listed("&genre=fANTASY")).toEqual(["a", "c"]);
    expect(await listed("&genre=fantasy.epic%20fantasy")).toEqual(["a"]);
    expect(await listed("&tag=HEIST")).toEqual(["c"]);
  });

  it("a book tagged twice in two cases counts once, by tag and by genre", async () => {
    await book("x", { tags: ["Heist", "heist"], genres: ["Écrit", "écrit", "Horror", "horror"] });
    const c = await (await get.filters("")).json();
    expect(c.tags).toEqual([{ tag: "Heist", count: 1 }]);
    expect(c.genres.map((g: { count: number }) => g.count)).toEqual([1, 1]);
  });
});

describe("Everything that matches (AC-4, AC-5)", () => {
  it("lists book 2 once book 1 is On deck, as the groups do (5.51), and not before", async () => {
    await book("s1", { series: "s", position: 1 });
    await book("s2", { series: "s", position: 2 });
    await book("s3", { series: "s", position: 3 });
    await waitingFull();
    const rest = async () => ids((await q.planEverything(USER, Q2, TODAY, only({ series: "series" }))).books);
    expect(await rest()).toEqual(["s1"]);
    await plan("s1", "on_deck", 1);
    // Book 1 is the On deck group's now, and book 3 still waits on book 2.
    expect(await rest()).toEqual(["s2"]);
    // Planned after the target, it holds book 2 back again.
    await sql`UPDATE reading_plan SET period = '2027-Q3'`;
    expect(await rest()).toEqual(["s1"]);
  });

  it("is your To read and Unlisted books that no group lists and the target doesn't hold, never a removed one", async () => {
    for (const status of ["to_read", "unlisted", "parked", "reading", "listening", "dnf", "read", null]) {
      await book(`st-${status}`, { status, tags: ["t"] });
    }
    await sql`UPDATE books SET author_id = NULL`;
    await book("gone", { tags: ["t"] });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'gone'`;
    await book("here", { tags: ["t"] }); await plan("here", Q2, 1);
    await book("later", { tags: ["t"] }); await plan("later", "2027-Q3", 1);
    await book("deck", { tags: ["t"] }); await plan("deck", "on_deck", 1);
    await waitingFull();
    const body = await (await get.suggestions("&tag=t")).json();
    expect(ids(body.suggestions)).toEqual(["deck"]);
    expect(sorted(body.everything.books)).toEqual(["later", "st-to_read", "st-unlisted"]);
    const row = (id: string) => body.everything.books.find((r: { id: string }) => r.id === id);
    expect(row("later")).toMatchObject({ status: "to_read", level: "quarter", period: "2027-Q3", unlisted: false });
    expect(row("st-to_read")).toMatchObject({ level: "someday", period: null, words: null, estimated: false });
    expect(row("st-unlisted")).toMatchObject({ status: "unlisted", unlisted: true, level: null, calibre: false, reread: false });
  });

  it("gives a row everything a search match has", async () => {
    await checkFixture();
    await noGroups();
    await waitingFull();
    const hit = (await q.planSearch(USER, Q2, "Qx B")).find((r) => r.id === "b");
    expect((await q.planEverything(USER, Q2, TODAY, only({ series: "series" }))).books).toEqual([hit]);
  });

  it("45 matching books come as 20, 20 and 5, in series order, none repeated", async () => {
    // Three standalones, and 42 in 21 series: each a book 1 and one with no place, which is never held.
    for (let i = 1; i <= 21; i++) {
      const s = `s${String(i).padStart(2, "0")}`;
      await book(`${s}-1`, { series: s, position: 1, tags: ["t"] });
      await book(`${s}-x`, { series: s, tags: ["t"] });
    }
    for (const id of ["z1", "z2", "z3"]) await book(id, { tags: ["t"] });
    await waitingFull();
    const pages: string[][] = [];
    let after = "";
    for (let n = 0; n < 4; n++) {
      const body = await (await get.suggestions(`&tag=t${after}`)).json();
      expect(body.everything.total).toBe(45);
      // A later page is the rest alone: the groups are on the sheet already.
      if (after) expect(Object.keys(body)).toEqual(["everything"]);
      pages.push(ids(body.everything.books));
      after = `&after=${pages[n].at(-1) ?? after.slice(7)}`;
    }
    expect(pages.map((p) => p.length)).toEqual([20, 20, 5, 0]);
    const all = pages.flat();
    expect(new Set(all).size).toBe(45);
    expect(all).toEqual([
      ...Array.from({ length: 21 }, (_, i) => `s${String(i + 1).padStart(2, "0")}`).flatMap((s) => [`${s}-1`, `${s}-x`]),
      "z1", "z2", "z3",
    ]);
  });

  it("placing the last book shown skips nothing and repeats nothing on the next page", async () => {
    for (let i = 1; i <= 25; i++) await book(`k${String(i).padStart(2, "0")}`, { tags: ["t"] });
    await waitingFull();
    const first = ids((await q.planEverything(USER, Q2, TODAY, only({ tag: "t" }))).books);
    await plan(first[0], Q2, 1); await plan(first[19], Q2, 2);
    const next = await q.planEverything(USER, Q2, TODAY, only({ tag: "t" }), first[19]);
    expect(ids(next.books)).toEqual(["k21", "k22", "k23", "k24", "k25"]);
    expect(next.total).toBe(23);
  });
});

describe("what comes next after a placement (5.51) keeps the filters", () => {
  it("offers the follow's next book only when it meets them", async () => {
    await book("s1", { series: "s", position: 1, genres: ["Horror"], words: 60_000 });
    await book("s2", { series: "s", position: 2, genres: ["Horror"], words: 200_000 });
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 's', 'reading')`;
    await plan("s1", Q2, 1);
    const next = async (query: string) => ids((await (await get.suggestions(`&next=series:s${query}`)).json()).next);
    expect(await next("")).toEqual(["s2"]);
    expect(await next("&genre=horror")).toEqual(["s2"]);
    expect(await next("&length=short")).toEqual([]);
  });
});

describe("the list of tags", () => {
  it("is the 30 with the most books, the rest by typing part of one", async () => {
    for (let i = 1; i <= 33; i++) await book(`t${i}`, { tags: [`tag ${String(i).padStart(2, "0")}`, "common", "100% fun"] });
    const tags = async (query: string) => (await (await get.filters(query)).json()).tags as { tag: string; count: number }[];
    const top = await tags("");
    expect(top).toHaveLength(30);
    expect(top.slice(0, 3)).toEqual([{ tag: "100% fun", count: 33 }, { tag: "common", count: 33 }, { tag: "tag 01", count: 1 }]);
    expect(await tags("&tags=G%2033")).toEqual([{ tag: "tag 33", count: 1 }]);
    // A typed wildcard is text.
    expect((await tags("&tags=0%25")).map((t) => t.tag)).toEqual(["100% fun"]);
  });
});

describe("with no filter (AC-2)", () => {
  it("the suggestions' answer has the keys it had, and the groups and search answer the same rows", async () => {
    await checkFixture();
    const body = await (await get.suggestions("")).json();
    expect(Object.keys(body)).toEqual(["suggestions", "recommended", "view"]);
    expect(body.suggestions).toEqual(await q.planSuggestions(USER, Q2, TODAY));
    expect(sorted((await (await get.search("")).json()).hits)).toEqual(["a", "b", "b2", "c"]);
  });

  it("plan_sheet asked without the rest is plan_suggestions, row for row, and neither can write", async () => {
    await checkFixture();
    await plan("c", "on_deck", 1);
    const args = sql`${USER}, ${Q2}, 100000::bigint, ${TODAY}::date`;
    const old = await sql`SELECT * FROM plan_suggestions(${args})`;
    expect(old.length).toBeGreaterThan(0);
    expect([...(await sql`SELECT * FROM plan_sheet(${args}, false)`)]).toEqual([...old]);
    const groups = await sql`SELECT * FROM plan_sheet(${args}, true) WHERE reason <> 'everything'`;
    expect([...groups]).toEqual([...old]);
    const fns = await sql`SELECT p.provolatile, l.lanname FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
      WHERE p.proname = 'plan_sheet'`;
    expect([...fns]).toEqual([{ provolatile: "s", lanname: "sql" }]);
  });
});

describe("what isn't a filter is a 400 (AC-6)", () => {
  const bad = [
    "&mood=dark", "&length=huge", "&length=Short", "&own=none", "&own=paper", "&series=maybe", "&genre=", "&tag=%20",
    "&genre=Horror&genre=Fantasy", `&tag=${"x".repeat(201)}`,
  ];
  it.each(bad)("%s, on all three routes", async (query) => {
    expect((await get.suggestions(query)).status).toBe(400);
    expect((await get.search(query)).status).toBe(400);
    expect((await get.filters(query)).status).toBe(400);
  });

  it("so is a page with no filter or no book, a blank or long tag search, and a target that isn't one", async () => {
    for (const query of ["&after=a", "&genre=Horror&after=", `&genre=Horror&after=${"x".repeat(201)}`, "&genre=Horror&next=series:s&after=a"]) {
      expect((await get.suggestions(query)).status, query).toBe(400);
    }
    for (const query of ["&tags=", `&tags=${"x".repeat(201)}`]) expect((await get.filters(query)).status, query).toBe(400);
    expect((await filtersRoute.GET(new Request("http://test/api/plan/filters?target=2027-Q5"))).status).toBe(400);
    expect((await filtersRoute.GET(new Request("http://test/api/plan/filters"))).status).toBe(400);
  });

  it("says which, in words", async () => {
    expect((await (await get.suggestions("&mood=dark")).json()).error).toMatch(/mood/);
    expect((await (await get.suggestions("&length=huge")).json()).error).toBe("length is short, medium or long");
  });

  it("the parser answers null for no filter, and the filters by name, trimmed", () => {
    expect(parsePlanFilters(new URLSearchParams("target=2027"), ["target"])).toEqual({ filters: null });
    expect(parsePlanFilters(new URLSearchParams("tag=%20heist%20&own=ebook"), [])).toEqual({
      filters: { ...NO_PLAN_FILTERS, tag: "heist", own: "ebook" },
    });
    expect(parsePlanFilters(new URLSearchParams("target=2027"), [])).toHaveProperty("error");
  });
});

describe("the routes' answers", () => {
  it("are uncached", async () => {
    for (const res of [await get.suggestions("&genre=Horror"), await get.search("&genre=Horror"), await get.filters("")]) {
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });
});

// Task 5.60 (TASK-299, R1-R3): the two recipe slots that aren't one of 5.58's filters are one more, `slot`, which an
// open slot puts in force. `new_author` is `recipeFill`'s rule for a candidate; `reread` lists Read books, which no
// other filter does.
describe("the recipe's slots as a filter (5.60)", () => {
  const author = (id: string, name: string) => sql`INSERT INTO authors (id, name) VALUES (${id}, ${name})`;
  const by = (id: string, who: string | null) => sql`UPDATE books SET author_id = ${who} WHERE id = ${id}`;

  /** The quarter starts 2027-04-01. */
  async function newAuthors() {
    await noGroups();
    await waitingFull();
    // The filler books are by an author you have read, so they are in no new_author list.
    await sql`UPDATE books SET author_id = 'other' WHERE id LIKE 'old-%'`;
    for (const who of ["fresh", "earlier", "undated", "during"]) await author(who, who);
    await book("n-fresh", { title: "Qx Fresh" });
    await by("n-fresh", "fresh");
    await book("n-none", { title: "Qx Nobody" });
    await by("n-none", null);
    for (const [who, on] of [["earlier", "2026-05-01"], ["undated", null], ["during", "2027-04-02"]] as const) {
      await book(`r-${who}`, { status: "read" });
      await by(`r-${who}`, who);
      await sql`UPDATE book_status SET finished_on = ${on}, finished_on_precision = ${on === null ? "none" : "exact"}
        WHERE book_id = ${"r-" + who}`;
      await book(`n-${who}`, { title: "Qx " + who });
      await by(`n-${who}`, who);
    }
    // Its own undated read is this plan's, as in the fill: a To read book with one still counts.
    await author("own", "own");
    await book("n-own", { title: "Qx Own" });
    await by("n-own", "own");
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'n-own', NULL, 'none')`;
  }

  it("new_author: books whose author has no read before the target, in every read, and the count is the list", async () => {
    await newAuthors();
    const want = ["n-during", "n-fresh", "n-own"];
    expect(await listed("&slot=new_author")).toEqual(want);
    expect(ids((await (await get.search("&slot=new_author")).json()).hits).sort()).toEqual(want);
    expect((await (await get.filters("&slot=new_author")).json()).total).toBe(want.length);
  });

  it("reread: Read books only, in the rest and the search, never one the target holds, and the count is the list", async () => {
    await noGroups();
    await waitingFull();
    await book("free", { title: "Qx Free", status: "read", genres: ["Horror"] });
    await book("elsewhere", { title: "Qx Elsewhere", status: "read" });
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'elsewhere', '2027-Q3', 1, true)`;
    await book("here", { title: "Qx Here", status: "read" });
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'here', ${Q2}, 1, true)`;
    await book("deck", { title: "Qx Deck", status: "read" });
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'deck', 'on_deck', 1, true)`;
    await book("fresh", { title: "Qx To read" });
    await book("removed", { title: "Qx Removed", status: "read" });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'removed'`;

    const body = await (await get.suggestions("&slot=reread")).json();
    const all = [...body.suggestions, ...body.everything.books] as { id: string; status: string; reread: boolean; period: string | null }[];
    expect(sorted(all)).toEqual(["deck", "elsewhere", "free", "seen"]);
    expect(all.every((b) => b.status === "read" && b.reread)).toBe(true);
    expect(body.everything.total).toBe(body.everything.books.length);
    expect(all.find((b) => b.id === "elsewhere")!.period).toBe("2027-Q3");
    expect((await (await get.filters("&slot=reread")).json()).total).toBe(all.length);
    expect((await (await get.filters("&slot=reread&genre=Horror")).json()).total).toBe(2);
    expect(ids((await (await get.search("&slot=reread")).json()).hits).sort()).toEqual(["deck", "elsewhere", "free"]);
  });

  it("a word that is neither is a 400", async () => {
    expect(parsePlanFilters(new URLSearchParams("slot=nope"), [])).toEqual({ error: "slot is reread or new_author" });
    for (const res of [await get.suggestions("&slot=nope"), await get.search("&slot=nope"), await get.filters("&slot=nope")]) {
      expect(res.status).toBe(400);
    }
  });
});
