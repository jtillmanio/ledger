// Task 5.12, 1 of 2 (TASK-104; D-108, D-109, D-117, D-118, D-119): the rows of /progress, read against the
// TEST database. `progressRows` answers *In the middle of*, *On hold* and *Completed* for books (series,
// subseries, universes, authors, shelves) and comics (runs, tracks) in one statement, writing nothing and
// recounting nothing: every `read / total` is its progress view's (hard rule 2). Books are in the middle only
// through a *Reading* follow (D-108); *On hold* is `tracking` on something part-read (D-118); *Completed* needs
// no follow, but two live books or more (D-109), and an author only when followed. A series nests under the
// universe its books are in, a subseries under its series (D-119). Since task 5.41 (TASK-249, D-224) the row is
// the outermost holder of a Reading follow, pulled in whatever its own follow, everything it holds nested beneath
// it whatever theirs, and the tree's section the most active of its members'. Since task 5.47 (TASK-258, D-227 (1))
// a holder set Not following (a stored `off`) is not pulled in. TASK-105 draws the page.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { LIST_CHOICES } from "../src/lib/list-sort";
import { nestRows, type ProgressNode } from "../src/lib/progress";
import { markRead, testSql, truncateAll } from "./db";
import { film, season, seedStarWars, show } from "./watch-fixtures";

const USER = "test-user";

// Every statement the app sends goes through this client: record its text, so AC-5 can see it reads only. A piece put
// inside another query (6.82) is never sent, so it isn't in `sent`, as in test/query-budget.test.ts; `texts` has both.
const sent: string[] = [];
const texts: string[] = [];
vi.mock("@/db/index", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/db/index")>();
  const recorded = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = real.sql(strings, ...(values as never[])) as ReturnType<typeof real.sql> & { handle: () => Promise<void> };
    const text = strings.join("?");
    texts.push(text);
    const send = query.handle.bind(query);
    let once = false;
    query.handle = () => {
      if (!once) {
        once = true;
        sent.push(text);
      }
      return send();
    };
    return query;
  };
  return { ...real, sql: Object.assign(recorded, real.sql) };
});

const sql = testSql();
let q: typeof import("../src/db/progress-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/progress-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  sent.length = 0;
  texts.length = 0;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('anon', 'Anon'), ('king', 'Stephen King')`;
});

type Follow = "reading" | "tracking" | "off";
type SeriesOpts = {
  author?: string; universe?: string; subseries?: string; stated?: number; follow?: Follow;
  /** The finish of each read book, first to last; a missing one is 2026-01-0n. `null` is an undated read. */
  readOn?: (string | null)[];
  /** Mark the last `dnf` books DNF. */
  dnf?: number;
};

/** A series of `total` live books, the first `read` of them read. */
async function series(id: string, total: number, read: number, o: SeriesOpts = {}) {
  await sql`INSERT INTO book_series (id, name, author_id, total_books)
            VALUES (${id}, ${`Series ${id}`}, ${o.author ?? "anon"}, ${o.stated ?? null})`;
  if (o.subseries) await sql`INSERT INTO book_subseries (id, name, series_id) VALUES (${o.subseries}, ${`Sub ${o.subseries}`}, ${id})`;
  for (let i = 1; i <= total; i++) {
    const bid = `${id}-${i}`;
    await sql`
      INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position, subseries_id, subseries_position)
      VALUES (${bid}, ${`Book ${bid}`}, ${o.author ?? "anon"}, ${id}, ${i}, ${o.universe ?? null}, ${o.universe ? i : null},
              ${o.subseries ?? null}, ${o.subseries ? i : null})`;
    if (i <= read) {
      const on = o.readOn && i - 1 < o.readOn.length ? o.readOn[i - 1] : `2026-01-0${Math.min(i, 9)}`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${USER}, ${bid}, 'read', ${on}, ${on ? "exact" : "none"})`;
    } else if (i > total - (o.dnf ?? 0)) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${bid}, 'dnf')`;
    }
  }
  if (o.follow) await follow("series", id, o.follow);
}

async function follow(kind: "series" | "universe" | "author" | "shelf" | "subseries", id: string, state: Follow) {
  if (kind === "series") await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, ${state})`;
  if (kind === "universe") await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, ${id}, ${state})`;
  if (kind === "author") await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, ${id}, ${state})`;
  if (kind === "shelf") await sql`INSERT INTO shelf_follows (shelf_id, state) VALUES (${id}, ${state})`;
  if (kind === "subseries") await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES (${id}, ${state})`;
}

/** A books shelf of `total` standalone books (no series), the first `read` of them read. */
async function shelf(id: string, total: number, read: number, state?: Follow) {
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${id}, ${`Shelf ${id}`}, ${USER}, 'books')`;
  for (let i = 1; i <= total; i++) {
    const bid = `${id}-${i}`;
    await sql`INSERT INTO books (id, title, author_id) VALUES (${bid}, ${`Book ${bid}`}, 'anon')`;
    await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES (${id}, ${bid}, ${i})`;
    if (i <= read) await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                             VALUES (${USER}, ${bid}, 'read', '2026-01-01', 'exact')`;
  }
  if (state) await follow("shelf", id, state);
}

/** A run of `total` issues, the first `read` read; `at` gives each read's moment, else 2026-02-01 noon UTC. */
async function run(id: string, total: number, read: number, o: { at?: (string | null)[]; track?: string } = {}) {
  await sql`INSERT INTO runs (id, title) VALUES (${id}, ${`Run ${id}`})`;
  for (let i = 1; i <= total; i++) {
    await sql`INSERT INTO issues (id, label) VALUES (${`${id}-${i}`}, ${`Run ${id} (2020) #${i}`})`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${id}, ${i}, ${`${id}-${i}`})`;
  }
  for (let i = 1; i <= read; i++) {
    const at = o.at && i - 1 < o.at.length ? o.at[i - 1] : "2026-02-01T12:00:00Z";
    await markRead(sql, USER, id, `${id}-${i}`, at === null ? { at: null, precision: "none" } : { at });
  }
  if (o.track) {
    await sql`INSERT INTO tracks (id, name) VALUES (${o.track}, ${`Track ${o.track}`}) ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO run_tracks (run_id, track_id) VALUES (${id}, ${o.track})`;
  }
}

const key = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
const keys = (rows: { kind: string; id: string }[]) => rows.map(key).sort();
const find = (rows: import("../src/db/progress-queries").ProgressRow[], kind: string, id: string) =>
  rows.find((r) => r.kind === kind && r.id === id);

describe("In the middle of: books through a Reading follow, comics part-read (AC-1, AC-2)", () => {
  it("a series followed reading with 2 of 5 read is in the middle, with its next book; unfollowed or off it is not", async () => {
    await series("s", 5, 2, { follow: "reading" });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "series", "s")).toMatchObject({
      medium: "books", name: "Series s", read: 2, total: 5, next: { id: "s-3", label: "Book s-3", ordinal: null },
    });

    await sql`UPDATE series_follows SET state = 'off'`;
    let all = await q.progressRows(USER);
    expect([...all.middle, ...all.onHold, ...all.completed].map(key)).not.toContain("series:s");

    await sql`DELETE FROM series_follows`;
    all = await q.progressRows(USER);
    expect([...all.middle, ...all.onHold, ...all.completed].map(key)).not.toContain("series:s");
  });

  it("a series followed reading whose book in hand is next is in the middle with no next named (follow_next)", async () => {
    await series("s", 5, 2, { follow: "reading" });
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 's-3', 'reading')`;
    expect(find((await q.progressRows(USER)).middle, "series", "s")).toMatchObject({ read: 2, total: 5, next: null });
  });

  it("a series followed reading with only DNF books left is not in the middle", async () => {
    await series("s", 4, 2, { follow: "reading", dnf: 2 });
    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("series:s");
  });

  it("a shelf followed reading with 1 of 3 read is in the middle; the same shelf unfollowed is not", async () => {
    await shelf("sh", 3, 1, "reading");
    expect(find((await q.progressRows(USER)).middle, "shelf", "sh")).toMatchObject({
      medium: "books", name: "Shelf sh", read: 1, total: 3, next: { id: "sh-2" },
    });
    await sql`DELETE FROM shelf_follows`;
    expect(find((await q.progressRows(USER)).middle, "shelf", "sh")).toBeUndefined();
  });

  it("an author appears only when followed: unfollowed nowhere, tracking on hold, reading in the middle", async () => {
    await series("k", 4, 2, { author: "king" });
    let p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("author:king");

    await follow("author", "king", "tracking");
    p = await q.progressRows(USER);
    expect(keys(p.onHold)).toContain("author:king");
    expect(keys(p.middle)).not.toContain("author:king");

    await sql`UPDATE author_follows SET state = 'reading'`;
    p = await q.progressRows(USER);
    expect(find(p.middle, "author", "king")).toMatchObject({ name: "Stephen King", read: 2, total: 4, next: { id: "k-3" } });
  });

  it("a run with 3 of 10 read is in the middle with its resume pointer; a part-read track is too, with no next", async () => {
    await run("r", 10, 3, { track: "t" });
    await run("other", 2, 0, { track: "t" });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "run", "r")).toMatchObject({
      medium: "comics", name: "Run r", read: 3, total: 10, next: { id: "r-4", label: "Run r (2020) #4", ordinal: 4 },
      parentKind: null, parentId: null,
    });
    expect(find(p.middle, "track", "t")).toMatchObject({ medium: "comics", name: "Track t", read: 3, total: 12, next: null });
    // An unstarted run is on no tab.
    expect([...p.middle, ...p.completed].map(key)).not.toContain("run:other");
  });

  it("a placeholder or soft-deleted run is on no tab", async () => {
    await run("ph", 4, 2);
    await run("gone", 4, 2);
    await sql`UPDATE runs SET placeholder = true WHERE id = 'ph'`;
    await sql`UPDATE runs SET deleted_at = now() WHERE id = 'gone'`;
    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.completed].map(key)).toEqual([]);
  });
});

describe("On hold: tracking on something part-read (D-118; AC-1, AC-2)", () => {
  it("a series followed tracking with 2 of 5 read is on hold and not above it, with no next; at 0 of 5 it is on neither", async () => {
    await series("hold", 5, 2, { follow: "tracking" });
    await series("radar", 5, 0, { follow: "tracking" });
    const p = await q.progressRows(USER);
    expect(find(p.onHold, "series", "hold")).toMatchObject({ read: 2, total: 5, next: null });
    expect(keys(p.middle)).not.toContain("series:hold");
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("series:radar");
  });

  it("tracking with every unread book DNF reads Tracking on the control, so it is not on hold", async () => {
    await series("s", 4, 2, { follow: "tracking", dnf: 2 });
    expect(keys((await q.progressRows(USER)).onHold)).not.toContain("series:s");
  });
});

describe("Completed: every live book read, two or more, no follow needed (D-109; AC-1, AC-2)", () => {
  it("a series with 5 of 5 read is completed whether followed or not; a one-book series read is not", async () => {
    // Done needs a stated total (or Hardcover calling it complete) since task 5.43: these say they are finished.
    await series("done", 5, 5, { stated: 5 });
    await series("done-f", 5, 5, { follow: "reading", stated: 5 });
    await series("one", 1, 1, { follow: "reading" });
    const p = await q.progressRows(USER);
    expect(find(p.completed, "series", "done")).toMatchObject({ read: 5, total: 5, next: null });
    expect(find(p.completed, "series", "done-f")).toMatchObject({ read: 5, total: 5 });
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("series:one");
    expect(keys(p.middle)).not.toContain("series:done-f");
  });

  it("an author with every listed book read is completed only when followed", async () => {
    await series("k", 3, 3, { author: "king" });
    expect(keys((await q.progressRows(USER)).completed)).not.toContain("author:king");
    await follow("author", "king", "tracking");
    expect(find((await q.progressRows(USER)).completed, "author", "king")).toMatchObject({ read: 3, total: 3 });
  });

  it("a series whose stated total is above its live books, all read, is on neither tab; a soft-deleted book is not counted", async () => {
    await series("waiting", 3, 3, { stated: 7, follow: "reading" });
    await series("trimmed", 4, 3, { stated: 3 });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'trimmed-4'`;
    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("series:waiting");
    expect(find(p.completed, "series", "trimmed")).toMatchObject({ read: 3, total: 3 });
  });

  it("a shelf and a universe with every book read are completed unfollowed; a run and a track fully read are too", async () => {
    await shelf("sh", 2, 2);
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe u')`;
    await series("us", 2, 2, { universe: "u", stated: 2 });
    await run("r", 10, 10, { track: "t" });
    const p = await q.progressRows(USER);
    expect(find(p.completed, "shelf", "sh")).toMatchObject({ read: 2, total: 2 });
    expect(find(p.completed, "universe", "u")).toMatchObject({ read: 2, total: 2 });
    expect(find(p.completed, "run", "r")).toMatchObject({ medium: "comics", read: 10, total: 10, next: null });
    expect(find(p.completed, "track", "t")).toMatchObject({ read: 10, total: 10 });
    expect(keys(p.middle)).not.toContain("run:r");
  });
});

