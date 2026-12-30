// Task 2.2 (F-22, D-37, D-40, D-65, D-85): the books dashboard's five slots, read
// against the TEST database. The dashboard passes this year and the current quarter
// in (from the Eastern day), so these fix both: 2026 and 2026-Q4.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { quarterAfter, quarterOf } from "../src/lib/plan-open";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// The status control and Start read the router: the component renders below draw them outside an app.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/books",
}));

const sql = testSql();
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/book-status-queries")
  & typeof import("../src/db/follow-queries")
  & typeof import("../src/db/plan-queries")
  & typeof import("../src/db/shared-queries");
let planRoute: typeof import("../src/app/api/plan/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/book-status-queries")),
    ...(await import("../src/db/follow-queries")),
    ...(await import("../src/db/plan-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  planRoute = await import("../src/app/api/plan/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('a', 'Author A'), ('b', 'Author B'), ('c', 'Author C'), ('d', 'Author D'), ('e', 'Author E')`;
});

type Book = { id: string; author?: string; words?: number | null; pages?: number | null };

async function books(...list: Book[]) {
  for (const b of list) {
    await sql`INSERT INTO books (id, title, author_id, word_count, word_count_source, page_count)
      VALUES (${b.id}, ${"Title " + b.id}, ${b.author ?? null}, ${b.words ?? null},
              ${b.words == null ? null : "stated"}, ${b.pages ?? null})`;
  }
}

async function status(id: string, s: string, started: string | null = null) {
  await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
    VALUES (${USER}, ${id}, ${s}, ${started}, ${started ? "exact" : "none"})`;
}

async function plan(id: string, period: string, ordinal: number | null) {
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
}

/** A finished read in the log, with its status `read`. `on` null is an undated read. */
async function read(id: string, on: string | null, opts: { format?: "text" | "audio"; started?: string | null; precision?: "exact" | "approximate" } = {}) {
  const precision = on === null ? "none" : (opts.precision ?? "exact");
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision, format)
    VALUES (${USER}, ${id}, ${on}, ${precision}, ${opts.started ?? null}, ${opts.started ? "exact" : "none"}, ${opts.format ?? "text"})`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, 'read', ${on}, ${precision})
    ON CONFLICT (user_id, book_id) DO UPDATE SET status = 'read', finished_on = EXCLUDED.finished_on,
      finished_on_precision = EXCLUDED.finished_on_precision`;
}

describe("Now: the book in hand (AC-2)", () => {
  it("the hero is the most recently started of Reading and Listening; a Listening one says so", async () => {
    await books({ id: "r" }, { id: "l" });
    await status("r", "reading", "2026-10-01");
    await status("l", "listening", "2026-10-20");
    const hand = await q.booksInHand(USER);
    expect(hand.map((b) => [b.id, b.status])).toEqual([["l", "listening"], ["r", "reading"]]);
  });

  it("started the same day, Reading comes before Listening; an undated start is last", async () => {
    await books({ id: "l" }, { id: "r" }, { id: "u" });
    await status("l", "listening", "2026-10-20");
    await status("r", "reading", "2026-10-20");
    await status("u", "reading", null);
    expect((await q.booksInHand(USER)).map((b) => b.id)).toEqual(["r", "l", "u"]);
  });

  it("carries its words: the stated count, else pages at your words per page, else null", async () => {
    await books({ id: "s", words: 90_000, pages: 300 }, { id: "p", pages: 400 }, { id: "n" });
    await status("s", "reading", "2026-10-03");
    await status("p", "reading", "2026-10-02");
    await status("n", "reading", "2026-10-01");
    const hand = await q.booksInHand(USER);
    expect(hand.map((b) => [b.id, b.words])).toEqual([["s", 90_000], ["p", 400 * 275], ["n", null]]);
  });

  it("is empty with nothing in progress; To read, Read and DNF aren't in hand", async () => {
    await books({ id: "t" }, { id: "x" }, { id: "d" });
    await status("t", "to_read");
    await status("d", "dnf");
    await read("x", "2026-10-01");
    expect(await q.booksInHand(USER)).toEqual([]);
  });
});

describe("Up next in Qn and the offer (AC-2, AC-1)", () => {
  beforeEach(async () => {
    await books({ id: "q1", words: 92_000 }, { id: "q2", words: 30_000 }, { id: "q3", words: 144_000 });
    await status("q1", "to_read");
    await read("q2", "2026-10-05");
    await status("q3", "to_read");
    await plan("q1", "2026-Q4", 1);
    await plan("q2", "2026-Q4", 2);
    await plan("q3", "2026-Q4", 3);
  });

  it("ordinals 1, 2 (read) and 3: the shelf is 1 then 3", async () => {
    expect((await q.quarterShelf(USER, "2026-Q4")).map((b) => [b.id, b.ordinal])).toEqual([["q1", 1], ["q3", 3]]);
  });

  it("the offer is the lowest-ordinal book still to read, skipping a read one", async () => {
    await sql`UPDATE book_status SET status = 'read' WHERE book_id = 'q1'`;
    const shelf = await q.quarterShelf(USER, "2026-Q4");
    expect(shelf[0].id).toBe("q3");
  });

  it("another quarter's books, and a reading one, aren't on this quarter's shelf", async () => {
    await books({ id: "other" }, { id: "inhand" });
    await status("other", "to_read");
    await status("inhand", "reading", "2026-10-01");
    await plan("other", "2027-Q1", 1);
    await plan("inhand", "2026-Q4", 4);
    expect((await q.quarterShelf(USER, "2026-Q4")).map((b) => b.id)).toEqual(["q1", "q3"]);
  });
});

