// Task 5.61, part 1 of 2 (TASK-300, F-65, D-253): Draft my quarter, a whole quarter proposed from what the planning
// sheet could list. The rules are `draftQuarter` and `swapPick` (src/lib/plan-draft.ts), proved here on plain books;
// the pool is `draftPool`'s (src/db/plan-recipe-queries.ts), proved through GET /api/plan/draft against the TEST database.
// Accepting a draft is test/plan-place-many.test.ts; TASK-301 draws the screen.
// Task 5.64 (TASK-306): Surprise me, one book from the same pool, `surprise` and GET /api/plan/surprise. Its card is
// test/surprise-me.test.tsx.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { type DraftBook, draftQuarter, fillPlaces, settle, surprise, swapPick, whyItFits } from "../src/lib/plan-draft";
import { fillRecipe, meetsSlot, type RecipeSlot } from "../src/lib/plan-recipe";
import type { QuarterDraft, QuarterSurprise } from "../src/db/plan-recipe-queries";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** 2027-Q1 is open from 18 December (5.34) and not yet begun, so its capacity is a whole quarter's. */
const clock = vi.hoisted(() => ({ day: "2026-12-20" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const slot = (kind: RecipeSlot["kind"], count: number, value: string | null = null): RecipeSlot => ({ kind, value, count });
const LONG_AND_SHORTS = [slot("length", 1, "long"), slot("length", 2, "short")];
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

/* ── the rules, on plain books ── */

/** A book of `words`, by an author of its own and in no series unless told otherwise. */
const plain = (id: string, words: number | null, o: Partial<DraftBook> = {}): DraftBook => ({
  id, title: `Title ${id}`, words, genres: [], reread: false, newAuthor: false, ownedPaper: false, ownedAudio: false,
  seriesId: null, authorId: `by-${id}`, waitsFor: [], comesAfter: [], matches: true, rest: false, ...o,
});
/** Books 2, 3 and 4 of one series, each waiting for the ones before it: book 2 is next. */
const series = (words = 100_000) => [
  plain("s2", words, { seriesId: "s" }),
  plain("s3", words, { seriesId: "s", waitsFor: ["s2"] }),
  plain("s4", words, { seriesId: "s", waitsFor: ["s2", "s3"] }),
];
const draft = (pool: DraftBook[], o: Partial<Parameters<typeof draftQuarter>[0]> = {}) =>
  draftQuarter({ pool, slots: [], planned: [], room: 500_000, keep: [], drop: [], seed: 1, ...o });
const swap = (pool: DraftBook[], ids: string[], out: string, o: Partial<Parameters<typeof swapPick>[0]> = {}) =>
  swapPick({ pool, slots: [], planned: [], room: 500_000, drop: [], seed: 1, draft: ids, out, ...o });
const ids = (d: { picks: { book: { id: string } }[] }) => d.picks.map((p) => p.book.id);

/* ── what the screen needs of it (part 2, TASK-301) ── */

describe("a redraw laid over the draft before it (TASK-301 AC-2)", () => {
  const pick = (id: string, behind: string[] = []) => ({ id, behind });
  const settled = (before: string[], kept: string[], next: ReturnType<typeof pick>[]) =>
    settle(before, new Set(kept), next).map((p) => p.id);

  it("leaves the kept picks where they were, the new ones in their own order around them", () => {
    // The answer lists the kept ones first; the draft had them second and fourth.
    expect(settled(["a", "b", "c", "d"], ["b", "d"], [pick("b"), pick("d"), pick("x"), pick("y"), pick("z")]))
      .toEqual(["x", "b", "y", "d", "z"]);
  });

  it("never puts a book before one of its series it must follow", () => {
    expect(settled(["a", "b2"], ["b2"], [pick("b2"), pick("b3", ["b2"]), pick("x")])).toEqual(["x", "b2", "b3"]);
    // Nothing else to go first: the kept one moves up instead.
    expect(settled(["a", "b2"], ["b2"], [pick("b2"), pick("b3", ["b2"])])).toEqual(["b2", "b3"]);
  });

  it("keeps the order when fewer books come back than there were, and drops none", () => {
    expect(settled(["a", "b", "c"], ["c"], [pick("c")])).toEqual(["c"]);
    expect(settled([], [], [pick("x"), pick("y")])).toEqual(["x", "y"]);
  });
});

describe("a slot left open says when a book does fit it (TASK-301 AC-4)", () => {
  /** Book 2, On deck, fits only the long slot, and book 3, short, is drafted first for the short one. */
  const pool = [
    plain("b3", 50_000, { seriesId: "s", comesAfter: ["b2"] }),
    plain("b2", 200_000, { seriesId: "s" }),
  ];
  it("names the book that fits but comes before one in the draft", () => {
    const d = draft(pool, { slots: [slot("length", 1, "short"), slot("length", 1, "long")] });
    expect(ids(d)).toEqual(["b3"]);
    expect(d.slots.map((s) => [s.open, s.early])).toEqual([[0, undefined], [1, "Title b2"]]);
  });
  it("and nothing when none fits", () => {
    const d = draft([plain("x", 50_000)], { slots: [slot("length", 1, "long")] });
    expect(d.slots.map((s) => [s.open, s.early])).toEqual([[1, undefined]]);
  });
});

describe("the slot each pick fills, as the draft stands (TASK-301)", () => {
  const slots = [slot("length", 1, "short"), slot("new_author", 1)];
  const short = plain("short", 40_000), both = plain("both", 50_000, { newAuthor: true });
  const placed = (books: DraftBook[], planned: DraftBook[] = []) => {
    const taken = Object.fromEntries(fillRecipe(slots, planned).map((s) => [s.position, s.books.length]));
    const picks = books.map((b) => ({ id: b.id, meets: slots.flatMap((s, i) => (meetsSlot(s, b) ? [i + 1] : [])) }));
    const got = fillPlaces(slots.map((s, i) => ({ ...s, position: i + 1 })), taken, picks);
    return { fills: Object.fromEntries(got.fills), open: [...got.open.values()] };
  };
  it("follows the order, as the recipe will once it is accepted", () => {
    expect(placed([short, both])).toEqual({ fills: { short: 1, both: 2 }, open: [0, 0] });
    expect(placed([both, short])).toEqual({ fills: { both: 1 }, open: [0, 1] });
    for (const order of [[short, both], [both, short]]) {
      expect(placed(order).open).toEqual(fillRecipe(slots, order).map((s) => s.open));
    }
  });
  it("a reread that fits an earlier slot fills that one, as a planned one does", () => {
    const mix = [slot("length", 1, "short"), slot("genre", 1, "Fantasy"), slot("reread", 1)];
    const books = [plain("again", 50_000, { reread: true }), plain("magic", 200_000, { genres: ["fantasy"] })];
    const picks = books.map((b) => ({ id: b.id, meets: mix.flatMap((s, i) => (meetsSlot(s, b) ? [i + 1] : [])) }));
    const got = fillPlaces(mix.map((s, i) => ({ ...s, position: i + 1 })), {}, picks);
    expect([...got.open.values()]).toEqual([0, 0, 1]);
    expect([...got.open.values()]).toEqual(fillRecipe(mix, books).map((s) => s.open));
  });
  it("after the quarter's own books", () => {
    expect(placed([both, short], [plain("planned", 60_000)])).toEqual({ fills: { both: 2 }, open: [0, 0] });
  });
});

describe("series order (AC-3)", () => {
  it("drafts books 2 and 3 of a series in that order, never 3 without 2, and never a third", () => {
    const others = [plain("x", 90_000), plain("y", 90_000), plain("z", 90_000)];
    let both = 0;
    for (const seed of SEEDS) {
      const got = ids(draft([...series(), ...others], { seed, room: 300_000 }));
      if (got.includes("s3")) {
        both++;
        expect(got.indexOf("s2")).toBeGreaterThanOrEqual(0);
        expect(got.indexOf("s2")).toBeLessThan(got.indexOf("s3"));
      }
      expect(got).not.toContain("s4");
    }
    expect(both).toBeGreaterThan(0);
  });

  it("with nothing but the series, takes 2 then 3 and stops at two books of it", () => {
    for (const seed of SEEDS) expect(ids(draft(series(), { seed }))).toEqual(["s2", "s3"]);
  });

  it("names the earlier books in the draft that a pick follows", () => {
    expect(draft(series()).picks.map((p) => p.after)).toEqual([[], ["s2"]]);
  });

  it("a book waiting on one no draft can hold is never drafted", () => {
    expect(ids(draft([plain("later", 50_000, { seriesId: "s", waitsFor: ["parked-one"] }), plain("x", 50_000)]))).toEqual(["x"]);
    // Nor behind one of unknown length, which is never drafted itself.
    const unknown = [plain("s2", null, { seriesId: "s" }), plain("s3", 50_000, { seriesId: "s", waitsFor: ["s2"] })];
    expect(ids(draft(unknown))).toEqual([]);
  });

  it("keeping 3 keeps 2 with it, before it; dropping 2 lets 3 go and says why", () => {
    const kept = draft([...series(), plain("x", 90_000)], { keep: ["s3"], room: 200_000 });
    expect(ids(kept)).toEqual(["s2", "s3"]);
    expect(kept.picks.every((p) => p.kept)).toBe(true);
    const dropped = draft([...series(), plain("x", 90_000)], { keep: ["s3"], drop: ["s2"] });
    expect(ids(dropped)).toEqual(["x"]);
    expect(dropped.unkept).toEqual([{ id: "s3", why: "waits", for: "s2" }]);
  });
});

describe("an earlier book On deck: it holds nothing back, but comes first when both are drafted (AC-3)", () => {
  const pair = [plain("o3", 100_000, { seriesId: "o", comesAfter: ["o2"] }), plain("o2", 100_000, { seriesId: "o" })];

  it("never drafts 3 before 2, and still drafts 3 alone", () => {
    const seen = { both: 0, alone: 0 };
    for (const seed of SEEDS) {
      const got = ids(draft([...pair, plain("x", 100_000)], { seed }));
      if (!got.includes("o3")) continue;
      if (got.includes("o2")) {
        seen.both++;
        expect(got.indexOf("o2"), got.join()).toBeLessThan(got.indexOf("o3"));
      } else seen.alone++;
    }
    expect(seen.both).toBeGreaterThan(0);
    expect(seen.alone).toBeGreaterThan(0);
  });

  it("keeping both puts 2 first however they are sent; keeping 3 alone doesn't bring 2", () => {
    expect(ids(draft(pair, { keep: ["o3", "o2"] }))).toEqual(["o2", "o3"]);
    expect(ids(draft(pair, { keep: ["o3"], room: 100_000 }))).toEqual(["o3"]);
  });

  it("Swap never puts 2 below 3, nor 3 above 2, and swapping 2 out leaves 3", () => {
    const pool = [...pair, plain("x", 100_000)];
    expect(swap(pool, ["o3", "x"], "x")?.pick).toBeNull();
    expect(swap(pool, ["x", "o2"], "x")?.pick).toBeNull();
    expect(swap(pool, ["x", "o3"], "x")?.pick?.book.id).toBe("o2");
    expect(swap(pool, ["o2", "x"], "x")?.pick?.book.id).toBe("o3");
    expect(swap(pool, ["o2", "o3"], "o2")).toMatchObject({ pick: { book: { id: "x" } }, takenOut: [] });
  });
});

describe("the limits", () => {
  it("one book an author outside a series; a series book of theirs still counts as its series'", () => {
    const pool = [plain("a1", 50_000, { authorId: "a" }), plain("a2", 50_000, { authorId: "a" }),
      plain("a3", 50_000, { authorId: "a", seriesId: "s" }), plain("n1", 50_000, { authorId: null }), plain("n2", 50_000, { authorId: null })];
    for (const seed of SEEDS) {
      const got = ids(draft(pool, { seed }));
      expect(got.filter((id) => id === "a1" || id === "a2")).toHaveLength(1);
      expect(got).toEqual(expect.arrayContaining(["a3", "n1", "n2"]));
    }
  });

  it("picks among the first three that fit, and never beyond them", () => {
    const pool = ["p1", "p2", "p3", "p4", "p5"].map((id) => plain(id, 400_000));
    const first = new Set(SEEDS.map((seed) => ids(draft(pool, { seed }))[0]));
    expect([...first].sort()).toEqual(["p1", "p2", "p3"]);
  });

  it("a long pick leaves room for the short slots still open", () => {
    const pool = [plain("huge", 480_000), plain("long", 300_000), plain("sh1", 60_000), plain("sh2", 70_000)];
    for (const seed of SEEDS) {
      const got = draft(pool, { slots: LONG_AND_SHORTS, seed });
      expect(ids(got).slice(0, 3).sort()).toEqual(["long", "sh1", "sh2"]);
      expect(got.slots.map((s) => s.open)).toEqual([0, 0]);
    }
  });
});

describe("kept books over the room (AC-2)", () => {
  it("holds those two, adds none and says how far over it is", () => {
    const got = draft([plain("k1", 300_000), plain("k2", 250_000), plain("tiny", 1_000)], { keep: ["k1", "k2"] });
    expect(ids(got)).toEqual(["k1", "k2"]);
    expect(got).toMatchObject({ over: 50_000, left: 0, words: 550_000, unkept: [] });
  });

  it("isn't over when they fit", () => {
    expect(draft([plain("k1", 300_000)], { keep: ["k1"] })).toMatchObject({ over: null, left: 200_000 });
  });

  it("a kept book that is gone, or outside the filters, is let go by name", () => {
    const got = draft([plain("out", 50_000, { matches: false }), plain("x", 50_000)], { keep: ["missing", "out"] });
    expect(ids(got)).toEqual(["x"]);
    expect(got.unkept).toEqual([{ id: "missing", why: "gone" }, { id: "out", why: "filter" }]);
  });
});

describe("Swap", () => {
  it("answers the next book that fits the room the pick leaves, and goes round them all", () => {
    const pool = [plain("a", 200_000), plain("b", 200_000), plain("big", 301_000), plain("c", 300_000), plain("d", 100_000)];
    // a and b leave 100k; b's own 200k makes it 300k.
    expect(swap(pool, ["a", "b"], "b")?.pick).toMatchObject({ book: { id: "c" }, slot: null });
    expect(swap(pool, ["a", "c"], "c")?.pick?.book.id).toBe("d");
    expect(swap(pool, ["a", "d"], "d")?.pick?.book.id).toBe("b");
    expect(swap(pool, ["a", "b"], "b", { drop: ["c"] })?.pick?.book.id).toBe("d");
  });

  it("keeps the slot: a short's place takes a short", () => {
    const pool = [plain("long", 200_000), plain("sh1", 50_000), plain("med", 100_000), plain("sh2", 60_000)];
    expect(swap(pool, ["long", "sh1"], "sh1", { slots: LONG_AND_SHORTS })?.pick).toMatchObject({ book: { id: "sh2" }, slot: 2 });
  });

  it("with nothing else that fits, answers none and takes nothing out", () => {
    expect(swap([...series(300_000).slice(0, 2)], ["s2", "s3"], "s2", { room: 600_000 })).toEqual({ pick: null, takenOut: [] });
    expect(swap([plain("a", 1)], ["a"], "b")).toBeNull();
  });

  it("swapping out book 2 takes 3 with it", () => {
    const got = swap([...series(), plain("x", 100_000)], ["s2", "s3"], "s2");
    expect(got).toMatchObject({ pick: { book: { id: "x" } }, takenOut: ["s3"] });
  });

  it("never answers a book whose earlier one comes after that place", () => {
    // s3 fits x's place, but s2 is below it.
    expect(swap([...series(), plain("x", 100_000)], ["x", "s2"], "x")).toEqual({ pick: null, takenOut: [] });
    expect(swap([...series(), plain("x", 100_000)], ["s2", "x"], "x")?.pick).toMatchObject({ book: { id: "s3" }, after: ["s2"] });
  });
});

/* ── Surprise me: the draw (5.64, TASK-306) ── */

/** A book Surprise me can draw: To read unless told otherwise. */
const listed = (id: string, words: number | null, o: Partial<DraftBook & { status: string | null }> = {}) =>
  ({ ...plain(id, words), status: "to_read" as string | null, ...o });
type Listed = ReturnType<typeof listed>;
const surprised = (pool: Listed[], o: Partial<Parameters<typeof surprise<Listed>>[0]> = {}) =>
  surprise({ pool, room: 100_000, shown: [], reread: false, seed: 1, ...o });
const drawnId = (d: ReturnType<typeof surprised>) => d.book?.id ?? null;

describe("Surprise me draws one book that fits (5.64)", () => {
  const three = [listed("a", 40_000), listed("b", 60_000), listed("c", 100_000)];
  const never = [
    listed("long", 100_001), listed("unknown", null), listed("held", 10_000, { waitsFor: ["first"] }),
    listed("filtered", 10_000, { matches: false }), listed("again", 10_000, { status: "read", reread: true }),
    listed("no-status", 10_000, { status: null }),
  ];

  it("each fitting book once before any comes back, and never one that doesn't fit, whatever the seed (AC-1, AC-4)", () => {
    for (const seed of SEEDS) {
      const shown: string[] = [];
      for (let i = 0; i < 3; i++) {
        const got = surprised([...never, ...three], { shown, seed: seed * 10 + i });
        expect(got).toMatchObject({ startedOver: false, fitting: 3 });
        shown.push(drawnId(got)!);
      }
      expect([...shown].sort()).toEqual(["a", "b", "c"]);
    }
  });

  it("every fitting book is as likely as another", () => {
    const n = { a: 0, b: 0, c: 0 };
    for (let seed = 1; seed <= 3_000; seed++) n[drawnId(surprised(three, { seed })) as "a"]++;
    for (const count of Object.values(n)) {
      expect(count).toBeGreaterThan(900);
      expect(count).toBeLessThan(1_100);
    }
  });

  it("the same seed draws the same book", () => {
    for (const seed of SEEDS) expect(surprised(three, { seed })).toEqual(surprised(three, { seed }));
  });

  it("once all were shown it starts over, not with the one just shown; with only one, that one again (AC-2)", () => {
    const seen = new Set<string | null>();
    for (const seed of SEEDS) {
      const got = surprised(three, { shown: ["c", "a", "b"], seed });
      expect(got).toMatchObject({ startedOver: true, fitting: 3 });
      seen.add(drawnId(got));
    }
    expect([...seen].sort()).toEqual(["a", "c"]);
    expect(surprised([three[0]], { shown: ["a"] })).toMatchObject({ book: { id: "a" }, startedOver: true, fitting: 1 });
    // The next round goes on through the others, and says nothing again until it is done too.
    expect(surprised(three, { shown: ["c", "a", "b", "a"] })).toMatchObject({ startedOver: false });
    for (const seed of SEEDS) expect(["b", "c"]).toContain(drawnId(surprised(three, { shown: ["c", "a", "b", "a"], seed })));
    // A book shown that fits no more leaves the rest to draw, and is no start over.
    expect(surprised(three, { shown: ["gone", "a", "b"] })).toMatchObject({ book: { id: "c" }, startedOver: false });
  });

  it("a round finished under a narrower filter forgets nothing: with it off, the books not shown yet come first", () => {
    // a and b were shown, then a alone fitted a filter and came round again.
    for (const seed of SEEDS) {
      expect(surprised(three, { shown: ["a", "b", "a"], seed })).toMatchObject({ book: { id: "c" }, startedOver: false });
      // That was the last one not seen, so the next draw is a new round, though a has been shown twice (AC-2).
      expect(surprised(three, { shown: ["a", "b", "a", "c"], seed })).toMatchObject({ book: { id: "b" }, startedOver: true });
      expect(surprised(three, { shown: ["a", "b", "a", "c", "b"], seed })).toMatchObject({ book: { id: "c" }, startedOver: false });
    }
  });

  it("with the A reread filter in force it draws Read books, and no other", () => {
    const pool = [...three, listed("again", 10_000, { status: "read", reread: true })];
    for (const seed of SEEDS) expect(drawnId(surprised(pool, { reread: true, seed }))).toBe("again");
  });

  it("with none, it counts why each book that matches fell out: one reason a book", () => {
    expect(surprised(never)).toEqual({ book: null, long: 1, unknown: 1, waits: 1 });
    // One that waits is not counted long too.
    expect(surprised([listed("x", 900_000, { waitsFor: ["first"] })])).toEqual({ book: null, long: 0, unknown: 0, waits: 1 });
    expect(surprised([])).toEqual({ book: null, long: 0, unknown: 0, waits: 0 });
    expect(surprised(three, { room: -5 })).toEqual({ book: null, long: 3, unknown: 0, waits: 0 });
  });
});

describe("why it fits, three reasons at most (5.64)", () => {
  const why = (o: Partial<Parameters<typeof whyItFits>[0]>, room = 527_400) =>
    whyItFits({ reason: "everything", detail: null, ownedPaper: false, newGenre: false, ...o }, room);

  it("the room, your shelf, a new genre, then the line its suggestion gives", () => {
    expect(why({})).toEqual(["fits the 527k left"]);
    expect(why({ ownedPaper: true, newGenre: true, reason: "on_deck", detail: "On deck" }))
      .toEqual(["fits the 527k left", "on your shelf in paper", "a genre you haven’t read this year"]);
    expect(why({ newGenre: true, reason: "on_deck", detail: "On deck" }))
      .toEqual(["fits the 527k left", "a genre you haven’t read this year", "On deck"]);
  });

  it("never one thing twice: a suggestion's line that says what is said already is left out", () => {
    expect(why({ reason: "fits_room", detail: "70k words · fits the 527k left" })).toEqual(["fits the 527k left"]);
    expect(why({ newGenre: true, reason: "genre_change", detail: "Horror · none read in 2026" }))
      .toEqual(["fits the 527k left", "a genre you haven’t read this year"]);
    expect(why({ ownedPaper: true, reason: "owned_unread", detail: "On your shelf in paper" }))
      .toEqual(["fits the 527k left", "on your shelf in paper"]);
    expect(why({ reason: "owned_unread", detail: "Yours as an audiobook" })).toEqual(["fits the 527k left", "Yours as an audiobook"]);
  });
});

/* ── the pool and the route, on the TEST database ── */

let sql: ReturnType<typeof testSql>;
let route: typeof import("../src/app/api/plan/draft/route");
let surpriseRoute: typeof import("../src/app/api/plan/surprise/route");
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  const url = requireTestUrl();
  sql = testSql();
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = url;
  route = await import("../src/app/api/plan/draft/route");
  surpriseRoute = await import("../src/app/api/plan/surprise/route");
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => {
  await appSql.end();
  await sql.end();
});

type BookOpts = {
  status?: string | null; author?: string | null; series?: string; position?: number; genres?: string[]; period?: string; reread?: boolean;
};

async function book(id: string, words: number | null, o: BookOpts = {}) {
  const author = o.author === undefined ? `by-${id}` : o.author;
  if (author !== null) await sql`INSERT INTO authors (id, name) VALUES (${author}, ${`Author ${author}`}) ON CONFLICT DO NOTHING`;
  if (o.series) await sql`INSERT INTO book_series (id, name) VALUES (${o.series}, ${`Series ${o.series}`}) ON CONFLICT DO NOTHING`;
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, word_count, word_count_source)
    VALUES (${id}, ${`Title ${id}`}, ${author}, ${o.series ?? null}, ${o.position ?? null}, ${words}, ${words === null ? null : "stated"})`;
  const status = o.status === undefined ? "to_read" : o.status;
  if (status !== null) {
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on, finished_on, finished_on_precision)
      VALUES (${USER}, ${id}, ${status}, ${status === "parked" ? "2026-11-01" : null},
              ${status === "read" ? "2024-05-01" : null}, ${status === "read" ? "exact" : "none"})`;
  }
  if (status === "read") {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, ${id}, '2024-05-01', 'exact', 'text')`;
  }
  for (const g of o.genres ?? []) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${g})`;
  if (o.period) {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread)
      VALUES (${USER}, ${id}, ${o.period}, ${o.period.length === 4 ? null : sql`(SELECT count(*) + 1 FROM reading_plan WHERE period = ${o.period})`}, ${o.reread ?? false})`;
  }
}

const recipe = (...slots: RecipeSlot[]) => w.saveRecipe(slots);

async function get(params: string) {
  const res = await route.GET(new Request(`http://x/api/plan/draft?${params}`));
  return { status: res.status, json: await res.json() };
}
async function drafted(params = "seed=1"): Promise<QuarterDraft> {
  const { status, json } = await get(`period=2027-Q1&${params}`);
  expect(status, JSON.stringify(json)).toBe(200);
  return json as QuarterDraft;
}
const rowIds = (d: QuarterDraft) => d.picks.map((p) => p.id);

