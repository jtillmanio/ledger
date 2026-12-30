// Task 5.33, part 1 of 2 (TASK-207, D-210 amending D-37, F-18) against the TEST database: On deck is
// one ordered list, kept as a quarter's is. A book put On deck joins its end through every way in (the
// plan helpers, the add flow, 2.3's move, 2.7's overage move), one that leaves closes the gap (Someday,
// a year, parking), each undo puts every book back at its exact ordinal, `PATCH /api/plan` reorders it,
// and every reader that lists On deck reads that order. The migration's up → down → up, and the
// starting order it gives books already On deck, are test/on-deck-rank-migration.test.ts. The Up next
// screen's reorder is TASK-208's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const CHECK = "23514";

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// 2027 is a whole year's capacity while today is in 2026 (task 5.21), so the overage below is fixed.
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-06-15" }));

const sql = testSql();
let w: typeof import("../src/db/book-add-undo")
  & typeof import("../src/db/book-add-writes")
  & typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/book-status-queries")
  & typeof import("../src/db/library-queries")
  & typeof import("../src/db/plan-pick-queries");
let planRoute: typeof import("../src/app/api/plan/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-add-undo")),
    ...(await import("../src/db/book-add-writes")),
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/book-status-queries")),
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/plan-pick-queries")),
  };
  planRoute = await import("../src/app/api/plan/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

/** Titles run against the ids, so title order (a, b, c → Alpha, Beta, Gamma) is never rank order by accident. */
const BOOKS: [id: string, title: string][] = [
  ["a", "Alpha"], ["b", "Beta"], ["c", "Gamma"], ["d", "Delta"], ["e", "Epsilon"], ["x", "Xi"], ["y", "Ypsilon"],
];

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  for (const [id, title] of BOOKS) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${title}, 100000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  }
});

