// Task 5.61, part 1 of 2 (TASK-300, D-253) against the TEST database: placing a list of books at once (`placeMany`), a
// drafted quarter accepted through POST /api/plan/draft, and its one undo (`undoPlaceMany`, DELETE). All of it or none:
// a book planned or started since is a 409 that names it. 5.63 (TASK-304) plans a series with the same write.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { PlacedMany } from "../src/db/plan-writes";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const Q1 = "2027-Q1";
const clock = vi.hoisted(() => ({ day: "2026-12-20" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

let sql: ReturnType<typeof testSql>;
let w: typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-writes");
let route: typeof import("../src/app/api/plan/draft/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  const url = requireTestUrl();
  sql = testSql();
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = url;
  w = {
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  route = await import("../src/app/api/plan/draft/route");
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  for (const id of ["a", "b", "c", "d", "e", "there", "deck0", "deck1", "deck2"]) await book(id, "to_read");
  await book("unlisted", "unlisted");
  await book("parked", "parked");
  await book("bare", null);
  await book("read", "read");
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at) VALUES
    (${USER}, 'there', ${Q1}, 1, NULL), (${USER}, 'deck0', 'on_deck', 1, '2026-11-01T12:00:00Z'),
    (${USER}, 'deck1', 'on_deck', 2, '2026-11-02T12:00:00Z'), (${USER}, 'deck2', 'on_deck', 3, NULL)`;
});

async function book(id: string, status: string | null) {
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${`Title ${id}`}, 50000, 'stated')`;
  if (status === null) return;
  await sql`INSERT INTO book_status (user_id, book_id, status, parked_on, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, ${status}, ${status === "parked" ? "2026-11-01" : null},
            ${status === "read" ? "2024-05-01" : null}, ${status === "read" ? "exact" : "none"})`;
  if (status === "read") {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, ${id}, '2024-05-01', 'exact', 'text')`;
  }
}

/** Everything the write or its undo could touch, whole rows. */
const everything = async () => JSON.stringify([
  await sql`SELECT * FROM reading_plan ORDER BY period, ordinal, book_id`,
  await sql`SELECT * FROM book_status ORDER BY book_id`,
  await sql`SELECT * FROM read_events ORDER BY id`,
  await sql`SELECT * FROM listen_queue ORDER BY book_id`,
]);
const inPeriod = async (period: string) => (await sql<{ r: string }[]>`
  SELECT ordinal || ':' || book_id || CASE WHEN reread THEN ':reread' ELSE '' END AS r
  FROM reading_plan WHERE period = ${period} ORDER BY ordinal`).map((x) => x.r);
const status = async (id: string) => (await sql<{ status: string }[]>`SELECT status FROM book_status WHERE book_id = ${id}`)[0]?.status ?? null;

const send = (method: "POST" | "DELETE", body: unknown) =>
  route[method](new Request("http://x/api/plan/draft", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
async function accept(ids: (string | { id: string; reread: boolean })[], period = Q1) {
  const res = await send("POST", { period, books: ids.map((b) => (typeof b === "string" ? { id: b } : b)) });
  return { status: res.status, json: await res.json() };
}
const undo = async (token: unknown) => (await send("DELETE", { undo: token })).status;

describe("the roadmap Check, accepting (AC-1)", () => {
  it("six books are six rows at the quarter's end in the order sent, the Unlisted one promoted; one Undo restores it all", async () => {
    const before = await everything();
    const { status: code, json } = await accept(["e", "unlisted", "a", "d", "b", "c"]);
    expect(code).toBe(200);
    expect(await inPeriod(Q1)).toEqual(["1:there", "2:e", "3:unlisted", "4:a", "5:d", "6:b", "7:c"]);
    expect(await status("unlisted")).toBe("to_read");
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });
});

describe("a mixed list (AC-5)", () => {
  const mixed = ["unlisted", "deck1", { id: "read", reread: true }, "parked", "bare", "deck0"];

  it("an Unlisted book, one On deck and a reread are all in the quarter, with a Parked one and one with no status", async () => {
    expect((await accept(mixed)).status).toBe(200);
    expect(await inPeriod(Q1)).toEqual(["1:there", "2:unlisted", "3:deck1", "4:read:reread", "5:parked", "6:bare", "7:deck0"]);
    expect(await inPeriod("on_deck")).toEqual(["1:deck2"]);
    expect(await Promise.all(["unlisted", "parked", "bare", "read"].map(status))).toEqual(["to_read", "to_read", "to_read", "read"]);
  });

  it("one Undo puts back the Unlisted status, the On deck places and dates, the Parked day, and no reread row", async () => {
    const before = await everything();
    const { json } = await accept(mixed);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });

  it("each book can have its own period, a bare year among them (5.63's split)", async () => {
    const before = await everything();
    const did = await w.placeMany(USER, [{ bookId: "a", period: Q1 }, { bookId: "deck0", period: "2027" }, { bookId: "b", period: "2027" }]);
    expect(await inPeriod(Q1)).toEqual(["1:there", "2:a"]);
    expect(await sql`SELECT book_id FROM reading_plan WHERE period = '2027' AND ordinal IS NULL ORDER BY 1`).toMatchObject([{ book_id: "b" }, { book_id: "deck0" }]);
    expect(await w.undoPlaceMany(USER, did)).toBe(true);
    expect(await everything()).toBe(before);
  });
});

describe("a Parked book the list didn't offer (5.63)", () => {
  it("with unpark off, one parked since is named and nothing is written, checked under the write's own locks", async () => {
    const before = await everything();
    await expect(w.placeMany(USER, [{ bookId: "a", period: Q1 }, { bookId: "parked", period: "2027" }], { unpark: false }))
      .rejects.toThrow("Title parked is parked. Nothing was added.");
    expect(await everything()).toBe(before);
  });
});

describe("what a book already had", () => {
  it("a Read book's On deck row from a read finished there stays: the reread gets a row of its own", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'read', 'on_deck', 4)`;
    const before = await everything();
    const { status: code, json } = await accept([{ id: "read", reread: true }]);
    expect(code).toBe(200);
    expect(await inPeriod(Q1)).toEqual(["1:there", "2:read:reread"]);
    expect(await inPeriod("on_deck")).toEqual(["1:deck0", "2:deck1", "3:deck2", "4:read"]);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });

  it("a planned reread On deck moves, and Undo puts it back", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'read', 'on_deck', 4, true)`;
    const before = await everything();
    const { json } = await accept([{ id: "read", reread: true }]);
    expect(await inPeriod("on_deck")).toEqual(["1:deck0", "2:deck1", "3:deck2"]);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });

  it("an Unlisted book with an earlier read goes back to Unlisted: that read isn't a change since", async () => {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, 'unlisted', '2020-01-01', 'exact', 'text')`;
    await sql`UPDATE book_status SET finished_on = '2020-01-01', finished_on_precision = 'exact' WHERE book_id = 'unlisted'`;
    const before = await everything();
    const { json } = await accept(["a", "unlisted"]);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });
});