beforeEach(async () => {
  clock.day = "2026-12-20";
  await truncateAll(sql);
  await sql`TRUNCATE plan_recipe`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 30, 250)
    ON CONFLICT (user_id) DO UPDATE SET minutes_per_day = 30, words_per_minute = 250`;
  // A 30-minute quarter at 250 words is 684,375: these two, planned already, leave 500k of room. Both are medium and
  // have no author, so they fill no long, short or new author slot.
  await book("planned", 100_000, { period: "2027-Q1", author: null });
  await book("planned-2", 84_375, { period: "2027-Q1", author: null });
});

/** The Check's library: enough for its recipe and more, and one of everything a draft must leave out. */
async function library() {
  await book("long-a", 200_000);
  await book("long-b", 180_000, { status: "unlisted" });
  await book("long-c", 160_000);
  await book("long-huge", 470_000);
  for (const [i, words] of [40_000, 50_000, 60_000, 70_000, 45_000].entries()) await book(`short-${i}`, words);
  await book("medium-a", 100_000);
  await book("medium-b", 90_000);
  await book("unknown", null);
  await book("is-read", 50_000, { status: "read" });
  await book("is-dnf", 50_000, { status: "dnf" });
  await book("is-parked", 50_000, { status: "parked" });
  await book("is-reading", 50_000, { status: "reading" });
  await book("in-year", 50_000, { period: "2027" });
  await book("in-q4", 50_000, { period: "2026-Q4" });
  // Book 1 is Parked, unread, so book 2 waits on it.
  await book("held-1", 50_000, { status: "parked", series: "held", position: 1 });
  await book("held-2", 50_000, { series: "held", position: 2 });
}
const LEFT_OUT = ["planned", "planned-2", "unknown", "is-read", "is-dnf", "is-parked", "is-reading", "in-year", "in-q4", "held-1", "held-2"];

describe("the roadmap Check, the draft (AC-1)", () => {
  it("fills one long and two short first, within 500k, with no book twice and none it must leave out", async () => {
    await library();
    await recipe(...LONG_AND_SHORTS);
    for (const seed of SEEDS.slice(0, 8)) {
      const d = await drafted(`seed=${seed}`);
      expect(d.room).toBe(500_000);
      const [first, second, third, ...more] = d.picks;
      expect([first.slot, second.slot, third.slot]).toEqual([1, 2, 2]);
      expect(first.words).toBeGreaterThan(150_000);
      expect(Math.max(second.words!, third.words!)).toBeLessThan(80_000);
      expect(more.every((p) => p.slot === null)).toBe(true);
      expect(d.slots.map((s) => s.open)).toEqual([0, 0]);

      const total = d.picks.reduce((n, p) => n + p.words!, 0);
      expect(total).toBe(d.words);
      expect(total).toBeLessThanOrEqual(500_000);
      expect(new Set(rowIds(d)).size).toBe(d.picks.length);
      expect(rowIds(d).filter((id) => LEFT_OUT.includes(id))).toEqual([]);
      expect(d.picks.every((p) => p.detail.length > 0)).toBe(true);
    }
  });

  it("the same seed is the same draft; others differ, and each returns the two kept", async () => {
    await library();
    await recipe(...LONG_AND_SHORTS);
    const one = await drafted("seed=1");
    expect(await drafted("seed=1")).toEqual(one);
    const kept = rowIds(one).slice(0, 2);
    const drafts = [];
    for (const seed of [2, 3, 4, 5, 6]) {
      const d = await drafted(`seed=${seed}&${kept.map((id) => `keep=${id}`).join("&")}`);
      expect(rowIds(d)).toEqual(expect.arrayContaining(kept));
      expect(d.picks.filter((p) => p.kept).map((p) => p.id)).toEqual(kept);
      drafts.push(rowIds(d).join());
    }
    expect(new Set([rowIds(one).join(), ...drafts]).size).toBeGreaterThan(1);
  });

  it("Swap answers a book not in the draft that fits the room, in the same slot", async () => {
    await library();
    await recipe(...LONG_AND_SHORTS);
    const d = await drafted("seed=1");
    const out = d.picks[1];
    const { status, json } = await get(`period=2027-Q1&seed=1&swap=${out.id}&${rowIds(d).map((id) => `draft=${id}`).join("&")}`);
    expect(status).toBe(200);
    expect(json.takenOut).toEqual([]);
    expect(rowIds(d)).not.toContain(json.pick.id);
    expect(LEFT_OUT).not.toContain(json.pick.id);
    expect(json.pick.slot).toBe(out.slot);
    expect(json.pick.words).toBeLessThan(80_000);
    expect(d.words - out.words! + json.pick.words).toBeLessThanOrEqual(500_000);
  });

  it("a dropped book is left out of the draft, and of a Swap", async () => {
    for (const id of ["a", "b", "c"]) await book(id, 50_000);
    await recipe();
    expect(rowIds(await drafted()).sort()).toEqual(["a", "b", "c"]);
    expect(rowIds(await drafted("seed=1&drop=b")).sort()).toEqual(["a", "c"]);

    const swap = async (more: string) => (await get(`period=2027-Q1&seed=1&draft=a&swap=a&${more}`)).json.pick?.id ?? null;
    expect(await swap("drop=b")).toBe("c");
    expect(await swap("drop=b&drop=c")).toBe(null);
  });

  it("with too few books a slot stays open and the draft says so", async () => {
    await book("only-short", 50_000);
    await recipe(...LONG_AND_SHORTS);
    const d = await drafted();
    expect(rowIds(d)).toEqual(["only-short"]);
    expect(d.slots.map((s) => ({ open: s.open, books: s.books.map((b) => b.id) }))).toEqual([
      { open: 1, books: [] }, { open: 1, books: ["only-short"] },
    ]);
    expect(d.picks[0].meets).toEqual([2]);
  });

  it("a slot a planned book fills already isn't filled again", async () => {
    await book("medium-a", 100_000);
    await recipe(slot("length", 2, "medium"));
    const d = await drafted();
    expect(d.slots[0]).toMatchObject({ open: 0, books: [{ id: "planned" }, { id: "planned-2" }] });
    expect(d.picks).toMatchObject([{ id: "medium-a", slot: null }]);
  });

  it("drafting and swapping write nothing", async () => {
    await library();
    await recipe(...LONG_AND_SHORTS);
    const all = async () => JSON.stringify([
      await sql`SELECT * FROM reading_plan ORDER BY book_id`, await sql`SELECT * FROM book_status ORDER BY book_id`,
      await sql`SELECT * FROM plan_recipe ORDER BY position`, await sql`SELECT count(*) FROM books`,
    ]);
    const before = await all();
    const d = await drafted();
    await get(`period=2027-Q1&swap=${d.picks[0].id}&${rowIds(d).map((id) => `draft=${id}`).join("&")}`);
    expect(await all()).toBe(before);
  });
});

describe("books the sheet holds back (AC-3)", () => {
  it("drafts books 2 and 3 of a series together, in order, saying 3 follows 2; never 4", async () => {
    await book("s1", 100_000, { status: "read", series: "s", position: 1 });
    for (const n of [4, 3, 2]) await book(`s${n}`, 100_000, { series: "s", position: n });
    const d = await drafted();
    expect(rowIds(d)).toEqual(["s2", "s3"]);
    expect(d.picks[1]).toMatchObject({ detail: "After Title s2", after: ["s2"], behind: ["s2"] });
  });

  it("an earlier book On deck counts as placed, as on the sheet (5.51); one planned after the quarter doesn't", async () => {
    await book("deck-1", 600_000, { series: "d", position: 1, period: "on_deck" });
    await book("deck-2", 50_000, { series: "d", position: 2 });
    await book("year-1", 50_000, { series: "y", position: 1, period: "2027" });
    await book("year-2", 50_000, { series: "y", position: 2 });
    expect(rowIds(await drafted())).toEqual(["deck-2"]);
  });
});

describe("a genre slot's name (TASK-301)", () => {
  it("comes with the draft, as the recipe's own answer has it; none when no slot is a genre", async () => {
    await sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES (1, 'length', 'short', 1)`;
    await book("g1", 50_000);
    expect((await drafted()).names).toEqual({});
    await sql`DELETE FROM plan_recipe`;
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('g1', 'Fantasy.Epic Fantasy')`;
    await sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES (1, 'genre', 'Fantasy.Epic Fantasy', 1)`;
    expect((await drafted()).names).toEqual({ "Fantasy.Epic Fantasy": "Epic Fantasy" });
  });
});

