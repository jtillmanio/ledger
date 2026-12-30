// Task 6.76 (TASK-363; AR-4, D-282) against the TEST database: a move on a book shelf, on a title shelf and in a
// quarter all take their new order from `moveTo` (src/lib/order.ts, its own tests in test/order.test.ts), and each
// list's undo is as it was: a shelf's puts the order back exactly and is refused once the shelf has changed; a
// quarter has no token, so its undo sends the book back to the place it had.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film } from "./watch-fixtures";

// The real function, watched.
vi.mock("@/lib/order", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/lib/order")>();
  return { ...real, moveTo: vi.fn(real.moveTo) };
});

const USER = "test-user";
const PERIOD = "2027-Q1";

const sql = testSql();
let w: typeof import("../src/db/book-shelf-writes")
  & typeof import("../src/db/plan-writes");
let tw: typeof import("../src/db/title-shelf-writes");
let moveTo: ReturnType<typeof vi.fn>;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-shelf-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  tw = await import("../src/db/title-shelf-writes");
  moveTo = vi.mocked((await import("../src/lib/order")).moveTo) as unknown as ReturnType<typeof vi.fn>;
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// a, b, c, d in that order on a book shelf and in 2027-Q1; the films m-1 to m-4 on a title shelf. The second of
// each is gone: soft-deleted on the shelves, no longer To read in the quarter.
beforeEach(async () => {
  await truncateAll(sql);
  await sql`TRUNCATE shelves CASCADE`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title) VALUES ('a', 'A'), ('b', 'B'), ('c', 'C'), ('d', 'D')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('books', 'Books', ${USER}, 'books'), ('films', 'Films', ${USER}, 'titles')`;
  await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('books', 'a', 1), ('books', 'b', 2), ('books', 'c', 3), ('books', 'd', 4)`;
  for (const id of ["m-1", "m-2", "m-3", "m-4"]) await film(sql, id, { name: id });
  await sql`INSERT INTO shelf_titles (shelf_id, title_id, ordinal) VALUES ('films', 'm-1', 1), ('films', 'm-2', 2), ('films', 'm-3', 3), ('films', 'm-4', 4)`;
  await sql`
    INSERT INTO book_status (user_id, book_id, status) VALUES
      (${USER}, 'a', 'to_read'), (${USER}, 'b', 'reading'), (${USER}, 'c', 'to_read'), (${USER}, 'd', 'to_read')`;
  await sql`
    INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
      (${USER}, 'a', ${PERIOD}, 1), (${USER}, 'b', ${PERIOD}, 2), (${USER}, 'c', ${PERIOD}, 3), (${USER}, 'd', ${PERIOD}, 4)`;
  moveTo.mockClear();
});

const removeB = async () => {
  await sql`UPDATE books SET deleted_at = now() WHERE id = 'b'`;
  await sql`UPDATE titles SET deleted_at = now() WHERE id = 'm-2'`;
};

const onShelf = async () => (await sql`SELECT book_id AS id, ordinal FROM shelf_books WHERE shelf_id = 'books' ORDER BY ordinal`)
  .map((r) => `${r.id}:${r.ordinal}`);
const onTitleShelf = async () => (await sql`SELECT title_id AS id, ordinal FROM shelf_titles WHERE shelf_id = 'films' ORDER BY ordinal`)
  .map((r) => `${r.id}:${r.ordinal}`);
const inQuarter = async () => (await sql`SELECT book_id AS id, ordinal FROM reading_plan WHERE period = ${PERIOD} ORDER BY ordinal`)
  .map((r) => `${r.id}:${r.ordinal}`);

