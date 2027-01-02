// Task 6.16 (TD-29): a body a route can't read is a 400 that writes nothing. The routes are found by their own text,
// so a new one is covered without a line here. Task 6.77: every route reads its body and refuses it with
// src/lib/api-body.ts's functions, and none has its own.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));

const API = join(__dirname, "..", "src", "app", "api");
const READS_BODY = /\breq\.(json|text|formData|arrayBuffer|blob)\(|\bjson(?:Body|Value)\(/;
/** A route file's methods that read the body, themselves or through a function of the file's own. */
function methods(text: string): string[] {
  const functions = text.split(/^(?=(?:export )?(?:async )?function \w+\()/m).slice(1)
    .map((code) => ({ name: /function (\w+)\(/.exec(code)![1], code }));
  const helpers = functions.filter((f) => READS_BODY.test(f.code)).map((f) => f.name);
  const reads = (code: string) => READS_BODY.test(code) || helpers.some((h) => new RegExp(`\\b${h}\\(req\\)`).test(code));
  return functions.filter((f) => /^(POST|PUT|PATCH|DELETE)$/.test(f.name) && reads(f.code)).map((f) => f.name);
}

/** The sign-in form, the one route whose refusal isn't a 400: it sends you back to the form. */
const SIGN_IN = "login";

const everyRoute = readdirSync(API, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith("route.ts"))
  .map((f) => ({ name: f.replace(/\/route\.ts$/, ""), file: join(API, f), text: readFileSync(join(API, f), "utf8") }))
  .filter((r) => r.name !== SIGN_IN);
const files = everyRoute.filter((r) => READS_BODY.test(r.text));
const routes = files.flatMap((r) => methods(r.text).map((method) => ({ ...r, method, label: `${method} /api/${r.name}` })));

const sql = testSql();
let appSql: { end: () => Promise<void> };
/** Every table's rows, as one text: a write anywhere changes it. */
async function counts() {
  const tables = await sql<{ name: string }[]>`
    SELECT quote_ident(table_name) AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`;
  const [row] = await sql.unsafe(`SELECT ${tables.map((t) => `(SELECT count(*)::int FROM ${t.name}) AS ${t.name}`).join(", ")}`);
  return JSON.stringify(row);
}

/** Sends `body` to a route and says whether the route read it, and what it answered. */
async function send(route: { file: string; method: string; name: string }, body?: string) {
  const mod = await import(/* @vite-ignore */ pathToFileURL(route.file).href) as Record<string, (req: Request, ctx: unknown) => Promise<Response>>;
  const req = new Request(`http://test/api/${route.name}`, { method: route.method, body, headers: { "content-type": "application/json" } });
  const res = await mod[route.method](req, { params: Promise.resolve({ id: "x", runId: "r", titleId: "x", bookId: "x" }) });
  return { read: req.bodyUsed, status: res.status, error: (await res.json()).error as string };
}

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  appSql = (await import("../src/db")).sql;
  vi.stubGlobal("fetch", () => { throw new Error("a bad body asked an outside service"); });
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES ('test-user', 'Test')`;
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run')`;
});
afterAll(async () => { vi.unstubAllGlobals(); await appSql.end(); await sql.end(); });

describe("a body that isn't JSON", () => {
  it.each(routes)("$label answers 400 and writes nothing", async (route) => {
    const before = await counts();
    const answer = await send(route, "{not json");
    expect(answer).toMatchObject({ read: true, status: 400 });
    expect(await counts()).toBe(before);
  });
});

describe("JSON that isn't an object", () => {
  it.each(routes)("$label answers 400 and writes nothing", async (route) => {
    const before = await counts();
    for (const body of ["null", "7", '"text"', "[]", "[1]", "true"]) {
      expect(await send(route, body), body).toMatchObject({ read: true, status: 400 });
    }
    expect(await counts()).toBe(before);
  });
});

/** The bodies a route can't read: none at all, one that isn't JSON, and JSON that isn't an object. */
const NONE = "no body";
const UNREADABLE = [NONE, "{not json", "null", "[]", "[1]", '"text"'];
/** What each route outside `progress` answers them (6.77): one message, and the bodies that get another. */
const ANSWERS: Record<string, [string, Record<string, string>?]> = {
  "POST /api/books/backfill": ["the body is { dryRun?: boolean, limit?: 1 to 100, after?: a book id, isbns?: { "
    + "bookId: ISBN-10 or ISBN-13 } }"],
  "POST /api/books/bulk": ["items is a list of 1 to 500: { title, author, series, position } or { use }; "
    + "destination is { kind: 'someday' }, { kind: 'on_deck' }, { kind: 'period', period: '2027-Q1' or '2027' }, "
    + "{ kind: 'shelf', shelfId }, { kind: 'new_shelf', name } (1 to 300 characters), { kind: 'owned', format: "
    + "'physical' or 'audio' } or { kind: 'want', format: 'physical' or 'audio' }"],
  "POST /api/books/match": ["title and authors are required, 1 to 10 authors"],
  "POST /api/books/name/keep": ["bookId and source ('hardcover' or 'calibre') are required"],
  "DELETE /api/books/name/keep": ["bookId and source ('hardcover' or 'calibre') are required"],
  "POST /api/books/name": ["bookId is required"],
  "DELETE /api/books/name": ["change is a name write's answer"],
  "POST /api/books/owned": ["bookId is required"],
  "PATCH /api/books/owned": ["copyId is a copy's id"],
  "POST /api/books": ["item is { use }, { hardcover: { hardcoverId, title, authors, year, pages, coverUrl, "
    + "series?, position?, hardcoverTitle?, hardcoverAuthor? } } or { hand: { title, author, series, position, "
    + "pages, words, seriesId? } }; destination is { kind: 'someday' }, { kind: 'on_deck' }, { kind: 'period', "
    + "period: '2027-Q1' or '2027' }, { kind: 'shelf', shelfId }, { kind: 'new_shelf', name } (1 to 300 "
    + "characters), { kind: 'owned', format: 'physical' or 'audio' }, { kind: 'want', format: 'physical' or "
    + "'audio' } or { kind: 'release', date: 'YYYY-MM-DD', source: 'hardcover' or 'hand' } (date: null, with no "
    + "source, for no date yet)"],
  "DELETE /api/books": ["destination, and created, added and (if any) statused and promoted: lists of book ids; "
    + "unparked, if any, is a list of { bookId, parkedOn }; moved, if any, is a list of { bookId, prior }, prior the plan "
    + "rows it left ({ period, ordinal, reread, addedAt }); got, if any, is a list of { bookId, unlisted }; "
    + "dates, if any, is a list of { bookId, date, source } (YYYY-MM-DD and 'hardcover' or 'hand', or date: null "
    + "alone); restored, if any, is a list of { bookId, date, source, wasDate, movedOn } (days or null, wasDate "
    + "and movedOn both or neither); newShelf, if any, is true or false; note, if any, is { id, bookId }"],
  "POST /api/books/search/list": ["send { series } or { author }, one Hardcover id"],
  "POST /api/books/search": ["q is a search of 1 to 200 characters"],
  "POST /api/books/started": ["Send { seriesId, bookId, decision }, decision on_deck or skip"],
  "DELETE /api/books/started": ["undo is the decision as POST answered it"],
  "POST /api/calibre/decide": ["decision must be one of merge, separate"],
  "POST /api/calibre/sync": ["the body must be a JSON object"],
  "POST /api/follows": ["kind must be one of series, subseries, author, universe, shelf"],
  "POST /api/inbox": ["Write something first"],
  "POST /api/listen-queue": ["bookId is required"],
  "PATCH /api/listen-queue": ["bookId is required"],
  "DELETE /api/listen-queue": ["bookId is required"],
  "POST /api/metron/search": ["q is a search of 1 to 200 characters, runId a run"],
  "POST /api/plan/close": ["bookId is required"],
  "DELETE /api/plan/close": ["send { move } (a decision's) or { moves } (the carry's)"],
  "POST /api/plan/decked": ["decked is { bookId, ordinal, prior }, as the finish answered it"],
  "DELETE /api/plan/decked": ["decked is { bookId, ordinal, prior }, as the finish answered it"],
  "POST /api/plan/draft": ["period is a quarter, like 2027-Q1"],
  "DELETE /api/plan/draft": ["undo is what POST answered"],
  "POST /api/plan/planned": ["period is a quarter, like 2027-Q1"],
  "DELETE /api/plan/planned": ["period is a quarter, like 2027-Q1"],
  "POST /api/plan/rebalance": ["year is a year, like 2027"],
  "DELETE /api/plan/rebalance": ["undo is what POST answered"],
  "PUT /api/plan/recipe": ["the body is { slots, expect? }", {
    [NONE]: "the body is JSON: { slots, expect? }", "{not json": "the body is JSON: { slots, expect? }",
  }],
  "POST /api/plan": ["bookId is required"],
  "PATCH /api/plan": ["bookId is required"],
  "DELETE /api/plan": ["move is what POST answered: { bookId, from, to, placed, prior: [{ period, ordinal }] }"],
  "POST /api/plan/series": ["series is a series id"],
  "POST /api/queue": ["runId is required"],
  "PATCH /api/queue": ["runId is required"],
  "DELETE /api/queue": ["runId is required"],
  "POST /api/releases": ["bookId is a book's id, and restore is true"],
  "PATCH /api/releases": ["bookId is a book's id; from and to are { date, source }, one hand and one hardcover"],
  "DELETE /api/releases": ["bookId is a book's id"],
  "POST /api/runs/[runId]/issues": ["labels is a list of 1 to 1000 labels"],
  "DELETE /api/runs/[runId]/issues": ["after, created, restored and revived are the insert's own answer"],
  "PATCH /api/settings": ["send an object of settings", {
    [NONE]: "send JSON", "{not json": "send JSON",
  }],
  "PATCH /api/shelves/[id]": ["the body is one of { name }, { delete: true }, { description }, { bookId, note }, "
    + "{ bookId, to }, { bookId, remove: true } or { undo: change }, a name 1 to 300 characters, a note or "
    + "description at most 10000 characters and to a position, 1 or more"],
  "POST /api/shelves": ["name is the shelf's name, 1 to 300 characters"],
  "POST /api/music/artists": ["send { mbid, types?, note? }: mbid an artist's MusicBrainz id; types one or "
    + "more of studio, ep, single, live, compilation, each once; note an inbox note's id"],
  "DELETE /api/music/artists": ["change is a follow's answer"],
  "POST /api/music/not-for-me": ["send { albumIds }: one or more album ids"],
  "DELETE /api/music/not-for-me": ["change is a Not for me answer"],
  "POST /api/music/search": ["q is a search of 1 to 200 characters"],
  "POST /api/music/status": ["the body is a JSON object", {
    "[]": "send one of albumId or trackId", "[1]": "send one of albumId or trackId",
  }],
  "DELETE /api/music/status": ["change is a music status write's answer"],
  "POST /api/music/tracks": ["send { albumId }"],
  "DELETE /api/parked/review": ["change is a Done reviewing's answer", {
    [NONE]: "send JSON", "{not json": "send JSON",
  }],
  "POST /api/parked/watch": ["titleId names a title"],
  "DELETE /api/parked/watch": ["change is an Off the watchlist answer"],
  "POST /api/watch/franchises": ["the body is one of { name, parentId? }, { fromTitle } or { undo }"],
  "PATCH /api/watch/franchises/[id]": ["the body is one of { name } (1 to 300 characters), { parentId } (a "
    + "franchise's id or null), { titleId, add: true }, { titleId, remove: true }, { titleId, release: n } "
    + "or { titleId, chronology: n | null }"],
  "POST /api/watch/providers": ["send { titleId } or { titleIds } (1 to 50): a title's id, as 'movie-27205' "
    + "or 'tv-1396'"],
  "POST /api/watch/search": ["q is a search of 1 to 200 characters"],
  "POST /api/watch/seasons": ["send {} for every running show, or { titleIds } (1 to 50): a show's id, as "
    + "'tv-1396'"],
  "POST /api/watch/shelves": ["the body is { name } (1 to 300 characters), { titleIds, shelfId } or { "
    + "titleIds, newShelf }, 1 to 5000 ids, or { undo: change }"],
  "PATCH /api/watch/shelves": ["the body is { name } (1 to 300 characters), { titleIds, shelfId } or { "
    + "titleIds, newShelf }, 1 to 5000 ids, or { undo: change }"],
  "PATCH /api/watch/shelves/[id]": ["the body is one of { description }, { titleId, note }, { titleId, to }, "
    + "{ titleId, remove: true } or { undo: change }, a note or description at most 10000 characters and to "
    + "a position, 1 or more"],
  "POST /api/watch/status": ["the body is a JSON object", {
    "[]": "send one of titleId or seasonId", "[1]": "send one of titleId or seasonId",
  }],
  "DELETE /api/watch/status": ["change is a watch write's answer"],
  "POST /api/watch/titles": ["send { kind: 'movie' | 'tv', tmdbId, status?, watchedThrough?, note? }: status "
    + "is a film's to_watch, watching, watched; watchedThrough a show's season number; note an inbox note's "
    + "id"],
  "DELETE /api/watch/titles": ["change is a watch add's answer"],
  "POST /api/watch/views": ["the body is { name, filters? } (a name of 1 to 300 characters, filters an "
    + "object) or { undo: change }"],
  "PATCH /api/watch/views/[id]": ["the body is one of { name } (1 to 300 characters), { titleId, add: true }, "
    + "{ titleId, remove: true } or { titleId, putBack: true }"],
};

describe("a body a route can't read", () => {
  it.each(Object.entries(ANSWERS))("%s answers it as it always has, and writes nothing", async (label, [message, others = {}]) => {
    const route = routes.find((r) => r.label === label)!;
    const before = await counts();
    const answers: Record<string, unknown> = {};
    for (const body of UNREADABLE) {
      const { status, error } = await send(route, body === NONE ? undefined : body);
      answers[body] = [status, error];
    }
    expect(answers).toEqual(Object.fromEntries(UNREADABLE.map((body) => [body, [400, others[body] ?? message]])));
    expect(await counts()).toBe(before);
  });
});

/** What a route has of its own that src/lib/api-body.ts shares: a refusal (`bad`, or a copy by another name) and a body
 * reader, on `req`, `request` or a Request parameter of any other name. */
function ownCopies(text: string): string[] {
  const requests = ["req", "request", ...[...text.matchAll(/\b(\w+): (?:Next)?Request\b/g)].map((m) => m[1])].join("|");
  return [
    ...(/\b(?:function|const|let) bad\b|\{ error \}, \{ status: 400 \}/.test(text) ? ["refusal"] : []),
    ...(new RegExp(`\\b(?:${requests})\\.(?:json|text|formData|arrayBuffer|blob|bytes|body)\\b`).test(text) ? ["reader"] : []),
  ];
}

/** The routes with their own, and why. Nothing joins it without a reason like these. */
const EXCEPTIONS: Record<string, string[]> = {
  // Sent gzipped: a library's summaries pass the 4.5 MB Vercel takes, so it unpacks the body before it parses it (its bodyOf).
  "calibre/sync": ["reader"],
};

it("no route has its own refusal or body reader, but the named exceptions", () => {
  const own = everyRoute.map((r) => [r.name, ownCopies(r.text)] as const).filter(([, copies]) => copies.length > 0);
  expect(Object.fromEntries(own)).toEqual(EXCEPTIONS);
});

it("names a route's own refusal or body reader, and nothing in a route that uses the shared ones", () => {
  expect(ownCopies('function bad(error: string) {\n  return NextResponse.json({ error }, { status: 400 });\n}')).toEqual(["refusal"]);
  expect(ownCopies("function bad() {\n  return NextResponse.json({ error: USAGE }, { status: 400 });\n}")).toEqual(["refusal"]);
  expect(ownCopies("const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });")).toEqual(["refusal"]);
  expect(ownCopies("const body = await req.json().catch(() => null);")).toEqual(["reader"]);
  expect(ownCopies("async function body(request: Request) {\n  return JSON.parse(await request.text());\n}")).toEqual(["reader"]);
  expect(ownCopies("const read = (r: Request) => r.json();")).toEqual(["reader"]);
  expect(ownCopies("async function read(incoming: NextRequest) {\n  return incoming.text();\n}")).toEqual(["reader"]);
  expect(ownCopies('import { bad, jsonBody } from "@/lib/api-body";\nconst { q } = await jsonBody(req);\nif (!q) return bad("q is text");'))
    .toEqual([]);
});

it("finds the methods that read a body, one read through a file's own helper included, and no other", () => {
  const labels = routes.map((r) => r.label);
  for (const label of ["PUT /api/progress/book/read", "DELETE /api/progress/range", "POST /api/plan", "POST /api/calibre/sync",
    "PATCH /api/shelves/[id]", "DELETE /api/parked/review"]) expect(labels).toContain(label);
  for (const label of ["POST /api/parked/review", "DELETE /api/shelves/[id]"]) expect(labels).not.toContain(label);
  // Every file that reads a body gives at least one: a shape `methods` can't see would drop out in silence.
  const missed = files.filter((f) => !routes.some((r) => r.name === f.name)).map((f) => f.name);
  expect(missed).toEqual([]);
});
