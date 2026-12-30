// Task 5.47 (TASK-258, D-227 (2)): the group lists sort. `progressRows`, `seriesList`, `universesList` and
// `shelfList` take a sort from `src/lib/list-sort.ts` and order their rows in SQL: *Name* A to Z, *Fewest left* by
// total less read ascending, *Most read* by read ÷ total descending, *Recently read* by the latest dated finish,
// each reversible, and with no sort named in exactly today's order. Progress sorts each section's roots and each
// parent's nested rows among themselves, the comics rows with the books rows. A sort a list doesn't offer, or an
// unknown direction, is the list's default, as the Library's `parseSort`. Read against the TEST database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import {
  LIST_CHOICES, listHref, listSortChipName, listSortChipText, listSortChoices, parseListSort, type GroupList, type ListSort,
} from "../src/lib/list-sort";
import { nestRows, type ProgressNode } from "../src/lib/progress";
import { markRead, testSql, truncateAll } from "./db";

const USER = "test-user";
const sql = testSql();
let q: typeof import("../src/db/grouping-queries")
  & typeof import("../src/db/progress-queries")
  & typeof import("../src/db/shelf-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/grouping-queries")),
    ...(await import("../src/db/progress-queries")),
    ...(await import("../src/db/shelf-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('anon', 'Anon')`;
});

type Follow = "reading" | "tracking" | "off";
type GroupOpts = { follow?: Follow; universe?: string; shelf?: boolean; hardcoverIncomplete?: boolean };

/**
 * A series named `name` of `total` live books, the first ones read on the days in `readOn` (`null` an undated
 * read). Its books are also in universe `U <name>` and on shelf `S <name>` when asked, so the three lists see the
 * same counts under their own names.
 */
async function group(name: string, total: number, readOn: (string | null)[], o: GroupOpts = {}) {
  const id = name.toLowerCase().replace(/\W+/g, "-");
  await sql`INSERT INTO book_series (id, name, author_id, hardcover_complete) VALUES (${id}, ${name}, 'anon', ${o.hardcoverIncomplete ? false : null})`;
  const universe = o.universe ?? null;
  if (universe) await sql`INSERT INTO book_universes (id, name) VALUES (${universe}, ${universe}) ON CONFLICT DO NOTHING`;
  if (o.shelf) await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${`s-${id}`}, ${`S ${name}`}, ${USER}, 'books')`;
  for (let i = 1; i <= total; i++) {
    const bid = `${id}-${i}`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position)
              VALUES (${bid}, ${`${name} ${i}`}, 'anon', ${id}, ${i}, ${universe}, ${universe ? i : null})`;
    if (o.shelf) await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES (${`s-${id}`}, ${bid}, ${i})`;
    if (i <= readOn.length) {
      const on = readOn[i - 1];
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${USER}, ${bid}, 'read', ${on}, ${on ? "exact" : "none"})`;
    } else {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${bid}, 'to_read')`;
    }
  }
  if (o.follow) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, ${o.follow})`;
  return id;
}

/** The lists' fixture. Names and counts are chosen so every sort gives a different order:
 *  Aaron 2 / 2 (done, last read 1 Feb), Bravo 0 / 2 (not started), Mike 1 / 4 (last 1 Mar), zulu 2 / 3 (last 2 Jan;
 *  lower case, so *Name* has to ignore case). */
async function fourGroups() {
  await group("Aaron", 2, ["2026-01-15", "2026-02-01"], { universe: "U Aaron", shelf: true });
  await group("Bravo", 2, [], { universe: "U Bravo", shelf: true });
  await group("Mike", 4, ["2026-03-01"], { universe: "U Mike", shelf: true });
  await group("zulu", 3, ["2026-01-01", "2026-01-02"], { universe: "U zulu", shelf: true });
}

