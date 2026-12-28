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
  it.each(routes.filter((r) => /^(?:progress|music|watch|parked)\//.test(r.name)))("$label answers 400 and writes nothing", async (route) => {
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
/** What each music, watch and Parked route answers them (6.77): one message, and the bodies that get another. */
const ANSWERS: Record<string, [string, Record<string, string>?]> = {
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

describe("a body a music, watch or Parked route can't read", () => {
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
 * reader. */
function ownCopies(text: string): string[] {
  return [
    ...(/\b(?:function|const|let) bad\b|\{ error \}, \{ status: 400 \}/.test(text) ? ["refusal"] : []),
    ...(/\breq(?:uest)?\.(?:json|text|formData|arrayBuffer|blob|bytes|body)\b/.test(text) ? ["reader"] : []),
  ];
}

/** The routes that still have their own, for TASK-368 to move. It only gets shorter. */
const STILL_TO_MOVE: string[] = [
  "books", "books/backfill", "books/bulk", "books/match", "books/name", "books/name/keep", "books/owned",
  "books/search", "books/search/list", "books/started", "calibre/decide", "calibre/sync", "follows", "inbox",
  "listen-queue", "metron/search", "plan", "plan/close", "plan/decked", "plan/draft", "plan/planned",
  "plan/rebalance", "plan/recipe", "plan/series", "plan/surprise", "queue", "releases", "runs/[runId]/issues",
  "settings", "shelves", "shelves/[id]",
];

it("no route has its own refusal or body reader, but the ones still to move", () => {
  expect(everyRoute.filter((r) => ownCopies(r.text).length > 0).map((r) => r.name).sort()).toEqual(STILL_TO_MOVE);
});

it("names a route's own refusal or body reader, and nothing in a route that uses the shared ones", () => {
  expect(ownCopies('function bad(error: string) {\n  return NextResponse.json({ error }, { status: 400 });\n}')).toEqual(["refusal"]);
  expect(ownCopies("function bad() {\n  return NextResponse.json({ error: USAGE }, { status: 400 });\n}")).toEqual(["refusal"]);
  expect(ownCopies("const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });")).toEqual(["refusal"]);
  expect(ownCopies("const body = await req.json().catch(() => null);")).toEqual(["reader"]);
  expect(ownCopies("async function body(request: Request) {\n  return JSON.parse(await request.text());\n}")).toEqual(["reader"]);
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
