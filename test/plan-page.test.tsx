// @vitest-environment node
// Task 2.10 (F-23, D-37, D-104, D-7): /books/plan, read against the TEST database and rendered with the
// page itself, then parsed back with happy-dom. Figures in the fixture are the fixture's own (D-7): what is
// asserted is a relationship to the capacity the view reports. The browser's half (the rail's pixels, the
// picker opening, axe) is test/e2e/plan-rail.spec.ts.
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { kWords } from "../src/lib/plan-rail";
import { testSql, truncateAll } from "./db";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => "test-user" }));
// The 10th of May 2027: Q2 is this quarter. Task 5.22's tests move it, and put it back after each.
const TODAY = "2027-05-10";
const clock = vi.hoisted(() => ({ day: "2027-05-10" }));
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day }));
// The tests below 5.34 are about the rows, the room and the sheet, written when every quarter took books: they open
// every quarter (as test/every-quarter-open.ts does elsewhere). The closed quarters' tests (task 5.34, TASK-211)
// turn the real rule on, and put it back after each.
const rule = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/plan-open", async (orig) => {
  const real = await orig<typeof import("../src/lib/plan-open")>();
  return { ...real, closedUntil: (...a: Parameters<typeof real.closedUntil>) => (rule.on ? real.closedUntil(...a) : null) };
});

// What the page hands the planning sheet's host (task 5.34, TASK-212): the quarter `?plan=` opens and the quarter due.
const host = vi.hoisted(() => ({
  initial: undefined as string | null | undefined, due: undefined as string | null | undefined, leftFrom: undefined as string | null | undefined,
}));
vi.mock("@/components/PlanSheet", async (orig) => {
  const real = await orig<typeof import("../src/components/PlanSheet")>();
  return {
    ...real,
    PlanSheetHost: (p: Parameters<typeof real.PlanSheetHost>[0]) => {
      host.initial = p.initial;
      host.due = p.figures.due;
      host.leftFrom = p.figures.leftFrom;
      return real.PlanSheetHost(p);
    },
  };
});