describe("the Check's fixtures, all at once: each tab holds exactly its rows (AC-2)", () => {
  it("middle: the reading series, the shelf and the run; on hold: the tracking series; completed: the 5-of-5 series and the 10-of-10 run", async () => {
    await series("reading", 5, 2, { follow: "reading" });
    await series("unfollowed", 5, 2);
    await series("hold", 5, 2, { follow: "tracking" });
    await series("radar", 5, 0, { follow: "tracking" });
    await series("done", 5, 5, { stated: 5 });
    await series("one", 1, 1);
    await shelf("sh", 3, 1, "reading");
    await run("r3", 10, 3);
    await run("r10", 10, 10);
    await run("r0", 10, 0);
    const p = await q.progressRows(USER);
    expect(keys(p.middle)).toEqual(["run:r3", "series:reading", "shelf:sh"]);
    expect(keys(p.onHold)).toEqual(["series:hold"]);
    expect(keys(p.completed)).toEqual(["run:r10", "series:done"]);
  });
});

describe("rows nest under a listed parent (D-119; AC-3)", () => {
  beforeEach(async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cos', 'Cosmere'), ('other', 'Other')`;
  });

  it("a universe and one of its series, both followed reading: both listed, the series' parent the universe", async () => {
    await series("mist", 3, 1, { universe: "cos", follow: "reading" });
    await series("way", 4, 1, { universe: "cos" });
    await follow("universe", "cos", "reading");
    const p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "cos")).toMatchObject({ read: 2, total: 7, parentKind: null, parentId: null });
    expect(find(p.middle, "series", "mist")).toMatchObject({ parentKind: "universe", parentId: "cos" });
  });

  it("a series followed reading pulls in its universe, unfollowed or tracking, which holds it in the middle (D-224)", async () => {
    await series("mist", 3, 1, { universe: "cos", follow: "reading" });
    let p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "cos")).toMatchObject({ read: 1, total: 3, parentKind: null, next: null });
    expect(find(p.middle, "series", "mist")).toMatchObject({ parentKind: "universe", parentId: "cos" });

    await follow("universe", "cos", "tracking");
    p = await q.progressRows(USER);
    expect(keys(p.onHold)).not.toContain("universe:cos");
    expect(find(p.middle, "universe", "cos")).toMatchObject({ parentKind: null, next: null });
    expect(find(p.middle, "series", "mist")).toMatchObject({ parentKind: "universe", parentId: "cos" });
  });

  it("a series with books in two universes nests under the one holding most of them", async () => {
    await series("split", 3, 1, { universe: "cos", follow: "reading" });
    await sql`UPDATE books SET universe_id = 'other' WHERE id = 'split-3'`;
    await follow("universe", "cos", "reading");
    await follow("universe", "other", "reading");
    expect(find((await q.progressRows(USER)).middle, "series", "split")).toMatchObject({ parentKind: "universe", parentId: "cos" });
  });

  it("books with no universe have no say: a series with 2 of 5 books in a universe nests under it", async () => {
    await series("part", 5, 1, { universe: "cos", follow: "reading" });
    await sql`UPDATE books SET universe_id = NULL, universe_position = NULL WHERE id IN ('part-3', 'part-4', 'part-5')`;
    await follow("universe", "cos", "reading");
    expect(find((await q.progressRows(USER)).middle, "series", "part")).toMatchObject({ parentKind: "universe", parentId: "cos" });
  });

  it("a subseries nests under its series; completed rows nest the same way", async () => {
    await series("disc", 4, 1, { subseries: "watch", follow: "reading" });
    await follow("subseries", "watch", "reading");
    await series("fin", 2, 2, { subseries: "fin-sub", universe: "cos", stated: 2 });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "subseries", "watch")).toMatchObject({ read: 1, total: 4, parentKind: "series", parentId: "disc" });
    expect(find(p.completed, "subseries", "fin-sub")).toMatchObject({ parentKind: "series", parentId: "fin" });
    expect(find(p.completed, "series", "fin")).toMatchObject({ parentKind: "universe", parentId: "cos" });
  });
});

