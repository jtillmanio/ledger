// Task 5.38c, part 1 (TASK-225; F-65, D-220, amending D-104): the planning sheet's *Recommended* list, against the
// TEST database. plan_suggestions (etl/views.sql) also answers each book's place in one ranked list of what you follow,
// authors you've read lately and On deck (groups 1–5), each book once, the source you touched most recently first: a
// follow's or an author's latest read, an On deck row's date added (reading_plan.added_at), compared by its Eastern day
// (D-67), a NULL date last, ties in the headings' order, then each group's own. A book from several sources carries the
// most recent one's reason and line. Derived on every call (hard rule 2). planSuggestionViews (src/db/plan-pick-queries.ts)
// answers both views from that one call; the by-reason rows are the suggestions the route lists.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** The Check's target, and the Eastern day the sheet is opened on. */
const TARGET = "2027-Q1";
const TODAY = "2026-12-09";

// The route reads the Eastern day itself: fixed here, so the fixture's reads stay inside the window on any day (#447).
vi.mock("@/lib/finish-date", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/finish-date")>()),
  today: () => TODAY,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let q: typeof import("../src/db/plan-pick-queries");
let suggestionsRoute: typeof import("../src/app/api/plan/suggestions/route");
let settingsRoute: typeof import("../src/app/api/settings/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-pick-queries");
  suggestionsRoute = await import("../src/app/api/plan/suggestions/route");
  settingsRoute = await import("../src/app/api/settings/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
});

async function author(id: string) {
  await sql`INSERT INTO authors (id, name) VALUES (${id}, ${"Author " + id.toUpperCase()}) ON CONFLICT DO NOTHING`;
}

async function book(id: string, x: { author: string; series?: string; position?: number; words?: number }) {
  await author(x.author);
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, word_count, word_count_source)
    VALUES (${id}, ${"Title " + id}, ${x.author}, ${x.series ?? null}, ${x.position ?? null},
            ${x.words ?? null}, ${x.words == null ? null : "stated"})`;
}

async function toRead(id: string) {
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
}

/** A finished read on `on`, a day. */
async function read(id: string, on: string) {
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, 'read', ${on}, 'exact')`;
}

/** A series of `n` books `<id>-1…n` by `by`, followed Reading. */
async function series(id: string, n: number, by: string) {
  await sql`INSERT INTO book_series (id, name) VALUES (${id}, ${"Series " + id.toUpperCase()})`;
  for (let i = 1; i <= n; i++) await book(`${id}-${i}`, { author: by, series: id, position: i });
  await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, 'reading')`;
}

/** On deck at its end, put there at `addedAt` (a timestamptz, or null for a loaded row). */
async function onDeck(id: string, addedAt: string | null) {
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at) VALUES (${USER}, ${id}, 'on_deck',
    (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${USER} AND period = 'on_deck'),
    ${addedAt}::timestamptz)`;
}

/**
 * The roadmap Check's fixture: series S followed Reading, last read 2026-10-01, its book 2 To read; author A, not
 * followed, last read 2026-06-01 (inside the default 3 years), a book To read; To read book D put On deck on
 * 2026-11-01; and a To read book coming out in the target, which only *Coming out* lists.
 */
async function checkFixture() {
  await series("s", 2, "sa");
  await read("s-1", "2026-10-01"); await toRead("s-2");
  await book("a-1", { author: "aa" }); await book("a-2", { author: "aa" });
  await read("a-1", "2026-06-01"); await toRead("a-2");
  await book("d", { author: "da" }); await toRead("d"); await onDeck("d", "2026-11-01 12:00-05");
  await book("rel", { author: "ca" }); await toRead("rel");
  await sql`INSERT INTO releases (book_id, release_date) VALUES ('rel', '2027-02-10')`;
}

const pick = (rows: { id: string; reason: string; detail: string; rank: number }[]) =>
  rows.map(({ id, reason, detail, rank }) => ({ id, reason, detail, rank }));
const idsIn = (rows: { id: string; reason: string }[], reason: string) => rows.filter((r) => r.reason === reason).map((r) => r.id);

