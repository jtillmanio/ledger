// Task 6.54 (TD-32): a detail page's title and its body come from one read. Next asks for both in one request, and
// React's cache() is what joins them: outside a request it does nothing, so the test opens one, as the server does.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

type Dispatcher = { getCacheForType: <T>(create: () => T) => T };
type ServerReact = {
  cache: typeof import("react").cache;
  __SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { A: Dispatcher | null };
};
/** React as the server builds it, whose cache() keeps an answer for one request. */
const { server } = vi.hoisted(() => ({ server: {} as { react: ServerReact } }));
vi.mock("react", async (importOriginal) => {
  const { createRequire } = await import("node:module");
  const { join: path } = await import("node:path");
  server.react = createRequire(import.meta.url)(path(process.cwd(), "node_modules/react/cjs/react.react-server.development.js")) as ServerReact;
  return { ...(await importOriginal<typeof import("react")>()), cache: server.react.cache };
});
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()), notFound: () => { throw new Error("not found"); },
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()), requireUserId: async () => "test-user",
}));

/** Runs `work` as one request: everything cache() keeps is dropped after it. */
async function request<T>(work: () => Promise<T>): Promise<T> {
  const internals = server.react.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const kept = new Map<unknown, unknown>();
  internals.A = {
    getCacheForType: <U,>(create: () => U) => {
      if (!kept.has(create)) kept.set(create, create());
      return kept.get(create) as U;
    },
  };
  try {
    return await work();
  } finally {
    internals.A = null;
  }
}

const dir = mkdtempSync(join(tmpdir(), "ledger-detail-once-"));
const log = join(dir, "queries.jsonl");
/** The statements sent since the last call, from the app's own query log (src/lib/query-log.ts). */
function sent(): string[] {
  const lines = readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => (JSON.parse(l) as { sql: string }).sql);
  writeFileSync(log, "");
  return lines;
}

type Page = { default: (p: never) => Promise<unknown>; generateMetadata: (p: never) => Promise<{ title?: unknown }> };
const PAGES: [string, () => Promise<Page>, Record<string, string>, Record<string, string>, string][] = [
  ["/book/[id]", () => import("../src/app/book/[id]/page"), { id: "b" }, { id: "none" }, "Book"],
  ["/comics/[runId]/issue/[issueId]", () => import("../src/app/comics/[runId]/issue/[issueId]/page"),
    { runId: "r", issueId: "i" }, { runId: "r", issueId: "none" }, "Issue #1"],
  ["/watch/title/[id]", () => import("../src/app/watch/title/[id]/page"), { id: "tv-1" }, { id: "none" }, "Show"],
  ["/watch/title/[id]/season/[n]", () => import("../src/app/watch/title/[id]/season/[n]/page"),
    { id: "tv-1", n: "1" }, { id: "tv-1", n: "9" }, "Show · Season 1"],
  ["/watch/person/[id]", () => import("../src/app/watch/person/[id]/page"), { id: "person-1" }, { id: "none" }, "Creator"],
  ["/comics/[runId]", () => import("../src/app/comics/[runId]/page"), { runId: "r" }, { runId: "none" }, "Run"],
  ["/books/series/[id]", () => import("../src/app/books/series/[id]/page"), { id: "ser" }, { id: "none" }, "Series"],
  ["/books/universes/[id]", () => import("../src/app/books/universes/[id]/page"), { id: "uni" }, { id: "none" }, "Universe"],
  ["/books/authors/[id]", () => import("../src/app/books/authors/[id]/page"), { id: "au" }, { id: "none" }, "Author"],
  ["/books/shelves/[id]", () => import("../src/app/books/shelves/[id]/page"), { id: "s" }, { id: "none" }, "Shelf"],
  ["/watch/franchise/[id]", () => import("../src/app/watch/franchise/[id]/page"), { id: "fr" }, { id: "none" }, "Franchise"],
  ["/watch/shelves/[id]", () => import("../src/app/watch/shelves/[id]/page"), { id: "ts" }, { id: "none" }, "Title shelf"],
];
/** What a page is asked with after the `?`: the author's sort, which its title has to ask with too. */
const SEARCH: Record<string, Record<string, string>> = { "/books/authors/[id]": { sort: "title" } };

const sql = testSql();
let appSql: { end: () => Promise<void> };
beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  process.env.LEDGER_QUERY_LOG = log;
  writeFileSync(log, "");
  appSql = (await import("../src/db")).sql;
  delete process.env.LEDGER_QUERY_LOG;
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES ('test-user', 'Test')`;
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run')`;
  await sql`INSERT INTO issues (id, label) VALUES ('i', 'Issue #1')`;
  await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('r', 1, 'i')`;
  await sql`INSERT INTO books (id, title) VALUES ('b', 'Book')`;
  await sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES ('tv-1', 1, 'tv', 'Show')`;
  await sql`INSERT INTO seasons (id, title_id, season_number, name) VALUES ('tv-1-s1', 'tv-1', 1, 'Season 1')`;
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES ('person-1', 1, 'Creator')`;
  await sql`INSERT INTO title_credits (title_id, person_id, role) VALUES ('tv-1', 'person-1', 'creator')`;
  await sql`INSERT INTO book_series (id, name) VALUES ('ser', 'Series')`;
  await sql`INSERT INTO book_universes (id, name) VALUES ('uni', 'Universe')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('s', 'Shelf', 'test-user', 'books'), ('ts', 'Title shelf', 'test-user', 'titles')`;
  await sql`INSERT INTO franchises (id, name) VALUES ('fr', 'Franchise')`;
});
beforeEach(() => { sent(); });
afterAll(async () => {
  await appSql.end();
  await sql.end();
  rmSync(dir, { recursive: true, force: true });
});

describe.each(PAGES)("%s", (route, load, params, unknown, title) => {
  const asked = (p: Record<string, string>) =>
    ({ params: Promise.resolve(p), searchParams: Promise.resolve(SEARCH[route] ?? {}) }) as never;

  it("sends each statement once for its title and its body, and again for the next request", async () => {
    const page = await load();
    const open = () => request(async () => {
      const [meta] = await Promise.all([page.generateMetadata(asked(params)), page.default(asked(params))]);
      expect(meta.title).toBe(`${title} · Ledger`);
    });
    await open();
    const first = sent();
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first).size, first.join("\n")).toBe(first.length);
    await open();
    expect(sent().sort()).toEqual(first.sort());
    // The body alone sends the same, so the title asked nothing of its own.
    await request(() => page.default(asked(params)));
    expect(first).toEqual(sent().sort());
  });

  it("is not found for one that doesn't exist", async () => {
    const page = await load();
    await request(async () => {
      expect((await page.generateMetadata(asked(unknown))).title).toBe("Ledger");
      await expect(page.default(asked(unknown))).rejects.toThrow("not found");
    });
  });
});