describe("the outermost holder of a Reading follow is the row (task 5.41, D-224; TASK-249)", () => {
  beforeEach(async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe u'), ('v', 'Universe v'), ('u2', 'Universe u2')`;
  });

  /** Mark book `id` To read, as the Check's fixtures have their unread books. */
  const toRead = (id: string) => sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  /** The tree a list draws, as `kind:id` with its children: what the page nests. */
  const tree = (rows: import("../src/db/progress-queries").ProgressRow[]) => {
    const walk = (n: ProgressNode): unknown => ({ [key(n.row)]: n.children.map(walk) });
    return nestRows(rows).map(walk);
  };

  /** The Check's fixture: U tracking holds S reading; D tracking holds W reading; each one read, one To read. */
  async function checkFixture() {
    await series("s", 2, 1, { universe: "u", follow: "reading" });
    await toRead("s-2");
    await follow("universe", "u", "tracking");
    await series("d", 2, 1, { subseries: "w", follow: "tracking" });
    await toRead("d-2");
    await follow("subseries", "w", "reading");
  }

  it("the Check: U is in the middle with S beneath it, D with W beneath it, and neither S nor W stands alone (AC-1)", async () => {
    await checkFixture();
    const p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "u")).toMatchObject({ read: 1, total: 2, parentKind: null, parentId: null });
    expect(find(p.middle, "series", "s")).toMatchObject({ read: 1, total: 2, parentKind: "universe", parentId: "u" });
    expect(find(p.middle, "series", "d")).toMatchObject({ read: 1, total: 2, parentKind: null, parentId: null });
    expect(find(p.middle, "subseries", "w")).toMatchObject({ read: 1, total: 2, parentKind: "series", parentId: "d" });
    expect(keys(p.onHold)).toEqual([]);
    expect(tree(p.middle)).toEqual(expect.arrayContaining([{ "universe:u": [{ "series:s": [] }] }, { "series:d": [{ "subseries:w": [] }] }]));
    expect(tree(p.middle)).toHaveLength(2);
  });

  it("a parent's own follow decides only its next: the tracking holders name none, the reading rows theirs (AC-1)", async () => {
    await checkFixture();
    const p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "u")!.next).toBeNull();
    expect(find(p.middle, "series", "d")!.next).toBeNull();
    expect(find(p.middle, "series", "s")!.next).toMatchObject({ id: "s-2" });
    expect(find(p.middle, "subseries", "w")!.next).toMatchObject({ id: "d-2" });
  });

  it("a series tracking beside a reading one nests under the universe too, not On hold; U is in the middle (AC-2)", async () => {
    await checkFixture();
    await series("t", 2, 1, { universe: "u", follow: "tracking" });
    await toRead("t-2");
    const p = await q.progressRows(USER);
    expect(find(p.middle, "series", "t")).toMatchObject({ read: 1, total: 2, parentKind: "universe", parentId: "u", next: null });
    expect(keys(p.onHold)).not.toContain("series:t");
    expect(find(p.middle, "universe", "u")).toMatchObject({ read: 2, total: 4, parentKind: null });
  });

  it("a universe whose only series is completed, nothing in it reading, is Completed with the series beneath it, as before (AC-3)", async () => {
    await series("r", 2, 2, { universe: "v", stated: 2 });
    const p = await q.progressRows(USER);
    expect(find(p.completed, "universe", "v")).toMatchObject({ read: 2, total: 2, parentKind: null });
    expect(find(p.completed, "series", "r")).toMatchObject({ read: 2, total: 2, parentKind: "universe", parentId: "v" });
    expect([...p.middle, ...p.onHold].map(key)).not.toContain("universe:v");
    expect([...p.middle, ...p.onHold].map(key)).not.toContain("series:r");
  });

  // Task 5.47 (TASK-258, D-227 (1), amending D-224 (1) as TASK-249's plan gate settled it): a holder whose follow
  // is stored `off` is not drawn; what it held is a root, or nests under the next holder out that is drawn.
  it("the 5.47 Check: U Not following holding S reading lists S as a root and no U row; U tracking holds S (AC-1)", async () => {
    await series("s", 2, 1, { universe: "u", follow: "reading" });
    await toRead("s-2");
    await follow("universe", "u", "off");
    let p = await q.progressRows(USER);
    expect(find(p.middle, "series", "s")).toMatchObject({ read: 1, total: 2, parentKind: null, parentId: null });
    expect([...p.middle, ...p.onHold, ...p.waiting, ...p.completed].map(key)).not.toContain("universe:u");
    expect(tree(p.middle)).toEqual([{ "series:s": [] }]);

    await sql`UPDATE universe_follows SET state = 'tracking' WHERE universe_id = 'u'`;
    p = await q.progressRows(USER);
    expect(tree(p.middle)).toEqual([{ "universe:u": [{ "series:s": [] }] }]);
  });

  it("the 5.47 Check: series D Not following in universe C tracking; D's subseries W reading nests under C, no D row (AC-1)", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('c', 'Universe c')`;
    await series("d", 2, 1, { subseries: "w", universe: "c", follow: "off" });
    await toRead("d-2");
    await follow("subseries", "w", "reading");
    await follow("universe", "c", "tracking");
    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.waiting, ...p.completed].map(key)).not.toContain("series:d");
    expect(find(p.middle, "subseries", "w")).toMatchObject({ parentKind: "universe", parentId: "c" });
    expect(tree(p.middle)).toEqual([{ "universe:c": [{ "subseries:w": [] }] }]);
  });

  it("a universe Not following with nothing followed under it and every book read is still Completed, its own section (AC-2)", async () => {
    await series("r", 2, 2, { universe: "u2", stated: 2 });
    await follow("universe", "u2", "off");
    const p = await q.progressRows(USER);
    expect(find(p.completed, "universe", "u2")).toMatchObject({ read: 2, total: 2, parentKind: null });
    expect(find(p.completed, "series", "r")).toMatchObject({ parentKind: "universe", parentId: "u2" });
  });

  it("only a stored off stops the roll-up: a universe with no follow row still holds a series followed reading (AC-2)", async () => {
    await series("s2", 3, 1, { universe: "u2", follow: "reading" });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "u2")).toMatchObject({ parentKind: null, next: null });
    expect(find(p.middle, "series", "s2")).toMatchObject({ parentKind: "universe", parentId: "u2" });
  });

  it("a series Not following still draws its subseries' universe: the subseries falls through to it, three levels to two", async () => {
    await series("d2", 3, 1, { subseries: "w2", universe: "u2", follow: "off" });
    await follow("subseries", "w2", "reading");
    const p = await q.progressRows(USER);
    expect(tree(p.middle)).toEqual([{ "universe:u2": [{ "subseries:w2": [] }] }]);
  });

  it("a subseries followed reading pulls in its series and that series' universe, none followed: three levels deep", async () => {
    await series("d2", 3, 1, { subseries: "w2", universe: "u2" });
    await follow("subseries", "w2", "reading");
    const p = await q.progressRows(USER);
    expect(tree(p.middle)).toEqual([{ "universe:u2": [{ "series:d2": [{ "subseries:w2": [] }] }] }]);
    expect(find(p.middle, "series", "d2")).toMatchObject({ read: 1, total: 3, next: null });
  });

  it("a completed series inside a universe on hold sits beneath it in On hold, its finish month dropped", async () => {
    await series("hold", 3, 1, { universe: "u", follow: "tracking" });
    await follow("universe", "u", "tracking");
    await series("fin", 2, 2, { universe: "u", stated: 2 });
    const p = await q.progressRows(USER);
    expect(find(p.onHold, "universe", "u")).toMatchObject({ parentKind: null });
    expect(find(p.onHold, "series", "fin")).toMatchObject({ parentKind: "universe", parentId: "u", finishedMonth: null });
    expect(find(p.onHold, "series", "hold")).toMatchObject({ parentKind: "universe", parentId: "u" });
    expect(keys(p.completed)).not.toContain("series:fin");
  });

  it("a subseries whose series isn't drawn nests under the series' universe, the nearest drawn holder", async () => {
    // The universe is pulled in by a series followed reading; disc, unfollowed and part-read, is not drawn; its
    // subseries, followed tracking and part-read, is on hold by its own follow and joins the universe's tree.
    await series("s", 3, 1, { universe: "u", follow: "reading" });
    await series("disc", 4, 1, { subseries: "watch", universe: "u" });
    await follow("subseries", "watch", "tracking");
    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("series:disc");
    expect(find(p.middle, "subseries", "watch")).toMatchObject({ parentKind: "universe", parentId: "u", next: null });
    expect(keys(p.onHold)).not.toContain("subseries:watch");
    expect(tree(p.middle)).toEqual([{ "universe:u": expect.arrayContaining([{ "series:s": [] }, { "subseries:watch": [] }]) }]);
  });

  it("only Reading pulls a holder in: a series on hold in an unfollowed universe stands alone, the universe unlisted", async () => {
    await series("hold", 3, 1, { universe: "u", follow: "tracking" });
    const p = await q.progressRows(USER);
    expect(find(p.onHold, "series", "hold")).toMatchObject({ parentKind: null, parentId: null });
    expect([...p.middle, ...p.onHold, ...p.completed].map(key)).not.toContain("universe:u");
  });

  it("a series counts its live subseries; any other row counts none (AC-4)", async () => {
    await series("many", 4, 1, { subseries: "a", follow: "reading" });
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('b', 'Sub b', 'many'), ('c', 'Sub c', 'many'), ('e', 'Sub e', 'many')`;
    await sql`UPDATE books SET subseries_id = 'b' WHERE id = 'many-3'`;
    await sql`UPDATE books SET subseries_id = 'c' WHERE id = 'many-4'`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'many-4'`;
    await series("plain", 3, 1, { universe: "u", follow: "reading" });
    const p = await q.progressRows(USER);
    // a and b have live books; c's only book is removed and e has none.
    expect(find(p.middle, "series", "many")!.subseries).toBe(2);
    expect(find(p.middle, "series", "plain")!.subseries).toBe(0);
    expect(find(p.middle, "universe", "u")!.subseries).toBe(0);
  });
});

describe("order: the latest read first; completed carries its finish month (AC-4)", () => {
  it("in the middle, the row read in most recently is first, across media; one never read in last", async () => {
    await series("old", 5, 2, { follow: "reading", readOn: ["2026-03-01", "2026-03-02"] });
    await series("new", 5, 1, { follow: "reading", readOn: ["2026-05-01"] });
    await series("undated", 5, 1, { follow: "reading", readOn: [null] });
    await series("zero", 5, 0, { follow: "reading" });
    // 2026-04-01 Eastern: between the two series.
    await run("r", 4, 1, { at: ["2026-04-01T04:00:00Z"] });
    const p = await q.progressRows(USER);
    expect(p.middle.map(key)).toEqual(["series:new", "run:r", "series:old", "series:undated", "series:zero"]);
    // The last read orders the rows; no screen shows it, so it isn't answered (task 6.50).
    for (const r of p.middle) expect(r).not.toHaveProperty("lastOn");
  });

  it("completed rows carry the Eastern month of their last finish and are ordered by it, newest first", async () => {
    await series("feb", 2, 2, { readOn: ["2025-12-01", "2026-02-10"], stated: 2 });
    // 03:00 UTC on June 1st is still May 31st in New York.
    await run("may", 2, 2, { at: ["2026-01-01T12:00:00Z", "2026-06-01T03:00:00Z"] });
    await run("jul", 2, 2, { at: ["2026-07-15T12:00:00Z", null] });
    await series("nodate", 2, 2, { readOn: [null, null], stated: 2 });
    const p = await q.progressRows(USER);
    expect(p.completed.map((r) => [key(r), r.finishedMonth])).toEqual([
      ["run:jul", "2026-07"], ["run:may", "2026-05"], ["series:feb", "2026-02"], ["series:nodate", null],
    ]);
    // In the middle carries no finish.
    await series("mid", 3, 1, { follow: "reading" });
    expect(find((await q.progressRows(USER)).middle, "series", "mid")!.finishedMonth).toBeNull();
  });
});

describe("nothing is written, and every count is its view's (AC-5)", () => {
  const TABLES = ["book_status", "read_events", "issue_progress", "series_follows", "author_follows", "universe_follows",
    "subseries_follows", "shelf_follows", "shelf_books", "books", "runs", "run_issues"] as const;
  const snapshot = async () =>
    Promise.all(TABLES.map(async (t) =>
      (await sql`SELECT count(*)::int AS n, md5(COALESCE(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${sql(t)} x`)[0]));

  it("one statement, a read, leaves every table as it found it; each row's read and total equal its progress view's", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cos', 'Cosmere')`;
    await series("mist", 5, 2, { universe: "cos", subseries: "era", author: "king", follow: "reading" });
    await follow("universe", "cos", "reading");
    await follow("subseries", "era", "reading");
    await follow("author", "king", "reading");
    await series("hold", 5, 2, { follow: "tracking", stated: 6 });
    await series("done", 3, 3, { stated: 3 });
    await shelf("sh", 3, 1, "reading");
    await shelf("sh-done", 2, 2);
    await run("r3", 10, 3, { track: "t" });
    await run("r10", 10, 10, { track: "t2" });

    const before = await snapshot();
    sent.length = 0;
    const p = await q.progressRows(USER);
    expect(sent).toHaveLength(1);
    expect(texts.join("\n")).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE|MERGE|ALTER|CREATE|DROP)\b/i);
    expect(await snapshot()).toEqual(before);

    const rows = [...p.middle, ...p.onHold, ...p.completed];
    expect(rows.map(key).sort()).toEqual([
      "author:king", "run:r10", "run:r3", "series:done", "series:hold", "series:mist", "shelf:sh", "shelf:sh-done",
      "subseries:era", "track:t", "track:t2", "universe:cos",
    ]);
    const VIEW = {
      series: sql`SELECT books_read::int AS read, total_books::int AS total, series_id AS id FROM series_progress WHERE user_id = ${USER}`,
      subseries: sql`SELECT books_read::int AS read, books_listed::int AS total, subseries_id AS id FROM subseries_progress WHERE user_id = ${USER}`,
      universe: sql`SELECT books_read::int AS read, books_listed::int AS total, universe_id AS id FROM universe_progress WHERE user_id = ${USER}`,
      author: sql`SELECT books_read::int AS read, books_listed::int AS total, author_id AS id FROM author_progress WHERE user_id = ${USER}`,
      shelf: sql`SELECT books_read::int AS read, books_listed::int AS total, shelf_id AS id FROM shelf_progress WHERE user_id = ${USER}`,
      run: sql`SELECT read_issues::int AS read, total_issues::int AS total, run_id AS id FROM run_progress WHERE user_id = ${USER}`,
      track: sql`SELECT read_issues::int AS read, total_issues::int AS total, track_id AS id FROM track_progress WHERE user_id = ${USER}`,
      show: sql`SELECT watched_seasons AS read, total_seasons AS total, title_id AS id FROM show_progress`,
      franchise: sql`SELECT watched_titles AS read, total_titles AS total, franchise_id AS id FROM franchise_progress`,
    };
    for (const r of rows) {
      const v = (await VIEW[r.kind]).find((x) => x.id === r.id);
      expect({ key: key(r), read: r.read, total: r.total }).toEqual({ key: key(r), read: v!.read, total: v!.total });
    }
    // The stated total is the series' total, as follow_queue reads it.
    expect(find(p.onHold, "series", "hold")).toMatchObject({ read: 2, total: 6 });
  });
});