describe("the roadmap Check's fixture (AC-1, the npm test half)", () => {
  it("Recommended lists D, then S's next book, then A's book, each once with its reason; Coming out stays its own", async () => {
    await checkFixture();
    const { recommended, byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(pick(recommended)).toEqual([
      { id: "d", reason: "on_deck", detail: "On deck", rank: 1 },
      { id: "s-2", reason: "next_in_series", detail: "Next in Series S · you've read 1 of 2", rank: 2 },
      { id: "a-2", reason: "from_read_author", detail: "You've read 1 by Author AA · last in 2026", rank: 3 },
    ]);
    // Coming out is no source of the ranked list: it stays a heading below, in the by-reason rows.
    expect(recommended.map((r) => r.id)).not.toContain("rel");
    expect(idsIn(byReason, "coming_out")).toEqual(["rel"]);
  });

  it("By reason lists them under today's headings, as the route's suggestions do", async () => {
    await checkFixture();
    const { byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(idsIn(byReason, "next_in_series")).toEqual(["s-2"]);
    expect(idsIn(byReason, "from_read_author")).toEqual(["a-2"]);
    expect(idsIn(byReason, "on_deck")).toEqual(["d"]);
    const res = await suggestionsRoute.GET(new Request(`http://test/api/plan/suggestions?target=${TARGET}`));
    expect(byReason).toEqual((await res.json()).suggestions);
  });

  it("the view chosen is kept in reading_settings, and the suggestions answer it, so the sheet opens on it after a reload", async () => {
    await checkFixture();
    const get = async () => (await suggestionsRoute.GET(new Request(`http://test/api/plan/suggestions?target=${TARGET}`))).json();
    const first = await get();
    expect(first.view).toBe("recommended");
    expect(first.recommended.map((r: { id: string }) => r.id)).toEqual(["d", "s-2", "a-2"]);
    expect(first.suggestions.map((r: { id: string }) => r.id)).toEqual(expect.arrayContaining(["s-2", "a-2", "d", "rel"]));

    const res = await settingsRoute.PATCH(new Request("http://test/api/settings", {
      method: "PATCH", body: JSON.stringify({ planView: "by_reason" }),
    }));
    expect(res.status).toBe(200);
    expect(await sql`SELECT plan_view FROM reading_settings WHERE user_id = ${USER}`).toEqual([{ plan_view: "by_reason" }]);
    expect((await get()).view).toBe("by_reason");
  });
});

describe("the ranked order (AC-2)", () => {
  it("a book next in a followed series that is also On deck, put there later, is listed once, with the On deck reason", async () => {
    await series("s", 2, "sa");
    await read("s-1", "2026-10-01"); await toRead("s-2"); await onDeck("s-2", "2026-11-01 12:00-05");
    const { recommended } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(pick(recommended)).toEqual([{ id: "s-2", reason: "on_deck", detail: "On deck", rank: 1 }]);
  });

  it("a book from several sources carries the most recent one's reason and line, whatever the headings' order", async () => {
    // S's author was read on 2026-11-20, outside the series: the author is the more recent source of s-2.
    await series("s", 2, "sa");
    await read("s-1", "2026-10-01"); await toRead("s-2");
    await book("x", { author: "sa" }); await read("x", "2026-11-20");
    const { recommended } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(pick(recommended)).toEqual([
      { id: "s-2", reason: "from_read_author", detail: "You've read 2 by Author SA · last in 2026", rank: 1 },
    ]);
  });

  it("two sources on the same Eastern day keep the headings' order, an On deck date read as its Eastern day", async () => {
    // All three on 2026-10-01: T's latest read, B's latest read, and E put On deck at 8pm Eastern (00:00 UTC on the 2nd).
    await series("t", 2, "ta");
    await read("t-1", "2026-10-01"); await toRead("t-2");
    await book("b-1", { author: "ba" }); await book("b-2", { author: "ba" });
    await read("b-1", "2026-10-01"); await toRead("b-2");
    await book("e", { author: "ea" }); await toRead("e"); await onDeck("e", "2026-10-01 20:00-04");
    const { recommended } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(recommended.map((r) => [r.id, r.reason, r.rank])).toEqual([
      ["t-2", "next_in_series", 1], ["b-2", "from_read_author", 2], ["e", "on_deck", 3],
    ]);
  });

  it("ties within a group keep the group's own order: On deck's rank", async () => {
    await book("o1", { author: "oa" }); await book("o2", { author: "oa" }); await book("o3", { author: "oa" });
    for (const id of ["o1", "o2", "o3"]) await toRead(id);
    await onDeck("o1", "2026-11-01 09:00-05"); await onDeck("o2", "2026-11-01 18:00-05"); await onDeck("o3", "2026-11-01 10:00-05");
    const { recommended } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(recommended.map((r) => r.id)).toEqual(["o1", "o2", "o3"]);
  });

  it("an On deck row with no added_at sorts after every dated source", async () => {
    await book("old", { author: "la" }); await toRead("old"); await onDeck("old", null);
    await book("dated", { author: "ma" }); await toRead("dated"); await onDeck("dated", "2024-03-01 12:00-05");
    await book("l-1", { author: "na" }); await book("l-2", { author: "na" });
    await read("l-1", "2024-01-02"); await toRead("l-2");
    const { recommended } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(recommended.map((r) => [r.id, r.reason, r.rank])).toEqual([
      ["dated", "on_deck", 1], ["l-2", "from_read_author", 2], ["old", "on_deck", 3],
    ]);
  });
});

describe("what the ranked list never holds (AC-5)", () => {
  it("Coming out, Recently added, Fits the room left and A change of genre stay headings, never ranked", async () => {
    await book("rel", { author: "ca" }); await toRead("rel");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('rel', '2027-02-10')`;
    await book("new", { author: "ca" }); await toRead("new");
    await sql`UPDATE books SET added_at = '2026-12-01 12:00-05' WHERE id = 'new'`;
    await book("fit", { author: "ca", words: 40_000 }); await toRead("fit");
    await book("gen", { author: "ca" }); await toRead("gen");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('gen', 'Horror')`;
    const { recommended, byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(idsIn(byReason, "coming_out")).toEqual(["rel"]);
    expect(idsIn(byReason, "recently_added")).toEqual(["new"]);
    expect(idsIn(byReason, "fits_room")).toContain("fit");
    expect(idsIn(byReason, "genre_change")).toEqual(["gen"]);
    expect(recommended).toEqual([]);
  });

  it("a book listed by a ranked source and a later heading is ranked by the source, and keeps its heading by reason", async () => {
    await checkFixture();
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('a-2', '2027-01-15')`;
    const { recommended, byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(recommended.find((r) => r.id === "a-2")?.reason).toBe("from_read_author");
    expect(byReason.filter((r) => r.id === "a-2").map((r) => r.reason)).toEqual(["from_read_author"]);
  });
});

describe("5.59: Catch up leads the ranked list (TASK-297)", () => {
  /** Series `id`: book 1 read, 2 To read, 3 (no status) out on `on`, by an author read too long ago to count. */
  async function catchUp(id: string, on: string) {
    await sql`INSERT INTO book_series (id, name) VALUES (${id}, ${"Series " + id.toUpperCase()})`;
    for (let i = 1; i <= 3; i++) await book(`${id}-${i}`, { author: `${id}a`, series: id, position: i });
    await read(`${id}-1`, "2020-01-01"); await toRead(`${id}-2`);
    await sql`INSERT INTO releases (book_id, release_date) VALUES (${`${id}-3`}, ${on})`;
  }

  it("lists each catch-up first, the one out sooner first, then the sources by their date; the other three new groups stay headings", async () => {
    await checkFixture();
    await catchUp("c", "2027-06-01"); await catchUp("e", "2027-03-01");
    // An owned book: Owned and unread is no source of the ranked list.
    await book("own", { author: "oa" }); await toRead("own");
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('own', 'physical')`;
    const { recommended, byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(pick(recommended)).toEqual([
      { id: "e-2", reason: "catch_up", detail: "Catch up: book 3 is out 1 Mar · 1 to go", rank: 1 },
      { id: "c-2", reason: "catch_up", detail: "Catch up: book 3 is out 1 Jun · 1 to go", rank: 2 },
      { id: "d", reason: "on_deck", detail: "On deck", rank: 3 },
      { id: "s-2", reason: "next_in_series", detail: "Next in Series S · you've read 1 of 2", rank: 4 },
      { id: "a-2", reason: "from_read_author", detail: "You've read 1 by Author AA · last in 2026", rank: 5 },
    ]);
    expect(idsIn(byReason, "owned_unread")).toEqual(["own"]);
  });

  it("a book next in a followed series that is also a catch-up is ranked once, as a catch-up", async () => {
    await checkFixture();
    // S's book 3, unowned and coming out: S's next book, s-2, is a catch-up too.
    await book("s-3", { author: "sa", series: "s", position: 3 });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('s-3', '2027-02-01')`;
    const { recommended, byReason } = await q.planSuggestionViews(USER, TARGET, TODAY);
    expect(recommended.filter((r) => r.id === "s-2").map((r) => [r.reason, r.rank])).toEqual([["catch_up", 1]]);
    expect(byReason.filter((r) => r.id === "s-2").map((r) => r.reason)).toEqual(["catch_up"]);
    // It is still the series' next book, so placing it asks for the follow's next (5.51).
    expect(byReason.find((r) => r.id === "s-2")?.follows).toEqual(["series:s"]);
  });
});

describe("the function's columns (AC-6)", () => {
  it("plan_suggestions answers the ranked place, reason and line beside the by-reason columns", async () => {
    const [{ cols }] = await sql`
      SELECT pg_get_function_result('plan_suggestions(text,text,bigint,date)'::regprocedure) AS cols`;
    expect(cols).toBe("TABLE(book_id text, reason text, detail text, rank integer, status text, unlisted boolean, "
      + "period text, words integer, word_source text, rec_rank integer, rec_reason text, rec_detail text, "
      // follows (task 5.51): the follows a book of groups 1-2 is the next of, for the sheet's ask after a placement.
      + "follows text[])");
  });
});
