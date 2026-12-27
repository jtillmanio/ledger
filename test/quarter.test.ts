// Task 6.56 (TD-21, TD-30): what a year, a quarter and a plan period are is said once, in src/lib/quarter.ts, and
// every plan route holds to it. Year 0 reached the database, whose make_date has none, and answered a 500.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { today } from "../src/lib/finish-date";
import { quarterOf } from "../src/lib/plan-open";
import { isPlanEnd, isPlanPeriod, isPlanYear, isQuarter, isYear, isYearOrQuarter } from "../src/lib/quarter";
import { testSql, truncateAll } from "./db";
import { DB } from "./db-source";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()), apiUserId: async () => "test-user",
}));

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
const PLAN = "src/app/api/plan";
const routes = readdirSync(join(root, PLAN), { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith("route.ts")).map((f) => `${PLAN}/${f}`);

describe("the rule", () => {
  const YEARS = ["1900", "2027", "2999"], QUARTERS = ["1900-Q1", "2027-Q1", "2999-Q4"];
  const NEVER = ["0000", "0000-Q1", "1899", "1899-Q4", "3000", "3000-Q1", "2027-Q5", "2027-Q0", "2027-01", "x2027", "2027-Q1x", "", null, undefined, 2027, ["2027"]];
  it.each([
    ["isYear", isYear, YEARS, [...QUARTERS, "on_deck", "someday"]],
    ["isQuarter", isQuarter, QUARTERS, [...YEARS, "on_deck", "someday"]],
    ["isYearOrQuarter", isYearOrQuarter, [...YEARS, ...QUARTERS], ["on_deck", "someday"]],
    ["isPlanPeriod", isPlanPeriod, [...YEARS, ...QUARTERS, "on_deck"], ["someday"]],
    ["isPlanEnd", isPlanEnd, [...YEARS, ...QUARTERS, "on_deck", "someday"], []],
  ] as const)("%s", (_name, is, yes, no) => {
    expect(yes.filter((v) => !is(v))).toEqual([]);
    expect([...no, ...NEVER].filter((v) => is(v))).toEqual([]);
  });
  it("isPlanYear takes a year as a number", () => {
    expect([1900, 2027, 2999].every(isPlanYear)).toBe(true);
    expect([0, 1899, 3000, 2027.5, "2027", null].some(isPlanYear)).toBe(false);
  });
});

/** A CHECK constraint is SQL, so it can't call the rule: the schema's three write it out. */
const CHECKS = ["reading_plan_period_check", "quarter_keep_period_check", "quarter_planned_period_check"];

it.each([...routes, ...Object.keys(DB)])("%s doesn't spell a year or a quarter out itself", (file) => {
  const spelled = read(file).match(/^.*(?:Q\[1-4\]|\/\^\\d\{4\}\$\/|\(19\|2).*$/gm) ?? [];
  expect(spelled.map((line) => /check\("(\w+)"/.exec(line)?.[1] ?? line)).toEqual(file === "src/db/schema.ts" ? CHECKS : []);
});

const sql = testSql();
let appSql: { end: () => Promise<void> };
beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  appSql = (await import("../src/db")).sql;
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES ('test-user', 'Test')`;
  await sql`INSERT INTO books (id, title) VALUES ('b', 'Book')`;
  await sql`INSERT INTO book_series (id, name) VALUES ('s', 'Series')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES ('test-user', 'b', '2027')`;
});
afterAll(async () => { await appSql.end(); await sql.end(); });

const move = (to: string) => ({ bookId: "b", from: "2027", to, placed: false, prior: [{ period: "2027", ordinal: null }] });
/** What a route says to a period it can't read, word for word as before the rule had one home (AC-2). */
const QUARTER = "period is a quarter, like 2027-Q1";
const THIS_QUARTER = "period is a quarter, like 2026-Q4";
const TARGET = "target is a year or a quarter, like 2027 or 2027-Q2";
const YEAR = "year is a year, like 2027";
const UNDO = "undo is what POST answered";
const MOVE = "move is what POST answered: { bookId, from, to, placed, prior: [{ period, ordinal }] }";
/** Every way a plan route takes a period, with `p` in its place: [route, method, query or body, what it takes, what
 * it says to a bad one]. */
const ASKS: [string, string, (p: string) => string | object, "year" | "quarter" | "either", string][] = [
  ["", "PATCH", (p) => ({ bookId: "b", period: p, to: 1 }), "quarter", "period is a quarter, like 2027-Q1, or on_deck"],
  ["", "POST", (p) => ({ bookId: "b", from: "2027", to: p }), "either", "from and to are periods: 2027-Q1, 2027, on_deck or someday"],
  ["", "DELETE", (p) => ({ move: move(p) }), "either", MOVE],
  ["", "GET", (p) => `firstYear=${p}`, "year", "firstYear is a year, like 2027"],
  ["", "GET", (p) => `unplaced=${p}`, "year", "unplaced is a year, like 2027"],
  ["", "GET", (p) => `bookId=b&from=2027&to=${p}`, "either", "to is a period: 2027-Q1, 2027, on_deck or someday"],
  ["close", "DELETE", (p) => ({ move: move(p) }), "either", MOVE],
  ["draft", "GET", (p) => `period=${p}`, "quarter", QUARTER],
  ["draft", "POST", (p) => ({ period: p, books: [{ id: "b" }] }), "quarter", QUARTER],
  ["draft", "DELETE", (p) => ({ undo: { moves: [move(p)], statused: [], promoted: [], unparked: [], readBefore: [] } }), "either", UNDO],
  ["filters", "GET", (p) => `target=${p}`, "either", TARGET],
  ["look-back", "GET", (p) => `period=${p}`, "quarter", QUARTER],
  ["planned", "POST", (p) => ({ period: p }), "quarter", QUARTER],
  ["planned", "DELETE", (p) => ({ period: p }), "quarter", QUARTER],
  ["rebalance", "GET", (p) => `period=${p}`, "quarter", THIS_QUARTER],
  ["rebalance", "GET", (p) => `year=${p}`, "year", YEAR],
  ["rebalance", "POST", (p) => ({ action: "keep", period: p }), "quarter", THIS_QUARTER],
  ["rebalance", "POST", (p) => ({ action: "accept", year: Number(p) }), "year", YEAR],
  ["rebalance", "DELETE", (p) => ({ undo: { kind: "keep", period: p } }), "quarter", UNDO],
  ["rebalance", "DELETE", (p) => ({ undo: { kind: "moves", moves: [move(p)] } }), "either", UNDO],
  ["rebalance", "DELETE", (p) => ({ undo: { kind: "even", layout: { year: 2027, rows: [{ bookId: "b", period: p, ordinal: 1 }] } } }), "quarter", UNDO],
  ["recipe", "GET", (p) => `period=${p}`, "quarter", QUARTER],
  ["search", "GET", (p) => `target=${p}&q=book`, "either", TARGET],
  ["series", "GET", (p) => `series=s&period=${p}`, "quarter", QUARTER],
  ["series", "POST", (p) => ({ series: "s", period: p, quarter: ["b"], year: [] }), "quarter", QUARTER],
  ["suggestions", "GET", (p) => `target=${p}`, "either", TARGET],
  ["surprise", "GET", (p) => `period=${p}&seed=1`, "quarter", QUARTER],
];

describe("a period with no such year", () => {
  const rows = async () => JSON.stringify([await sql`SELECT * FROM reading_plan`, await sql`SELECT * FROM quarter_keep`, await sql`SELECT * FROM quarter_planned`]);
  async function ask(name: string, method: string, sent: string | object) {
    const mod = await import(/* @vite-ignore */ pathToFileURL(join(root, PLAN, name, "route.ts")).href) as Record<string, (req: Request) => Promise<Response>>;
    const res = await mod[method](typeof sent === "string"
      ? new Request(`http://test/api/plan?${sent}`)
      : new Request("http://test/api/plan", { method, body: JSON.stringify(sent) }));
    return { status: res.status, error: (await res.json().catch(() => ({}))).error };
  }

  it("the list below names every plan route that takes one", () => {
    const takes = routes.filter((f) => /\bis(Quarter|Year|YearOrQuarter|PlanPeriod|PlanEnd|PlanYear)\b/.test(read(f)))
      .map((f) => f.slice(PLAN.length + 1).replace(/\/?route\.ts$/, "")).sort();
    expect([...new Set(ASKS.map(([name]) => name))].sort()).toEqual(takes);
  });

  it.each(ASKS)("plan/%s %s (row %#) is a 400 that says why and writes nothing", async (name, method, send, takes, says) => {
    const before = await rows();
    for (const p of ["0000", "0000-Q1", "nope"]) {
      expect(await ask(name, method, send(p)), p).toEqual({ status: 400, error: says });
    }
    expect(await rows()).toBe(before);
    // The same ask with a real one isn't a 400, so it was the period that was refused.
    const now = quarterOf(today());
    expect((await ask(name, method, send(takes === "year" ? now.slice(0, 4) : now))).status, "a real period").not.toBe(400);
  });
});