describe("Waiting for the next one: caught up on the main books, the series not done (task 5.43, D-224)", () => {
  type Status = "read" | "to_read" | "dnf";
  type Hardcover = { main: number; complete: boolean } | null;
  /** Series `id` with a live book at each position, its status given (none: no status row), and Hardcover's facts. */
  async function seriesAt(id: string, books: [number, Status | null][], o: { follow?: Follow; stated?: number; hardcover?: Hardcover; universe?: string } = {}) {
    await sql`INSERT INTO book_series (id, name, author_id, total_books, hardcover_main_books, hardcover_complete)
              VALUES (${id}, ${`Series ${id}`}, 'anon', ${o.stated ?? null}, ${o.hardcover?.main ?? null}, ${o.hardcover?.complete ?? null})`;
    for (const [pos, status] of books) await book(id, pos, status, o.universe);
    if (o.follow) await follow("series", id, o.follow);
  }
  async function book(id: string, pos: number, status: Status | null, universe?: string) {
    const bid = `${id}-${pos}`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position)
              VALUES (${bid}, ${`Book ${bid}`}, 'anon', ${id}, ${pos}, ${universe ?? null}, ${universe ? pos : null})`;
    if (status === "read") {
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${USER}, ${bid}, 'read', ${`2026-04-0${Math.min(Math.ceil(pos), 9)}`}, 'exact')`;
    } else if (status) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${bid}, ${status})`;
    }
  }
  const setHardcover = (id: string, h: Hardcover, stated: number | null = null) =>
    sql`UPDATE book_series SET hardcover_main_books = ${h?.main ?? null}, hardcover_complete = ${h?.complete ?? null},
                               total_books = ${stated} WHERE id = ${id}`;
  /** The Check's S: positions 1, 2, 2.1 and 3; 1, 2 and 3 read, the novella 2.1 To read. */
  const S: [number, Status][] = [[1, "read"], [2, "read"], [2.1, "to_read"], [3, "read"]];
  const where = async (id: string) => {
    const p = await q.progressRows(USER);
    const at = (["middle", "onHold", "waiting", "completed"] as const).filter((s) => find(p[s], "series", id));
    return { at, p };
  };

  it("the Check: Hardcover 5 not complete waits; 3 complete is Completed; stated 3 Completed; neither waits; a book at 4 is next in the middle (AC-1)", async () => {
    await seriesAt("s", S, { follow: "reading", hardcover: { main: 5, complete: false } });
    expect((await where("s")).at).toEqual(["waiting"]);

    await setHardcover("s", { main: 3, complete: true });
    expect((await where("s")).at).toEqual(["completed"]);

    await setHardcover("s", null, 3);
    expect((await where("s")).at).toEqual(["completed"]);

    await setHardcover("s", null);
    expect((await where("s")).at).toEqual(["waiting"]);

    // A live book at 4, To read: back in the middle, with it next (the novella passed over stays behind it).
    await book("s", 4, "to_read");
    const { at, p } = await where("s");
    expect(at).toEqual(["middle"]);
    expect(find(p.middle, "series", "s")!.next).toMatchObject({ id: "s-4", label: "Book s-4" });
  });

  it("Hardcover not complete outranks a stated total that is reached: still waiting", async () => {
    await seriesAt("s", S, { follow: "reading", stated: 3, hardcover: { main: 5, complete: false } });
    expect((await where("s")).at).toEqual(["waiting"]);
  });

  it("followed tracking: On hold while a main book is unread; once all are read and it isn't complete, on no list (AC-2)", async () => {
    await seriesAt("s", [[1, "read"], [2, "read"], [2.1, "to_read"], [3, "to_read"]], { follow: "tracking", hardcover: { main: 5, complete: false } });
    expect((await where("s")).at).toEqual(["onHold"]);

    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-04-03', finished_on_precision = 'exact' WHERE book_id = 's-3'`;
    expect((await where("s")).at).toEqual([]);

    // Not followed at all: on no list either. Only a Reading follow waits.
    await sql`DELETE FROM series_follows`;
    expect((await where("s")).at).toEqual([]);
  });

  it("a waiting row is its own list: read / total over main books, next the unread novella (AC-3)", async () => {
    await seriesAt("s", S, { follow: "reading", hardcover: { main: 5, complete: false } });
    const p = await q.progressRows(USER);
    expect(p.waiting.map(key)).toEqual(["series:s"]);
    expect(find(p.waiting, "series", "s")).toMatchObject({
      read: 3, total: 5, waiting: true, missing: 0, next: { id: "s-2.1", label: "Book s-2.1", ordinal: null }, finishedMonth: null,
    });

    // With no Hardcover data and nothing stated, the total is the main books listed; the novella read, no next.
    await setHardcover("s", null);
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-04-05', finished_on_precision = 'exact' WHERE book_id = 's-2.1'`;
    expect(find((await q.progressRows(USER)).waiting, "series", "s")).toMatchObject({ read: 3, total: 3, next: null });
  });

  it("Hardcover complete with main books not in the Library: waiting, saying how many (the plan gate's answer)", async () => {
    await seriesAt("s", S, { follow: "reading", hardcover: { main: 5, complete: true } });
    const { at, p } = await where("s");
    expect(at).toEqual(["waiting"]);
    expect(find(p.waiting, "series", "s")).toMatchObject({ read: 3, total: 5, missing: 2 });
  });

  it("Completed reads main books: an unread novella keeps it out of neither, and the row counts main books", async () => {
    await seriesAt("s", S, { hardcover: { main: 3, complete: true } });
    const { at, p } = await where("s");
    expect(at).toEqual(["completed"]);
    expect(find(p.completed, "series", "s")).toMatchObject({ read: 3, total: 3, waiting: false, next: null });
  });

  it("Hardcover complete with no count of main books: done only once the stated total, else the main books listed, are read", async () => {
    await seriesAt("s", S, { follow: "reading", stated: 5, hardcover: null });
    await sql`UPDATE book_series SET hardcover_complete = true WHERE id = 's'`;
    expect((await where("s")).at).toEqual(["waiting"]);
    await sql`UPDATE book_series SET total_books = NULL WHERE id = 's'`;
    expect((await where("s")).at).toEqual(["completed"]);
  });

  it("a series completed by its own follow, its novella unread, names no next even in a tree in the middle", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe u')`;
    await seriesAt("s", S, { follow: "reading", universe: "u", hardcover: { main: 3, complete: true } });
    await seriesAt("m", [[1, "read"], [2, "to_read"]], { follow: "reading", universe: "u" });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "series", "s")).toMatchObject({ parentKind: "universe", parentId: "u", waiting: false, next: null });
  });

  it("a book with no position is a main book: a series with none read waits on nothing it hasn't read", async () => {
    await seriesAt("s", [[1, "read"], [2, "read"]], { follow: "reading" });
    await sql`INSERT INTO books (id, title, author_id, series_id) VALUES ('s-x', 'Book s-x', 'anon', 's')`;
    expect((await where("s")).at).toEqual(["middle"]);
  });

  it("a waiting series inside a universe in the middle sits in the middle tree, naming its state; alone, its tree waits", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe u'), ('v', 'Universe v')`;
    await seriesAt("s", S, { follow: "reading", universe: "u", hardcover: { main: 5, complete: false } });
    await seriesAt("m", [[1, "read"], [2, "to_read"]], { follow: "reading", universe: "u" });
    let p = await q.progressRows(USER);
    expect(find(p.middle, "series", "s")).toMatchObject({ parentKind: "universe", parentId: "u", waiting: true, read: 3, total: 5 });
    expect(keys(p.waiting)).toEqual([]);

    // A universe whose only series waits, every book in it read: the tree waits, the series beneath it.
    await seriesAt("w", [[1, "read"], [2, "read"]], { follow: "reading", universe: "v", hardcover: { main: 4, complete: false } });
    p = await q.progressRows(USER);
    expect(find(p.waiting, "universe", "v")).toMatchObject({ parentKind: null, waiting: false });
    expect(find(p.waiting, "series", "w")).toMatchObject({ parentKind: "universe", parentId: "v", waiting: true });
    expect(keys(p.completed)).not.toContain("universe:v");
  });

  it("On hold outranks waiting in a tree: a universe on hold holding a waiting series draws it in On hold", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe u')`;
    await follow("universe", "u", "tracking");
    await seriesAt("s", S, { follow: "reading", universe: "u", hardcover: { main: 5, complete: false } });
    await seriesAt("h", [[1, "read"], [2, "to_read"]], { universe: "u" });
    const p = await q.progressRows(USER);
    expect(find(p.onHold, "universe", "u")).toMatchObject({ parentKind: null });
    expect(find(p.onHold, "series", "s")).toMatchObject({ parentKind: "universe", parentId: "u", waiting: true });
    expect(keys(p.waiting)).toEqual([]);
  });

  it("in the middle, a novella after the last main book read is next, in reading order", async () => {
    await seriesAt("s", [[1, "read"], [2, "read"], [2.1, "to_read"], [3, "to_read"]], { follow: "reading" });
    expect(find((await q.progressRows(USER)).middle, "series", "s")!.next).toMatchObject({ id: "s-2.1" });
  });
});