describe("Between books offers a reread (task 5.32, AC-2)", () => {
  /** `first`, Read and planned first as a reread, then a book to read; `first` is also next in a followed series' reread pass. */
  beforeEach(async () => {
    await sql`INSERT INTO book_series (id, name) VALUES ('s', 'Saga')`;
    await books({ id: "first", author: "a", words: 92_000, pages: 304 }, { id: "second", author: "b", words: 72_000, pages: 336 });
    await read("first", "2025-05-01");
    await status("second", "to_read");
    await sql`UPDATE books SET series_id = 's', series_position = 1 WHERE id = 'first'`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'first', '2026-Q4', 1, true)`;
    await plan("second", "2026-Q4", 2);
    await sql`INSERT INTO series_follows (user_id, series_id, state, reread_from) VALUES (${USER}, 's', 'reading', '2026-11-01')`;
  });

  it("the shelf's first is the reread, and Or keep going never lists it again", async () => {
    expect((await q.quarterShelf(USER, "2026-Q4")).map((b) => [b.id, b.reread])).toEqual([["first", true], ["second", false]]);
    expect((await q.keepGoing(USER, "2026-Q4", 3)).map((r) => r.id)).toEqual([]);
    // In a quarter it isn't planned in, it is offered: the row above is the plan's doing.
    expect((await q.keepGoing(USER, "2027-Q1", 3)).map((r) => r.id)).toEqual(["first"]);
  });

  it("the offer and the shelf's card tag it Reread; the book to read beside it has no tag", async () => {
    const { default: BetweenBooks } = await import("../src/components/BetweenBooks");
    const { default: PlanShelf } = await import("../src/components/PlanShelf");
    const rows = await q.quarterShelf(USER, "2026-Q4");
    const offered = async (offer: (typeof rows)[number]) =>
      (await draw((c) => c(BetweenBooks, { last: null, offer, quarter: "Q4", today: "2026-11-20" }))).querySelector(".offer-body")!;
    expect((await offered(rows[0])).querySelector(".bdg.dn")?.textContent).toBe("Reread");
    expect((await offered(rows[0])).querySelector(".offer-title")?.textContent).toBe("Title first");
    expect((await offered(rows[1])).querySelector(".bdg")).toBeNull();

    const cards = [...(await draw((c) => c(PlanShelf, { rows, period: "2026-Q4", quarter: "Q4" }))).querySelectorAll("li.card")];
    expect(cards.map((c) => c.querySelector(".bdg.dn")?.textContent ?? null)).toEqual(["Reread", null]);
    // The link is still named by the title alone.
    expect(cards[0].querySelector(".card-link")?.textContent).toBe("Title first");
  });

  it("Status' quarter row tags it and its control starts from Read, the book to read's from To read", async () => {
    const { default: PlanQuarter } = await import("../src/components/PlanQuarter");
    const rows = (await q.booksUpNext(USER)).planned.map((b) => ({ ...b, ordinal: b.ordinal! }));
    const doc = await draw((c) => c(PlanQuarter, { period: "2026-Q4", rows }));
    const drawn = [...doc.querySelectorAll("li")].map((li) => [
      li.querySelector(".plan-reread")?.textContent ?? null,
      [...li.querySelectorAll("button")].map((b) => b.textContent ?? "").find((t) => t.startsWith("Status: ")),
    ]);
    expect(drawn).toEqual([["Reread", "Status: read May 2025"], [null, "Status: to read"]]);
  });
});

describe("This quarter: the strip's total is 2.1's figure (AC-1)", () => {
  it("its blocks are the quarter's counted books in order, and their words sum to planCapacity's", async () => {
    await books(
      { id: "q1", words: 92_000 }, { id: "q2", words: 30_000 }, { id: "q3", pages: 400 },
      { id: "q4" }, { id: "lis", words: 80_000 }, { id: "deck", words: 50_000 }, { id: "dnf", words: 70_000 },
    );
    await read("q1", "2026-10-02");
    await status("q2", "reading", "2026-10-10");
    await status("q3", "to_read");
    await status("q4", "to_read"); // no word count and no pages: a book, in no word total
    await read("lis", "2026-10-03", { format: "audio" }); // a listen runs beside the budget (D-112)
    await status("deck", "to_read");
    await status("dnf", "dnf");
    for (const [id, o] of [["q1", 1], ["q2", 2], ["q3", 3], ["q4", 4], ["lis", 5], ["dnf", 6]] as const) await plan(id, "2026-Q4", o);
    await plan("deck", "on_deck", 1);

    const blocks = await q.quarterBlocks(USER, "2026-Q4");
    expect(blocks.map((b) => [b.id, b.words, b.status])).toEqual([
      ["q1", 92_000, "read"], ["q2", 30_000, "reading"], ["q3", 400 * 275, "to_read"],
    ]);
    // A stated count is not an estimate; a count from pages is (the strip dots its edge).
    expect(blocks.map((b) => [b.id, b.estimated])).toEqual([["q1", false], ["q2", false], ["q3", true]]);
    const { quarters } = await q.planCapacity(USER, 2026);
    expect(blocks.reduce((n, b) => n + b.words, 0)).toBe(quarters[3].plannedWords);
    expect(quarters[3].plannedWords).toBe(92_000 + 30_000 + 110_000);
  });
});

describe("On deck", () => {
  it("lists the To read books with no year, in their rank (task 5.33), up to the limit, with the whole count", async () => {
    await books({ id: "c" }, { id: "a" }, { id: "b" }, { id: "read" }, { id: "q" });
    for (const id of ["c", "a", "b", "q"]) await status(id, "to_read");
    await read("read", "2026-01-01");
    for (const [i, id] of ["c", "read", "a", "b"].entries()) await plan(id, "on_deck", i + 1);
    await plan("q", "2026-Q4", 1);
    const deck = await q.onDeck(USER, 2);
    expect(deck.rows.map((b) => b.id)).toEqual(["c", "a"]);
    expect(deck.total).toBe(3);
  });
});

describe("The book's place: universe, series and number (task 2.2j, D-134)", () => {
  // truncateAll leaves the universes (and series are cleared by the books' cascade).
  beforeEach(async () => {
    await sql`TRUNCATE book_universes CASCADE`;
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('mistborn', 'Mistborn', 'a')`;
    await books({ id: "alloy", author: "a" }, { id: "plain", author: "b" }, { id: "series-only", author: "c" });
    await sql`UPDATE books SET series_id = 'mistborn', series_position = 4, universe_id = 'cosmere' WHERE id = 'alloy'`;
    await sql`UPDATE books SET series_id = 'mistborn', series_position = 1 WHERE id = 'series-only'`;
    for (const id of ["alloy", "plain", "series-only"]) await status(id, "to_read");
  });

  const place = (b: { universe: string | null; series: string | null; series_position: number | null }) =>
    [b.universe, b.series, b.series_position];

  it("onDeck returns each book's universe name, series and position; null where it has none", async () => {
    for (const [i, id] of ["alloy", "plain", "series-only"].entries()) await plan(id, "on_deck", i + 1);
    const rows = (await q.onDeck(USER, 10)).rows;
    expect(Object.fromEntries(rows.map((b) => [b.id, place(b)]))).toEqual({
      alloy: ["Cosmere", "Mistborn", 4],
      plain: [null, null, null],
      "series-only": [null, "Mistborn", 1],
    });
  });

  it("quarterShelf returns the same three fields for the quarter's books", async () => {
    await plan("alloy", "2026-Q4", 1);
    await plan("plain", "2026-Q4", 2);
    await plan("series-only", "2026-Q4", 3);
    const rows = await q.quarterShelf(USER, "2026-Q4");
    expect(rows.map((b) => [b.id, ...place(b)])).toEqual([
      ["alloy", "Cosmere", "Mistborn", 4],
      ["plain", null, null, null],
      ["series-only", null, "Mistborn", 1],
    ]);
  });

  it("one row per book: a universe join never doubles a row", async () => {
    await plan("alloy", "on_deck", 1);
    await plan("plain", "on_deck", 2);
    const deck = await q.onDeck(USER, 10);
    expect(deck.rows).toHaveLength(2);
    expect(deck.total).toBe(2);
  });
});

describe("Between books: the last finish (AC-1)", () => {
  it("is the latest dated read, with its start and the days it took", async () => {
    await books({ id: "old", pages: 100 }, { id: "new", pages: 245 }, { id: "undated" });
    await read("old", "2026-09-01");
    await read("new", "2026-11-01", { started: "2026-10-23" });
    await read("undated", null);
    const last = await q.lastFinish(USER);
    expect(last).toMatchObject({ id: "new", pages: 245, finished_on: "2026-11-01", finished_on_precision: "exact", days_taken: 9 });
  });

  it("with only undated reads, it is the latest of those, and says no date", async () => {
    await books({ id: "u1" }, { id: "u2" });
    await read("u1", null);
    await read("u2", null);
    expect(await q.lastFinish(USER)).toMatchObject({ id: "u2", finished_on: null, finished_on_precision: "none", days_taken: null });
  });

  it("a read status with no log row counts, as it does in book_reads", async () => {
    await books({ id: "legacy" });
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${USER}, 'legacy', 'read', '2025-07-01', 'approximate')`;
    expect(await q.lastFinish(USER)).toMatchObject({ id: "legacy", finished_on: "2025-07-01", finished_on_precision: "approximate" });
  });

  it("is null with nothing ever finished; a DNF isn't a finish", async () => {
    await books({ id: "d" });
    await status("d", "dnf");
    expect(await q.lastFinish(USER)).toBeNull();
  });
});

describe("2026 so far: three counts, all this year (AC-3)", () => {
  it("3 text reads and 1 listen by 3 new authors: 4 books, 1 listened, pages summed, 3 new authors", async () => {
    await books(
      { id: "a1", author: "a", pages: 300 }, { id: "a2", author: "a", pages: 200 },
      { id: "b1", author: "b", pages: 150 }, { id: "c1", author: "c", pages: 400 },
      { id: "d1", author: "d", pages: 999 }, { id: "e1", author: "e", pages: 888 },
    );
    await read("a1", "2026-02-01");
    await read("a2", "2026-05-01");
    await read("b1", "2026-07-01", { precision: "approximate" });
    await read("c1", "2026-10-01", { format: "audio" });
    await read("d1", "2025-12-31"); // another year: counts nothing
    await read("e1", "2027-01-01"); // another year: counts nothing
    expect(await q.yearSoFar(USER, 2026)).toEqual({ books: 4, listened: 1, pages: 300 + 200 + 150 + 400, newAuthors: 3 });
  });

  it("an author read before this year, or with an undated read, isn't new; a reread counts again", async () => {
    await books({ id: "a0", author: "a" }, { id: "a1", author: "a", pages: 10 }, { id: "b0", author: "b" },
      { id: "b1", author: "b", pages: 20 }, { id: "c1", author: "c", pages: 30 });
    await read("a0", "2024-03-01");
    await read("a1", "2026-03-01");
    await read("b0", null);
    await read("b1", "2026-04-01");
    await read("c1", "2026-05-01");
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'c1', '2026-09-01', 'exact')`;
    expect(await q.yearSoFar(USER, 2026)).toEqual({ books: 4, listened: 0, pages: 10 + 20 + 30 + 30, newAuthors: 1 });
  });

  it("a year with no reads is three zeros", async () => {
    expect(await q.yearSoFar(USER, 2026)).toEqual({ books: 0, listened: 0, pages: 0, newAuthors: 0 });
  });
});

