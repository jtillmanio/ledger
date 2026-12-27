// Task 6.75 (TASK-365, TASK-366; docs/review/architecture-review.md AR-4, D-282): a rule every medium shares is
// written once. Each rule's values are checked here, and src/ is read for a second copy of it.
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/components/Undo", () => ({ useUndo: () => ({ notify: () => {} }) }));

import { RatingSelect } from "../src/components/WatchWrite";
import { isRating, RATINGS } from "../src/lib/rating";

type Rule = { home: string; exempt: string[]; copies: Record<string, RegExp> };

/** The shapes a copy of each rule takes, in code printed without its comments. */
const RATING: Rule = {
  home: "src/lib/rating.ts",
  // The database's own CHECKs stay beside their columns.
  exempt: ["src/db/schema.ts"],
  copies: {
    "its names": /\b(?:function|const|let|var)\s+(?:isRating|RATINGS?|RATING_\w+)\b/,
    "the half-step check": /Number\.isInteger\([^()]*(?:\* 2|\/ 0?\.5)\)|\* 2\)? % 1\b|% 0?\.5\b|\* 2 === Math\.\w+\(|\bstep=\{0?\.5\}/,
    "the list": /length: 10 \}[^;]{0,60}(?:\/ 2|\* 0?\.5)\b|\[\s*0?\.5,\s*1,\s*1\.5\b|\+= 0?\.5\b/,
    "the range": />= 0?\.5\b[^;]{0,60}<= 5\b|< 0?\.5\b[^;]{0,60}> 5\b|\bBETWEEN 0?\.5 AND 5\b/i,
  },
};

const printer = ts.createPrinter({ removeComments: true });
const code = (file: string, text: string) =>
  printer.printFile(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS));

/** Every file but the rule's home that writes the rule again, with the shape it takes. */
const secondCopies = (rule: Rule, files: Record<string, string>) =>
  Object.entries(files).filter(([file]) => file !== rule.home && !rule.exempt.includes(file)).flatMap(([file, text]) => {
    const printed = code(file, text);
    return Object.entries(rule.copies).filter(([, shape]) => shape.test(printed)).map(([what]) => `${file}: ${what}`);
  });

const source = Object.fromEntries(
  readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(f, "utf8")]),
);

describe("a rating (AC-2)", () => {
  it.each([0.5, 3, 5])("%j is one", (r) => expect(isRating(r)).toBe(true));

  it.each([0, 0.25, 5.5, "3", NaN, null, 4.3, -1, Infinity, undefined])("%j is not", (r) => expect(isRating(r)).toBe(false));

  it("the list is every one of them, in order", () => {
    expect(RATINGS).toEqual([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    expect(RATINGS.every(isRating)).toBe(true);
  });
});

describe("the rating menu (AC-3)", () => {
  it("offers none, then 0.5 to 5 in order", () => {
    const html = renderToStaticMarkup(createElement(RatingSelect, { label: "Heat", value: 4.5, disabled: false, onChange: () => {} }));
    const options = [...html.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map(([, value, words]) => [value, words]);
    expect(options).toEqual([
      ["", "—"], ["0.5", "0.5"], ["1", "1"], ["1.5", "1.5"], ["2", "2"], ["2.5", "2.5"],
      ["3", "3"], ["3.5", "3.5"], ["4", "4"], ["4.5", "4.5"], ["5", "5"],
    ]);
  });
});

describe("one home for each rule (AC-1)", () => {
  it("the rating rule is written in src/lib/rating.ts alone", () => {
    expect(Object.keys(source)).toContain(RATING.home);
    expect(secondCopies(RATING, source)).toEqual([]);
  });

  it.each([
    ["its names", "export const RATING_MAX = 5;"],
    ["its names", "function isRating(r: unknown) { return check(r); }"],
    ["the half-step check", "const ok = (n: number) => Number.isInteger(n * 2);"],
    ["the half-step check", "const ok = (n: number) => (n * 2) % 1 === 0;"],
    ["the half-step check", "const ok = (n: number) => n % 0.5 === 0;"],
    ["the half-step check", "const ok = (n: number) => n * 2 === Math.floor(n * 2);"],
    ["the half-step check", "const input = <input type=\"number\" step={0.5} />;"],
    ["the list", "const all = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);"],
    ["the list", "const all = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];"],
    ["the list", "for (let r = 0.5; r < 6; r += 0.5) all.push(r);"],
    ["the range", "const ok = (n: number) => n >= 0.5 && n <= 5;"],
    ["the range", "const bad = (n: number) => n < .5 || n > 5;"],
    ["the range", "const q = sql`rating BETWEEN 0.5 AND 5`;"],
  ])("a second copy is reported: %s, %s", (what, text) => {
    expect(secondCopies(RATING, { "src/components/GameRating.tsx": text })).toEqual([`src/components/GameRating.tsx: ${what}`]);
    expect(secondCopies(RATING, { [RATING.home]: text, "src/db/schema.ts": text })).toEqual([]);
  });

  it("using the rule, writing about it, or halving something else is not a copy", () => {
    const text = `import { isRating, RATINGS } from "@/lib/rating";
      /** 0.5 to 5: n >= 0.5 && n <= 5. */
      const ok = isRating(4) && RATINGS.length === 10; // Number.isInteger(n * 2)
      const width = String(Math.round(css * 2)), middle = (low + high) / 2, near = score >= 0.5;`;
    expect(secondCopies(RATING, { "src/db/game-writes.ts": text })).toEqual([]);
  });
});
