// Task 6.16 (TD-29): a body a route can't read is a 400 that writes nothing. The routes are found by their own text,
// so a new one is covered without a line here.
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
const READS_BODY = /\breq\.(json|text|formData|arrayBuffer|blob)\(|\bjsonBody\(/;
/** A route file's methods that read the body, themselves or through a function of the file's own. */
function methods(text: string): string[] {
  const functions = text.split(/^(?=(?:export )?(?:async )?function \w+\()/m).slice(1)
    .map((code) => ({ name: /function (\w+)\(/.exec(code)![1], code }));
  const helpers = functions.filter((f) => READS_BODY.test(f.code)).map((f) => f.name);
  const reads = (code: string) => READS_BODY.test(code) || helpers.some((h) => new RegExp(`\\b${h}\\(req\\)`).test(code));
  return functions.filter((f) => /^(POST|PUT|PATCH|DELETE)$/.test(f.name) && reads(f.code)).map((f) => f.name);
}

/** The sign-in form, the one route whose refusal isn't a 400: it sends you back to the form (D-36). */
const SIGN_IN = "login";

const files = readdirSync(API, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith("route.ts"))
  .map((f) => ({ name: f.replace(/\/route\.ts$/, ""), file: join(API, f), text: readFileSync(join(API, f), "utf8") }))
  .filter((r) => READS_BODY.test(r.text) && r.name !== SIGN_IN);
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
async function send(route: { file: string; method: string; name: string }, body: string) {
  const mod = await import(/* @vite-ignore */ pathToFileURL(route.file).href) as Record<string, (req: Request, ctx: unknown) => Promise<Response>>;
  const req = new Request(`http://test/api/${route.name}`, { method: route.method, body, headers: { "content-type": "application/json" } });
  const res = await mod[route.method](req, { params: Promise.resolve({ id: "x", runId: "r", titleId: "x", bookId: "x" }) });
  return { read: req.bodyUsed, status: res.status };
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
    expect(answer).toEqual({ read: true, status: 400 });
    expect(await counts()).toBe(before);
  });
});

describe("JSON that isn't an object", () => {
  it.each(routes.filter((r) => r.name.startsWith("progress/")))("$label answers 400 and writes nothing", async (route) => {
    const before = await counts();
    for (const body of ["null", "7", '"text"', "[]", "[1]", "true"]) {
      expect(await send(route, body), body).toEqual({ read: true, status: 400 });
    }
    expect(await counts()).toBe(before);
  });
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