describe("Plan on an On deck row: POST /api/plan (task 2.2, Q3)", () => {
  const post = (body: unknown) => planRoute.POST(new Request("http://test/api/plan", { method: "POST", body: JSON.stringify(body) }));
  const rows = () => sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`;

  beforeEach(async () => {
    await books({ id: "q1" }, { id: "q2" }, { id: "deck" });
    for (const id of ["q1", "q2", "deck"]) await status(id, "to_read");
    await plan("q1", "2026-Q4", 1);
    await plan("q2", "2026-Q4", 2);
    await plan("deck", "on_deck", 1);
  });

  it("moves the book from On deck to the end of the quarter, and answers its place", async () => {
    const res = await post({ bookId: "deck", from: "on_deck", to: "2026-Q4" });
    expect(res.status).toBe(200);
    // Task 2.3: the answer carries the move, which is what its undo sends back.
    expect(await res.json()).toEqual({
      ok: true, move: { bookId: "deck", from: "on_deck", to: "2026-Q4", placed: true, prior: [{ period: "on_deck", ordinal: 1 }] },
    });
    expect(await rows()).toEqual([
      { book_id: "q1", period: "2026-Q4", ordinal: 1 }, { book_id: "q2", period: "2026-Q4", ordinal: 2 },
      { book_id: "deck", period: "2026-Q4", ordinal: 3 },
    ]);
  });

  it("its Undo is the move's own undo, which puts the book back at its place in On deck (task 5.33)", async () => {
    // A second book On deck after it: a move back would put deck last; the undo puts it first again.
    await books({ id: "deck2" });
    await status("deck2", "to_read");
    await plan("deck2", "on_deck", 2);
    const before = await rows();
    const { move } = await (await post({ bookId: "deck", from: "on_deck", to: "2026-Q4" })).json();
    const del = await planRoute.DELETE(new Request("http://test/api/plan", { method: "DELETE", body: JSON.stringify({ move }) }));
    expect(del.status).toBe(200);
    expect(await rows()).toEqual(before);
    expect(before).toContainEqual({ book_id: "deck", period: "on_deck", ordinal: 1 });
  });

  it("404 when the book isn't where it says; 400 for a missing book or a period that isn't one", async () => {
    expect((await post({ bookId: "q1", from: "on_deck", to: "2026-Q4" })).status).toBe(404);
    expect((await post({ from: "on_deck", to: "2026-Q4" })).status).toBe(400);
    expect((await post({ bookId: "deck", from: "on_deck", to: "Q4" })).status).toBe(400);
    expect((await post({ bookId: "deck", from: "on_deck", to: "on_deck" })).status).toBe(400);
    expect(await rows()).toContainEqual({ book_id: "deck", period: "on_deck", ordinal: 1 });
  });
});

describe("the dashboard's copy (§15: sentences, not tallies; never a date to finish by)", () => {
  let now: typeof import("../src/components/BooksNow");
  let between: typeof import("../src/components/BetweenBooks");
  beforeAll(async () => {
    now = await import("../src/components/BooksNow");
    between = await import("../src/components/BetweenBooks");
  });
  const book = (started_on: string | null, status: "reading" | "listening" = "reading") =>
    ({ title: "The Fifth Season", status, started_on, started_on_precision: started_on ? "exact" as const : "none" as const });

  it("the lede counts from the start: today, days, a week, weeks, months; with no start, what you're reading", () => {
    expect(now.nowLede(book("2026-11-08"), "2026-11-08")).toBe("Started The Fifth Season today.");
    expect(now.nowLede(book("2026-11-07"), "2026-11-08")).toBe("A day into The Fifth Season.");
    expect(now.nowLede(book("2026-11-05"), "2026-11-08")).toBe("Three days into The Fifth Season.");
    expect(now.nowLede(book("2026-10-30"), "2026-11-08")).toBe("A week into The Fifth Season.");
    expect(now.nowLede(book("2026-10-24"), "2026-11-08")).toBe("Two weeks into The Fifth Season.");
    expect(now.nowLede(book("2026-08-01"), "2026-11-08")).toBe("Three months into The Fifth Season.");
    expect(now.nowLede(book(null, "listening"), "2026-11-08")).toBe("Listening to The Fifth Season.");
  });

  it("evenings at your pace are the book's words over a day's reading, rounded up; none with no words", () => {
    const pace = { minutesPerDay: 45, wordsPerMinute: 185 }; // 8,325 words an evening
    expect(now.evenings(146_000, pace)).toBe(18);
    expect(now.evenings(8_325, pace)).toBe(1);
    expect(now.evenings(8_326, pace)).toBe(2);
    expect(now.evenings(null, pace)).toBeNull();
  });

  const last = (over: Partial<import("../src/db/book-dashboard-queries").LastFinish> = {}) => ({
    id: "p", title: "Piranesi", author: null, pages: 245, cover_url: null, finished_on: "2026-11-01",
    finished_on_precision: "exact" as const, days_taken: 9, listened: false, ...over,
  });
  const line = (l: ReturnType<typeof last>, today = "2026-11-08") => {
    const { lead, title, rest } = between.finishLine(l, today, new Date("2026-11-08T17:00:00Z"));
    return `${lead}${title}${rest}`;
  };

  it("the finished line says what, when and how long: the feel pass's sentence", () => {
    expect(line(last(), "2026-11-03")).toBe("You finished Piranesi on Sunday, 245 pages in nine days.");
    expect(line(last())).toBe("You finished Piranesi on 1 Nov, 245 pages in nine days.");
    expect(line(last({ finished_on: "2026-11-08" }))).toBe("You finished Piranesi today, 245 pages in nine days.");
    expect(line(last({ finished_on: "2025-07-01", finished_on_precision: "approximate", days_taken: null })))
      .toBe("You finished Piranesi in 2025, 245 pages.");
    expect(line(last({ listened: true, pages: null, days_taken: 1 }), "2026-11-02")).toBe("You listened to Piranesi yesterday, in a day.");
  });

  it("an undated finish says what, not when", () => {
    expect(line(last({ finished_on: null, finished_on_precision: "none", days_taken: null, pages: null }))).toBe("You finished Piranesi.");
    expect(between.finishBadge(last({ finished_on: null, finished_on_precision: "none" }), "2026-11-08")).toBe("✓ finished");
  });

  it("the badge names the day this past week, else the date", () => {
    expect(between.finishBadge(last(), "2026-11-03")).toBe("✓ finished · Sun");
    expect(between.finishBadge(last({ finished_on: "2026-11-08" }), "2026-11-08")).toBe("✓ finished · today");
    expect(between.finishBadge(last(), "2026-11-20", new Date("2026-11-20T17:00:00Z"))).toBe("✓ finished · 1 Nov");
  });
});

describe("the strip past capacity is amber, never red, and never says behind (AC-3, §12; task 2.2b AC-4)", () => {
  const cap = (planned: number, books = 3, read = 1) => ({
    period: "2026-Q4", year: 2026, quarter: 4, capacity: 760_000, plannedWords: planned, statedWords: planned,
    estimatedWords: 0, books, readBooks: read, unknownBooks: 0, load: planned / 760_000, estimatedShare: 0,
  });
  const blocks = [
    { id: "a", title: "A", words: 600_000, status: "read" as const, estimated: false, genres: [] },
    { id: "b", title: "B", words: 212_000, status: "to_read" as const, estimated: true, genres: ["Fantasy"] },
  ];
  async function strip(planned: number, list = blocks) {
    const { default: QuarterStrip } = await import("../src/components/QuarterStrip");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Window } = await import("happy-dom");
    const html = renderToStaticMarkup(createElement(QuarterStrip, { cap: cap(planned), blocks: list, inHand: null }));
    const window = new Window();
    window.document.body.innerHTML = html;
    return { html, doc: window.document };
  }
  const cssVar = (el: { getAttribute(name: string): string | null } | null, name: string) =>
    Number(new RegExp(name + String.raw`:\s*([-\d.]+)`).exec(el?.getAttribute("style") ?? "")?.[1]);

  it("812k against 760k: the figure takes the amber class with what it is over; nothing danger, nothing behind", async () => {
    const { html, doc } = await strip(812_000);
    expect(html).toMatch(/<span class="qfig over">812k planned<span class="bdg bl">52k over<\/span><\/span>/);
    expect(doc.querySelector(".planrail.strip")?.getAttribute("data-over")).toBe("true");
    // The rule moves in: the scale stretches to the plan, so 760k sits at 760/812 of the width.
    expect(cssVar(doc.querySelector(".caprule"), "--cap")).toBeCloseTo(760_000 / 812_000, 4);
    expect(html).not.toMatch(/danger|\bdg\b|behind/i);
    expect(await import("node:fs").then((fs) => fs.readFileSync("src/app/globals.css", "utf8")))
      .toMatch(/\.qfig\.over\{color:var\(--blocked\);/);
  });

  it("is the plan rail on its side: a button per book, the last block hatched exactly where it passes the rule", async () => {
    const { doc } = await strip(812_000);
    const buttons = [...doc.querySelectorAll(".planrail.strip button.qb")];
    expect(buttons.map((b) => b.getAttribute("data-book"))).toEqual(["a", "b"]);
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["A, 600k words, Q4 2026", "B, 212k words, estimated, Q4 2026"]);
    // 600k ends before the rule; 212k runs 600k to 812k and the rule is at 760k, so 52k of it is over.
    expect(buttons[0].classList.contains("over")).toBe(false);
    expect(buttons[1].classList.contains("over")).toBe(true);
    expect(buttons[0].querySelector(".ov")).toBeNull();
    expect(buttons[1].querySelector(".ov")).not.toBeNull();
    expect(cssVar(buttons[1], "--ov")).toBeCloseTo(52_000 / 212_000, 4);
    expect(buttons[0].getAttribute("data-state")).toBe("read");
    expect(buttons[1].hasAttribute("data-wc")).toBe(true);
    // The hue rides in the markup, one markup for the strip and the rail (M-07).
    expect(buttons[1].getAttribute("style")).toMatch(/--hue:var\(--g[1-8]\)/);
  });

  it("at or under capacity the figure is plain: no amber, no over badge, no hatch, the rule at the right edge", async () => {
    const { html, doc } = await strip(615_000, [blocks[0], { ...blocks[1], words: 15_000 }]);
    expect(html).toContain('<span class="qfig">615k planned</span>');
    expect(html).not.toMatch(/bdg bl|data-over|class="ov"|qb over/);
    expect(cssVar(doc.querySelector(".caprule"), "--cap")).toBe(1);
  });
});

describe("a soft-deleted book is on no slot (Hard rule 4)", () => {
  it("in hand, finished, planned, On deck or read this year: once deleted, nothing counts it", async () => {
    await books({ id: "hand" }, { id: "fin", author: "a", pages: 100 }, { id: "q", words: 50_000 }, { id: "deck" });
    await status("hand", "reading", "2026-11-01");
    await read("fin", "2026-10-01");
    await status("q", "to_read");
    await status("deck", "to_read");
    await plan("q", "2026-Q4", 1);
    await plan("deck", "on_deck", 1);
    await sql`UPDATE books SET deleted_at = now()`;
    expect(await q.booksInHand(USER)).toEqual([]);
    expect(await q.lastFinish(USER)).toBeNull();
    expect(await q.quarterShelf(USER, "2026-Q4")).toEqual([]);
    expect(await q.quarterBlocks(USER, "2026-Q4")).toEqual([]);
    expect(await q.onDeck(USER, 3)).toEqual({ rows: [], total: 0 });
    expect(await q.yearSoFar(USER, 2026)).toEqual({ books: 0, listened: 0, pages: 0, newAuthors: 0 });
  });
});

describe("Where the book sits (2.2g)", () => {
  type L = { kind: string; id: string; name: string; read: number; total: number };
  const levelsOf = async (id: string): Promise<L[]> =>
    (await q.booksInHand(USER)).find((b) => b.id === id)!.levels as L[];
  const kinds = async (id: string) => (await levelsOf(id)).map((l) => l.kind);
  // truncateAll leaves the universes and subseries (no other test here writes one).
  beforeEach(async () => { await sql`TRUNCATE book_universes, book_subseries CASCADE`; });

  /** The book in hand "h" (author `a`) in universe U, series S (stated 6) and subseries SS, with
   * a read sibling and an unread one in each. */
  async function world(opts: { universe?: boolean; series?: boolean; subseries?: boolean; author?: string | null } = {}) {
    const { universe = true, series = true, subseries = true, author = "a" } = opts;
    if (universe) await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe U')`;
    if (series) await sql`INSERT INTO book_series (id, name, total_books) VALUES ('s', 'Series S', 6)`;
    if (series && subseries) await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('ss', 'Subseries SS', 's')`;
    const put = async (id: string, readIt: boolean) => {
      await sql`INSERT INTO books (id, title, author_id, universe_id, series_id, subseries_id)
        VALUES (${id}, ${"Title " + id}, ${author}, ${universe ? "u" : null}, ${series ? "s" : null},
                ${series && subseries ? "ss" : null})`;
      if (readIt) await read(id, "2026-10-01");
    };
    await put("h", false);
    await put("r1", true);
    await put("t1", false);
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
      VALUES (${USER}, 'h', 'reading', '2026-11-01', 'exact')`;
  }
  const follow = async (kind: "universe" | "series" | "subseries" | "author", id: string, state: string) => {
    if (kind === "subseries") await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES (${id}, ${state})`;
    else await sql`INSERT INTO ${sql(kind + "_follows")} (user_id, ${sql(kind + "_id")}, state) VALUES (${USER}, ${id}, ${state})`;
  };

  it("a book in a universe, a series and a subseries has three rows, outermost first, each read / total its view's", async () => {
    await world();
    const levels = await levelsOf("h");
    expect(levels.map((l) => [l.kind, l.id, l.name])).toEqual([
      ["universe", "u", "Universe U"], ["series", "s", "Series S"], ["subseries", "ss", "Subseries SS"],
    ]);
    // The universe and subseries list 3 books (1 read); a series' total is its stated 6.
    expect(levels.map((l) => [l.read, l.total])).toEqual([[1, 3], [1, 6], [1, 3]]);
    const [uv] = await sql`SELECT books_read::int AS r, books_listed::int AS t FROM universe_progress WHERE user_id = ${USER} AND universe_id = 'u'`;
    const [sv] = await sql`SELECT books_read::int AS r, total_books::int AS t FROM series_progress WHERE user_id = ${USER} AND series_id = 's'`;
    const [bv] = await sql`SELECT books_read::int AS r, books_listed::int AS t FROM subseries_progress WHERE user_id = ${USER} AND subseries_id = 'ss'`;
    expect(levels.map((l) => [l.read, l.total])).toEqual([[uv.r, uv.t], [sv.r, sv.t], [bv.r, bv.t]]);
  });

  it("a book in a series alone has one row, its total the stated total_books", async () => {
    await world({ universe: false, subseries: false, author: null });
    expect(await levelsOf("h")).toEqual([{ kind: "series", id: "s", name: "Series S", read: 1, total: 6 }]);
  });

  it("a standalone by an author nobody follows has none, and so does one at tracking", async () => {
    await world({ universe: false, series: false });
    expect(await levelsOf("h")).toEqual([]);
    await follow("author", "a", "tracking");
    expect(await levelsOf("h")).toEqual([]);
  });

  it("a standalone by an author followed Reading has the author's row", async () => {
    await world({ universe: false, series: false });
    await follow("author", "a", "reading");
    expect(await levelsOf("h")).toEqual([{ kind: "author", id: "a", name: "Author A", read: 1, total: 3 }]);
  });

  it("a book in a universe by an author followed Reading has the universe's row and no author row", async () => {
    await world({ series: false });
    await follow("author", "a", "reading");
    expect(await kinds("h")).toEqual(["universe"]);
  });

  it("no universe, author Reading, a series and a subseries: author, series, subseries; at tracking two", async () => {
    await world({ universe: false });
    await follow("author", "a", "reading");
    expect(await kinds("h")).toEqual(["author", "series", "subseries"]);
    await sql`UPDATE author_follows SET state = 'tracking'`;
    expect(await kinds("h")).toEqual(["series", "subseries"]);
  });

  it("never more than three rows, whatever the book is in", async () => {
    await world();
    await follow("author", "a", "reading");
    expect((await levelsOf("h")).length).toBeLessThanOrEqual(3);
  });

  it("position is a fact, not a follow: unfollowed, tracking, off and reading draw the same rows and figures", async () => {
    await world();
    const base = await levelsOf("h");
    expect(base).toHaveLength(3);
    for (const state of ["tracking", "off", "reading"]) {
      await sql`DELETE FROM universe_follows`;
      await sql`DELETE FROM series_follows`;
      await sql`DELETE FROM subseries_follows`;
      await follow("universe", "u", state);
      await follow("series", "s", state);
      await follow("subseries", "ss", state);
      expect(await levelsOf("h")).toEqual(base);
    }
  });

  it("a Listening book draws the rows a Reading one does", async () => {
    await world();
    const reading = await levelsOf("h");
    await sql`UPDATE book_status SET status = 'listening' WHERE book_id = 'h'`;
    expect(await levelsOf("h")).toEqual(reading);
  });

  it("the figures are the Follow sheet's: bookGroupings reads the same counts for each kind", async () => {
    await world();
    await follow("author", "a", "reading");
    const { groupings } = (await q.bookGroupings(USER, "h"))!;
    for (const l of await levelsOf("h")) {
      const g = groupings.find((x) => x.kind === l.kind && x.id === l.id)!;
      expect([l.read, l.total]).toEqual([g.read, g.total]);
    }
  });

  it("a removed sibling leaves the counts; a book with no levels carries an empty list", async () => {
    await world();
    await sql`UPDATE books SET deleted_at = now() WHERE id = 't1'`;
    expect((await levelsOf("h")).map((l) => [l.kind, l.read, l.total])).toEqual([["universe", 1, 2], ["series", 1, 6], ["subseries", 1, 2]]);
    await sql`DELETE FROM book_status`;
    await sql`DELETE FROM read_events`;
    await sql`DELETE FROM books`;
    await sql`INSERT INTO books (id, title) VALUES ('lone', 'Lone')`;
    await status("lone", "reading", "2026-11-02");
    expect(await levelsOf("lone")).toEqual([]);
  });
});

describe("Where the book sits (2.2g): the rows' markup", () => {
  let where: typeof import("../src/components/WhereItSits");
  beforeAll(async () => { where = await import("../src/components/WhereItSits"); });
  const html = async (levels: { kind: string; id: string; name: string; read: number; total: number }[]) => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    return renderToStaticMarkup(createElement(where.default, { levels: levels as never }));
  };

  it("the fill is read over total, whole at most, and nothing for an empty total", () => {
    expect(where.fillShare(1, 4)).toBe(0.25);
    expect(where.fillShare(5, 4)).toBe(1);
    expect(where.fillShare(0, 0)).toBe(0);
    expect(where.fillShare(0, 3)).toBe(0);
  });

  it("no levels draw nothing", async () => {
    expect(await html([])).toBe("");
  });

  it("1 of 4 reads 1 / 4, the fill a quarter of the track; the meter says nothing to a screen reader", async () => {
    const out = await html([{ kind: "series", id: "s", name: "Series S", read: 1, total: 4 }]);
    expect(out).toContain("1 / 4");
    expect(out).toContain("width:25%");
    expect(out).toMatch(/class="now-where-name"><a [^>]*>Series S<\/a>/);
    expect(out).toMatch(/<span class="emeter" aria-hidden="true">/);
    expect(out).toContain('aria-label="Where this book sits"');
    expect(out).not.toMatch(/danger|style="[^"]*#/);
  });

  // Task 5.9, 3 of 3 (TASK-125, AC-2): the series row is a link to the series' page, named by the series; the
  // universe and the author link to theirs (5.11); a subseries has no page, so its name is text.
  it("links the universe, author and series names to their pages; a subseries stays text (AC-2)", async () => {
    const out = await html([
      { kind: "universe", id: "cosmere", name: "Cosmere", read: 3, total: 30 },
      { kind: "author", id: "brandon-sanderson", name: "Brandon Sanderson", read: 3, total: 40 },
      { kind: "series", id: "mistborn", name: "Mistborn", read: 3, total: 7 },
      { kind: "subseries", id: "era-1", name: "Era One", read: 3, total: 3 },
    ]);
    const { Window } = await import("happy-dom");
    const doc = new Window().document;
    doc.body.innerHTML = out;
    const names = [...doc.querySelectorAll(".now-where-name")];
    expect(names.map((n) => [n.textContent, n.querySelector("a")?.getAttribute("href") ?? null])).toEqual([
      ["Cosmere", "/books/universes/cosmere"],
      ["Brandon Sanderson", "/books/authors/brandon-sanderson"],
      ["Mistborn", "/books/series/mistborn"],
      ["Era One", null],
    ]);
    // Each link is named by its level's name, and the figure beside it stays text.
    expect([...doc.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Cosmere", "Brandon Sanderson", "Mistborn"]);
  });

  // Task 6.21 (TASK-137, MR-D19, frames E1–E6): the ladder. Each row opens on its kind key, a word the CSS sets
  // in capitals; each deeper level steps in once more, with a hairline elbow that says nothing to a screen reader.
  it("keys each row by its kind, outermost first, and steps each deeper level in once, with an elbow (AC-1)", async () => {
    const { Window } = await import("happy-dom");
    const rows = async (levels: Parameters<typeof html>[0]) => {
      const doc = new Window().document;
      doc.body.innerHTML = await html(levels);
      return [...doc.querySelectorAll(".now-where li")].map((li) => ({
        key: li.querySelector(".now-where-key")?.textContent ?? null,
        depth: li.getAttribute("data-depth"),
        elbow: li.querySelectorAll('.now-where-key .now-where-elbow[aria-hidden="true"]').length,
        meter: li.querySelector('.emeter[aria-hidden="true"]') !== null,
      }));
    };
    expect(await rows([
      { kind: "universe", id: "cosmere", name: "Cosmere", read: 9, total: 31 },
      { kind: "series", id: "mistborn", name: "Mistborn", read: 4, total: 7 },
      { kind: "subseries", id: "era-2", name: "Era Two", read: 0, total: 4 },
    ])).toEqual([
      { key: "Universe", depth: "0", elbow: 0, meter: true },
      { key: "Series", depth: "1", elbow: 1, meter: true },
      { key: "Subseries", depth: "2", elbow: 1, meter: true },
    ]);
    // The author stands where the universe would; a series alone is the outermost level, so it steps in not at all.
    expect(await rows([
      { kind: "author", id: "andy-weir", name: "Andy Weir", read: 2, total: 3 },
      { kind: "series", id: "s", name: "Series S", read: 1, total: 4 },
    ])).toEqual([
      { key: "Author", depth: "0", elbow: 0, meter: true },
      { key: "Series", depth: "1", elbow: 1, meter: true },
    ]);
    expect(await rows([{ kind: "series", id: "s", name: "Series S", read: 1, total: 4 }]))
      .toEqual([{ key: "Series", depth: "0", elbow: 0, meter: true }]);
  });
});

/** Markup of an element under the providers a dashboard has, parsed back to a document. */
async function draw(build: (c: typeof import("react").createElement) => import("react").ReactElement) {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Window } = await import("happy-dom");
  const { UndoProvider } = await import("../src/components/Undo");
  const doc = new Window().document;
  doc.body.innerHTML = renderToStaticMarkup(createElement(UndoProvider, null, build(createElement)));
  return doc;
}
type Anchored = { querySelectorAll(s: string): Iterable<{ textContent: string | null; getAttribute(n: string): string | null }> };
const links = (root: Anchored | null | undefined) =>
  [...(root?.querySelectorAll("a") ?? [])].map((a) => [a.textContent, a.getAttribute("href")]);

// Task 5.9b, 1 of 3 (TASK-140, F-38, D-134): the names on the Up next cards, Now's *Next in*, *Or keep going*'s
// reasons and the status screen's Up next quarter rows are links, as the Library's are (5.9). The queries carry
// the ids; the components draw them through `BookPlace` (`FollowName` for a followed thing's name). The plan
// screens' half is test/plan-page.test.tsx.
describe("Place links on the dashboard (task 5.9b, TASK-140, AC-2, AC-3, AC-4)", () => {
  const MIST = "Author A · Cosmere · Mistborn #4";
  beforeEach(async () => {
    await sql`TRUNCATE book_universes, book_subseries CASCADE`;
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('mistborn', 'Mistborn', 'a')`;
    await books({ id: "hand", author: "a" }, { id: "alloy", author: "a" }, { id: "plain", author: "b" });
    await sql`UPDATE books SET series_id = 'mistborn', series_position = 3, universe_id = 'cosmere' WHERE id = 'hand'`;
    await sql`UPDATE books SET series_id = 'mistborn', series_position = 4, universe_id = 'cosmere' WHERE id = 'alloy'`;
    await status("hand", "reading", "2026-11-01");
    await status("alloy", "to_read");
    await status("plain", "to_read");
    await plan("alloy", "2026-Q4", 1);
    await plan("plain", "2026-Q4", 2);
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 'mistborn', 'reading')`;
  });

  const MIST_LINKS = [
    ["Author A", "/books/authors/a"], ["Cosmere", "/books/universes/cosmere"], ["Mistborn", "/books/series/mistborn"],
  ];

  it("the queries carry the ids: booksUpNext, and the followed thing's id on Next in and Or keep going", async () => {
    const { planned } = await q.booksUpNext(USER);
    expect(planned.map((b) => [b.id, b.author_id, b.series_id, b.universe_id])).toEqual([
      ["alloy", "a", "mistborn", "cosmere"], ["plain", "b", null, null],
    ]);
    const hand = (await q.booksInHand(USER)).find((b) => b.id === "hand")!;
    expect(hand.next_in).toEqual({ id: "alloy", title: "Title alloy", kind: "series", name: "Mistborn", entityId: "mistborn" });
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-11-10', finished_on_precision = 'exact' WHERE book_id = 'hand'`;
    const [keep] = await q.keepGoing(USER, "2026-Q3", 3);
    expect(keep).toMatchObject({ id: "alloy", kind: "series", name: "Mistborn", entityId: "mistborn" });
  });

  it("a soft-deleted book is on neither query (Hard rule 4)", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'alloy'`;
    expect((await q.booksUpNext(USER)).planned.map((b) => b.id)).toEqual(["plain"]);
    expect((await q.booksInHand(USER)).find((b) => b.id === "hand")!.next_in).toBeNull();
  });

  it("the Up next cards link the author, universe and series, and the title stays the card's one link to the book (AC-2, AC-4)", async () => {
    const { default: PlanShelf } = await import("../src/components/PlanShelf");
    const rows = await q.quarterShelf(USER, "2026-Q4");
    const doc = await draw((c) => c(PlanShelf, { rows, period: "2026-Q4", quarter: "Q4" }));
    const [alloy, plain] = [...doc.querySelectorAll("li.card")];
    expect(alloy.querySelector(".card-sub")?.textContent).toBe(MIST);
    expect(links(alloy.querySelector(".card-sub"))).toEqual(MIST_LINKS);
    expect(links(alloy.querySelector(".card-title"))).toEqual([["Title alloy", "/book/alloy"]]);
    // A place link is a sibling of the title link, never inside it, so its tap opens its own page.
    expect(doc.querySelectorAll("a a")).toHaveLength(0);
    // AC-3: a standalone book by an author alone: the author link, and no series or universe link.
    expect(plain.querySelector(".card-sub")?.textContent).toBe("Author B");
    expect(links(plain.querySelector(".card-sub"))).toEqual([["Author B", "/books/authors/b"]]);
  });

  it("the status screen's Up next quarter rows link their names the same way (AC-2, AC-3)", async () => {
    const { default: PlanQuarter } = await import("../src/components/PlanQuarter");
    const rows = (await q.booksUpNext(USER)).planned.map((b) => ({ ...b, ordinal: b.ordinal! }));
    const doc = await draw((c) => c(PlanQuarter, { period: "2026-Q4", rows }));
    const [alloy, plain] = [...doc.querySelectorAll(".qplace")];
    expect(alloy.textContent).toBe(MIST);
    expect(links(alloy)).toEqual(MIST_LINKS);
    expect(plain.textContent).toBe("Author B");
    expect(links(plain)).toEqual([["Author B", "/books/authors/b"]]);
  });

  it("Now's Next in has two links, the follow's name and the title; a subseries has no page, so its name is text (AC-2, AC-4)", async () => {
    const { default: BooksNow } = await import("../src/components/BooksNow");
    const book = (await q.booksInHand(USER)).find((b) => b.id === "hand")!;
    const settings = { minutesPerDay: 30, wordsPerMinute: 250 } as never;
    const line = async (next: typeof book.next_in) => {
      const doc = await draw((c) => c(BooksNow, { book, settings, next }));
      return doc.querySelector(".now-next")!;
    };
    const series = await line(book.next_in);
    expect(series.querySelector(".now-next-text")?.textContent).toBe("Next in Mistborn: Title alloy");
    expect(links(series)).toEqual([["Mistborn", "/books/series/mistborn"], ["Title alloy", "/book/alloy"]]);
    // The line is not itself a link (a link in a link is invalid): the › is decoration.
    expect(series.tagName).not.toBe("A");
    expect(series.querySelector(".now-next-go")?.getAttribute("aria-hidden")).toBe("true");
    const sub = await line({ ...book.next_in!, kind: "subseries", entityId: "era-1", name: "Era One" });
    expect(links(sub)).toEqual([["Title alloy", "/book/alloy"]]);
    expect(sub.querySelector(".now-next-text")?.textContent).toBe("Next in Era One: Title alloy");
    expect(links(await line({ ...book.next_in!, kind: "universe", entityId: "cosmere", name: "Cosmere" })))
      .toEqual([["Cosmere", "/books/universes/cosmere"], ["Title alloy", "/book/alloy"]]);
    expect(links(await line({ ...book.next_in!, kind: "author", entityId: "a", name: "Author A" }))[0])
      .toEqual(["Author A", "/books/authors/a"]);
  });

  it("Or keep going links each reason's name to its page; a shelf's stays text (AC-2)", async () => {
    const { default: BetweenBooks } = await import("../src/components/BetweenBooks");
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-11-10', finished_on_precision = 'exact' WHERE book_id = 'hand'`;
    const keep = await q.keepGoing(USER, "2026-Q3", 3);
    const draw1 = async (list: import("../src/db/book-dashboard-queries").KeepGoing[]) =>
      (await draw((c) => c(BetweenBooks, { last: null, offer: null, quarter: "Q4", today: "2026-11-20", keep: list })))
        .querySelector(".keep-why")!;
    const why = await draw1(keep);
    // 5.42: Mistborn is in Cosmere, so its universe leads the path, a link too.
    expect(why.textContent).toBe("Next in Cosmere › Mistborn · 1 of 2 read");
    expect(links(why)).toEqual([["Cosmere", "/books/universes/cosmere"], ["Mistborn", "/books/series/mistborn"]]);
    const shelf = await draw1([{ ...keep[0], kind: "shelf", entityId: "sh", name: "Fantasy shelf",
      path: [{ kind: "shelf", id: "sh", name: "Fantasy shelf" }] }]);
    expect(shelf.textContent).toBe("Next in Fantasy shelf · 1 of 2 read");
    expect(links(shelf)).toEqual([]);
  });
});