// Task 5.50 (D-227 (4)): a reread pass. *Reread* follows a series, subseries or universe Reading with the pass's
// Eastern day (setFollowPass's `start`, the write the route makes; test/follows.test.ts has the route). Its
// progress view counts the live books not DNF read again on or after the day beside books_read, and
// progressRows lists the level in the middle as *Rereading*, the pass's read / total and its next book, until
// every book has such a read; then it is where it would be without the pass. Derived, never stored.
describe("a reread pass: the series, subseries or universe reread from a day (roadmap 5.50 Check)", () => {
  type PassKind = "series" | "subseries" | "universe";
  const VIEW = { series: "series_progress", subseries: "subseries_progress", universe: "universe_progress" } as const;
  const VIEW_KEY = { series: "series_id", subseries: "subseries_id", universe: "universe_id" } as const;
  let w: typeof import("../src/db/follow-writes");
  let today: string, yesterday: string;
  beforeAll(async () => {
    w = await import("../src/db/follow-writes");
    const fd = await import("../src/lib/finish-date");
    today = fd.today();
    // The Eastern day before today, from the day itself: 24 hours back is still today on the fall-back Sunday.
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    yesterday = d.toISOString().slice(0, 10);
  });

  /** Three books, each Read with a finish in 2024, in a level of `kind`, followed tracking. Answers its id. */
  async function level(kind: PassKind): Promise<{ id: string; books: string[] }> {
    const readOn = ["2024-03-01", "2024-06-01", "2024-09-01"];
    if (kind === "series") {
      // Stated 3, so it is done once read (task 5.43): Completed, as the Check has it.
      await series("s", 3, 3, { readOn, stated: 3, follow: "tracking" });
      return { id: "s", books: ["s-1", "s-2", "s-3"] };
    }
    if (kind === "subseries") {
      await series("p", 3, 3, { readOn, subseries: "ps" });
      await follow("subseries", "ps", "tracking");
      return { id: "ps", books: ["p-1", "p-2", "p-3"] };
    }
    await sql`INSERT INTO book_universes (id, name) VALUES ('un', 'Universe un')`;
    await series("u", 3, 3, { readOn, universe: "un" });
    await follow("universe", "un", "tracking");
    return { id: "un", books: ["u-1", "u-2", "u-3"] };
  }
  /** A read of `book` logged beside its first, finished `on` (`null`: undated), as *Read again* or a past read logs one. */
  async function readAgain(book: string, on: string | null) {
    // The first read as a log row too, so the book keeps it once it has a second (book_reads, D-65).
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
              SELECT user_id, book_id, finished_on, finished_on_precision FROM book_status
              WHERE user_id = ${USER} AND book_id = ${book}
                AND NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${USER} AND e.book_id = ${book})`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
              VALUES (${USER}, ${book}, ${on}, ${on ? "exact" : "none"})`;
  }
  /** The level's progress view row: its own count, the pass's and the follow. */
  async function viewOf(kind: PassKind, id: string) {
    const [r] = await sql`
      SELECT books_read::int AS read, pass_read::int AS "passRead", pass_total::int AS "passTotal",
             reread_from::text AS "from", follow_state AS state
      FROM ${sql(VIEW[kind])} WHERE user_id = ${USER} AND ${sql(VIEW_KEY[kind])} = ${id}`;
    return r;
  }
  const all = (p: Awaited<ReturnType<typeof q.progressRows>>) => [...p.middle, ...p.onHold, ...p.waiting, ...p.completed];

  it.each(["series", "subseries", "universe"] as const)("%s: Reread counts the pass from today, names its next, ends once every book is reread; Not following clears it", async (kind) => {
    const { id, books } = await level(kind);
    // Before: every book read, so it is Completed and in nobody's middle.
    expect(find((await q.progressRows(USER)).completed, kind, id)).toBeDefined();

    await w.setFollowPass(USER, kind, id, "reading", "start");
    expect(await viewOf(kind, id)).toEqual({ read: 3, passRead: 0, passTotal: 3, from: today, state: "reading" });
    let p = await q.progressRows(USER);
    expect(find(p.middle, kind, id)).toMatchObject({
      rereading: true, read: 0, total: 3, next: { id: books[0], label: `Book ${books[0]}`, ordinal: null },
    });
    expect(find(p.completed, kind, id)).toBeUndefined();

    await readAgain(books[0], today);
    expect(await viewOf(kind, id)).toMatchObject({ read: 3, passRead: 1, passTotal: 3 });
    expect(find((await q.progressRows(USER)).middle, kind, id)).toMatchObject({
      rereading: true, read: 1, total: 3, next: { id: books[1] },
    });

    // A read of book 2 before the pass's day, or undated, doesn't count.
    await readAgain(books[1], yesterday);
    await readAgain(books[1], null);
    expect(await viewOf(kind, id)).toMatchObject({ passRead: 1, passTotal: 3 });
    expect(find((await q.progressRows(USER)).middle, kind, id)).toMatchObject({ read: 1, next: { id: books[1] } });

    await readAgain(books[1], today);
    await readAgain(books[2], today);
    expect(await viewOf(kind, id)).toMatchObject({ read: 3, passRead: 3, passTotal: 3, from: today });
    p = await q.progressRows(USER);
    expect(find(p.middle, kind, id)).toBeUndefined();
    expect(find(p.completed, kind, id)).toMatchObject({ rereading: false, read: 3, total: 3 });

    await w.setFollowPass(USER, kind, id, "off");
    expect(await viewOf(kind, id)).toEqual({ read: 3, passRead: null, passTotal: null, from: null, state: null });
    const table = { series: "series_follows", subseries: "subseries_follows", universe: "universe_follows" }[kind];
    expect((await sql`SELECT reread_from FROM ${sql(table)}`).map((r) => r.reread_from)).toEqual([null]);
  });

  it("the pass's next is in hand while being reread, so none is named; a DNF book is out of the pass", async () => {
    await series("d", 4, 3, { readOn: ["2024-01-01", "2024-02-01", "2024-03-01"], dnf: 1, follow: "tracking" });
    await w.setFollowPass(USER, "series", "d", "reading", "start");
    expect(await viewOf("series", "d")).toMatchObject({ passRead: 0, passTotal: 3 });
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'd-1'`;
    expect(find((await q.progressRows(USER)).middle, "series", "d")).toMatchObject({ rereading: true, next: null });
  });

  it("a pass On hold is paused: the day stays and the row is where it would be without it", async () => {
    await series("h", 3, 3, { readOn: ["2024-01-01", "2024-02-01", "2024-03-01"], stated: 3, follow: "tracking" });
    await w.setFollowPass(USER, "series", "h", "reading", "start");
    await w.setFollowPass(USER, "series", "h", "tracking");
    expect(await viewOf("series", "h")).toMatchObject({ from: today, passRead: 0, state: "tracking" });
    const p = await q.progressRows(USER);
    expect(find(p.middle, "series", "h")).toBeUndefined();
    expect(find(p.completed, "series", "h")).toMatchObject({ rereading: false });
  });

  it("a series in a pass under its universe: the universe row holds it, and the series' row reads Rereading (AC-3)", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cu', 'Universe cu')`;
    await series("cs", 3, 3, { readOn: ["2024-01-01", "2024-02-01", "2024-03-01"], universe: "cu" });
    await sql`INSERT INTO books (id, title, author_id, universe_id, universe_position) VALUES ('cu-x', 'Book cu-x', 'anon', 'cu', 9)`;
    await w.setFollowPass(USER, "series", "cs", "reading", "start");
    const p = await q.progressRows(USER);
    expect(find(p.middle, "universe", "cu")).toMatchObject({ rereading: false, parentKind: null });
    expect(find(p.middle, "series", "cs")).toMatchObject({
      rereading: true, read: 0, total: 3, parentKind: "universe", parentId: "cu", next: { id: "cs-1" },
    });
    expect(nestRows(p.middle).map((n) => [key(n.row), n.children.map((c) => key(c.row))]))
      .toContainEqual(["universe:cu", ["series:cs"]]);
    expect(all(p).filter((r) => r.rereading).map(key)).toEqual(["series:cs"]);
  });
});
// --- Watch's rows (task 8.8, TASK-199; D-109, MR-D23, frame E9): shows and franchises. ---
// A show is in the middle while its show_progress state is `watching`, waits while `caught_up` (a returning show
// with every season out watched) and is completed when `watched`; a franchise by its own titles, over
// `franchise_progress`'s count. Films are rows nowhere; `dropped`, `parked` and `to_watch` titles are on no tab.

