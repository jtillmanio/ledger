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
import { freeIdNumbered, freeIdX } from "../src/lib/issue-slug";
import { isRating, RATINGS } from "../src/lib/rating";
import { INT_MAX, isRowId } from "../src/lib/row-id";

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

const FREE_ID: Rule = {
  home: "src/lib/issue-slug.ts",
  exempt: [],
  copies: {
    "its names": /\b(?:function|const|let|var)\s+freeId(?:Numbered|X)\b/,
    "the -x": /["'`]-x["'`]|\}-x`/,
    // A loop that asks what is taken and counts up the number after the hyphen, in any order.
    "the count": /\b(?:for \((?:let|var) |while \(|do \{)(?=[\s\S]{0,200}\.(?:has|includes)\()(?=[\s\S]{0,200}(?:\}-\$\{|"-" \+ )(\w+)\b(?:(?=\+\+|[\s\S]{0,200}?(?:\b\1\+\+|\+\+\1\b|\b\1 \+= 1\b))|(?<=(?:\b\1\+\+|\+\+\1\b|\b\1 \+= 1\b)[\s\S]{0,200})))/,
  },
};

const ROW_ID: Rule = {
  home: "src/lib/row-id.ts",
  exempt: [],
  copies: {
    "its names": /\b(?:function|const|let|var)\s+(?:isRowId|INT_MAX)\b/,
    "the number": /\b2_?147_?483_?64[78]\b|\b0x7f{7}\b|\b2 \*\* 31\b|\bMath\.pow\(2, 31\)/i,
    // A whole number held to `INT_MAX`, in any order; one that takes 0 is another rule.
    "the check": /Number\.is(?:Safe)?Integer\((?:(?!>= 0\b)[\s\S]){0,120}?[<>]=? INT_MAX\b|(?<!>= 0\b[^;]{0,60})<= INT_MAX\b[^;]{0,60}Number\.is(?:Safe)?Integer\(/,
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

describe("a free id (AC-2)", () => {
  it.each([
    ["nothing", [], "a", "a"],
    ["another id", ["b", "a-2", "a-x"], "a", "a"],
    ["a", ["a"], "a-2", "a-x"],
    ["a and a-2", ["a", "a-2"], "a-3", "a-x"],
    ["a and a-x", ["a", "a-x"], "a-2", "a-x-x"],
    ["a and a-3", ["a", "a-3"], "a-2", "a-x"],
  ])("with %s taken", (_, taken, numbered, x) => {
    expect(freeIdNumbered("a", new Set(taken))).toBe(numbered);
    expect(freeIdX("a", new Set(taken))).toBe(x);
  });
});

describe("a row id (AC-3)", () => {
  it.each([1, 2, 2147483647])("%j is one", (n) => expect(isRowId(n)).toBe(true));

  it.each([0, -1, 1.5, 2147483648, "1", null, undefined, NaN, Infinity, [1], true])("%j is not", (n) => expect(isRowId(n)).toBe(false));

  it("the largest is Postgres' integer", () => expect(INT_MAX).toBe(2147483647));
});

describe("one home for each rule (AC-1)", () => {
  it.each([
    ["freeing an id", FREE_ID],
    ["the row-id check", ROW_ID],
  ])("%s is written in one file alone", (_, rule) => {
    expect(Object.keys(source)).toContain(rule.home);
    expect(secondCopies(rule, source)).toEqual([]);
  });

  it.each([
    ["its names", "function freeIdNumbered(base: string) { return base; }"],
    ["its names", "export const freeIdX = (base: string) => base;"],
    ["the -x", "while (taken.has(id)) id += \"-x\";"],
    ["the -x", "while (taken.has(id)) id = `${id}-x`;"],
    ["the count", "for (let n = 2; used.has(id); n++) id = `${base}-${n}`;"],
    ["the count", "while (used.has(id)) { id = `${base}-${n}`; n += 1; }"],
    ["the count", "while (ids.includes(id)) id = base + \"-\" + n++;"],
    ["the count", "do { id = `${base}-${n++}`; } while (used.has(id));"],
    ["the count", "let n = 2; while (taken.has(`${base}-${n}`)) n++;"],
    ["the count", "while (taken.has(id)) { n++; id = `${base}-${n}`; }"],
    ["the count", "do { n += 1; id = `${base}-${n}`; } while (taken.has(id));"],
    ["the count", "for (let n = 2; used.has(id); n++) id = `${base}-${n}`; const key = `${kind}-${year}`;"],
    ["the count", "for (let n = 2;; n++) { const id = `${base}-${n}`; if (!taken.has(id)) return id; }"],
  ])("a second way of freeing an id is reported: %s, %s", (what, text) => {
    expect(secondCopies(FREE_ID, { "src/db/game-writes.ts": text })).toEqual([`src/db/game-writes.ts: ${what}`]);
    expect(secondCopies(FREE_ID, { [FREE_ID.home]: text })).toEqual([]);
  });

  it.each([
    ["its names", "const isRowId = (n: unknown) => check(n);"],
    ["its names", "const INT_MAX = limit();"],
    ["the number", "const ok = (n: number) => n <= 2147483647;"],
    ["the number", "const ok = (n: number) => n <= 2_147_483_647;"],
    ["the number", "const ok = (n: number) => n < 2147483648;"],
    ["the number", "const ok = (n: number) => n <= 0x7fffffff;"],
    ["the number", "const ok = (n: number) => n < 2 ** 31;"],
    ["the number", "const q = sql`runtime <= COALESCE(${max}::int, 2147483647)`;"],
    ["the check", "const isId = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= INT_MAX;"],
    ["the check", "const isId = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= INT_MAX;"],
    ["the check", "const bad = (n: number) => !Number.isInteger(n) || n < 1 || n > INT_MAX;"],
    ["the check", "function ok(n: number) { if (!Number.isInteger(n)) return false; return n >= 1 && n <= INT_MAX; }"],
    ["the check", "const ok = (n: number) => Number.isInteger(n) && n <= INT_MAX && n >= 1;"],
    ["the check", "const ok = (n: number) => n >= 1 && n <= INT_MAX && Number.isInteger(n);"],
    ["the check", "const ok = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= INT_MAX;"],
  ])("a second row-id check is reported: %s, %s", (what, text) => {
    expect(secondCopies(ROW_ID, { "src/db/game-writes.ts": text })).toEqual([`src/db/game-writes.ts: ${what}`]);
    expect(secondCopies(ROW_ID, { [ROW_ID.home]: text })).toEqual([]);
  });

  it("using either, writing about it, or a check of its own is not a copy", () => {
    const text = `import { freeIdNumbered, freeIdX } from "@/lib/issue-slug";
      import { INT_MAX, isRowId } from "@/lib/row-id";
      // id += "-x" while taken; n <= 2147483647
      const id = freeIdX(base, taken), other = freeIdNumbered(base, taken), key = \`\${artist}-\${year}\`;
      const isCount = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= INT_MAX;
      const isPercent = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 100;
      for (const row of rows) if (!seen.has(row.id)) seen.add(row.id);
      const isRows = (n: number) => n >= 0 && n <= INT_MAX && Number.isInteger(n);
      for (const a of albums) if (!seen.has(\`\${a.artist}-\${year}\`)) count++;`;
    expect(secondCopies(FREE_ID, { "src/db/game-writes.ts": text })).toEqual([]);
    expect(secondCopies(ROW_ID, { "src/db/game-writes.ts": text })).toEqual([]);
  });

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