/** On deck's books in order, as `id:ordinal`. */
const deck = async () => (await sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = 'on_deck'
                                    ORDER BY ordinal, book_id`).map((r) => `${r.book_id}:${r.ordinal}`);

/** Every plan row, as `period:id@ordinal`, in a stable order. */
const planRows = async () => (await sql<{ r: string }[]>`
  SELECT period || ':' || book_id || '@' || COALESCE(ordinal::text, '-') AS r
  FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`).map((x) => x.r);

/** Put each book On deck in turn, through the helper every way in uses. */
async function putOnDeck(...ids: string[]) {
  for (const id of ids) expect(await w.placeInPlan(USER, id, "on_deck")).toBe(true);
}

/** The Postgres error code a statement fails with. */
async function code(statement: Promise<unknown>) {
  try {
    await statement;
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "ok";
}

const patch = (body: unknown) => planRoute.PATCH(new Request("http://ledger.test/api/plan", {
  method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
}));

describe("the roadmap Check's npm test half (AC-1)", () => {
  it("three books put On deck in turn hold 1-3; the third to first keeps 1-3 in the new order", async () => {
    await putOnDeck("a", "b", "c");
    expect(await deck()).toEqual(["a:1", "b:2", "c:3"]);
    expect(await w.moveInQuarter(USER, "c", "on_deck", 1)).toBe(1);
    expect(await deck()).toEqual(["c:1", "a:2", "b:3"]);
  });

  it("the second into 2027-Q1 leaves On deck at 1-2; Undo puts it back second", async () => {
    await putOnDeck("a", "b", "c");
    const move = await w.planMove(USER, "b", "on_deck", "2027-Q1");
    expect(move).toMatchObject({ placed: true, prior: [{ period: "on_deck", ordinal: 2 }] });
    expect(await deck()).toEqual(["a:1", "c:2"]);
    expect(await planRows()).toContain("2027-Q1:b@1");
    expect(await w.undoPlanMove(USER, move!)).toBe(true);
    expect(await deck()).toEqual(["a:1", "b:2", "c:3"]);
    expect(await planRows()).not.toContain("2027-Q1:b@1");
  });

  it("a bare-year row with an ordinal is still refused, and so is On deck or a quarter with none", async () => {
    expect(await code(sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', '2027', 1)`)).toBe(CHECK);
    expect(await code(sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', 'on_deck', NULL)`)).toBe(CHECK);
    expect(await code(sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', '2027-Q1', NULL)`)).toBe(CHECK);
    expect(await code(sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', 'on_deck', 1)`)).toBe("ok");
  });

  it("onDeck returns rank order, each row with its ordinal", async () => {
    await putOnDeck("c", "a", "b");
    const { rows, total } = await q.onDeck(USER, 10);
    expect(total).toBe(3);
    expect(rows.map((r) => [r.id, r.ordinal])).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });
});

describe("every way in joins the end, every way out closes the gap, each undo exact (AC-3)", () => {
  it("the add flow with destination On deck gives the new book 3; its undo closes up again", async () => {
    await putOnDeck("a", "b");
    await sql`DELETE FROM book_status WHERE book_id = 'd'`;
    const done = await w.addBook(USER, { use: "d" }, { kind: "on_deck" });
    expect(done).toMatchObject({ ok: true, bookId: "d" });
    expect(await deck()).toEqual(["a:1", "b:2", "d:3"]);
    expect(await w.undoAddBooks(USER, done as import("../src/db/book-add-writes").AddedEntry)).toBe(true);
    expect(await deck()).toEqual(["a:1", "b:2"]);
  });

  it("planMove from 2027-Q1 gives the book 3, and 2027-Q1 closes up; its undo puts both back", async () => {
    await putOnDeck("a", "b");
    await w.placeInPlan(USER, "x", "2027-Q1");
    await w.placeInPlan(USER, "d", "2027-Q1");
    const before = await planRows();
    const move = await w.planMove(USER, "x", "2027-Q1", "on_deck");
    expect(await deck()).toEqual(["a:1", "b:2", "x:3"]);
    expect(await planRows()).toContain("2027-Q1:d@1");
    expect(await w.undoPlanMove(USER, move!)).toBe(true);
    expect(await planRows()).toEqual(before);
  });

  it("2.7's overage move to On deck gives the books past the rule 3 on, in the year's order; one undo puts them back", async () => {
    // Against a quarter of 759,656 words: 2027-Q1 holds x 700k then y 200k, 2027-Q2 e 700k then d 200k,
    // so y and d are past the rule.
    await sql`UPDATE books SET word_count = 700000 WHERE id IN ('x', 'e')`;
    await sql`UPDATE books SET word_count = 200000 WHERE id IN ('y', 'd')`;
    await putOnDeck("a", "b");
    for (const [id, period] of [["x", "2027-Q1"], ["y", "2027-Q1"], ["e", "2027-Q2"], ["d", "2027-Q2"]]) {
      await w.placeInPlan(USER, id, period);
    }
    const before = await planRows();
    const moves = await w.moveOverage(USER, 2027, "on_deck");
    expect(moves.map((m) => m.bookId)).toEqual(["y", "d"]);
    expect(await deck()).toEqual(["a:1", "b:2", "y:3", "d:4"]);
    expect(await w.undoPlanMoves(USER, moves)).toBe(true);
    expect(await planRows()).toEqual(before);
  });

  it.each([
    ["Someday", "someday"],
    ["2027", "2027"],
  ])("taking the 1st to %s leaves On deck at 1-N; its undo puts it back first", async (_name, to) => {
    await putOnDeck("a", "b", "c");
    const before = await planRows();
    const move = await w.planMove(USER, "a", "on_deck", to);
    expect(await deck()).toEqual(["b:1", "c:2"]);
    expect(await w.undoPlanMove(USER, move!)).toBe(true);
    expect(await planRows()).toEqual(before);
  });

  it("parking the 1st leaves On deck at 1-N; its undo puts it back first", async () => {
    await putOnDeck("a", "b", "c");
    const before = await planRows();
    const change = await w.saveBookStatus(USER, { bookId: "a", status: "parked" });
    expect(change).not.toBeNull();
    expect(await deck()).toEqual(["b:1", "c:2"]);
    expect(await w.undoBookStatus(USER, change!)).toBe(true);
    expect(await planRows()).toEqual(before);
  });
});

describe("PATCH /api/plan reorders On deck (AC-4)", () => {
  it("{ period: on_deck, to: 1 } moves the book to first and answers its new ordinal", async () => {
    await putOnDeck("a", "b", "c");
    const res = await patch({ bookId: "c", period: "on_deck", to: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ordinal: 1 });
    expect(await deck()).toEqual(["c:1", "a:2", "b:3"]);
  });

  it("answers 404 for a book that isn't On deck, writing nothing", async () => {
    await putOnDeck("a", "b");
    await w.placeInPlan(USER, "x", "2027-Q1");
    const before = await planRows();
    expect((await patch({ bookId: "x", period: "on_deck", to: 1 })).status).toBe(404);
    expect(await planRows()).toEqual(before);
  });

  it("answers 400 for a bare year", async () => {
    await w.placeInPlan(USER, "a", "2027");
    expect((await patch({ bookId: "a", period: "2027", to: 1 })).status).toBe(400);
  });

  it("two concurrent reorders never leave a duplicate or missing ordinal", async () => {
    await putOnDeck("a", "b", "c", "d", "e");
    for (let round = 0; round < 5; round++) {
      const results = await Promise.all([
        patch({ bookId: "e", period: "on_deck", to: 1 }),
        patch({ bookId: "a", period: "on_deck", to: 5 }),
        w.moveInQuarter(USER, "c", "on_deck", 2),
      ]);
      expect(results.slice(0, 2).map((r) => (r as Response).status)).toEqual([200, 200]);
      const ordinals = (await deck()).map((r) => Number(r.split(":")[1]));
      expect(ordinals).toEqual([1, 2, 3, 4, 5]);
      expect(new Set((await deck()).map((r) => r.split(":")[0])).size).toBe(5);
    }
  });
});

describe("every reader lists On deck in rank order (AC-5)", () => {
  // Ranked c, a, b: by title they would read a (Alpha), b (Beta), c (Gamma).
  beforeEach(async () => {
    await putOnDeck("c", "a", "b");
  });

  it("onDeck", async () => {
    expect((await q.onDeck(USER, 10)).rows.map((r) => r.id)).toEqual(["c", "a", "b"]);
  });

  it("booksUpNext's On deck rows", async () => {
    const { planned } = await q.booksUpNext(USER);
    expect(planned.filter((b) => b.level === "on_deck").map((b) => [b.id, b.ordinal])).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });

  it("the suggestions' On deck group", async () => {
    const rows = (await q.planSuggestionViews(USER, "2027-Q1", "2026-06-15")).byReason;
    expect(rows.filter((r) => r.reason === "on_deck").map((r) => r.id)).toEqual(["c", "a", "b"]);
  });

  it("the Library's sort=plan, either way, Someday still after On deck", async () => {
    const ids = async (dir: "asc" | "desc") =>
      (await q.listBooks(USER, { sort: "plan", dir, status: "to_read" })).map((r) => r.id);
    expect(await ids("asc")).toEqual(["c", "a", "b", "d", "e", "x", "y"]);
    expect(await ids("desc")).toEqual(["y", "x", "e", "d", "b", "a", "c"]);
  });
});