const USER = "test-user";
const sql = testSql();
let q: typeof import("../src/db/queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

type Seed = { id: string; title: string; period: string; ordinal: number | null; words?: number; pages?: number; author?: string; series?: string; position?: number };

async function seed(books: Seed[]) {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Ursula Fixture')`;
  await sql`INSERT INTO book_series (id, name, author_id) VALUES ('se', 'The Fixture Cycle', 'au')`;
  for (const b of books) {
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, word_count, word_count_source, page_count)
      VALUES (${b.id}, ${b.title}, ${b.author ? "au" : null}, ${b.series ? "se" : null}, ${b.position ?? null},
              ${b.words ?? null}, ${b.words == null ? null : "stated"}, ${b.pages ?? null})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${b.id}, 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${b.id}, ${b.period}, ${b.ordinal})`;
  }
}

async function page(search: { year?: string; plan?: string } = {}) {
  const { default: Plan } = await import("../src/app/books/plan/page");
  const html = renderToStaticMarkup(await Plan({ searchParams: Promise.resolve(search) }));
  const window = new Window();
  window.document.body.innerHTML = html;
  return { html, doc: window.document };
}

/** Q1 holds books; Q2–Q4 are empty. Q1 is behind: today is in Q2. */
const Q1_ONLY: Seed[] = [
  { id: "a", title: "Alpha", period: "2027-Q1", ordinal: 1, words: 200_000 },
  { id: "b", title: "Bravo", period: "2027-Q1", ordinal: 2, words: 150_000 },
];

/** Q2 (this quarter) holds three books whose ordinal order is not their title order; Q3 is over; Q4 empty. */
const MIXED: Seed[] = [
  ...Q1_ONLY,
  { id: "z", title: "Zulu", period: "2027-Q2", ordinal: 1, words: 120_000, author: "au", series: "se", position: 2 },
  { id: "m", title: "Mike", period: "2027-Q2", ordinal: 2, pages: 400 },
  { id: "k", title: "Kilo", period: "2027-Q2", ordinal: 3 },
  { id: "q1", title: "Quebec", period: "2027-Q3", ordinal: 1, words: 500_000 },
  { id: "q2", title: "Quartz", period: "2027-Q3", ordinal: 2, words: 400_000 },
  { id: "yr", title: "Yearly", period: "2027", ordinal: null, words: 90_000 },
];

describe("the open quarter and the summary rows (AC-3)", () => {
  beforeEach(() => seed(MIXED));

  it("opens exactly one quarter, this one, with its books in ordinal order and a Move named for each", async () => {
    const { doc } = await page();
    const open = doc.querySelectorAll(".plan-open");
    expect(open).toHaveLength(1);
    expect(open[0].getAttribute("data-period")).toBe("2027-Q2");
    // Ordinal order, not title order: Zulu, Mike, Kilo.
    const rows = [...open[0].querySelectorAll(".plan-row")];
    expect(rows.map((r) => r.querySelector(".row-title")?.textContent)).toEqual(["Zulu", "Mike", "Kilo"]);
    expect(rows.map((r) => r.getAttribute("data-book"))).toEqual(["z", "m", "k"]);
    const moves = [...open[0].querySelectorAll("button.plan-move")];
    expect(moves.map((m) => m.getAttribute("aria-label"))).toEqual(["Move Zulu", "Move Mike", "Move Kilo"]);
    for (const m of moves) expect(m.textContent).toBe("Move");
    expect(rows[0].querySelector(".row-sub")?.textContent).toBe("Ursula Fixture · The Fixture Cycle #2");
  });

  it("draws each of the other three as one summary button, collapsed, with its total, book count and room", async () => {
    const { doc } = await page();
    const sums = [...doc.querySelectorAll("button.plan-sum")];
    // The quarters ahead first, then Q1 inside *Earlier this year* (task 5.22).
    expect(sums.map((s) => s.getAttribute("data-period"))).toEqual(["2027-Q3", "2027-Q4", "2027-Q1"]);
    const sumOf = (p: string) => sums.find((s) => s.getAttribute("data-period") === p)!;
    for (const s of sums) expect(s.getAttribute("aria-expanded")).toBe("false");
    const { quarters } = await q.planCapacity(USER, 2027);
    const q1 = sumOf("2027-Q1");
    expect(q1.textContent).toContain("Q1 2027");
    expect(q1.textContent).toContain(kWords(350_000));
    expect(q1.textContent).toContain("2 books");
    expect(q1.textContent).toContain(`${kWords(quarters[0].capacity - 350_000)} room`);
    expect(sumOf("2027-Q4").textContent).toContain("0 books");
    // The open quarter's heading says its words against its capacity.
    expect(doc.querySelector(".plan-open h2")?.textContent).toContain(`${kWords(quarters[1].plannedWords)} of ${kWords(quarters[1].capacity)}`);
    // Move is on the open quarter's rows only.
    expect(doc.querySelectorAll("button.plan-move")).toHaveLength(3);
  });

  it("leaves the fifth lane's books and On deck out of every list: rows are quarters' books", async () => {
    const { doc } = await page();
    expect(doc.querySelector('[data-book="yr"].plan-row')).toBeNull();
    // ...but the year's book is a block in the rail's fifth lane.
    expect(doc.querySelector('.qcol.nq [data-book="yr"]')).not.toBeNull();
  });

  it("an estimated count reads ~ on its row, and a book with none says so", async () => {
    const { doc } = await page();
    const words = (id: string) => doc.querySelector(`.plan-row[data-book="${id}"] .rm`);
    expect(words("z")?.textContent).toBe("120k");
    expect(words("z")?.hasAttribute("data-wc")).toBe(false);
    // 400 pages at 275 words a page.
    expect(words("m")?.textContent).toBe("~110k");
    expect(words("m")?.getAttribute("data-wc")).toBe("estimated");
    expect(words("k")?.textContent).toBe("no count");
  });

  it("starts on this quarter this year, and on Q1 in a later year", async () => {
    expect((await page()).doc.querySelector(".plan-open")?.getAttribute("data-period")).toBe("2027-Q2");
    const later = (await page({ year: "2028" })).doc;
    expect(later.querySelector(".plan-open")?.getAttribute("data-period")).toBe("2028-Q1");
    expect(later.querySelectorAll("button.plan-sum")).toHaveLength(3);
  });
});

describe("the year you're in opens on the quarter you're in (task 5.22)", () => {
  beforeEach(() => seed([]));
  afterEach(() => { clock.day = TODAY; });

  /** The quarters in the order the page draws them: those ahead, then those inside *Earlier this year*. */
  function drawn(doc: Awaited<ReturnType<typeof page>>["doc"]) {
    const all = [...doc.querySelectorAll(".plan-quarters [data-period]")];
    return {
      ahead: all.filter((el) => el.closest(".plan-earlier") === null).map((el) => el.getAttribute("data-period")),
      earlier: all.filter((el) => el.closest(".plan-earlier") !== null).map((el) => el.getAttribute("data-period")),
    };
  }

  it("on 2026-12-01 draws Q4 first and Q1–Q3, in order, behind a closed Earlier this year; 2027 draws Q1–Q4 (AC-1)", async () => {
    clock.day = "2026-12-01";
    const { doc } = await page();
    expect(drawn(doc)).toEqual({ ahead: ["2026-Q4"], earlier: ["2026-Q1", "2026-Q2", "2026-Q3"] });
    expect(doc.querySelector(".plan-open")?.getAttribute("data-period")).toBe("2026-Q4");
    const button = doc.querySelectorAll(".plan-earlier > button");
    expect(button).toHaveLength(1);
    expect(button[0].getAttribute("type")).toBe("button");
    expect(button[0].textContent).toBe("Earlier this year");
    expect(button[0].getAttribute("aria-expanded")).toBe("false");
    // The button names the panel it opens, and the panel is hidden until it does.
    const panel = doc.getElementById(button[0].getAttribute("aria-controls") ?? "");
    expect(panel?.closest(".plan-earlier")).not.toBeNull();
    expect(panel?.hasAttribute("hidden")).toBe(true);
    expect([...panel!.querySelectorAll("[data-period]")].map((el) => el.getAttribute("data-period"))).toEqual(["2026-Q1", "2026-Q2", "2026-Q3"]);

    const next = (await page({ year: "2027" })).doc;
    expect(drawn(next)).toEqual({ ahead: ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"], earlier: [] });
    expect(next.querySelector(".plan-earlier")).toBeNull();
  });

  it("in Q2 draws Q2, Q3, Q4 and Earlier this year holds Q1 alone (AC-2)", async () => {
    const { doc } = await page();
    expect(drawn(doc)).toEqual({ ahead: ["2027-Q2", "2027-Q3", "2027-Q4"], earlier: ["2027-Q1"] });
  });

  it("in Q1 draws no Earlier this year (AC-2)", async () => {
    clock.day = "2027-02-10";
    const { doc } = await page();
    expect(drawn(doc)).toEqual({ ahead: ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"], earlier: [] });
    expect(doc.querySelector(".plan-earlier")).toBeNull();
    expect(doc.body.textContent).not.toContain("Earlier this year");
  });

  it("a quarter inside the group is still a quarter row, with Plan this quarter…, and the one you're in is open (AC-3)", async () => {
    clock.day = "2026-12-01";
    const { doc } = await page();
    for (const n of [1, 2, 3]) {
      const row = doc.querySelector(`.plan-earlier button.plan-sum[data-period="2026-Q${n}"]`)?.closest(".plan-sum-row");
      expect(row?.querySelector("button.plan-sum")?.getAttribute("aria-expanded")).toBe("false");
      expect(row?.querySelector("button.plan-this")?.getAttribute("data-plan-target")).toBe(`2026-Q${n}`);
    }
    expect(doc.querySelectorAll(".plan-open")).toHaveLength(1);
    expect(doc.querySelector(".plan-earlier .plan-open")).toBeNull();
  });
});

describe("a row names the author, the universe, then the series and number (task 2.2j, D-134)", () => {
  beforeEach(async () => {
    // truncateAll leaves the universes, and truncating them cascades to the books: clear them first.
    await sql`TRUNCATE book_universes CASCADE`;
    await seed(MIXED);
    await sql`INSERT INTO book_universes (id, name) VALUES ('un', 'Fixture Universe')`;
    await sql`UPDATE books SET universe_id = 'un' WHERE id = 'z'`;
  });

  it("planRows returns the universe's name, null for a book in none", async () => {
    const rows = await q.planRows(USER, 2027);
    expect(rows.find((r) => r.id === "z")?.universe).toBe("Fixture Universe");
    expect(rows.find((r) => r.id === "m")?.universe).toBeNull();
    expect(rows).toHaveLength(new Set(rows.map((r) => r.id + r.period)).size);
  });

  it("the open quarter's row reads the same line the dashboard does", async () => {
    const { doc } = await page();
    expect(doc.querySelector('.plan-row[data-book="z"] .row-sub')?.textContent)
      .toBe("Ursula Fixture · Fixture Universe · The Fixture Cycle #2");
  });
});

// Task 5.9b, 1 of 3 (TASK-140, F-38, D-134; AC-2, AC-3): the plan screens' place lines link their names, as the
// Library's do (5.9): the open quarter's rows, the planning sheet's suggestion rows and the picker's header.
// The queries carry the ids; a surface with none (Add books' By hand, Parked's Plan) draws its line as text.
describe("the plan screens link a book's author, universe and series (task 5.9b, TASK-140)", () => {
  const AU = "/books/authors/au";
  const ALL = [["Ursula Fixture", AU], ["Fixture Universe", "/books/universes/un"], ["The Fixture Cycle", "/books/series/se"]];
  type Anchored = { querySelectorAll(s: string): Iterable<{ textContent: string | null; getAttribute(n: string): string | null }> };
  const links = (root: Anchored | null | undefined) =>
    [...(root?.querySelectorAll("a") ?? [])].map((a) => [a.textContent, a.getAttribute("href")]);

  beforeEach(async () => {
    await sql`TRUNCATE book_universes CASCADE`;
    await seed([
      ...MIXED,
      { id: "od", title: "Ondeck", period: "on_deck", ordinal: 1, words: 100_000, author: "au", series: "se", position: 3 },
    ]);
    await sql`INSERT INTO book_universes (id, name) VALUES ('un', 'Fixture Universe')`;
    await sql`UPDATE books SET universe_id = 'un' WHERE id IN ('z', 'od')`;
    // Mike is a standalone by the author: no series, no universe.
    await sql`UPDATE books SET author_id = 'au' WHERE id = 'm'`;
  });

  it("planRows, planBook and planSuggestions carry the ids; null for what a book has none of", async () => {
    const rows = await q.planRows(USER, 2027);
    const ids = (r: { authorId: string | null; seriesId: string | null; universeId: string | null }) =>
      [r.authorId, r.seriesId, r.universeId];
    expect(ids(rows.find((r) => r.id === "z")!)).toEqual(["au", "se", "un"]);
    expect(ids(rows.find((r) => r.id === "m")!)).toEqual(["au", null, null]);
    expect(ids(rows.find((r) => r.id === "k")!)).toEqual([null, null, null]);
    const book = (await q.planBook(USER, "z"))!;
    expect([book.author_id, book.series_id, book.universe_id]).toEqual(["au", "se", "un"]);
    const standalone = (await q.planBook(USER, "m"))!;
    expect([standalone.author_id, standalone.series_id, standalone.universe_id]).toEqual(["au", null, null]);
    const sug = (await q.planSuggestions(USER, "2027-Q4", "2027-05-10")).find((s) => s.id === "od")!;
    expect(ids(sug)).toEqual(["au", "se", "un"]);
  });

  it("a soft-deleted book is no row and no planBook (Hard rule 4)", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id IN ('z', 'od')`;
    expect((await q.planRows(USER, 2027)).some((r) => r.id === "z")).toBe(false);
    expect(await q.planBook(USER, "z")).toBeNull();
    expect((await q.planSuggestions(USER, "2027-Q4", "2027-05-10")).some((s) => s.id === "od")).toBe(false);
  });

  it("the open quarter's rows link the three names, and a standalone's author alone (AC-2, AC-3)", async () => {
    const { doc } = await page();
    const z = doc.querySelector('.plan-row[data-book="z"] .row-sub');
    expect(z?.textContent).toBe("Ursula Fixture · Fixture Universe · The Fixture Cycle #2");
    expect(links(z)).toEqual(ALL);
    const m = doc.querySelector('.plan-row[data-book="m"] .row-sub');
    expect(m?.textContent).toBe("Ursula Fixture");
    expect(links(m)).toEqual([["Ursula Fixture", AU]]);
    // A book with no author, series or universe draws an empty line, as before.
    expect(doc.querySelector('.plan-row[data-book="k"] .row-sub')?.textContent).toBe("");
    // The row's own control is a sibling, never wrapping a place link (AC-4).
    expect(doc.querySelectorAll(".plan-row a a")).toHaveLength(0);
    expect(doc.querySelector('.plan-row[data-book="z"] button.plan-move')).not.toBeNull();
  });

  it("the planning sheet's suggestion row links them too (AC-2)", async () => {
    const { Row } = await import("../src/components/PlanSheet");
    const s = (await q.planSuggestions(USER, "2027-Q4", "2027-05-10")).find((x) => x.id === "od")!;
    const html = renderToStaticMarkup(createElement("ul", null, createElement(Row, {
      s, target: "2027-Q4", year: 2027, isYear: false, placed: undefined, busy: false, error: undefined,
      onPlace: () => {}, onUndo: () => {}, onHide: () => {},
    })));
    const window = new Window();
    window.document.body.innerHTML = html;
    const sub = window.document.querySelector(".ps-sub");
    expect(sub?.textContent).toBe("Ursula Fixture · Fixture Universe · The Fixture Cycle #3");
    expect(links(sub)).toEqual(ALL);
    // A suggestion with no series or universe: the author link alone, the line unchanged.
    const bare = renderToStaticMarkup(createElement("ul", null, createElement(Row, {
      s: { ...s, universe: null, universeId: null, series: null, seriesId: null, seriesPosition: null },
      target: "2027-Q4", year: 2027, isYear: false, placed: undefined, busy: false, error: undefined,
      onPlace: () => {}, onUndo: () => {}, onHide: () => {},
    })));
    window.document.body.innerHTML = bare;
    expect(window.document.querySelector(".ps-sub")?.textContent).toBe("Ursula Fixture");
    expect(links(window.document.querySelector(".ps-sub"))).toEqual([["Ursula Fixture", AU]]);
  });

  it("the picker's header links them when it has the ids, and is text when it has none (AC-2, AC-3)", async () => {
    const { PlanPickerBody } = await import("../src/components/PlanPicker");
    const head = (book: Record<string, unknown>) => {
      const window = new Window();
      window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanPickerBody, {
        book: { words: 100_000, estimated: false, ...book } as never, verb: "Move", onConfirm: async () => null, onCancel: () => {},
      }));
      return window.document.querySelector(".pp-by");
    };
    const full = { author: "Ursula Fixture", universe: "Fixture Universe", series: "The Fixture Cycle", series_position: 2 };
    const linked = head({ ...full, author_id: "au", universe_id: "un", series_id: "se" });
    expect(linked?.textContent).toBe("Ursula Fixture · Fixture Universe · The Fixture Cycle #2 · 100k words");
    expect(links(linked)).toEqual(ALL);
    const plain = head(full);
    expect(plain?.textContent).toBe("Ursula Fixture · Fixture Universe · The Fixture Cycle #2 · 100k words");
    expect(links(plain)).toEqual([]);
    // A standalone: the author link and the count, no series or universe link.
    const solo = head({ author: "Ursula Fixture", author_id: "au" });
    expect(solo?.textContent).toBe("Ursula Fixture · 100k words");
    expect(links(solo)).toEqual([["Ursula Fixture", AU]]);
    // No place and no author: the count alone, as before.
    expect(head({ author: null })?.textContent).toBe("100k words");
  });
});