/** A franchise of these titles, in release order. */
async function franchise(id: string, titles: string[]) {
  await sql`INSERT INTO franchises (id, name, hue) VALUES (${id}, ${`Franchise ${id}`}, 3)`;
  for (const [i, t] of titles.entries()) {
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES (${id}, ${t}, ${i + 1})`;
  }
}

/** A film watched on `on`. */
const watchedFilm = (id: string, on = "2026-02-01") => film(sql, id, { status: "watched", watched: [on] });

describe("Watch: shows (task 8.8, TASK-199; roadmap 8.8 Check, D-109)", () => {
  it("the Check: 1 of 3 seasons watched is in the middle only; every season of a finished show is Completed, nothing written to title_status (AC-1)", async () => {
    await show(sql, "tv-1", 3, { name: "Andor" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-06-01" });
    await show(sql, "tv-2", 2, { name: "Fleabag", tmdbStatus: "Ended" });
    await season(sql, "tv-2", 1, "watched", { watched: "2026-03-01" });
    await season(sql, "tv-2", 2, "watched", { watched: "2026-04-10" });

    const p = await q.progressRows(USER);
    expect(keys(p.middle)).toEqual(["show:tv-1"]);
    expect(keys(p.completed)).toEqual(["show:tv-2"]);
    expect([...p.onHold, ...p.waiting]).toEqual([]);
    expect(find(p.middle, "show", "tv-1")).toMatchObject({
      medium: "watch", name: "Andor", read: 1, total: 3, parentKind: null, parentId: null, waiting: false, rereading: false,
    });
    expect(find(p.completed, "show", "tv-2")).toMatchObject({ medium: "watch", read: 2, total: 2, next: null, finishedMonth: "2026-04" });
    // Derived from the seasons (2.20): reading the page leaves no show-level status.
    expect(await sql`SELECT * FROM title_status`).toEqual([]);
  });

  it("a returning show with every season watched is under Waiting, not Completed, naming no next (AC-3)", async () => {
    await show(sql, "tv-3", 2, { name: "Severance", tmdbStatus: "Returning Series" });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-3", 2, "watched", { watched: "2026-02-01" });

    const p = await q.progressRows(USER);
    expect(keys(p.waiting)).toEqual(["show:tv-3"]);
    expect(find(p.waiting, "show", "tv-3")).toMatchObject({ read: 2, total: 2, waiting: true, next: null, finishedMonth: null });
    expect([...p.middle, ...p.onHold, ...p.completed]).toEqual([]);
  });

  it("films, a dropped or parked show, a show not begun and a show with no seasons are on no tab (AC-1)", async () => {
    await film(sql, "movie-1", { status: "watching" });
    await film(sql, "movie-2", { status: "dropped" });
    await film(sql, "movie-3", { status: "watched", watched: ["2026-01-01"] });
    await show(sql, "tv-4", 3, { dropped: true });
    await season(sql, "tv-4", 1, "watched", { watched: "2026-01-01" });
    await show(sql, "tv-5", 3);
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('tv-5', 'tv', 'parked', '2026-01-01')`;
    await season(sql, "tv-5", 1, "watched", { watched: "2026-01-01" });
    await show(sql, "tv-6", 3);
    await show(sql, "tv-7", 0);
    await show(sql, "tv-8", 2, { name: "Removed", deleted: true });
    await season(sql, "tv-8", 1, "watched", { watched: "2026-01-01" });

    const p = await q.progressRows(USER);
    expect([...p.middle, ...p.onHold, ...p.waiting, ...p.completed]).toEqual([]);
  });

  it("the next season is the one under way, else the first not watched: S1 watched, S2 not begun, S3 watching is S3 (decision 1)", async () => {
    await show(sql, "tv-9", 4, { name: "Skip" });
    await season(sql, "tv-9", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-9", 3, "watching", { started: "2026-02-01" });
    await show(sql, "tv-10", 3, { name: "Plain" });
    await season(sql, "tv-10", 1, "watched", { watched: "2026-01-01" });
    await show(sql, "tv-11", 3, { name: "Begun" });
    await season(sql, "tv-11", 1, "watching", { started: "2026-02-01" });

    const { middle } = await q.progressRows(USER);
    expect(middle.map((r) => [r.id, r.next?.label, r.next?.id]).sort()).toEqual([
      ["tv-10", "season 2", "tv-10-s2"], ["tv-11", "season 1", "tv-11-s1"], ["tv-9", "season 3", "tv-9-s3"],
    ]);
  });

  it("a show's order is its last touch, a completed one's month the month it was finished; the undated last (AC-1)", async () => {
    await show(sql, "tv-21", 2, { name: "Alpha" });
    await season(sql, "tv-21", 1, "watched", { watched: "2026-01-05" });
    await show(sql, "tv-22", 2, { name: "Zulu" });
    await season(sql, "tv-22", 1, "watched", { watched: "2026-05-05" });
    await show(sql, "tv-23", 2, { name: "Mid" });
    await season(sql, "tv-23", 1, "watched", { watched: null });
    expect((await q.progressRows(USER)).middle.map((r) => r.id)).toEqual(["tv-22", "tv-21", "tv-23"]);
    expect((await q.progressRows(USER, "name", "asc")).middle.map((r) => r.id)).toEqual(["tv-21", "tv-23", "tv-22"]);
  });
});

