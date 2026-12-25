/**
 * What the outside clients share (tasks 6.57, TASK-345 and TASK-346): how a `Retry-After` is read, which
 * status each failure answers with, and that no client or route keeps its own copy of either.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { failureStatus, outsideFailure, retryAfter } from "@/lib/outside";

const answer = (value?: string) => new Response(null, { status: 429, headers: value === undefined ? {} : { "Retry-After": value } });

describe("how a Retry-After is read", () => {
  it.each([
    ["seconds", "30", 30],
    ["part of a second, rounded up", "2.1", 3],
    ["not a number", "Wed, 21 Oct 2026 07:28:00 GMT", 10],
    ["empty", "", 10],
    ["zero, which names no wait", "0", 10],
    ["below 1", "0.2", 1],
    ["below zero", "-5", 1],
  ])("%s", (_, value, seconds) => {
    expect(retryAfter(answer(value), 10)).toBe(seconds);
  });

  it("takes the client's own default when there is none", () => {
    for (const seconds of [60, 10, 1]) expect(retryAfter(answer(), seconds)).toBe(seconds);
  });
});

describe("what a failure answers with", () => {
  it.each([
    [{ status: "rate_limited", retryIn: 7 }, 429, "7"],
    [{ status: "error", reason: "not_found" }, 404, null],
    [{ status: "error", reason: "unconfigured" }, 503, null],
    [{ status: "error", reason: "failed" }, 502, null],
  ] as const)("%j is %i", async (failure, status, header) => {
    expect(failureStatus(failure)).toBe(status);
    const res = outsideFailure(failure);
    expect(res.status).toBe(status);
    expect(res.headers.get("Retry-After")).toBe(header);
    expect(await res.json()).toEqual(failure);
  });
});

/** Every `.ts` file under `src/<dir>`, as a path from `src` and its text. */
const sources = (dir: string) => readdirSync(join("src", dir), { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts"))
  .map((f) => ({ file: `${dir}/${f.replaceAll("\\", "/")}`, text: readFileSync(join("src", dir, f), "utf8") }));

describe("nobody keeps their own copy", () => {
  it("no client reads the header itself", () => {
    const readers = sources("lib").filter((s) => /headers\s*\.get\(\s*["'`]retry-after/i.test(s.text)).map((s) => s.file);
    expect(readers).toEqual(["lib/outside.ts"]);
  });

  it("each client passes its own default wait", () => {
    const wait = (file: string) => {
      const text = readFileSync(`src/lib/${file}.ts`, "utf8");
      const passed = /retryAfter\(res, (\w+)\)/.exec(text)?.[1] ?? "none";
      return Number(/^\d+$/.test(passed) ? passed : new RegExp(`const ${passed} = (\\d+);`).exec(text)?.[1]);
    };
    expect(["hardcover", "metron", "tmdb", "musicbrainz"].map((f) => [f, wait(f)])).toEqual([
      ["hardcover", 60], ["metron", 60], ["tmdb", 10], ["musicbrainz", 1],
    ]);
  });

  it("no music or watch route builds the answer itself", () => {
    const own = [...sources("app/api/music"), ...sources("app/api/watch")]
      .filter((s) => /failureStatus|["']Retry-After["']/.test(s.text)).map((s) => s.file);
    expect(own).toEqual([]);
  });
});