// Task 4.5 (AC-5, D-98): a book's hue is its Calibre top-level genre's family, else --g8 (since
// TASK-089 there is no workbook genre to fall back on), and the rail and the open quarter's rows draw
// it from the same genres.
describe("a book's hue comes from its Calibre genres, the same on the rail and the rows (task 4.5, AC-5)", () => {
  beforeEach(async () => {
    await seed(MIXED);
    // z: Calibre's Science Fiction and Young Adult paths → --g2. m: Calibre gives it none, so it has
    // none (once the workbook's Fantasy, --g1; TASK-089 AC-5) → --g8. k: none at all → --g8.
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('z', 'Young Adult.Dystopia'), ('z', 'Science Fiction.Space Opera')`;
  });

  const hue = (el: { getAttribute(name: string): string | null } | null) =>
    /--hue:\s*var\((--g\d)\)/.exec(el?.getAttribute("style") ?? "")?.[1] ?? null;

  it("planRail and planRows return the book's top-level genres, Calibre's first", async () => {
    const rail = Object.fromEntries((await q.planRail(USER, 2027)).map((b) => [b.id, b.genres]));
    expect(rail).toMatchObject({ z: ["Science Fiction", "Young Adult"], m: [], a: [] });
    const rows = Object.fromEntries((await q.planRows(USER, 2027)).map((r) => [r.id, r.genres]));
    expect(rows).toMatchObject({ z: ["Science Fiction", "Young Adult"], m: [], k: [] });
  });

  it("draws each book in its family's hue, the same on its rail block and its row", async () => {
    const { doc } = await page();
    for (const [id, expected] of [["z", "--g2"], ["m", "--g8"]] as const) {
      expect(hue(doc.querySelector(`.plan-row[data-book="${id}"]`)), `row ${id}`).toBe(expected);
      expect(hue(doc.querySelector(`button.qb[data-book="${id}"]`)), `rail ${id}`).toBe(expected);
    }
    // No word count, no block; its row still draws the no-genre hue.
    expect(hue(doc.querySelector('.plan-row[data-book="k"]'))).toBe("--g8");
  });

  it("draws the same hue on the books dashboard's quarter strip (quarterBlocks)", async () => {
    const { quarters } = await q.planCapacity(USER, 2027);
    const { default: QuarterStrip } = await import("../src/components/QuarterStrip");
    const blocks = await q.quarterBlocks(USER, "2027-Q2");
    expect(Object.fromEntries(blocks.map((b) => [b.id, b.genres]))).toMatchObject({ z: ["Science Fiction", "Young Adult"], m: [] });
    const strip = new Window();
    strip.document.body.innerHTML = renderToStaticMarkup(createElement(QuarterStrip, { cap: quarters[1], blocks, inHand: null }));
    expect(hue(strip.document.querySelector('button.qb[data-book="z"]'))).toBe("--g2");
    expect(hue(strip.document.querySelector('button.qb[data-book="m"]'))).toBe("--g8");
  });
});

describe("one empty state, not one per empty quarter (AC-4)", () => {
  beforeEach(() => seed(Q1_ONLY));

  it("names the room across Q2–Q4: each quarter's capacity summed, less what they hold", async () => {
    const { doc } = await page();
    const { quarters } = await q.planCapacity(USER, 2027);
    const room = quarters.slice(1).reduce((n, c) => n + c.capacity - c.plannedWords, 0);
    const line = doc.querySelectorAll(".plan-room-line");
    expect(line).toHaveLength(1);
    expect(line[0].textContent).toBe(`${kWords(room)} of room across Q2–Q4`);
    // 2.10b's Suggest opens the planning sheet at the quarter ahead with the most room: Q2–Q4 are empty, but Q2 is
    // the quarter you're in and counts only its days left, 10 May to 30 Jun (5.21, D-203), so the first whole one, Q3.
    expect(quarters[1].capacity).toBe(52 * 45 * 185);
    expect(doc.querySelector(".plan-room-sub")?.textContent).toBe("Suggest finds books for the quarter with the most room.");
    const suggest = doc.querySelector(".plan-room button.plan-suggest");
    expect(suggest?.textContent).toBe("Suggest");
    expect(suggest?.getAttribute("data-plan-target")).toBe("2027-Q3");
    expect(doc.querySelector('.plan-room a[href="/books/list"]')).toBeNull();
  });

  it("opens the planning sheet from the header and from every quarter (task 2.10b, AC-2)", async () => {
    const { doc } = await page();
    expect(doc.querySelector('.plan-head button[data-plan-target="2027"]')?.textContent).toBe("Plan 2027…");
    // Beside it, + Add books (the mockup's desktop header; TASK-069's follow-up).
    expect([...doc.querySelectorAll(".plan-head-acts button")].map((b) => b.textContent)).toEqual(["Plan 2027…", "+ Add books"]);
    expect([...doc.querySelectorAll("button.plan-this")].map((b) => b.getAttribute("data-plan-target")).sort())
      .toEqual(["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]);
  });

  it("Suggest skips a quarter already past and picks the roomiest ahead", async () => {
    // Q2 (this quarter) takes a book: Q3 and Q4 are equal and emptier, so Suggest opens Q3; Q1, past, is never chosen.
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('sug', 'Suggest Holder', 50000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'sug', 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'sug', '2027-Q2', 1)`;
    const { doc } = await page();
    expect(doc.querySelector(".plan-room button.plan-suggest")?.getAttribute("data-plan-target")).toBe("2027-Q3");
  });

  it("draws no empty state of its own for the open quarter or a summary row", async () => {
    const { doc, html } = await page();
    // The open quarter (Q2) is empty: heading only, no list, no message.
    expect(doc.querySelector(".plan-open")?.getAttribute("data-period")).toBe("2027-Q2");
    expect(doc.querySelectorAll(".plan-open .plan-row")).toHaveLength(0);
    expect(doc.querySelectorAll(".plan-open ul")).toHaveLength(0);
    expect(doc.querySelectorAll(".empty")).toHaveLength(0);
    expect(doc.querySelectorAll(".plan-room")).toHaveLength(1);
    expect(html.match(/of room/g)).toHaveLength(1);
  });

  it("counts the quarters ahead that hold books: what they hold comes off their capacity", async () => {
    await seed([
      ...Q1_ONLY,
      { id: "c", title: "Charlie", period: "2027-Q2", ordinal: 1, words: 100_000 },
      { id: "d", title: "Delta", period: "2027-Q3", ordinal: 1, words: 100_000 },
      { id: "e", title: "Echo", period: "2027-Q4", ordinal: 1, words: 100_000 },
    ]);
    const { quarters } = await q.planCapacity(USER, 2027);
    const room = quarters.slice(1).reduce((n, c) => n + c.capacity - c.plannedWords, 0);
    expect((await page()).doc.querySelector(".plan-room-line")?.textContent).toBe(`${kWords(room)} of room across Q2–Q4`);
  });

  it("is not drawn when no quarter ahead has room", async () => {
    await seed([
      ...Q1_ONLY,
      { id: "c", title: "Charlie", period: "2027-Q2", ordinal: 1, words: 900_000 },
      { id: "d", title: "Delta", period: "2027-Q3", ordinal: 1, words: 900_000 },
      { id: "e", title: "Echo", period: "2027-Q4", ordinal: 1, words: 900_000 },
    ]);
    expect((await page()).doc.querySelectorAll(".plan-room")).toHaveLength(0);
  });
});

