// How long each page's queries take on a library of the real size (docs/UPKEEP.md § App speed). `npm run perf:queries`
// runs it, never `npm test`: it judges nothing, it prints. On the test database, which it empties before and after.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { median } from "../scripts/lib/e2e-budget.mjs";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { FORGET_ROW_COUNTS } from "./global-setup";
import { fillLibrary } from "./library";
import { insertSample, pages, USER } from "./pages";

const TIMES = 3;
/** The page to explain, from `npm run perf:queries -- --explain <page>`. */
const explain = process.env.PERF_EXPLAIN;

type Query = { strings: TemplateStringsArray; values: never[]; from: string };
let seen: Query[] = [];

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
}));
// A query is sent when postgres.js calls its `handle`; a fragment never is.
vi.mock("@/db/index", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/db/index")>();
  const noted = (strings: TemplateStringsArray, ...values: never[]) => {
    const query = real.sql(strings, ...values) as ReturnType<typeof real.sql> & { handle: () => Promise<void> };
    const from = /src[\\/]([\w\\/.()[\]-]+:\d+)/.exec(new Error().stack ?? "")?.[1].replaceAll("\\", "/") ?? "?";
    const send = query.handle.bind(query);
    let sent = false;
    query.handle = () => {
      if (!sent) seen.push({ strings, values, from });
      sent = true;
      return send();
    };
    return query;
  };
  return { ...real, sql: Object.assign(noted, real.sql) };
});

const sql = testSql();
let app: typeof import("../src/db/index").sql;

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  app = (await vi.importActual<typeof import("../src/db/index")>("../src/db/index")).sql;
  await truncateAll(sql);
  await insertSample(sql);
  await fillLibrary(sql);
}, 120_000);

afterAll(async () => {
  await truncateAll(sql);
  await sql.unsafe(FORGET_ROW_COUNTS).simple();
  await (await import("../src/db")).sql.end();
  await app.end();
  await sql.end();
}, 120_000);

/** One query on its own, several times over: its middle time in ms. */
async function time({ strings, values }: Query) {
  const took: number[] = [];
  for (let i = 0; i <= TIMES; i++) {
    const at = performance.now();
    await app(strings, ...values);
    if (i > 0) took.push(performance.now() - at); // the first warms the cache
  }
  return median(took);
}

it(explain ? `the plans of ${explain}` : "the times of every page's queries", async () => {
  const chosen = explain ? pages.filter(([route]) => route === explain) : pages;
  expect(chosen.length, `no page ${explain}; the pages are ${pages.map(([route]) => route).join(", ")}`).toBeGreaterThan(0);
  const rows: { route: string; from: string; ms: number }[] = [];
  for (const [route, render] of chosen) {
    await render(); // a quarter's first render may write its carry
    seen = [];
    await render();
    for (const query of seen) {
      rows.push({ route, from: query.from, ms: await time(query) });
      if (!explain) continue;
      const plan = await app`EXPLAIN (ANALYZE, BUFFERS) ${app(query.strings, ...query.values)}`;
      console.log(`\n${query.from}\n${plan.map((r) => r["QUERY PLAN"]).join("\n")}`);
    }
  }
  const line = (ms: number, text: string) => `${ms.toFixed(1).padStart(8)} ms  ${text}`;
  const totals = chosen.map(([route]) => ({ route, ms: rows.filter((r) => r.route === route).reduce((sum, r) => sum + r.ms, 0) }));
  console.log(`\nThe slowest queries (each on its own, the middle of ${TIMES} runs, on this PC's database):`);
  for (const r of rows.toSorted((a, b) => b.ms - a.ms).slice(0, 25)) console.log(line(r.ms, `${r.route}  ${r.from}`));
  console.log("\nEvery page's queries added up:");
  for (const r of totals.sort((a, b) => b.ms - a.ms)) console.log(line(r.ms, r.route));
}, 600_000);
