// The code audit's query bugs (docs/review/code-audit.md: DBQ-2, DBQ-3, DBQ-4, DBQ-5, COM-8) on the TEST database:
// the pages and queries as the app's own client answers them, where a COUNT arrives as text.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { BookSearchAnswer } from "../src/app/api/books/search/route";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error("404"); },
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));
vi.mock("@/lib/hardcover", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/hardcover")>()),
  searchHardcover: async () => ({
    status: "ok",
    books: [[101, "Disc 01"], [128, "Disc 28"], [999, "Truly New"]].map(([hardcoverId, title]) =>
      ({ hardcoverId, title, authors: ["Terry P"], authorIds: [1], series: null, seriesId: null })),
  }),
}));

const sql = testSql();
let q: typeof import("../src/db/comics-queries")
  & typeof import("../src/db/library-queries");
let w: typeof import("../src/db/comics-writes");
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/comics-queries")),
    ...(await import("../src/db/library-queries")),
  };
  w = await import("../src/db/comics-writes");
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { await appSql.end(); await sql.end(); });
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

const html = async (page: Promise<React.ReactElement>) =>
  renderToStaticMarkup(createElement(UndoProvider, null, await page)).replace(/<!-- -->/g, "");

describe("a run's counts are numbers (DBQ-3)", () => {
  /** A run of `total` issues, the first `dated` with a cover date. */
  async function run(id: string, dated: number, total: number) {
    await sql`INSERT INTO runs (id, title) VALUES (${id}, ${id})`;
    await sql`INSERT INTO issues (id, label, cover_date, cover_date_source)
      SELECT ${id} || '-' || n, ${id} || ' #' || n, CASE WHEN n <= ${dated} THEN DATE '2001-01-01' END, CASE WHEN n <= ${dated} THEN 'hand' END
      FROM generate_series(1, ${total}::int) n`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) SELECT ${id}, n, ${id} || '-' || n FROM generate_series(1, ${total}::int) n`;
  }

  // As text, "9" < "10" is false: the note went missing.
  it.each([[9, 10], [50, 120], [2, 11]])("the run page says its years come from %i of %i", async (dated, total) => {
    await run("r", dated, total);
    const { default: RunPage } = await import("../src/app/comics/[runId]/page");
    expect(await html(RunPage({ params: Promise.resolve({ runId: "r" }) }) as Promise<React.ReactElement>))
      .toContain(`Years from the ${dated} of ${total}`);
  });

  it("one run in the way is one required run", async () => {
    await run("first", 1, 1);
    await run("second", 1, 1);
    await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('second', 'first', 'hard')`;
    const { default: Runs } = await import("../src/app/comics/runs/page");
    expect(await html(Runs({ searchParams: Promise.resolve({}) }) as Promise<React.ReactElement>)).toContain("1 required run still unread");
  });

  it("every list of runs answers its counts as numbers", async () => {
    await run("a", 2, 3);
    await run("b", 1, 2);
    await sql`INSERT INTO run_queue (user_id, run_id, ordinal) VALUES (${USER}, 'b', 1)`;
    const lists = [await q.listRuns(USER), await q.readyToRead(USER), await q.readyNotQueued(USER), [(await q.runDetail(USER, "a"))!.run]];
    for (const rows of lists) {
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect([typeof r.total_issues, typeof r.read_issues, typeof r.dated_issues]).toEqual(["number", "number", "number"]);
    }
    const [next] = await q.upNext(USER);
    expect([next.total_issues, next.blocked_by, next.soft_left]).toEqual([2, 0, 0]);
  });
});

it("a track's filter keeps the other tracks a run is in (DBQ-5)", async () => {
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run'), ('other', 'Other')`;
  await sql`INSERT INTO tracks (id, name) VALUES ('a', 'Alpha'), ('b', 'Beta')`;
  await sql`INSERT INTO run_tracks (run_id, track_id) VALUES ('r', 'a'), ('r', 'b'), ('other', 'b')`;
  expect((await q.listRuns(USER, "a")).map((r) => [r.id, r.tracks])).toEqual([["r", ["Alpha", "Beta"]]]);
});

it("an issue's place in its run counts the placements still there (COM-8)", async () => {
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run')`;
  await w.insertIssuesIntoRun("r", null, ["Run (2000) #1", "Run (2000) #2", "Run (2000) #3"]);
  const wrong = await w.insertIssuesIntoRun("r", null, ["Wrong (2000) #1", "Wrong (2000) #2"]);
  expect(await w.undoInsert("r", wrong as never)).toBe(true);
  await w.insertIssuesIntoRun("r", null, ["Run (2000) #4"]);
  const [issue] = await sql`SELECT id FROM issues WHERE label = 'Run (2000) #4'`;
  const [at] = (await q.issueDetail(USER, "r", issue.id))!.placements;
  expect([Number(at.sequence), Number(at.run_total)]).toEqual([4, 4]);
});

it("a book you own is never listed as new from Hardcover, however many match (DBQ-2)", async () => {
  await sql`INSERT INTO authors (id, name) VALUES ('tp', 'Terry P')`;
  await sql`INSERT INTO books (id, title, author_id, hardcover_id)
    SELECT 'd' || n, 'Disc ' || lpad(n::text, 2, '0'), 'tp', 100 + n FROM generate_series(1, 30) n`;
  const route = await import("../src/app/api/books/search/route");
  const res = await route.POST(new Request("http://test/api/books/search", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: "Terry P" }),
  }));
  const answer = await res.json() as BookSearchAnswer;
  expect(answer.hardcover.map((b) => b.title)).toEqual(["Truly New"]);
  expect(answer.library).toHaveLength(20);
  expect(answer.library.slice(0, 3).map((b) => b.title)).toEqual(["Disc 01", "Disc 28", "Disc 02"]);
});

it.each([["100%", ["100% Wolf"]], ["_", ["Snake_case"]], ["foo\\", ["C:\\foo\\bar"]]])(
  "the Library's search takes %s as text (DBQ-4)", async (text, titles) => {
    await sql`INSERT INTO books (id, title) VALUES ('p', '100% Wolf'), ('n', '1000 Years'), ('u', 'Snake_case'), ('f', 'foo'), ('b', ${"C:\\foo\\bar"})`;
    expect((await q.listBooks(USER, { q: text })).map((b) => b.title)).toEqual(titles);
  });