describe("an On deck book that fits, with the next of its series (AC-3)", () => {
  it("comes before it whatever the seed, and the later one says it follows", async () => {
    await book("deck-1", 100_000, { series: "d", position: 1, period: "on_deck" });
    await book("deck-2", 100_000, { series: "d", position: 2 });
    let both = 0;
    for (const seed of SEEDS.slice(0, 10)) {
      const d = await drafted(`seed=${seed}`);
      expect(rowIds(d), String(seed)).not.toEqual(["deck-2", "deck-1"]);
      if (d.picks.length < 2) continue;
      both++;
      expect(d.picks[1]).toMatchObject({ id: "deck-2", detail: "After Title deck-1", after: [], behind: ["deck-1"] });
    }
    expect(both).toBeGreaterThan(0);
  });
});

describe("filters and slots", () => {
  it("with Genre: Horror in force every pick is Horror, and a slot for another genre stays open (AC-4)", async () => {
    await book("h1", 60_000, { genres: ["Horror"] });
    await book("h2", 60_000, { genres: ["Horror.Gothic"] });
    await book("f1", 60_000, { genres: ["Fantasy"] });
    await book("plain", 60_000);
    await recipe(slot("genre", 1, "Fantasy"), slot("genre", 1, "Horror"));
    const d = await drafted("genre=Horror");
    expect(rowIds(d).sort()).toEqual(["h1", "h2"]);
    expect(d.slots.map((s) => s.open)).toEqual([1, 0]);
    // Without the filter the Fantasy slot fills.
    expect((await drafted()).slots.map((s) => s.open)).toEqual([0, 0]);
  });

  it("a Read book is drafted for a reread slot, and for nothing else", async () => {
    await book("r1", 60_000, { status: "read" });
    await book("r2", 60_000, { status: "read" });
    await book("r-planned", 60_000, { status: "read", period: "2027-Q3", reread: true });
    expect(rowIds(await drafted())).toEqual([]);
    await recipe(slot("length", 1, "short"), slot("reread", 1));
    for (const seed of SEEDS.slice(0, 5)) {
      const d = await drafted(`seed=${seed}`);
      expect(d.picks).toHaveLength(1);
      expect(d.picks[0]).toMatchObject({ slot: 2, reread: true, status: "read" });
      expect(["r1", "r2"]).toContain(d.picks[0].id);
      expect(d.slots.map((s) => s.open)).toEqual([1, 0]);
    }
  });

  it("a new author and an owned book fill their slots", async () => {
    await book("read-one", 60_000, { status: "read", author: "known" });
    await book("by-known", 60_000, { author: "known" });
    await book("by-new", 60_000, { author: "fresh" });
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('by-known', 'physical', 'own')`;
    await recipe(slot("new_author", 1), slot("owned_paper", 1));
    expect((await drafted()).picks).toMatchObject([{ id: "by-new", slot: 1 }, { id: "by-known", slot: 2 }]);
  });
});

describe("the route", () => {
  it("a closed quarter is a 409 naming the day it opens", async () => {
    const { status, json } = await get("period=2027-Q2");
    expect(status).toBe(409);
    expect(json).toMatchObject({ reason: "closed", period: "2027-Q2", opensOn: "2027-03-18" });
  });

  it("400 for a year, a bad seed, a book listed twice, an unknown name or a swap of a book not in the draft", async () => {
    for (const bad of ["period=2027", "period=2027-Q1&seed=x", "period=2027-Q1&keep=a&keep=a", "period=2027-Q1&sed=1",
      "period=2027-Q1&swap=a", "period=2027-Q1&draft=a", "period=2027-Q1&draft=a&swap=b", "period=2027-Q1&seed=1&seed=2"]) {
      expect((await get(bad)).status, bad).toBe(400);
    }
  });

  it("swapping a book that can't be drafted any more is a 409", async () => {
    await book("x", 50_000);
    await w.placeInPlan(USER, "x", "2027-Q1");
    expect((await get("period=2027-Q1&draft=x&swap=x")).status).toBe(409);
  });
});

/* ── Surprise me: GET /api/plan/surprise (5.64, TASK-306) ── */

async function ask(params = "", period = "2027-Q1") {
  const res = await surpriseRoute.GET(new Request(`http://x/api/plan/surprise?period=${period}${params}`));
  return { status: res.status, json: await res.json(), cache: res.headers.get("cache-control") };
}
async function drawn(params = ""): Promise<QuarterSurprise> {
  const { status, json } = await ask(params);
  expect(status, JSON.stringify(json)).toBe(200);
  return json as QuarterSurprise;
}
/** Every table a draw could write. */
const everyRow = async () => JSON.stringify([
  await sql`SELECT * FROM reading_plan ORDER BY book_id`, await sql`SELECT * FROM book_status ORDER BY book_id`,
  await sql`SELECT * FROM books ORDER BY id`, await sql`SELECT * FROM plan_recipe`, await sql`SELECT * FROM reading_settings`,
]);

describe("the roadmap Check, Surprise me (5.64, AC-1)", () => {
  it("three draws in one sitting answer the three that fit, each once, never the long one, and write nothing", async () => {
    await book("one", 100_000);
    await book("two", 200_000, { status: "unlisted" });
    await book("three", 500_000);
    await book("too-long", 500_001);
    const before = await everyRow();
    for (const seed of [1, 40, 77]) {
      const shown: string[] = [];
      for (let i = 0; i < 3; i++) {
        const got = await drawn(`&seed=${seed + i}${shown.map((id) => `&shown=${id}`).join("")}`);
        expect(got).toMatchObject({ startedOver: false, room: 500_000 });
        shown.push(got.book!.id);
      }
      expect([...shown].sort()).toEqual(["one", "three", "two"]);
      // The fourth starts over, and says so (AC-2).
      const fourth = await drawn(`&seed=${seed}${shown.map((id) => `&shown=${id}`).join("")}`);
      expect(fourth).toMatchObject({ startedOver: true });
      expect(fourth.book!.id).not.toBe(shown[2]);
    }
    expect(await everyRow()).toBe(before);
  });

  it("never draws one held by an unread earlier book, of unknown length, planned, or in any other status (AC-4)", async () => {
    await library();
    const fits = ["long-a", "long-b", "long-c", "long-huge", "short-0", "short-1", "short-2", "short-3", "short-4", "medium-a", "medium-b"];
    const shown: string[] = [];
    for (const seed of fits.keys()) shown.push((await drawn(`&seed=${seed}${shown.map((id) => `&shown=${id}`).join("")}`)).book!.id);
    expect([...shown].sort()).toEqual([...fits].sort());
  });

  it("with a filter that leaves none the answer is empty and names the filter to take off", async () => {
    await book("plain", 60_000, { genres: ["Fantasy"] });
    await book("huge", 600_000, { genres: ["Horror"] });
    expect(await drawn("&genre=Horror")).toEqual({ book: null, room: 500_000, long: 1, unknown: 0, waits: 0, loosen: ["genre"], clear: false });
    expect(await drawn("&genre=Poetry")).toMatchObject({ book: null, long: 0, loosen: ["genre"] });
  });

  it("names only a filter whose removal leaves a book; when only all of them would, says so; when none would, neither", async () => {
    await book("plain", 60_000, { genres: ["Fantasy"] });
    await book("huge", 600_000, { genres: ["Horror"] });
    expect(await drawn("&genre=Horror&length=short")).toMatchObject({ book: null, loosen: ["genre"], clear: false });
    expect(await drawn("&genre=Horror&length=long")).toMatchObject({ book: null, long: 1, loosen: [], clear: true });
    await sql`UPDATE books SET word_count = 700000 WHERE id = 'plain'`;
    expect(await drawn("&genre=Horror")).toMatchObject({ book: null, long: 1, loosen: [], clear: false });
    expect(await drawn()).toMatchObject({ book: null, long: 2, loosen: [], clear: false });
    // With no room, taking a filter off can't help.
    await book("rest", 500_000, { period: "2027-Q1" });
    expect(await drawn("&genre=Horror&length=long")).toMatchObject({ book: null, room: 0, loosen: [], clear: false });
  });
});

describe("the book Surprise me answers (5.64)", () => {
  it("its cover and why it fits: the room, paper, a genre no book finished this year has, its own reason", async () => {
    clock.day = "2027-01-05";
    await book("read-1", 50_000, { status: "read", genres: ["Fantasy.Epic Fantasy"] });
    await sql`UPDATE read_events SET finished_on = '2027-01-03' WHERE book_id = 'read-1'`;
    await sql`UPDATE book_status SET finished_on = '2027-01-03' WHERE book_id = 'read-1'`;
    await book("new", 70_000, { genres: ["Horror"], status: "unlisted" });
    await sql`UPDATE books SET cover_url = 'https://covers.test/new.jpg' WHERE id = 'new'`;
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('new', 'physical', 'own')`;
    const got = await drawn("&genre=Horror");
    const left = Math.round(got.room / 1000);
    expect(got.book).toMatchObject({
      id: "new", title: "Title new", author: "Author by-new", words: 70_000, unlisted: true, reread: false,
      coverUrl: "https://covers.test/new.jpg",
      why: [`fits the ${left}k left`, "on your shelf in paper", "a genre you haven’t read this year"],
    });
    // One genre read this year is enough for it to be no new one; a book with no genre says nothing of it.
    await book("mixed", 70_000, { genres: ["Horror", "fantasy"], period: "on_deck" });
    expect((await drawn("&genre=Fantasy")).book!.why).toEqual([`fits the ${left}k left`, "On deck"]);
    await book("bare", 70_000, { status: "unlisted" });
    expect((await drawn("&shown=new&shown=mixed")).book).toMatchObject({ id: "bare", coverUrl: null, why: [`fits the ${left}k left`] });
  });

  it("with the A reread filter in force, draws a Read book, to plan as a reread", async () => {
    await book("again", 60_000, { status: "read" });
    await book("fresh", 60_000);
    for (const seed of SEEDS.slice(0, 5)) {
      expect((await drawn(`&slot=reread&seed=${seed}`)).book).toMatchObject({ id: "again", reread: true, status: "read" });
      expect((await drawn(`&seed=${seed}`)).book!.id).toBe("fresh");
    }
  });

  it("an Unlisted book drawn and placed is To read in that quarter, and Undo puts both back (AC-3)", async () => {
    await book("shelf", 60_000, { status: "unlisted" });
    const got = (await drawn()).book!;
    expect(got).toMatchObject({ id: "shelf", unlisted: true });
    const before = await everyRow();
    const send = (method: "POST" | "DELETE", body: object) =>
      route[method](new Request("http://x/api/plan/draft", { method, body: JSON.stringify(body) }));
    const placed = await send("POST", { period: "2027-Q1", books: [{ id: got.id, reread: got.reread }] });
    expect(placed.status).toBe(200);
    const { undo } = await placed.json();
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'shelf'`).toEqual([{ status: "to_read" }]);
    expect(await sql`SELECT period, ordinal FROM reading_plan WHERE book_id = 'shelf'`).toEqual([{ period: "2027-Q1", ordinal: 3 }]);
    expect((await send("DELETE", { undo })).status).toBe(200);
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'shelf'`).toEqual([{ status: "unlisted" }]);
    expect(JSON.parse(await everyRow())[0]).toEqual(JSON.parse(before)[0]);
  });

  it("one planned elsewhere since is refused where it is placed, naming the place, and adds no second row (AC-5)", async () => {
    await book("shelf", 60_000, { status: "unlisted" });
    const got = (await drawn()).book!;
    await w.placeMany(USER, [{ bookId: got.id, period: "2027", reread: false }]);
    const res = await route.POST(new Request("http://x/api/plan/draft", {
      method: "POST", body: JSON.stringify({ period: "2027-Q1", books: [{ id: got.id, reread: false }] }),
    }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ reason: "changed", error: expect.stringMatching(/^Title shelf .*2027.*Nothing was added\.$/) });
    expect(await sql`SELECT period FROM reading_plan WHERE book_id = 'shelf'`).toEqual([{ period: "2027" }]);
  });
});

describe("the surprise route", () => {
  it("is never cached, and a closed quarter is a 409 naming the day it opens", async () => {
    expect(await ask()).toMatchObject({ status: 200, cache: "no-store" });
    expect(await ask("", "2027-Q2")).toMatchObject({ status: 409, json: { reason: "closed", period: "2027-Q2", opensOn: "2027-03-18" } });
  });
  it("400 for a year, a bad seed, a blank book, an unknown name or a filter that isn't one", async () => {
    expect((await ask("", "2027")).status).toBe(400);
    for (const bad of ["&seed=x", "&seed=1&seed=2", "&shown=", "&shwn=a", "&length=tiny", "&period=2027-Q1"]) {
      expect((await ask(bad)).status, bad).toBe(400);
    }
  });
});