describe("Watch: franchises (task 8.8, TASK-199; E9)", () => {
  it("Star Wars, 7 of 14 watched, is in the middle with its next title; Andor 1 of 2 is beside it, The Mandalorian waits (AC-2)", async () => {
    await seedStarWars(sql, "2026-12-01");
    const p = await q.progressRows(USER);
    expect(find(p.middle, "franchise", "star-wars")).toMatchObject({
      medium: "watch", name: "Star Wars", read: 7, total: 14, parentKind: null, parentId: null,
      next: { id: "movie-9007", label: "The Force Awakens", ordinal: null },
    });
    expect(find(p.middle, "show", "tv-9013")).toMatchObject({ read: 1, total: 2, next: { id: "tv-9013-s2", label: "season 2" } });
    expect(keys(p.waiting)).toEqual(["show:tv-9011"]);
  });

  it("a franchise's next is its first title not watched in release order, a show named with its season, a dropped title skipped", async () => {
    await watchedFilm("movie-1");
    await film(sql, "movie-2", { status: "dropped" });
    await show(sql, "tv-1", 3, { name: "Andor" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-01-01" });
    await film(sql, "movie-3", { status: "to_watch" });
    await franchise("f", ["movie-1", "movie-2", "tv-1", "movie-3"]);
    expect(find((await q.progressRows(USER)).middle, "franchise", "f")).toMatchObject({
      read: 1, total: 4, next: { id: "tv-1", label: "Andor S2" },
    });
  });

  it("a film with no title_status row is not watched: it is the franchise's next, as watch-writes' undo leaves it (schema review R1)", async () => {
    await film(sql, "movie-1", {});
    await watchedFilm("movie-2");
    await film(sql, "movie-3", { status: "to_watch" });
    await franchise("f", ["movie-1", "movie-2", "movie-3"]);
    expect(await sql`SELECT 1 FROM title_status WHERE title_id = 'movie-1'`).toEqual([]);
    expect(find((await q.progressRows(USER)).middle, "franchise", "f")).toMatchObject({
      read: 1, total: 3, next: { id: "movie-1", label: "movie-1" },
    });
  });

  it("every title watched, two or more: Completed with the month of the last; one title, or none watched, is on no tab (AC-3)", async () => {
    await watchedFilm("movie-1", "2026-02-10");
    await watchedFilm("movie-2", "2026-03-20");
    await franchise("done", ["movie-1", "movie-2"]);
    await watchedFilm("movie-3");
    await franchise("solo", ["movie-3"]);
    await film(sql, "movie-4", { status: "to_watch" });
    await film(sql, "movie-5", { status: "watching" });
    await franchise("none", ["movie-4", "movie-5"]);

    const p = await q.progressRows(USER);
    expect(keys(p.completed)).toEqual(["franchise:done"]);
    expect(find(p.completed, "franchise", "done")).toMatchObject({ read: 2, total: 2, next: null, finishedMonth: "2026-03" });
    expect([...p.middle, ...p.onHold, ...p.waiting]).toEqual([]);
  });

  it("a franchise holding a caught-up show is not done: it waits, as the show does (AC-3)", async () => {
    await watchedFilm("movie-1");
    await show(sql, "tv-1", 1, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-01-01" });
    await franchise("f", ["movie-1", "tv-1"]);
    const p = await q.progressRows(USER);
    expect(keys(p.waiting)).toEqual(["franchise:f", "show:tv-1"]);
    expect(find(p.waiting, "franchise", "f")).toMatchObject({ read: 2, total: 2, waiting: true, next: null });
    expect(p.completed).toEqual([]);
  });

  it("a removed title is in no count, and each row's read and total are franchise_progress's and show_progress's", async () => {
    await watchedFilm("movie-1");
    await film(sql, "movie-2", { status: "to_watch" });
    await film(sql, "movie-3", { status: "to_watch", deleted: true });
    await show(sql, "tv-1", 3);
    await season(sql, "tv-1", 1, "watched", { watched: "2026-01-01" });
    await franchise("f", ["movie-1", "movie-2", "movie-3", "tv-1"]);
    const p = await q.progressRows(USER);
    const [fp] = await sql`SELECT watched_titles, total_titles FROM franchise_progress WHERE franchise_id = 'f'`;
    const [sp] = await sql`SELECT watched_seasons, total_seasons FROM show_progress WHERE title_id = 'tv-1'`;
    expect(find(p.middle, "franchise", "f")).toMatchObject({ read: fp.watched_titles, total: fp.total_titles });
    expect(find(p.middle, "franchise", "f")).toMatchObject({ read: 1, total: 3 });
    expect(find(p.middle, "show", "tv-1")).toMatchObject({ read: sp.watched_seasons, total: sp.total_seasons });
  });

  it("rows beside books and comics are one statement and a read: nothing in the watch tables changes (AC-4)", async () => {
    await seedStarWars(sql, "2026-12-01");
    await series("s", 5, 2, { follow: "reading" });
    await run("r3", 10, 3);
    const TABLES = ["titles", "seasons", "season_status", "title_status", "watch_events", "franchises", "franchise_titles"] as const;
    const snapshot = async () =>
      Promise.all(TABLES.map(async (t) =>
        (await sql`SELECT count(*)::int AS n, md5(COALESCE(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${sql(t)} x`)[0]));
    const before = await snapshot();
    sent.length = 0;
    const p = await q.progressRows(USER);
    expect(sent).toHaveLength(1);
    expect(await snapshot()).toEqual(before);
    // The books and comics rows are the same as without watch's.
    expect(keys(p.middle)).toEqual(["franchise:star-wars", "run:r3", "series:s", "show:tv-9013"]);
  });
});

// Rules of watch's piece that no row of the recording below turns on (the test audit of TASK-387).
describe("Watch: what the recording doesn't reach (6.82)", () => {
  it("a show whose only day is its season's watched day, not in the log, stands at that day", async () => {
    for (const id of ["tv-1", "tv-2"]) await show(sql, id, 2);
    await season(sql, "tv-1", 1, "watched", { watched: "2026-03-01", event: false });
    await season(sql, "tv-2", 1, "watched", { watched: "2026-02-01" });
    expect((await q.progressRows(USER, "recent", "desc")).middle.map(key)).toEqual(["show:tv-1", "show:tv-2"]);
  });

  it("a franchise's next is never a removed title, though it comes first in release order", async () => {
    await watchedFilm("movie-1");
    await film(sql, "movie-2", { status: "to_watch", deleted: true });
    await film(sql, "movie-3", { status: "to_watch" });
    await franchise("f", ["movie-1", "movie-2", "movie-3"]);
    expect(find((await q.progressRows(USER)).middle, "franchise", "f")).toMatchObject({ read: 1, total: 2, next: { id: "movie-3" } });
  });

  it("a franchise's next is never a caught-up show: it counts as watched", async () => {
    await watchedFilm("movie-1");
    await show(sql, "tv-5", 1, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-5", 1, "watched", { watched: "2026-02-01" });
    await film(sql, "movie-3", { status: "to_watch" });
    await franchise("f", ["movie-1", "tv-5", "movie-3"]);
    expect(find((await q.progressRows(USER)).middle, "franchise", "f")).toMatchObject({ read: 2, total: 3, next: { id: "movie-3" } });
  });

  it("a franchise with no day known comes after a dated one", async () => {
    await film(sql, "movie-1", { status: "watched", watched: [null] });
    await watchedFilm("movie-3");
    for (const id of ["movie-2", "movie-4"]) await film(sql, id, { status: "to_watch" });
    await franchise("a", ["movie-1", "movie-2"]);
    await franchise("b", ["movie-3", "movie-4"]);
    expect((await q.progressRows(USER, "recent", "desc")).middle.map(key)).toEqual(["franchise:b", "franchise:a"]);
  });
});

// Rules of the books and comics pieces that no row of the recording below turns on (the test audit of TASK-388).
describe("Books: what the recording doesn't reach (6.82)", () => {
  /** Series `id` with a book at each position, numbered from 1 in the order given, each with its status or none. */
  async function at(id: string, books: [number | null, string | null][], o: { follow?: Follow; main?: number; complete?: boolean } = {}) {
    await sql`INSERT INTO book_series (id, name, author_id, hardcover_main_books, hardcover_complete)
              VALUES (${id}, ${`Series ${id}`}, 'anon', ${o.main ?? null}, ${o.complete ?? null})`;
    for (const [i, [pos, status]] of books.entries()) {
      const bid = `${id}-${i + 1}`;
      await sql`INSERT INTO books (id, title, author_id, series_id, series_position) VALUES (${bid}, ${`Book ${bid}`}, 'anon', ${id}, ${pos})`;
      if (status === "read") {
        await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                  VALUES (${USER}, ${bid}, 'read', '2026-04-01', 'exact')`;
      } else if (status) {
        await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${bid}, ${status})`;
      }
    }
    if (o.follow) await follow("series", id, o.follow);
  }
  const listed = async () => {
    const p = await q.progressRows(USER);
    return { middle: keys(p.middle), onHold: keys(p.onHold), waiting: keys(p.waiting), completed: keys(p.completed) };
  };
  const NOWHERE = { middle: [], onHold: [], waiting: [], completed: [] };

  it("a removed book's read gives its series no day", async () => {
    await series("a", 5, 3, { follow: "reading", readOn: ["2026-01-01", "2026-01-02", "2026-06-01"] });
    await series("b", 5, 1, { follow: "reading", readOn: ["2026-02-01"] });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'a-3'`;
    expect((await q.progressRows(USER)).middle.map(key)).toEqual(["series:b", "series:a"]);
  });

  it("a removed book on a shelf is not left to read: the shelf is completed", async () => {
    await shelf("sh", 3, 2, "reading");
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'sh-3'`;
    expect(await listed()).toEqual({ ...NOWHERE, completed: ["shelf:sh"] });
  });

  it("a book read twice counts by its latest read", async () => {
    await series("a", 5, 1, { follow: "reading", readOn: ["2026-01-01"] });
    await series("b", 5, 1, { follow: "reading", readOn: ["2026-03-01"] });
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
              VALUES (${USER}, 'a-1', '2026-01-01', 'exact'), (${USER}, 'a-1', '2026-05-01', 'exact')`;
    expect((await q.progressRows(USER)).middle.map(key)).toEqual(["series:a", "series:b"]);
  });

  it("a shelf with only a DNF book left is on no list: nothing to read, and not every book read", async () => {
    await shelf("sh", 3, 2, "reading");
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'sh-3', 'dnf')`;
    expect(await listed()).toEqual(NOWHERE);
  });

  it("a shelf of one book, read, is not completed; one followed tracking with nothing read is not on hold", async () => {
    await shelf("one", 1, 1);
    await shelf("none", 3, 0, "tracking");
    expect(await listed()).toEqual(NOWHERE);
  });

  it("a series is in the universe most of its books are in, not the first by id", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('zeta', 'Zeta'), ('alpha', 'Alpha')`;
    await series("s", 3, 1, { universe: "zeta", follow: "reading" });
    await sql`UPDATE books SET universe_id = 'alpha' WHERE id = 's-3'`;
    expect(find((await q.progressRows(USER)).middle, "series", "s")).toMatchObject({ parentKind: "universe", parentId: "zeta" });
  });

  it("a series whose next book you are listening to names no next, not the book after it", async () => {
    await at("s", [[1, "read"], [2, "listening"], [3, "to_read"]], { follow: "reading" });
    expect(find((await q.progressRows(USER)).middle, "series", "s")?.next).toBeNull();
  });

  it("the next book: one with no position comes last, and two at one position go by title", async () => {
    await at("s", [[1, "read"], [null, "to_read"], [3, "to_read"]], { follow: "reading" });
    await at("t", [[1, "read"], [2, "to_read"], [2, "to_read"]], { follow: "reading" });
    await sql`UPDATE books SET title = 'Zed' WHERE id = 't-2'`;
    await sql`UPDATE books SET title = 'Alpha' WHERE id = 't-3'`;
    const { middle } = await q.progressRows(USER);
    expect(["s", "t"].map((id) => find(middle, "series", id)?.next?.id)).toEqual(["s-3", "t-3"]);
  });

  it("a waiting series names its first unread novella, though it is past it: no main book is open", async () => {
    await at("s", [[1, "read"], [2, "read"], [3, "read"], [2.5, "to_read"], [3.5, "to_read"]], { follow: "reading" });
    expect(find((await q.progressRows(USER)).waiting, "series", "s")?.next?.id).toBe("s-4");
  });

  it("a series with more main books than Hardcover counts: never more read than its total, and never fewer than none missing", async () => {
    await at("done", [[1, "read"], [2, "read"], [3, "read"]], { main: 2, complete: true });
    await at("wait", [[1, "read"], [2, "dnf"], [3, "dnf"]], { follow: "reading", main: 2, complete: true });
    const p = await q.progressRows(USER);
    expect(find(p.completed, "series", "done")).toMatchObject({ read: 3, total: 3 });
    expect(find(p.waiting, "series", "wait")).toMatchObject({ read: 1, total: 2, missing: 0 });
  });

  it("a completed series counts its main books, not a novella read beside them", async () => {
    await at("s", [[1, "read"], [2, "read"], [2.5, "read"]], { main: 2, complete: true });
    expect(find((await q.progressRows(USER)).completed, "series", "s")).toMatchObject({ read: 2, total: 2 });
  });
});

describe("Comics: what the recording doesn't reach (6.82)", () => {
  const remove = (runId: string, n: number) =>
    sql`UPDATE run_issues SET deleted_at = now() WHERE run_id = ${runId} AND issue_id = ${`${runId}-${n}`}`;

  it("a run's next is never a removed issue, and its place counts none", async () => {
    await run("r", 4, 1);
    await remove("r", 2);
    expect(find((await q.progressRows(USER)).middle, "run", "r")?.next).toEqual({ id: "r-3", label: "Run r (2020) #3", ordinal: 2 });
  });

  it("a removed issue's read gives its run and its track no day", async () => {
    await run("a", 5, 2, { track: "ta", at: ["2026-02-01T12:00:00Z", "2026-06-01T12:00:00Z"] });
    await run("b", 5, 1, { track: "tb", at: ["2026-03-01T12:00:00Z"] });
    await remove("a", 2);
    expect((await q.progressRows(USER)).middle.map(key)).toEqual(["run:b", "track:tb", "run:a", "track:ta"]);
  });

  it.each(["deleted_at = now()", "placeholder = true"])("a run with %s gives its track no day", async (change) => {
    await run("a", 5, 1, { track: "ta", at: ["2026-02-01T12:00:00Z"] });
    await run("late", 5, 1, { track: "ta", at: ["2026-06-01T12:00:00Z"] });
    await run("b", 5, 1, { track: "tb", at: ["2026-03-01T12:00:00Z"] });
    await sql.unsafe(`UPDATE runs SET ${change} WHERE id = 'late'`);
    expect((await q.progressRows(USER)).middle.map(key)).toEqual(["run:b", "track:tb", "run:a", "track:ta"]);
  });

  it("a track's last read is on its Eastern day, late in the evening the month before", async () => {
    await run("r", 1, 1, { track: "t", at: ["2026-02-01T03:00:00Z"] });
    expect(find((await q.progressRows(USER)).completed, "track", "t")?.finishedMonth).toBe("2026-01");
  });

  it("a track with nothing read is on no list", async () => {
    await run("r", 3, 0, { track: "t" });
    const p = await q.progressRows(USER);
    expect([p.middle, p.onHold, p.waiting, p.completed]).toEqual([[], [], [], []]);
  });

  it("a run and a track of one name and one day: the run first, whatever their ids", async () => {
    await run("z", 3, 1, { track: "a" });
    await sql`UPDATE tracks SET name = 'Run z' WHERE id = 'a'`;
    expect((await q.progressRows(USER)).middle.map(key)).toEqual(["run:z", "track:a"]);
  });
});

// Task 6.82 (TASK-387, TASK-388; D-282): each medium gives its own piece of the statement, and nothing on the page
// changes. What the page read before that, over one row of every kind, is test/fixtures/progress-recorded.json: a row
// for each thing listed, whole, and each list's order in every sort. The code moved after it was recorded, so a
// difference is a fault in the move, not a recording to refresh.
describe("every row as it was before each medium gave its own piece (6.82)", () => {
  type Rows = Awaited<ReturnType<typeof q.progressRows>>;
  type Recorded = { rows: ({ list: string } & Rows["middle"][number])[]; order: Record<string, Record<string, string[]>> };
  const LISTS = ["middle", "onHold", "waiting", "completed"] as const;
  const FILE = new URL("./fixtures/progress-recorded.json", import.meta.url);
  const ORDERS = LIST_CHOICES.progress.flatMap((sort) => (["asc", "desc"] as const).map((dir) => [sort, dir] as const));

  const whole = (p: Rows) => LISTS.flatMap((list) => p[list].map((row) => ({ list, ...row })));
  const byKey = (rows: { kind: string; id: string }[]) => Object.fromEntries(rows.map((r) => [key(r), r]));

  async function books() {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cos', 'Cosmere')`;
    await series("mist", 5, 2, { universe: "cos", subseries: "era", follow: "reading" });
    await series("way", 2, 2, { universe: "cos", stated: 2 });
    await series("hold", 5, 2, { follow: "tracking", stated: 6 });
    await series("done", 3, 3, { stated: 3, readOn: ["2025-01-01", "2025-02-01", "2025-03-31"] });
    await series("wait", 3, 3, { follow: "reading" });
    await sql`UPDATE book_series SET hardcover_complete = true, hardcover_main_books = 5 WHERE id = 'wait'`;
    await series("again", 3, 3, { follow: "reading", readOn: ["2024-01-01", "2024-02-01", "2024-03-01"] });
    await sql`UPDATE series_follows SET reread_from = '2026-03-01' WHERE series_id = 'again'`;
    await series("k", 4, 2, { author: "king", readOn: [null, null] });
    await follow("author", "king", "reading");
    await shelf("sh", 3, 1, "reading");
    await shelf("sh-done", 2, 2);
  }

  async function comics() {
    await run("r3", 10, 3, { track: "t" });
    await run("r10", 4, 4, { track: "t2", at: ["2026-01-01T12:00:00Z", "2026-02-01T03:00:00Z"] });
    await run("undated", 3, 1, { at: [null] });
    await run("r0", 5, 0);
  }

  async function watch() {
    // In the middle: a season under way past one not begun, the plain next (three of them, alike but for name and id),
    // a watch with no day, and a last touch the log alone has.
    await show(sql, "tv-1", 4, { name: "Andor" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-1", 3, "watching", { started: "2026-02-10" });
    for (const [id, name] of [["tv-2", "Plain"], ["tv-12", "plain"], ["tv-13", "Plain"]]) {
      await show(sql, id, 3, { name });
      await season(sql, id, 1, "watched", { watched: "2026-01-20" });
    }
    await show(sql, "tv-3", 2, { name: "Undated" });
    await season(sql, "tv-3", 1, "watched", { watched: null });
    await show(sql, "tv-4", 5, { name: "Logged" });
    await season(sql, "tv-4", 1, "watched", { watched: "2026-01-03" });
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES ('tv-4-s1', '2026-03-03')`;
    // Waiting, and completed.
    await show(sql, "tv-5", 2, { name: "Severance", tmdbStatus: "Returning Series" });
    await season(sql, "tv-5", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-5", 2, "watched", { watched: "2026-02-15" });
    await show(sql, "tv-6", 2, { name: "Fleabag" });
    await season(sql, "tv-6", 1, "watched", { watched: "2026-03-01" });
    await season(sql, "tv-6", 2, "watched", { watched: "2026-04-10" });
    // On no tab: dropped, parked, not begun, with no season, removed; and every film.
    await show(sql, "tv-7", 3, { name: "Dropped", dropped: true });
    await season(sql, "tv-7", 1, "watched", { watched: "2026-01-01" });
    await show(sql, "tv-8", 3, { name: "Parked" });
    await season(sql, "tv-8", 1, "watched", { watched: "2026-06-06" });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('tv-8', 'tv', 'parked', '2026-06-07')`;
    await show(sql, "tv-9", 3, { name: "Not begun" });
    await show(sql, "tv-10", 0, { name: "No seasons" });
    await show(sql, "tv-11", 2, { name: "Removed", deleted: true });
    await season(sql, "tv-11", 1, "watched", { watched: "2026-07-07" });
    await film(sql, "movie-1", { name: "Twice", status: "watched", watched: ["2026-02-01", "2026-05-01"] });
    await film(sql, "movie-2", { name: "Dropped film", status: "dropped" });
    await film(sql, "movie-3", { name: "To watch", status: "to_watch" });
    await film(sql, "movie-4", { name: "Removed film", status: "watched", watched: ["2026-08-08"], deleted: true });
    await film(sql, "movie-5", { name: "Aardvark", status: "to_watch" });
    // Watched on a day only its status row has.
    await film(sql, "movie-6", { name: "No log" });
    await sql`INSERT INTO title_status (title_id, kind, status, watched_on) VALUES ('movie-6', 'movie', 'watched', '2026-02-20')`;
    await film(sql, "movie-7", { name: "Once", status: "watched", watched: ["2026-03-20"] });
    await film(sql, "movie-8", { name: "No status row" });

    // The next: a film past a dropped one, a parked show and a removed film, a title with no place after it; a show
    // with its season, plain and out of order; none, the rest being dropped; a film with no status row.
    await franchise("film", ["movie-1", "movie-2", "tv-8", "movie-4", "movie-3", "movie-5"]);
    await sql`UPDATE franchise_titles SET release_ordinal = NULL WHERE franchise_id = 'film' AND title_id = 'movie-5'`;
    await franchise("show", ["movie-6", "tv-2", "movie-3"]);
    await franchise("order", ["tv-1", "movie-6"]);
    await franchise("none-left", ["movie-1", "movie-2"]);
    await franchise("no-row", ["movie-8", "movie-1"]);
    await sql`UPDATE franchises SET name = 'Franchise twin' WHERE id IN ('none-left', 'no-row')`;
    await franchise("undated", ["tv-3", "movie-7"]);
    await sql`UPDATE watch_events SET watched_on = NULL WHERE title_id = 'movie-7'`;
    // Completed, waiting, and on no tab: one title, and none watched.
    await franchise("done", ["movie-1", "movie-6"]);
    await franchise("wait", ["movie-6", "tv-5"]);
    await franchise("solo", ["movie-6"]);
    await franchise("unwatched", ["movie-3", "tv-9"]);
  }

  beforeEach(async () => {
    await books();
    await comics();
    await watch();
  });

  const recorded = () => JSON.parse(readFileSync(FILE, "utf8")) as Recorded;

  it("the page with no sort named: each list's rows, whole and in order", async () => {
    expect(whole(await q.progressRows(USER))).toEqual(recorded().rows);
  });

  it.each(ORDERS)("by %s, %s: each list in its recorded order, and the same rows", async (sort, dir) => {
    const { rows, order } = recorded();
    const p = await q.progressRows(USER, sort, dir);
    expect(Object.fromEntries(LISTS.map((list) => [list, p[list].map(key)]))).toEqual(order[`${sort} ${dir}`]);
    expect(byKey(whole(p))).toEqual(byKey(rows));
  });
});