// What each sort lists, by the fixture's names.
const EXPECTED: Record<string, string[]> = {
  "in-progress:asc": ["Mike", "zulu", "Bravo", "Aaron"],
  "in-progress:desc": ["Aaron", "Bravo", "Mike", "zulu"],
  "name:asc": ["Aaron", "Bravo", "Mike", "zulu"],
  "name:desc": ["zulu", "Mike", "Bravo", "Aaron"],
  "fewest-left:asc": ["Aaron", "zulu", "Bravo", "Mike"],
  "fewest-left:desc": ["Mike", "Bravo", "zulu", "Aaron"],
  "most-read:desc": ["Aaron", "zulu", "Mike", "Bravo"],
  "most-read:asc": ["Bravo", "Mike", "zulu", "Aaron"],
  // Never read sorts last in either direction.
  "recent:desc": ["Mike", "Aaron", "zulu", "Bravo"],
  "recent:asc": ["zulu", "Aaron", "Mike", "Bravo"],
};

const strip = (prefix: string) => (name: string) => name.replace(prefix, "");

describe("seriesList, universesList and shelfList sort (AC-1)", () => {
  beforeEach(fourGroups);

  const lists = {
    series: async (sort?: ListSort, dir?: "asc" | "desc") => (await q.seriesList(USER, "all", sort, dir)).map((r) => r.name),
    universes: async (sort?: ListSort, dir?: "asc" | "desc") =>
      (await q.universesList(USER, "all", sort, dir)).map((r) => r.name).map(strip("U ")),
    shelves: async (sort?: ListSort, dir?: "asc" | "desc") => (await q.shelfList(USER, sort, dir)).map((r) => r.name).map(strip("S ")),
  } as const;

  for (const [list, read] of Object.entries(lists) as [Exclude<GroupList, "progress">, (typeof lists)["series"]][]) {
    for (const sort of LIST_CHOICES[list]) {
      for (const dir of ["asc", "desc"] as const) {
        it(`${list} by ${sort}, ${dir}`, async () => {
          expect(await read(sort, dir)).toEqual(EXPECTED[`${sort}:${dir}`]);
        });
      }
    }
  }

  it("with no sort named, each list is in today's order: Series and Universes in progress first, Shelves by name", async () => {
    expect(await lists.series()).toEqual(EXPECTED["in-progress:asc"]);
    expect(await lists.universes()).toEqual(EXPECTED["in-progress:asc"]);
    expect(await lists.shelves()).toEqual(EXPECTED["name:asc"]);
  });

  it("the cut still applies under a sort: Started leaves out the series nothing started (Bravo)", async () => {
    expect((await q.seriesList(USER, "started", "name", "asc")).map((r) => r.name)).toEqual(["Aaron", "Mike", "zulu"]);
    expect((await q.universesList(USER, "started", "name", "asc")).map((r) => r.name)).toEqual(["U Aaron", "U Mike", "U zulu"]);
  });
});

