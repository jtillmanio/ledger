// @vitest-environment happy-dom
// The code audit's Add issues bugs (docs/review/code-audit.md: COM-6, COM-11): *already in this run* follows the
// run, an undone insert and a change of run; and a title that ends in a number is found. The real screen and
// routes on the TEST database, Metron stubbed empty.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { SearchAnswer } from "../src/app/api/metron/search/route";
import { testSql, truncateAll } from "./db";
import { settle, tracked } from "./in-flight";

const USER = "test-user";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }) }));
vi.mock("@/components/nav/ShellFrame", () => ({ useLastRunAdded: () => () => {} }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()), apiUserId: async () => "test-user",
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sql = testSql();
let q: typeof import("../src/db/book-add-queries")
  & typeof import("../src/db/comics-queries");
let search: typeof import("../src/app/api/metron/search/route");
let issues: Record<string, (req: Request, ctx: { params: Promise<{ runId: string }> }) => Promise<Response>>;
let AddIssues: typeof import("../src/components/AddIssues").default;
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let appSql: { end: () => Promise<void> };
let container: HTMLDivElement;
let root: Root;
let asked: string[];

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  process.env.METRON_API_TOKEN = "test-token";
  q = {
    ...(await import("../src/db/book-add-queries")),
    ...(await import("../src/db/comics-queries")),
  };
  search = await import("../src/app/api/metron/search/route");
  issues = await import("../src/app/api/runs/[runId]/issues/route") as never;
  AddIssues = (await import("../src/components/AddIssues")).default;
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { delete process.env.METRON_API_TOKEN; await appSql.end(); await sql.end(); });

async function place(run: string, labels: string[]) {
  await sql`INSERT INTO runs (id, title) VALUES (${run}, ${`Run ${run}`})`;
  for (const [i, label] of labels.entries()) {
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await sql`INSERT INTO issues (id, label) VALUES (${id}, ${label})`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${run}, ${i + 1}, ${id})`;
  }
}

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  asked = [];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", tracked(async (url, init = {}) => {
    if (url.startsWith("https://metron")) {
      asked.push(new URL(url).searchParams.toString());
      return Response.json({ count: 0, next: null, results: [] });
    }
    const req = new Request(`http://test${url}`, init);
    if (url === "/api/metron/search") return search.POST(req);
    return issues[init.method ?? "GET"](req, { params: Promise.resolve({ runId: url.split("/")[3] }) });
  }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("already in this run (COM-6)", () => {
  const press = async (name: string) => {
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!.click());
    await settle();
  };
  const row = () => container.querySelector(".results .res")!;
  const tag = () => row().querySelector(".tag")!.textContent;

  beforeEach(async () => {
    await place("thor", ["Thor (1966) #336"]);
    await place("tales", ["Thor (1966) #337"]);
    await place("third", ["Thor (1966) #100"]);
    const [initial, knownSeries] = [(await q.addContext("thor"))!, await q.knownSeries()];
    await act(async () => root.render(
      <UndoProvider>
        <AddIssues initial={initial} knownSeries={knownSeries} runs={["thor", "tales", "third"].map((id) => ({ id, title: `Run ${id}` }))} />
      </UndoProvider>));
  });
  async function find(text: string) {
    const input = container.querySelector<HTMLInputElement>("#issue-q")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await settle();
    await press("Search");
  }

  it("an insert's Undo gives the result its Add back", async () => {
    await find("thor 337");
    expect(tag()).toBe("in 1 run · Run tales");
    await press("Add");
    await press("Add 1 issue");
    expect(tag()).toBe("already in this run");
    await press("Undo");
    expect(tag()).toBe("in 1 run · Run tales");
    expect(row().querySelector(".res-add")).not.toBeNull();
  });

  it("changing the run re-reads the results against it", async () => {
    await find("thor 336");
    expect(tag()).toBe("already in this run");
    await press("Change");
    await press("Run third");
    expect(container.querySelector(".runchip-t")!.textContent).toBe("Run third");
    expect(row().querySelector(".res-add")).not.toBeNull();
  });
});

describe("a series whose title ends in a number (COM-11)", () => {
  beforeEach(() => place("m", ["Marvel 1602 (2003) #1", "Marvel 1602 (2003) #2", "Ultimates (2002) #2", "Ultimates 2 (2017) #1"]));
  async function find(text: string) {
    const res = await search.POST(new Request("http://test/api/metron/search", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: text, runId: "m" }),
    }));
    return ((await res.json()) as SearchAnswer).catalog.map((r) => r.label);
  }

  it("is found by its title alone, in the catalog and on Metron", async () => {
    expect(await find("marvel 1602")).toEqual(["Marvel 1602 (2003) #1", "Marvel 1602 (2003) #2"]);
    expect(asked).toHaveLength(2);
    expect(asked.some((a) => a.includes("series_name=marvel+1602") && !a.includes("number="))).toBe(true);
  });

  it("an ambiguous one lists both readings, the issue first", async () => {
    expect(await find("ultimates 2")).toEqual(["Ultimates (2002) #2", "Ultimates 2 (2017) #1"]);
  });

  it("a # still says it is an issue, and a number no series is called asks once", async () => {
    expect(await find("ultimates #2")).toEqual(["Ultimates (2002) #2"]);
    asked = [];
    expect(await find("ultimates 9")).toEqual([]);
    expect(asked).toHaveLength(1);
  });
});