describe("the three moves take their order from moveTo (AC-1)", () => {
  it("moveOnShelf: every row, and which books are live", async () => {
    await removeB();
    expect((await w.moveOnShelf(USER, "books", "d", 2))?.after).toEqual(["a", "b", "d", "c"]);
    expect(moveTo.mock.calls).toEqual([[["a", "b", "c", "d"], "d", 2, new Set(["a", "c", "d"])]]);
    expect(await onShelf()).toEqual(["a:1", "b:2", "d:3", "c:4"]);
  });

  it("moveOnTitleShelf: every row, and which titles are live", async () => {
    await removeB();
    expect((await tw.moveOnTitleShelf(USER, "films", "m-4", 2))?.after).toEqual(["m-1", "m-2", "m-4", "m-3"]);
    expect(moveTo.mock.calls).toEqual([[["m-1", "m-2", "m-3", "m-4"], "m-4", 2, new Set(["m-1", "m-3", "m-4"])]]);
    expect(await onTitleShelf()).toEqual(["m-1:1", "m-2:2", "m-4:3", "m-3:4"]);
  });

  it("moveInQuarter: every row counts, a book hidden from the tab too", async () => {
    expect(await w.moveInQuarter(USER, "d", PERIOD, 2)).toBe(2);
    expect(moveTo.mock.calls).toEqual([[["a", "b", "c", "d"], "d", 2]]);
    expect(await inQuarter()).toEqual(["a:1", "d:2", "b:3", "c:4"]);
  });

  it("a removed book or title can't be moved, and nothing is written", async () => {
    await removeB();
    expect(await w.moveOnShelf(USER, "books", "b", 1)).toBeNull();
    expect(await tw.moveOnTitleShelf(USER, "films", "m-2", 1)).toBeNull();
    expect(await onShelf()).toEqual(["a:1", "b:2", "c:3", "d:4"]);
    expect(await onTitleShelf()).toEqual(["m-1:1", "m-2:2", "m-3:3", "m-4:4"]);
  });
});

describe("a move's undo (AC-2)", () => {
  it("a book shelf's puts the order back exactly, and is refused once the shelf has changed", async () => {
    await removeB();
    const move = (await w.moveOnShelf(USER, "books", "d", 1))!;
    expect(await onShelf()).toEqual(["d:1", "a:2", "b:3", "c:4"]);
    expect(await w.undoShelfMove(USER, move)).toBe(true);
    expect(await onShelf()).toEqual(["a:1", "b:2", "c:3", "d:4"]);

    const again = (await w.moveOnShelf(USER, "books", "d", 1))!;
    await w.moveOnShelf(USER, "books", "a", 3);
    expect(await w.undoShelfMove(USER, again)).toBe(false);
    expect(await onShelf()).toEqual(["d:1", "b:2", "c:3", "a:4"]);
  });

  it("a title shelf's puts the order back exactly, and is refused once the shelf has changed", async () => {
    await removeB();
    const move = (await tw.moveOnTitleShelf(USER, "films", "m-4", 1))!;
    expect(await onTitleShelf()).toEqual(["m-4:1", "m-1:2", "m-2:3", "m-3:4"]);
    expect(await tw.undoTitleShelfMove(USER, move)).toBe(true);
    expect(await onTitleShelf()).toEqual(["m-1:1", "m-2:2", "m-3:3", "m-4:4"]);

    const again = (await tw.moveOnTitleShelf(USER, "films", "m-4", 1))!;
    await tw.moveOnTitleShelf(USER, "films", "m-1", 3);
    expect(await tw.undoTitleShelfMove(USER, again)).toBe(false);
    expect(await onTitleShelf()).toEqual(["m-4:1", "m-2:2", "m-3:3", "m-1:4"]);
  });

  it.each([["a", 1, 4], ["d", 4, 1], ["b", 2, 3], ["c", 3, 1]])(
    "a quarter's sends %s back to place %i from %i, and the order is exactly as it was", async (id, from, to) => {
      expect(await w.moveInQuarter(USER, id, PERIOD, to)).toBe(to);
      expect(await inQuarter()).toContain(`${id}:${to}`);
      expect(await w.moveInQuarter(USER, id, PERIOD, from)).toBe(from);
      expect(await inQuarter()).toEqual(["a:1", "b:2", "c:3", "d:4"]);
    });

  it("a quarter's is refused once the book has left the quarter, and still lands once another book has moved", async () => {
    await w.moveInQuarter(USER, "d", PERIOD, 1);
    await w.moveInQuarter(USER, "a", PERIOD, 4); // d, b, c, a
    expect(await w.moveInQuarter(USER, "d", PERIOD, 4)).toBe(4); // d's undo
    expect(await inQuarter()).toEqual(["b:1", "c:2", "a:3", "d:4"]);

    await w.moveInQuarter(USER, "d", PERIOD, 1);
    await w.takeOutOfPlan(USER, "d", PERIOD);
    expect(await w.moveInQuarter(USER, "d", PERIOD, 4)).toBeNull();
    expect(await inQuarter()).toEqual(["b:1", "c:2", "a:3"]);
  });
});
