// Task 6.58 (TD-38, TD-39): every plan screen moves a book through src/lib/plan-client.ts, and an add is undone by
// `undoAdd` alone. What each screen says when a move fails is in its own tests.
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readPlan, reorder, sendMove, undoMove } from "@/lib/plan-client";

const MOVE = { bookId: "b1", from: "on_deck", to: "2027-Q1" } as unknown as Parameters<typeof undoMove>[0];
const answers = (status: number, body: unknown = {}) => {
  const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetched);
  return () => fetched.mock.calls.map(([url, init]) => [init?.method ?? "GET", url, init?.body ? JSON.parse(String(init.body)) : null]);
};
afterEach(() => vi.unstubAllGlobals());

describe("what is sent", () => {
  it("a move answers what its undo sends back", async () => {
    const calls = answers(200, { move: MOVE });
    const sent = await sendMove("b1", "on_deck", "2027-Q1");
    expect(sent).toEqual({ ok: true, move: MOVE });
    await undoMove(MOVE);
    expect(calls()).toEqual([
      ["POST", "/api/plan", { bookId: "b1", from: "on_deck", to: "2027-Q1" }],
      ["DELETE", "/api/plan", { move: MOVE }],
    ]);
  });

  it("a refused move answers the route's words, for the screen to put in its own; a server error and a dropped connection throw", async () => {
    answers(409, { reason: "closed", error: "Q2 2027 opens 18 Mar." });
    expect(await sendMove("b1", "someday", "2027-Q2")).toEqual({
      ok: false, status: 409, error: "Q2 2027 opens 18 Mar.", body: { reason: "closed", error: "Q2 2027 opens 18 Mar." },
    });
    answers(500);
    await expect(sendMove("b1", "someday", "2027-Q2")).rejects.toThrow("500");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(sendMove("b1", "someday", "2027-Q2")).rejects.toThrow("Failed to fetch");
  });

  it("a place in a quarter and a read of the figures", async () => {
    const calls = answers(200, { years: [] });
    await reorder("b1", "2027-Q1", 3);
    expect(await readPlan("firstYear=2027")).toEqual({ years: [] });
    expect(calls()).toEqual([["PATCH", "/api/plan", { bookId: "b1", period: "2027-Q1", to: 3 }], ["GET", "/api/plan?firstYear=2027", null]]);
  });

  it("an undo, an order and a read reject when the route says no", async () => {
    answers(409);
    await expect(undoMove(MOVE)).rejects.toThrow("409");
    await expect(reorder("b1", "2027-Q1", 3)).rejects.toThrow("409");
    await expect(readPlan("firstYear=2027")).rejects.toThrow("409");
  });
});

describe("no component writes its own", () => {
  // Every screen file: the components with their hooks and helpers, and the pages. The routes are the other side.
  const components = ["src/components", "src/app"].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((f) => `${dir}/${f.replaceAll("\\", "/")}`))
    .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("src/app/api/"))
    .map((file) => ({ file, text: readFileSync(file, "utf8") }));

  it("calls /api/plan only through plan-client", () => {
    expect(components.length).toBeGreaterThan(100);
    expect(components.filter((c) => /["'`]\/api\/plan["'`?]/.test(c.text)).map((c) => c.file)).toEqual([]);
  });

  it("undoes an add only through undoAdd", () => {
    const undoes = (text: string) => /fetch\("\/api\/books", \{\s*method: "DELETE"|send(<[^(]*>)?\(\s*"\/api\/books",\s*"DELETE"/.test(text);
    expect(components.filter((c) => undoes(c.text)).map((c) => c.file)).toEqual([]);
    expect(['fetch("/api/books", { method: "DELETE" })', 'send("/api/books", "DELETE", { entry })', 'send<{ a: 1 }>("/api/books", "DELETE", {})',
      'send("/api/books", "POST", { item })'].map(undoes)).toEqual([true, true, true, false]);
  });
});
