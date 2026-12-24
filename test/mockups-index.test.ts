// design/mockups-index.md's line ranges against design/mockups.html, and the
// command that keeps them in step (npm run mockups:index, D-275).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { screenRanges, syncIndex } from "../scripts/lib/mockups-index.mjs";

const MOCKUP = [
  "<main>", '<section class="screen on" data-id="home">', "  <section>", "  </section>", "</section>",
  "", '<section class="screen" data-id="runs">', "<p>x</p>", "</section>", "</main>",
].join("\n");
const row = (id: string, range: string, what = "A screen") => `| \`${id}\` | ${what} | ${range} |`;

describe("mockups:index", () => {
  it("finds each screen's lines, counted from 1, past a section nested inside it", () => {
    expect([...screenRanges(MOCKUP)]).toEqual([["home", "2–5"], ["runs", "7–9"]]);
    expect([...screenRanges(MOCKUP.replace(/\n/g, "\r\n"))]).toEqual([["home", "2–5"], ["runs", "7–9"]]);
  });

  it("rewrites only the ranges that moved, never the wording or another table", () => {
    const other = "| `home` | §2 comics | 2.4 |";
    const said = "was 1–4, *Up next* | and more";
    const index = [row("home", "1–4", said), row("runs", "7–9"), other, ""].join("\r\n");
    const { text, changed, missing } = syncIndex(index, MOCKUP);
    expect(text).toBe([row("home", "2–5", said), row("runs", "7–9"), other, ""].join("\r\n"));
    expect(changed).toEqual([{ id: "home", was: "1–4", now: "2–5" }]);
    expect(missing).toEqual([]);
    expect(syncIndex(text, MOCKUP).changed).toEqual([]);
  });

  it("names a row whose screen is gone and leaves it as it was", () => {
    const { text, missing } = syncIndex(row("gone", "3–4"), MOCKUP);
    expect(missing).toEqual(["gone"]);
    expect(text).toBe(row("gone", "3–4"));
  });

  it("refuses an index with conflict markers", () => {
    expect(() => syncIndex(`<<<<<<< HEAD\n${row("home", "1–4")}\n=======\n`, MOCKUP)).toThrow(/conflict markers/);
  });

  it("the index is in step with the mockup (run npm run mockups:index)", () => {
    const { changed, missing } = syncIndex(readFileSync("design/mockups-index.md", "utf8"), readFileSync("design/mockups.html", "utf8"));
    expect({ changed, missing }).toEqual({ changed: [], missing: [] });
  });
});
