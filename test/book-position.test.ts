// Task 1.9b (TASK-167): where you are in a book, against the TEST database. The position is a percent on
// `book_status.position_percent` (owner at the plan gate), set only on a book Reading or Listening, through
// `POST /api/progress/book/position`, whose `DELETE` takes it back. Words left is derived in `etl/views.sql`
// (`book_position`), never stored: word_count × (100 − percent) / 100, rounded. The position follows the start's
// rule: a finish clears it (a reread starts with none) and the finish's undo puts it back; switching between
// Reading and Listening, DNF and Park keep it. The browser half (AC-1) is test/e2e/book-position.spec.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let position: typeof import("../src/app/api/progress/book/position/route");
let progress: typeof import("../src/app/api/progress/book/route");
let q: typeof import("../src/db/book-status-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  position = await import("../src/app/api/progress/book/position/route");
  progress = await import("../src/app/api/progress/book/route");
  q = await import("../src/db/book-status-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES
    ('long', 'Long Book', 150000, 'stated'), ('odd', 'Odd Count', 100001, 'stated'),
    ('ear', 'Heard Book', 90000, 'stated'), ('next', 'Not Started', 80000, 'stated')`;
  await sql`INSERT INTO books (id, title) VALUES ('bare', 'No Word Count')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision) VALUES
    (${USER}, 'long', 'reading', '2026-11-20', 'exact'), (${USER}, 'odd', 'reading', '2026-11-20', 'exact'),
    (${USER}, 'bare', 'reading', '2026-11-20', 'exact'), (${USER}, 'ear', 'listening', '2026-11-20', 'exact')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'next', 'to_read')`;
});

const json = { "content-type": "application/json" };
/** The finish-date control's *Today*. */
const TODAY = { mode: "today" };
const setAt = (bookId: string, percent: unknown) =>
  position.POST(new Request("http://ledger.test/api/progress/book/position", {
    method: "POST", headers: json, body: JSON.stringify({ bookId, percent }),
  }));
const undoAt = (change: unknown) =>
  position.DELETE(new Request("http://ledger.test/api/progress/book/position", {
    method: "DELETE", headers: json, body: JSON.stringify({ change }),
  }));
const statusPost = (body: Record<string, unknown>) =>
  progress.POST(new Request("http://ledger.test/api/progress/book", { method: "POST", headers: json, body: JSON.stringify(body) }));
const statusDelete = (change: unknown) =>
  progress.DELETE(new Request("http://ledger.test/api/progress/book", { method: "DELETE", headers: json, body: JSON.stringify({ change }) }));

/** The stored percent, straight from the progress table. */
async function stored(bookId: string): Promise<number | null> {
  const [row] = await sql`SELECT position_percent FROM book_status WHERE user_id = ${USER} AND book_id = ${bookId}`;
  return row.position_percent;
}

/** What In flight reads for one book: its percent and words left. */
async function flying(bookId: string) {
  const row = (await q.booksInFlight(USER)).find((b) => b.id === bookId);
  return row ? { percent: row.position_percent, left: row.words_left } : undefined;
}

describe("words left, derived (book_position)", () => {
  it("is the share of the word count still to read, rounded, and nothing without a position", async () => {
    expect(await flying("long")).toEqual({ percent: null, left: null });
    await sql`UPDATE book_status SET position_percent = 40 WHERE book_id = 'long'`;
    await sql`UPDATE book_status SET position_percent = 33 WHERE book_id = 'odd'`;
    expect(await flying("long")).toEqual({ percent: 40, left: 90000 });
    // 100001 × 67 / 100 = 67000.67: rounded, never truncated.
    expect(await flying("odd")).toEqual({ percent: 33, left: 67001 });
    const [view] = await sql`SELECT words_left FROM book_position WHERE book_id = 'long'`;
    expect(view.words_left).toBe(90000);
  });

  it("has a percent and no words left for a book with no word count, and 0 left at 100%", async () => {
    await sql`UPDATE book_status SET position_percent = 40 WHERE book_id = 'bare'`;
    await sql`UPDATE book_status SET position_percent = 100 WHERE book_id = 'long'`;
    expect(await flying("bare")).toEqual({ percent: 40, left: null });
    expect(await flying("long")).toEqual({ percent: 100, left: 0 });
  });

  it("counts a listen the same way", async () => {
    await sql`UPDATE book_status SET position_percent = 75 WHERE book_id = 'ear'`;
    expect(await flying("ear")).toEqual({ percent: 75, left: 22500 });
  });

  it("is refused by the column outside 0–100", async () => {
    await expect(sql`UPDATE book_status SET position_percent = 101 WHERE book_id = 'long'`).rejects.toThrow(/position_percent/);
    await expect(sql`UPDATE book_status SET position_percent = -1 WHERE book_id = 'long'`).rejects.toThrow(/position_percent/);
  });
});

describe("POST /api/progress/book/position", () => {
  it("sets the percent, moves it, and In flight shows the words left each time (AC-1's arithmetic)", async () => {
    const first = await setAt("long", 40);
    expect(first.status).toBe(200);
    expect((await first.json()).change).toEqual({ bookId: "long", prior: null, percent: 40 });
    expect(await flying("long")).toEqual({ percent: 40, left: 90000 });

    const second = await setAt("long", 75);
    expect((await second.json()).change).toEqual({ bookId: "long", prior: 40, percent: 75 });
    expect(await flying("long")).toEqual({ percent: 75, left: 37500 });
  });

  it("clears it with null, and the row shows its word count again", async () => {
    await setAt("long", 40);
    const cleared = await setAt("long", null);
    expect((await cleared.json()).change).toEqual({ bookId: "long", prior: 40, percent: null });
    expect(await stored("long")).toBeNull();
    expect(await flying("long")).toEqual({ percent: null, left: null });
  });

  it("sets a listen's position too", async () => {
    expect((await setAt("ear", 50)).status).toBe(200);
    expect(await stored("ear")).toBe(50);
  });

  it("refuses anything but a whole number from 0 to 100, writing nothing", async () => {
    for (const bad of [101, -1, 40.5, "40", true, undefined]) {
      expect((await setAt("long", bad)).status, String(bad)).toBe(400);
    }
    expect(await stored("long")).toBeNull();
    expect((await setAt("", 40)).status).toBe(400);
  });

  it("refuses a book that isn't Reading or Listening (400) and a missing one (404)", async () => {
    const refused = await setAt("next", 40);
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toMatch(/reading or listening/);
    expect(await stored("next")).toBeNull();
    expect((await setAt("nobody", 40)).status).toBe(404);
  });

  it("is undone by DELETE, which puts the percent before back", async () => {
    await setAt("long", 40);
    const { change } = await (await setAt("long", 75)).json();
    expect((await undoAt(change)).status).toBe(200);
    expect(await stored("long")).toBe(40);
  });

  it("refuses an undo once the position has moved since (409), changing nothing", async () => {
    const { change } = await (await setAt("long", 40)).json();
    await setAt("long", 60);
    { const no = await undoAt(change); expect([no.status, await no.json()]).toEqual([409, { error: "The position has changed since." }]); }
    expect(await stored("long")).toBe(60);
    expect((await undoAt({ bookId: "long", prior: 40, percent: 400 })).status).toBe(400);
  });
});

describe("the position follows the read in progress (its start's rule)", () => {
  it("survives switching between Reading and Listening, DNF and Park", async () => {
    await setAt("long", 40);
    for (const status of ["listening", "reading", "dnf"]) {
      expect((await statusPost({ bookId: "long", status })).status, status).toBe(200);
      expect(await stored("long"), status).toBe(40);
    }
    await statusPost({ bookId: "long", status: "reading" });
    expect((await statusPost({ bookId: "long", status: "parked" })).status).toBe(200);
    expect(await stored("long")).toBe(40);
  });

  it("is cleared by a finish, and the finish's undo puts it back", async () => {
    await setAt("odd", 30);
    const done = await (await statusPost({ bookId: "odd", status: "read", finish: TODAY })).json();
    expect(done.ok).toBe(true);
    expect(done.change.prior.positionPercent).toBe(30);
    expect(await stored("odd")).toBeNull();
    expect((await statusDelete(done.change)).status).toBe(200);
    expect(await stored("odd")).toBe(30);
    expect(await flying("odd")).toEqual({ percent: 30, left: 70001 });
  });

  it("starts a reread with no position", async () => {
    await setAt("long", 75);
    await statusPost({ bookId: "long", status: "read", finish: TODAY });
    expect((await statusPost({ bookId: "long", status: "reading" })).status).toBe(200);
    expect(await stored("long")).toBeNull();
    expect(await flying("long")).toEqual({ percent: null, left: null });
  });

  it("answers a finish with no position as a null prior position", async () => {
    const done = await (await statusPost({ bookId: "ear", status: "read", finish: TODAY })).json();
    expect(done.change.prior.positionPercent).toBeNull();
    expect((await statusDelete(done.change)).status).toBe(200);
    expect(await stored("ear")).toBeNull();
  });

  it("leaves a position set after a switch alone when the switch is undone", async () => {
    await setAt("long", 40);
    const toEar = await (await statusPost({ bookId: "long", status: "listening" })).json();
    await setAt("long", 60);
    expect((await statusDelete(toEar.change)).status).toBe(200);
    expect(await stored("long")).toBe(60);
  });

  it("goes with the start when a start is undone: To read → Reading, a position, Undo, then Reading again has none", async () => {
    const started = await (await statusPost({ bookId: "next", status: "reading" })).json();
    await setAt("next", 40);
    expect((await statusDelete(started.change)).status).toBe(200);
    expect(await stored("next")).toBeNull();
    await statusPost({ bookId: "next", status: "reading" });
    expect(await flying("next")).toEqual({ percent: null, left: null });
  });

  it("goes with the start when the undo takes back a row it made but a note keeps it", async () => {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('new', 'No Row Yet', 50000, 'stated')`;
    const started = await (await statusPost({ bookId: "new", status: "reading" })).json();
    expect(started.change.prior).toBeNull();
    await setAt("new", 40);
    await sql`UPDATE book_status SET notes = 'kept' WHERE book_id = 'new'`;
    expect((await statusDelete(started.change)).status).toBe(200);
    const [row] = await sql`SELECT status, position_percent FROM book_status WHERE book_id = 'new'`;
    expect(row).toEqual({ status: "to_read", position_percent: null });
  });

  it("refuses a forged position in a status change's prior", async () => {
    await setAt("long", 40);
    const done = await (await statusPost({ bookId: "long", status: "read", finish: TODAY })).json();
    const forged = { ...done.change, prior: { ...done.change.prior, positionPercent: 250 } };
    expect((await statusDelete(forged)).status).toBe(400);
    expect(await stored("long")).toBeNull();
  });
});