describe("amber for over, never red (AC-4)", () => {
  beforeEach(() => seed(MIXED));

  it("an over quarter's badges are .bdg.bl everywhere, and nothing on the page is a danger class", async () => {
    const { doc, html } = await page();
    const { quarters } = await q.planCapacity(USER, 2027);
    const over = quarters[2].plannedWords - quarters[2].capacity;
    expect(over).toBeGreaterThan(0);
    const q3 = doc.querySelector('button.plan-sum[data-period="2027-Q3"] .bdg');
    expect(q3?.className).toBe("bdg bl");
    expect(q3?.textContent).toBe(`over ${kWords(over)}`);
    // The rail's footer badges are the same amber.
    for (const badge of doc.querySelectorAll(".qfoot .bdg.bl")) expect(badge.className).toContain("bl");
    expect(html).not.toMatch(/danger|\bdg\b|#[0-9a-f]{3,8}\b/i);
    // A quarter with room says so in grey, not in amber.
    expect(doc.querySelector('button.plan-sum[data-period="2027-Q4"] .bdg')?.className).toBe("bdg dn");
  });
});

describe("the rail and the dashboard read the same totals (AC-1)", () => {
  beforeEach(() => seed(MIXED));

  it("a quarter's footer on this page and the dashboard strip's figure both come from planCapacity", async () => {
    const { doc } = await page();
    const { quarters } = await q.planCapacity(USER, 2027);
    const { default: QuarterStrip } = await import("../src/components/QuarterStrip");
    const blocks = await q.quarterBlocks(USER, "2027-Q3");
    const strip = new Window();
    strip.document.body.innerHTML = renderToStaticMarkup(createElement(QuarterStrip, { cap: quarters[2], blocks, inHand: null }));
    const planned = kWords(quarters[2].plannedWords);
    expect(strip.document.querySelector(".qfigs .qfig")?.textContent).toContain(`${planned} planned`);
    expect(doc.querySelector('.qcol[data-period="2027-Q3"] .qfoot .mono')?.textContent).toContain(planned);
    // ...and the words of the blocks each draws add up to that same total.
    const sum = (rows: { words: number }[]) => rows.reduce((n, r) => n + r.words, 0);
    expect(sum(blocks)).toBe(quarters[2].plannedWords);
    expect(sum((await q.planRail(USER, 2027)).filter((r) => r.period === "2027-Q3"))).toBe(quarters[2].plannedWords);
    expect(sum((await q.planRows(USER, 2027)).filter((r) => r.period === "2027-Q3" && r.words !== null) as { words: number }[]))
      .toBe(quarters[2].plannedWords);
  });
});

describe("the year switch", () => {
  beforeEach(() => seed(MIXED));

  it("links this year and the next four, and marks the one shown", async () => {
    const { doc } = await page();
    const chips = [...doc.querySelectorAll('nav[aria-label="Year"] a')];
    expect(chips.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([
      ["2027", "/books/plan", "true"],
      ["2028", "/books/plan?year=2028", "false"],
      ["2029", "/books/plan?year=2029", "false"],
      ["2030", "/books/plan?year=2030", "false"],
      ["2031", "/books/plan?year=2031", "false"],
    ]);
    expect([...(await page({ year: "2029" })).doc.querySelectorAll('nav[aria-label="Year"] a[aria-current="true"]')].map((a) => a.textContent)).toEqual(["2029"]);
  });

  it("reads an out-of-range or malformed year as this year", async () => {
    for (const year of ["1999", "2040", "soon", "2027.5"]) {
      const { doc } = await page({ year });
      expect(doc.querySelector('nav[aria-label="Year"] a[aria-current="true"]')?.textContent, year).toBe("2027");
      expect(doc.querySelector(".planrail")?.getAttribute("aria-label"), year).toBe("Plan 2027");
    }
  });

  it("heads the page Plan, with the year's running total under it", async () => {
    const { doc } = await page();
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")?.textContent).toBe("Plan");
    const { year } = await q.planCapacity(USER, 2027);
    expect(doc.querySelector(".plan-total")?.textContent).toBe(`${year.books} books · ${kWords(year.plannedWords)} of ${kWords(year.capacity)}`);
    expect((await page({ year: "2030" })).doc.querySelector(".plan-total")?.textContent).toBe("2030: nothing planned");
  });
});

// Task 5.34, part 3 of 4 (TASK-211, D-210): a quarter not open yet is drawn closed. Today 2026-12-18 and N = 2
// (no settings row): 2027-Q1 has just opened; Q2, Q3 and Q4 open on 18 Mar, 17 Jun and 17 Sep. Q2 holds a book
// planned before 5.34 (TASK-209 AC-5: it stays); Q3 and Q4 hold nothing.
describe("closed quarters on the plan page (task 5.34, TASK-211, AC-3)", () => {
  beforeEach(async () => {
    rule.on = true;
    clock.day = "2026-12-18";
    await seed([{ id: "held", title: "Held Over", period: "2027-Q2", ordinal: 1, words: 120_000 }]);
  });
  afterEach(() => {
    rule.on = false;
    clock.day = TODAY;
  });

  /** The row a quarter is drawn as: its summary row or its open block. */
  const rowOf = (doc: Awaited<ReturnType<typeof page>>["doc"], period: string) => doc.querySelector(`.plan-quarters [data-period="${period}"]`)?.closest(".plan-sum-row, .plan-open") ?? null;

  it("an empty Q3 is a summary row reading Opens 17 Jun, nothing to press, no Plan this quarter…", async () => {
    const { doc } = await page({ year: "2027" });
    const q3 = rowOf(doc, "2027-Q3")!;
    expect(q3.getAttribute("data-closed")).toBe("true");
    expect(q3.textContent).toBe("Q3 2027Opens 17 Jun");
    // A row, not a control: nothing in it to open, plan or press.
    expect(q3.querySelectorAll("button, a")).toHaveLength(0);
    expect(rowOf(doc, "2027-Q4")?.textContent).toBe("Q4 2027Opens 17 Sep");
    // Plan this quarter… is on the open quarter only; the closed ones offer none.
    expect([...doc.querySelectorAll("button.plan-this")].map((b) => b.getAttribute("data-plan-target"))).toEqual(["2027-Q1"]);
  });

  it("Suggest never names a closed quarter, and the room row counts the open quarter only", async () => {
    const { doc } = await page({ year: "2027" });
    const suggest = doc.querySelectorAll(".plan-room button.plan-suggest");
    expect(suggest).toHaveLength(1);
    expect(suggest[0].getAttribute("data-plan-target")).toBe("2027-Q1");
    expect(doc.querySelector(".plan-room-line")?.textContent).toMatch(/ of room in Q1$/);
    // A year with every quarter closed has no room to offer, so no room row and no Suggest.
    const later = (await page({ year: "2028" })).doc;
    expect(later.querySelectorAll(".plan-room, button.plan-suggest")).toHaveLength(0);
    expect(later.querySelectorAll("button.plan-this")).toHaveLength(0);
    expect(rowOf(later, "2028-Q1")?.textContent).toBe("Q1 2028Opens 18 Dec");
  });

  it("a Q2 that holds a book lists it, with Opens 18 Mar in place of Plan this quarter…", async () => {
    // Folded, its summary row still opens it and says when it opens where the button was.
    const { doc } = await page({ year: "2027" });
    const folded = rowOf(doc, "2027-Q2")!;
    expect(folded.querySelector("button.plan-sum")?.textContent).toContain("1 book");
    expect(folded.querySelector(".plan-this-closed")?.textContent).toBe("Opens 18 Mar");
    expect(folded.querySelector("button.plan-this")).toBeNull();
    // Opened (the quarter pressed), it lists the book with its Move, and still no Plan this quarter….
    const { default: PlanQuarterRows } = await import("../src/components/PlanQuarterRows");
    const { PlanSheetHost } = await import("../src/components/PlanSheet");
    const { closedUntil } = await import("../src/lib/plan-open");
    const capacity = await q.planCapacity(USER, 2027);
    const quarters = capacity.quarters.map((c) => ({ ...c, opensOn: closedUntil(c.period, "2026-12-18", 2) }));
    const window = new Window();
    const rows = createElement(PlanQuarterRows, { quarters, rows: await q.planRows(USER, 2027), focus: 2, room: null, suggest: null });
    window.document.body.innerHTML = renderToStaticMarkup(
      <PlanSheetHost figures={{ year: 2027, total: capacity.year, quarters: capacity.quarters, settled: false }}>{rows}</PlanSheetHost>,
    );
    const open = window.document.querySelector('.plan-open[data-period="2027-Q2"]')!;
    expect([...open.querySelectorAll(".plan-row .row-title")].map((t) => t.textContent)).toEqual(["Held Over"]);
    expect(open.querySelector('button.plan-move[aria-label="Move Held Over"]')).not.toBeNull();
    expect(open.querySelector("button.plan-this")).toBeNull();
    expect(open.querySelector(".plan-this-closed")?.textContent).toBe("Opens 18 Mar");
  });

  it("the rail's closed columns say when they open and take no drop; the open one carries no mark", async () => {
    const { doc, html } = await page({ year: "2027" });
    const col = (p: string) => doc.querySelector(`.qcol[data-period="${p}"]`)!;
    expect(col("2027-Q1").hasAttribute("data-closed")).toBe(false);
    expect(col("2027-Q1").querySelector(".qopens")).toBeNull();
    expect(col("2027-Q3").getAttribute("data-closed")).toBe("true");
    expect(col("2027-Q3").querySelector(".qopens")?.textContent).toBe("Opens 17 Jun");
    // The book planned before stays drawn as a block in its now-closed column.
    expect(col("2027-Q2").querySelector('button.qb[data-book="held"]')).not.toBeNull();
    // Grey, never red.
    expect(html).not.toMatch(/danger/);
  });
});

describe("the reminder's link opens the sheet on the due quarter (task 5.34, TASK-212, AC-3)", () => {
  beforeEach(async () => {
    rule.on = true;
    clock.day = "2026-12-18";
    await seed([{ id: "held", title: "Held Over", period: "2027-Q2", ordinal: 1, words: 120_000 }]);
    // truncateAll leaves quarter_planned alone: nothing recorded, so 2027-Q1 is due, whatever an earlier file left.
    await sql`TRUNCATE quarter_planned`;
  });
  afterEach(() => {
    rule.on = false;
    clock.day = TODAY;
  });

  it("?plan=2027-Q1 on 2027 opens on that open quarter, and the page names it as the quarter due", async () => {
    await page({ year: "2027", plan: "2027-Q1" });
    expect(host.initial).toBe("2027-Q1");
    expect(host.due).toBe("2027-Q1");
  });

  it("opens nothing for a closed quarter, a bare year, another year's quarter, or a malformed value", async () => {
    for (const plan of ["2027-Q2", "2027", "2028-Q1", "2027-Q5", "soon", "on_deck"]) {
      await page({ year: "2027", plan });
      expect(host.initial, plan).toBeNull();
    }
    await page({ year: "2027" });
    expect(host.initial).toBeNull();
  });

  it("names no quarter due once 2027-Q1 is recorded as planned", async () => {
    // truncateAll leaves quarter_planned alone: start it empty, as test/plan-reminder.test.ts does.
    await sql`TRUNCATE quarter_planned`;
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4'), ('2027-Q1')`;
    await page({ year: "2027", plan: "2027-Q1" });
    expect(host.due).toBeNull();
  });

  it("a year's sheet draws a closed quarter chip as the picker does: disabled, reading Opens 18 Mar, with nothing to press", async () => {
    const { Row } = await import("../src/components/PlanSheet");
    const s = (await q.planSuggestions(USER, "2027", "2026-12-18"))[0] ?? {
      id: "x", title: "Held Over", author: null, authorId: null, universe: null, universeId: null, series: null, seriesId: null,
      seriesPosition: null, words: 120_000, estimated: false, period: null, detail: "", unlisted: false, status: "to_read",
    };
    const html = renderToStaticMarkup(createElement("ul", null, createElement(Row, {
      s: s as never, target: "2027", year: 2027, isYear: true, placed: undefined, busy: false, error: undefined,
      opensOn: [null, "2027-03-18", "2027-06-17", "2027-09-17"], onPlace: () => {}, onUndo: () => {}, onHide: () => {},
    })));
    const window = new Window();
    window.document.body.innerHTML = html;
    const chip = (to: string) => window.document.querySelector(`.ps-chip[data-to="${to}"]`)!;
    expect(chip("2027").hasAttribute("aria-disabled")).toBe(false);
    expect(chip("2027-Q1").hasAttribute("aria-disabled")).toBe(false);
    for (const [to, day] of [["2027-Q2", "18 Mar"], ["2027-Q3", "17 Jun"], ["2027-Q4", "17 Sep"]]) {
      expect(chip(to).getAttribute("aria-disabled"), to).toBe("true");
      expect(chip(to).querySelector(".ps-opens")?.textContent, to).toBe(`Opens ${day}`);
      const why = chip(to).getAttribute("aria-describedby")!;
      expect(window.document.getElementById(why)?.textContent).toBe(`Opens ${day}`);
    }
  });
});

describe("a book that was removed or has no quarter is no row (Hard rule 4)", () => {
  beforeEach(() => seed(MIXED));

  it("a soft-deleted book is in no row and no block", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'z'`;
    const { doc } = await page();
    expect(doc.querySelector('[data-book="z"]')).toBeNull();
  });
});

// TASK-214 (5.35, 2 of 2): the sheet for the quarter the plan is due for starts with *Left from Q4* when the review is one step with it.
describe("the plan sheet carries the quarter's review when it is one step with the plan (task 5.35, TASK-214, AC-4)", () => {
  beforeEach(async () => {
    clock.day = "2027-01-01";
    await seed([
      { id: "left", title: "Left Behind", period: "2026-Q4", ordinal: 1, words: 90_000 },
      { id: "next", title: "Next Up", period: "2027-Q1", ordinal: 1, words: 90_000 },
    ]);
    await sql`TRUNCATE quarter_planned`;
  });
  afterEach(() => {
    clock.day = TODAY;
  });

  it("names 2026-Q4 as what the sheet for 2027-Q1 starts from, while a book is left in it and 2027-Q1 is due", async () => {
    await page({ year: "2027", plan: "2027-Q1" });
    expect(host.due).toBe("2027-Q1");
    expect(host.leftFrom).toBe("2026-Q4");
  });

  it("names nothing once 2027-Q1 is recorded as planned (the dashboard line is the review's alone then), or when nothing is left", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2027-Q1')`;
    await page({ year: "2027", plan: "2027-Q1" });
    expect(host.leftFrom).toBeNull();
    await sql`TRUNCATE quarter_planned`;
    await sql`DELETE FROM reading_plan WHERE book_id = 'left'`;
    await page({ year: "2027", plan: "2027-Q1" });
    expect(host.leftFrom).toBeNull();
  });
});