describe("progressRows sorts each section, and a parent's rows among themselves (AC-1, AC-3)", () => {
  const names = (rows: { name: string }[]) => rows.map((r) => r.name);

  it("In the middle of, by each sort; with no sort named, today's order (latest read first)", async () => {
    // In the middle: Bravo 0 / 2, Mike 1 / 4 (1 Mar), zulu 2 / 3 (2 Jan), each followed Reading. Aaron is completed.
    await group("Aaron", 2, ["2026-01-15", "2026-02-01"]);
    await group("Bravo", 2, [], { follow: "reading" });
    await group("Mike", 4, ["2026-03-01"], { follow: "reading" });
    await group("zulu", 3, ["2026-01-01", "2026-01-02"], { follow: "reading" });
    const middle = async (sort?: ListSort, dir?: "asc" | "desc") => names((await q.progressRows(USER, sort, dir)).middle);
    expect(await middle()).toEqual(["Mike", "zulu", "Bravo"]);
    expect(await middle("recent", "desc")).toEqual(["Mike", "zulu", "Bravo"]);
    expect(await middle("recent", "asc")).toEqual(["zulu", "Mike", "Bravo"]);
    expect(await middle("name", "asc")).toEqual(["Bravo", "Mike", "zulu"]);
    expect(await middle("name", "desc")).toEqual(["zulu", "Mike", "Bravo"]);
    expect(await middle("fewest-left", "asc")).toEqual(["zulu", "Bravo", "Mike"]);
    expect(await middle("most-read", "desc")).toEqual(["zulu", "Mike", "Bravo"]);
    expect(await middle("most-read", "asc")).toEqual(["Bravo", "Mike", "zulu"]);
  });

  it("a parent's nested rows are A to Z under it by Name, and latest read first with no sort (AC-3)", async () => {
    // Cosmere, unfollowed, holds Stormlight (read 1 May) and Elantris (read 1 Apr), both followed Reading.
    await group("Stormlight", 3, ["2026-05-01"], { follow: "reading", universe: "cosmere" });
    await group("Elantris", 2, ["2026-04-01"], { follow: "reading", universe: "cosmere" });
    const kids = (rows: import("../src/db/progress-queries").ProgressRow[]) =>
      nestRows(rows).map((n: ProgressNode) => [n.row.name, n.children.map((c) => c.row.name)]);
    expect(kids((await q.progressRows(USER)).middle)).toEqual([["cosmere", ["Stormlight", "Elantris"]]]);
    expect(kids((await q.progressRows(USER, "name", "asc")).middle)).toEqual([["cosmere", ["Elantris", "Stormlight"]]]);
    expect(kids((await q.progressRows(USER, "name", "desc")).middle)).toEqual([["cosmere", ["Stormlight", "Elantris"]]]);
  });

  it("On hold and Waiting for the next one sort the same way (AC-3)", async () => {
    await group("Yak", 3, ["2026-06-01"], { follow: "tracking" });
    await group("Ant", 3, ["2026-01-01"], { follow: "tracking" });
    await group("Wolf", 2, ["2026-07-01", "2026-07-02"], { follow: "reading", hardcoverIncomplete: true });
    await group("Bear", 2, ["2026-01-01", "2026-01-02"], { follow: "reading", hardcoverIncomplete: true });
    const today = await q.progressRows(USER);
    expect([names(today.onHold), names(today.waiting)]).toEqual([["Yak", "Ant"], ["Wolf", "Bear"]]);
    const byName = await q.progressRows(USER, "name", "asc");
    expect([names(byName.onHold), names(byName.waiting)]).toEqual([["Ant", "Yak"], ["Bear", "Wolf"]]);
  });

  it("the comics rows sort with the books rows: a run between two series by Name and by Fewest left", async () => {
    await group("Alpha", 4, ["2026-01-01"], { follow: "reading" });
    await group("Zed", 2, ["2026-01-02"], { follow: "reading" });
    await sql`INSERT INTO runs (id, title) VALUES ('hulk', 'Hulk')`;
    for (let i = 1; i <= 3; i++) {
      await sql`INSERT INTO issues (id, label) VALUES (${`hulk-${i}`}, ${`Hulk (2020) #${i}`})`;
      await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('hulk', ${i}, ${`hulk-${i}`})`;
    }
    await markRead(sql, USER, "hulk", "hulk-1", { at: "2026-02-01T17:00:00Z" });
    expect(names((await q.progressRows(USER, "name", "asc")).middle)).toEqual(["Alpha", "Hulk", "Zed"]);
    // Left: Zed 1, Hulk 2, Alpha 3.
    expect(names((await q.progressRows(USER, "fewest-left", "asc")).middle)).toEqual(["Zed", "Hulk", "Alpha"]);
  });
});

describe("the sorts in the URL (AC-1, AC-3)", () => {
  it("a sort the list doesn't offer, an unknown one or an unknown direction is the list's default", () => {
    expect(parseListSort("progress")).toEqual({ sort: "recent", dir: "desc" });
    expect(parseListSort("series")).toEqual({ sort: "in-progress", dir: "asc" });
    expect(parseListSort("shelves")).toEqual({ sort: "name", dir: "asc" });
    expect(parseListSort("shelves", "in-progress")).toEqual({ sort: "name", dir: "asc" });
    expect(parseListSort("progress", "in-progress")).toEqual({ sort: "recent", dir: "desc" });
    expect(parseListSort("series", "length")).toEqual({ sort: "in-progress", dir: "asc" });
    expect(parseListSort("series", "name", "sideways")).toEqual({ sort: "in-progress", dir: "asc" });
    expect(parseListSort("series", "name")).toEqual({ sort: "name", dir: "asc" });
    expect(parseListSort("series", "most-read", "asc")).toEqual({ sort: "most-read", dir: "asc" });
    expect(parseListSort("universes", ["name", "recent"])).toEqual({ sort: "name", dir: "asc" });
  });

  it("a link names the sort only when it isn't the default, beside the list's own parameters", () => {
    expect(listHref("progress", {}, "recent", "desc")).toBe("/progress");
    expect(listHref("progress", { tab: "completed", medium: "books" }, "name", "asc")).toBe("/progress?tab=completed&medium=books&sort=name");
    expect(listHref("progress", { medium: "all" }, "recent", "asc")).toBe("/progress?dir=asc");
    expect(listHref("series", { show: "all" }, "name", "desc")).toBe("/books/series?show=all&sort=name&dir=desc");
    expect(listHref("series", { show: "started" }, "in-progress", "asc")).toBe("/books/series");
    expect(listHref("universes", { show: "all" }, "fewest-left", "asc")).toBe("/books/universes?show=all&sort=fewest-left");
    expect(listHref("shelves", {}, "name", "asc")).toBe("/books/shelves");
    expect(listHref("shelves", {}, "recent", "desc")).toBe("/books/shelves?sort=recent");
  });

  it("the dropdown names the list's default first, then the others, then the two directions of the one chosen", () => {
    const labels = (list: GroupList) => listSortChoices(list, {}, LIST_CHOICES[list][0], "asc").map((c) => c.label);
    expect(labels("progress").slice(0, 4)).toEqual(["Recently read", "Name", "Most read", "Fewest left"]);
    expect(labels("series").slice(0, 5)).toEqual(["In progress first", "Recently read", "Name", "Most read", "Fewest left"]);
    expect(labels("universes")[0]).toBe("In progress first");
    expect(labels("shelves").slice(0, 4)).toEqual(["Name", "Recently read", "Most read", "Fewest left"]);
    const name = listSortChoices("shelves", {}, "name", "desc");
    expect(name.slice(-2)).toEqual([
      { label: "A to Z", href: "/books/shelves?sort=name", current: false, divider: true },
      { label: "Z to A", href: "/books/shelves?sort=name&dir=desc", current: true },
    ]);
  });

  it("In progress first is listed once: its reverse, Completed first, is the one direction after the divider", () => {
    const choices = listSortChoices("series", { show: "all" }, "in-progress", "desc");
    expect(choices.map((c) => c.label)).toEqual([
      "In progress first", "Recently read", "Name", "Most read", "Fewest left", "Completed first",
    ]);
    expect(choices.at(-1)).toEqual({
      label: "Completed first", href: "/books/series?show=all&sort=in-progress&dir=desc", current: true, divider: true,
    });
  });

  it("a choice names its sort in the URL, the default too; the cut and the medium ride along", () => {
    const hrefs = (list: GroupList, params = {}) => Object.fromEntries(
      listSortChoices(list, params, LIST_CHOICES[list][0], "asc").slice(0, LIST_CHOICES[list].length).map((c) => [c.label, c.href]));
    expect(hrefs("shelves")).toMatchObject({ Name: "/books/shelves?sort=name", "Most read": "/books/shelves?sort=most-read" });
    expect(hrefs("progress", { medium: "books" })).toMatchObject({
      "Recently read": "/progress?medium=books&sort=recent", Name: "/progress?medium=books&sort=name",
    });
    expect(hrefs("series", { show: "all" })).toMatchObject({ "In progress first": "/books/series?show=all&sort=in-progress" });
  });

  it("the chip names the sort and its direction in text (AC-4)", () => {
    expect(listSortChipText("name", "asc")).toBe("Sort: Name");
    expect(listSortChipName("name", "asc")).toBe("Sort: Name, A to Z");
    expect(listSortChipName("recent", "desc")).toBe("Sort: Recently read, most recent first");
    expect(listSortChipName("in-progress", "asc")).toBe("Sort: In progress first");
    expect(listSortChipText("in-progress", "desc")).toBe("Sort: Completed first");
  });
});