// Task 5.42 (TASK-250, F-68, D-224 (2)): *Or keep going* lists each book once, its reason named by its whole
// path, outermost first: the narrowest follow it is next in (2.2d's reason), with every wider level the book is
// in above it, followed or not. Each name with a page is a link (5.9b); a subseries is text. The count is the
// reason's, the narrowest level's.
describe("Or keep going, top down (task 5.42, TASK-250)", () => {
  beforeEach(async () => { await sql`TRUNCATE book_universes, book_subseries CASCADE`; });

  /** Books in series `series`, at positions 1…n, the first read on `on`, the rest To read. */
  async function inSeries(series: string, ids: string[], on: string, set: { universe?: string; subseries?: string } = {}) {
    for (const [i, id] of ids.entries()) {
      await books({ id, author: "a" });
      await sql`UPDATE books SET series_id = ${series}, series_position = ${i + 1}, universe_id = ${set.universe ?? null},
        universe_position = ${set.universe ? i + 1 : null}, subseries_id = ${set.subseries ?? null},
        subseries_position = ${set.subseries ? i + 1 : null} WHERE id = ${id}`;
      if (i === 0) await read(id, on);
      else await status(id, "to_read");
    }
  }
  const followSeries = (id: string) => sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, 'reading')`;
  const keepWhy = async (keep: import("../src/db/book-dashboard-queries").KeepGoing[]) => {
    const { default: BetweenBooks } = await import("../src/components/BetweenBooks");
    const doc = await draw((c) => c(BetweenBooks, { last: null, offer: null, quarter: "Q4", today: "2026-11-20", keep }));
    return [...doc.querySelectorAll(".keep-why")];
  };
  const shape = (rows: import("../src/db/book-dashboard-queries").KeepGoing[]) =>
    rows.map((r) => [r.id, r.path.map((p) => `${p.kind}:${p.id}:${p.name}`), `${r.read} of ${r.total}`]);

  it("a universe and a series in it, both Reading and both next on X: X once, Cosmere › The Stormlight Archive, the series' count; a series in no universe reads its own name (AC-1)", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('sa', 'The Stormlight Archive', 'a'), ('rr', 'Red Rising', 'b')`;
    // Elantris, read, is in Cosmere and no series, so the universe counts 2 of 3 while the series counts 1 of 2.
    await books({ id: "elantris", author: "a" });
    await sql`UPDATE books SET universe_id = 'cosmere', universe_position = 0 WHERE id = 'elantris'`;
    await read("elantris", "2026-08-01");
    await inSeries("sa", ["sa-1", "sa-2"], "2026-10-01", { universe: "cosmere" });
    await inSeries("rr", ["rr-1", "rr-2"], "2026-09-01");
    await followSeries("sa");
    await followSeries("rr");
    await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, 'cosmere', 'reading')`;
    // Both levels point at sa-2 (follow_next has a row for each).
    expect((await sql`SELECT kind FROM follow_next WHERE book_id = 'sa-2' ORDER BY kind`).map((r) => r.kind)).toEqual(["series", "universe"]);

    const keep = await q.keepGoing(USER, "2026-Q3", 3);
    expect(shape(keep)).toEqual([
      ["sa-2", ["universe:cosmere:Cosmere", "series:sa:The Stormlight Archive"], "1 of 2"],
      ["rr-2", ["series:rr:Red Rising"], "1 of 2"],
    ]);
    const [stormlight, redRising] = await keepWhy(keep);
    expect(stormlight.textContent).toBe("Next in Cosmere › The Stormlight Archive · 1 of 2 read");
    expect(links(stormlight)).toEqual([["Cosmere", "/books/universes/cosmere"], ["The Stormlight Archive", "/books/series/sa"]]);
    expect(redRising.textContent).toBe("Next in Red Rising · 1 of 2 read");
    expect(links(redRising)).toEqual([["Red Rising", "/books/series/rr"]]);

    // A series followed alone still names the universe it sits in: the path is where the book is, not what you follow.
    await sql`UPDATE universe_follows SET state = 'tracking'`;
    expect(shape(await q.keepGoing(USER, "2026-Q3", 3))[0]).toEqual(
      ["sa-2", ["universe:cosmere:Cosmere", "series:sa:The Stormlight Archive"], "1 of 2"]);
  });

  it("a series and its subseries, both Reading and next on Y: Y once, S › W, W as text and W's count (AC-2)", async () => {
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('sw', 'Series S', 'a')`;
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('w', 'Subseries W', 'sw')`;
    // s-0, read, opens the series outside W: the series counts 2 of 3, W 1 of 2.
    await books({ id: "s-0", author: "a" });
    await sql`UPDATE books SET series_id = 'sw', series_position = 0 WHERE id = 's-0'`;
    await read("s-0", "2026-07-01");
    await inSeries("sw", ["w-1", "w-2"], "2026-10-01", { subseries: "w" });
    await followSeries("sw");
    await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('w', 'reading')`;

    const keep = await q.keepGoing(USER, "2026-Q3", 3);
    expect(shape(keep)).toEqual([["w-2", ["series:sw:Series S", "subseries:w:Subseries W"], "1 of 2"]]);
    const [why] = await keepWhy(keep);
    expect(why.textContent).toBe("Next in Series S › Subseries W · 1 of 2 read");
    expect(links(why)).toEqual([["Series S", "/books/series/sw"]]);
  });

  it("a subseries in a universe reads U › S › W; a universe or an author reason stands alone, nothing narrower added", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe U'), ('v', 'Universe V')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('sw', 'Series S', 'a'), ('vs', 'Series VS', 'a')`;
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('w', 'Subseries W', 'sw')`;
    await inSeries("sw", ["w-1", "w-2"], "2026-10-03", { universe: "u", subseries: "w" });
    await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('w', 'reading')`;
    // Universe V followed alone: its next book sits in Series VS, which the reason doesn't name.
    await inSeries("vs", ["v-1", "v-2"], "2026-10-02", { universe: "v" });
    await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, 'v', 'reading')`;
    // Author B followed: the next book is in Universe U, which an author reason doesn't name either.
    await books({ id: "b-1", author: "b" }, { id: "b-2", author: "b" });
    await sql`UPDATE books SET universe_id = 'u', published_year = 2000 + right(id, 1)::int WHERE id IN ('b-1', 'b-2')`;
    await read("b-1", "2026-10-01");
    await status("b-2", "to_read");
    await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, 'b', 'reading')`;

    expect(shape(await q.keepGoing(USER, "2026-Q3", 3))).toEqual([
      ["w-2", ["universe:u:Universe U", "series:sw:Series S", "subseries:w:Subseries W"], "1 of 2"],
      ["v-2", ["universe:v:Universe V"], "1 of 2"],
      ["b-2", ["author:b:Author B"], "1 of 2"],
    ]);
  });

  it("four follows on four books with the limit 3: three distinct books, the follow most recently read in first (AC-3)", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe U')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('p', 'Series P', 'a'), ('m', 'Series M', 'a'), ('r', 'Series R', 'a'), ('s', 'Series S', 'a')`;
    await inSeries("p", ["p-1", "p-2"], "2026-10-04", { universe: "u" });
    await inSeries("m", ["m-1", "m-2"], "2026-10-03");
    await inSeries("r", ["r-1", "r-2"], "2026-10-02");
    await inSeries("s", ["s-1", "s-2"], "2026-10-01");
    for (const id of ["p", "m", "r", "s"]) await followSeries(id);
    // Universe U's next is p-2 too: a fifth follow, still one row for p-2.
    await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, 'u', 'reading')`;
    const keep = await q.keepGoing(USER, "2026-Q3", 3);
    expect(keep.map((r) => r.id)).toEqual(["p-2", "m-2", "r-2"]);
    expect(new Set(keep.map((r) => r.id)).size).toBe(3);
    expect(keep[0].path.map((p) => p.name)).toEqual(["Universe U", "Series P"]);
  });
});

describe("Coming out on the rollup slot (task 5.7, TASK-100, AC-4)", () => {
  /** The Eastern day the dashboard is read on: November 2026. */
  const DAY = "2026-11-17";
  const releasing = async (list: [string, string | null][]) => {
    await books(...list.map(([id]) => ({ id })));
    for (const [id, on] of list) await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, ${on})`;
  };
  const line = async (day = DAY) => {
    const { comingOutCounts, default: ComingOutLine } = await import("../src/components/ComingOutLine");
    const counts = comingOutCounts(await q.wantedReleases(USER, day), day);
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    return { counts, html: renderToStaticMarkup(createElement(ComingOutLine, counts)) };
  };

  it("two out now and three due this month: the line reads them, links to Coming out, and equals the list's groups", async () => {
    await releasing([
      ["out-1", "2026-11-16"], ["out-2", "2026-09-01"],
      ["nov-1", "2026-11-18"], ["nov-2", "2026-11-25"], ["nov-3", "2026-11-30"],
      ["dec-1", "2026-12-01"], ["undated", null],
    ]);
    // A book you have (any status) isn't wanted, so it counts nowhere.
    await books({ id: "got-it" });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('got-it', '2026-11-01')`;
    await status("got-it", "to_read");

    const { counts, html } = await line();
    expect(counts).toEqual({ out: 2, month: 3 });
    const list = await q.wantedReleases(USER, DAY);
    expect(counts.out).toBe(list.filter((r) => r.grp === "out").length);
    expect(counts.month).toBe(list.filter((r) => r.grp === "2026-11").length);
    expect(html).toMatch(/<a [^>]*href="\/books\/releases"/);
    expect(html.replace(/<[^>]+>/g, "")).toBe("2 out now · 3 coming this month →");
    expect(html).toMatch(/<span aria-hidden="true">→<\/span>/);
  });

  it("with none of either the line is absent, even with later books waiting", async () => {
    await releasing([["dec-1", "2026-12-01"], ["undated", null]]);
    expect((await line()).html).toBe("");
  });

  it("a zero part is dropped (owner, Q4)", async () => {
    await releasing([["nov-1", "2026-11-20"]]);
    expect((await line()).html.replace(/<[^>]+>/g, "")).toBe("1 coming this month →");
    await releasing([["out-1", "2026-11-01"]]);
    expect((await line("2026-12-02")).html.replace(/<[^>]+>/g, "")).toBe("2 out now →");
  });

  it("the dashboard draws it inside the rollup slot, after the year's counts, the slots in their order", async () => {
    await releasing([["out-1", "2026-11-16"], ["nov-1", "2026-11-18"]]);
    vi.resetModules();
    vi.doMock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("../src/lib/auth")>()), requireUserId: async () => USER }));
    vi.doMock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => DAY }));
    vi.doMock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }), usePathname: () => "/books" }));
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const Books = (await import("../src/app/books/page")).default;
    const { UndoProvider } = await import("../src/components/Undo");
    const html = renderToStaticMarkup(createElement(UndoProvider, null, await Books()));
    const rollup = html.slice(html.indexOf('data-slot="rollup"'));
    expect(rollup.slice(0, rollup.indexOf("</section>"))).toMatch(
      /<\/dl><p class="coming-out"><a [^>]*href="\/books\/releases"[^>]*>1 out now · 1 coming this month/);
    const slots = [...html.matchAll(/data-slot="([a-z]+)"/g)].map((m) => m[1]);
    expect(slots).toEqual(["now", "next", "position", "situation", "rollup"]);
    await (await import("../src/db")).sql.end();
  });
});

describe("the parked review's line on the rollup slot (task 5.15, TASK-111, AC-4)", () => {
  /** Mid-month, so a monthly review 40 days back is due and one 10 days back isn't. */
  const DAY = "2026-11-17";
  async function dashboard() {
    vi.resetModules();
    vi.doMock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("../src/lib/auth")>()), requireUserId: async () => USER }));
    vi.doMock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => DAY }));
    vi.doMock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }), usePathname: () => "/books" }));
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const Books = (await import("../src/app/books/page")).default;
    const { UndoProvider } = await import("../src/components/Undo");
    try {
      return renderToStaticMarkup(createElement(UndoProvider, null, await Books()));
    } finally {
      await (await import("../src/db")).sql.end();
    }
  }
  const rollupOf = (html: string) => {
    const from = html.slice(html.indexOf('data-slot="rollup"'));
    return from.slice(0, from.indexOf("</section>"));
  };
  async function parked(n: number, reviewedOn: string | null) {
    // The quarter DAY is in and the next are planned, so no *Plan Q1 2027 →* line joins the rollup and these tests are about the
    // parked review's alone (task 5.34, TASK-212; truncateAll leaves quarter_planned alone, so a run's own state would decide it).
    await sql`TRUNCATE quarter_planned`;
    await sql`INSERT INTO quarter_planned (period) VALUES (${quarterOf(DAY)}), (${quarterAfter(quarterOf(DAY))})`;
    await books(...Array.from({ length: n }, (_, i) => ({ id: `pk${i}` })));
    for (let i = 0; i < n; i++) {
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, ${`pk${i}`}, 'parked', '2026-06-01')`;
    }
    await sql`INSERT INTO reading_settings (user_id, parked_review, parked_reviewed_on) VALUES (${USER}, 'monthly', ${reviewedOn})`;
  }

  it("due (monthly, 3 parked, last review 40 days ago): Review 3 parked →, grey, linking /parked, after Coming out and before the progress link", async () => {
    await parked(3, "2026-10-08");
    await books({ id: "out-1" });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('out-1', '2026-11-16')`;
    const html = await dashboard();
    const rollup = rollupOf(html);
    expect(rollup).toMatch(
      /<p class="coming-out">.*<\/p><p class="parked-line"><a [^>]*href="\/parked"[^>]*>Review 3 parked <span aria-hidden="true">→<\/span><\/a><\/p><p class="progress-link">/);
    expect(rollup).not.toMatch(/danger|style="[^"]*#/);
    const slots = [...html.matchAll(/data-slot="([a-z]+)"/g)].map((m) => m[1]);
    expect(slots).toEqual(["now", "next", "position", "situation", "rollup"]);
  });

  it("not due (reviewed 10 days ago), or nothing parked: no line, no link to /parked", async () => {
    await parked(2, "2026-11-07");
    expect(await dashboard()).not.toContain('href="/parked"');
    await sql`UPDATE book_status SET status = 'to_read', parked_on = NULL`;
    await sql`UPDATE reading_settings SET parked_reviewed_on = NULL`;
    const html = await dashboard();
    expect(html).not.toContain('href="/parked"');
    expect(html).not.toContain("parked-line");
  });
});