describe("a book changed since the draft (AC-6)", () => {
  /** The list with `id` last, so the books before it were already good to write. */
  async function refused(id: string, now: string, reread = false) {
    const before = await everything();
    const { status: code, json } = await accept(["unlisted", "a", { id, reread }]);
    expect(code).toBe(409);
    expect(json).toMatchObject({ reason: "changed", books: [{ id, title: `Title ${id}`, now }] });
    expect(json.error).toContain(`Title ${id} ${now}`);
    expect(await everything()).toBe(before);
  }

  it("planned in another quarter, or in a year: a 409 that names it, and nothing is written", async () => {
    await w.placeInPlan(USER, "b", "2026-Q4");
    await refused("b", "is planned in Q4 2026 already");
    await w.placeInPlan(USER, "c", "2028");
    await refused("c", "is planned in 2028 already");
    await refused("there", "is planned in Q1 2027 already");
  });

  it("started, given up, read or removed since; a reread that isn't Read, or is planned", async () => {
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'b'`;
    await refused("b", "has been started");
    await sql`UPDATE book_status SET status = 'dnf' WHERE book_id = 'b'`;
    await refused("b", "is marked DNF");
    await refused("read", "has been read");
    await refused("c", "isn't Read now", true);
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'd'`;
    await refused("d", "isn't in your library now");
    await sql`INSERT INTO reading_plan (user_id, book_id, period, reread) VALUES (${USER}, 'read', '2028', true)`;
    await refused("read", "is planned in 2028 already", true);
  });

  it("names every one of them", async () => {
    const { json } = await accept(["there", "a", "read"]);
    expect(json.books.map((b: { id: string }) => b.id)).toEqual(["there", "read"]);
  });
});

describe("the undo refuses once something has changed, and changes nothing", () => {
  const cases: [string, () => Promise<unknown>][] = [
    ["a book moved on", () => w.planMove(USER, "a", Q1, "2026-Q4")],
    ["a book it gave a status is planned again", () => w.placeInPlan(USER, "unlisted", "2028")],
    ["a To read book was finished in the quarter", () => w.saveBookStatus(USER, { bookId: "a", status: "read", finish: { on: "2026-12-19", precision: "exact" } })],
    ["a To read book was given up", () => w.saveBookStatus(USER, { bookId: "a", status: "dnf" })],
    ["the Unlisted book was started", () => sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'unlisted'`],
    ["the Unlisted book has a read", () => sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, 'unlisted', '2026-12-19', 'exact', 'text')`],
    ["the book with no status was rated", () => sql`UPDATE book_status SET rating = 4 WHERE book_id = 'bare'`],
    ["the book with no status has a note", () => sql`UPDATE book_status SET notes = 'Start with the prologue' WHERE book_id = 'bare'`],
    ["the Parked book was queued to listen", () => sql`INSERT INTO listen_queue (book_id, position) VALUES ('parked', 1)`],
  ];
  for (const [name, change] of cases) {
    it(name, async () => {
      const { json } = await accept(["a", "unlisted", "parked", "bare", "deck0"]);
      await change();
      const before = await everything();
      expect(await undo(json.undo)).toBe(409);
      expect(await everything()).toBe(before);
    });
  }

  it("a token that names a status of a book it didn't place is refused", async () => {
    const did = await w.placeMany(USER, [{ bookId: "a", period: Q1 }]);
    const forged: PlacedMany = { ...did, statused: ["b"] };
    expect(await w.undoPlaceMany(USER, forged)).toBe(false);
    expect(await status("b")).toBe("to_read");
  });
});

describe("the route's 400s", () => {
  it("no books, a book twice, a year, or an undo it never answered", async () => {
    expect((await accept([])).status).toBe(400);
    expect((await accept(["a", "a"])).status).toBe(400);
    expect((await accept(["a"], "2027")).status).toBe(400);
    expect(await undo({ moves: [] })).toBe(400);
    expect(await inPeriod(Q1)).toEqual(["1:there"]);
  });

  it("a reread that is neither yes nor no", async () => {
    expect((await send("POST", { period: Q1, books: [{ id: "a", reread: "yes" }] })).status).toBe(400);
    expect(await inPeriod(Q1)).toEqual(["1:there"]);
  });
});
