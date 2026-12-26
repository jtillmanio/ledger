import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { bookPlace, bookSub, formatWords, ownedWords, wordsK } from "@/lib/format";
import { kWords } from "@/lib/plan-rail";

const place = (universe: string | null, series: string | null, series_position: number | null) =>
  bookPlace({ universe, series, series_position });

describe("bookPlace (task 2.2j, D-134)", () => {
  it("names the universe, then the series and its number", () => {
    expect(place("Cosmere", "Mistborn", 4)).toBe("Cosmere · Mistborn #4");
  });

  it("names the series alone when there is no universe", () => {
    expect(place(null, "Robot", 2)).toBe("Robot #2");
  });

  it("names the universe alone, unnumbered, when there is no series", () => {
    expect(place("First Law World", null, null)).toBe("First Law World");
    // A position with no series has nothing to number.
    expect(place("First Law World", null, 3)).toBe("First Law World");
  });

  it("is empty for a book in neither", () => {
    expect(place(null, null, null)).toBe("");
    expect(place(null, null, 2)).toBe("");
  });

  it("drops the # for a series with no position", () => {
    expect(place(null, "Mistborn", null)).toBe("Mistborn");
    expect(place("Cosmere", "Mistborn", null)).toBe("Cosmere · Mistborn");
  });

  it("drops the universe when the series name already contains it", () => {
    expect(place("Magic Tree House", "Magic Tree House", 3)).toBe("Magic Tree House #3");
  });

  it("drops the universe whatever the case (AC-2)", () => {
    expect(place("MAGIC TREE HOUSE", "Magic Tree House: Merlin Missions", 2)).toBe("Magic Tree House: Merlin Missions #2");
    expect(place("magic tree house", "MAGIC TREE HOUSE: MERLIN MISSIONS", 2)).toBe("MAGIC TREE HOUSE: MERLIN MISSIONS #2");
  });

  it("prints a whole-number position without a decimal (AC-2)", () => {
    expect(place(null, "Mistborn", 4)).toBe("Mistborn #4");
    expect(place(null, "Mistborn", 4.0)).toBe("Mistborn #4");
    expect(place("Cosmere", "Mistborn", 4.0)).not.toContain("4.0");
  });

  it("keeps a fractional position", () => {
    expect(place(null, "Stormlight Archive", 2.5)).toBe("Stormlight Archive #2.5");
    expect(place(null, "Mistborn", 1.5)).toBe("Mistborn #1.5");
  });

  it("prints position 0 (a prequel); only a missing position drops the #", () => {
    expect(place(null, "Mistborn", 0)).toBe("Mistborn #0");
  });
});

describe("bookSub (task 2.2j, D-134)", () => {
  const sub = (author: string | null, universe: string | null, series: string | null, series_position: number | null) =>
    bookSub({ author, universe, series, series_position });

  it("reads the author, the universe, then the series and number", () => {
    expect(sub("Brandon Sanderson", "Cosmere", "Mistborn", 4)).toBe("Brandon Sanderson · Cosmere · Mistborn #4");
  });

  it("reads the author alone with neither", () => {
    expect(sub("Tamsyn Muir", null, null, null)).toBe("Tamsyn Muir");
  });

  it("reads the author and a series alone", () => {
    expect(sub("Isaac Asimov", null, "Robot", 2)).toBe("Isaac Asimov · Robot #2");
  });

  it("reads the place alone when there is no author", () => {
    expect(sub(null, "Cosmere", "Mistborn", 4)).toBe("Cosmere · Mistborn #4");
    expect(sub(null, null, null, null)).toBe("");
  });
});

// Task 5.17 (TASK-093, D-132): the Library row's sub-line says what you own, in listBooks's order.
describe("ownedWords (task 5.17)", () => {
  it("names each format owned, paper then audiobook then ebook", () => {
    expect(ownedWords(["physical", "audio", "ebook"])).toBe("Physical · Audiobook · Ebook");
    expect(ownedWords(["physical"])).toBe("Physical");
    expect(ownedWords(["audio"])).toBe("Audiobook");
    expect(ownedWords(["ebook"])).toBe("Ebook");
    expect(ownedWords(["audio", "ebook"])).toBe("Audiobook · Ebook");
  });

  it("is empty for a book you own none of", () => {
    expect(ownedWords([])).toBe("");
    expect(ownedWords(undefined)).toBe("");
  });
});

/**
 * AC-3: one builder of the line. A template that prints `#${…position…}` anywhere in `src/` outside
 * `src/lib/format.ts` is a second one. Add books' search results (`BookSearch.tsx`) read it through
 * `bookSub` too (task 2.2l), so no file is exempt but the bulk-entry
 * parser (`book-parse.ts` echoes a typed line back as a cell, `Title (Series #n)`) and the review's explanation
 * (`book-review.ts`, *in Series at #n*): neither is a stored book's place on a row.
 */
describe("no other builder of a book's place line (task 2.2j, AC-3)", () => {
  const src = resolve(__dirname, "..", "src");
  const files: string[] = [];
  (function walk(dir: string) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  })(src);
  const EXEMPT = new Set([
    "src/lib/format.ts", "src/lib/book-parse.ts", "src/lib/book-review.ts",
  ]);
  const BUILDER = /#\$\{[^}]*[pP]osition[^}]*\}/;

  it("finds the source files to scan", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it("leaves no template building ` #${…position…}` outside format.ts", () => {
    const offenders = files
      .map((f) => relative(resolve(__dirname, ".."), f).replaceAll("\\", "/"))
      .filter((rel) => !EXEMPT.has(rel))
      .filter((rel) => BUILDER.test(readFileSync(resolve(__dirname, "..", rel), "utf8")));
    expect(offenders).toEqual([]);
  });
});

// Task 6.69 (TASK-359, D-281 (4)): one formatter for a count of words.
describe("formatWords (task 6.69)", () => {
  const CASES: [number, string][] = [[1_000_000, "1M"], [1_240_000, "1.2M"], [999_600, "1M"], [387_400, "387k"]];

  it("prints the Check's four counts, in the lists and on the rail alike (AC-1)", () => {
    for (const [words, shown] of CASES) {
      expect(formatWords(words), String(words)).toBe(shown);
      expect(wordsK(words), String(words)).toBe(shown);
      expect(kWords(words), String(words)).toBe(shown);
    }
    expect(formatWords(999_499)).toBe("999k");
  });

  it("keeps the Settings card's decimal (AC-1)", () => {
    expect(formatWords(3_000_000, "card")).toBe("3.0M");
    expect(formatWords(999_600, "card")).toBe("1.0M");
    expect(formatWords(850_000, "card")).toBe("850k");
  });

  it("keeps the Rebalance sheet's grouped thousands", () => {
    expect(formatWords(3_585_000, "thousands")).toBe("3,585k");
  });

  it("answers null for no count, never 0k (AC-2)", () => {
    expect(wordsK(null)).toBeNull();
    expect(wordsK(0)).toBeNull();
  });
});

/**
 * AC-1: a second formatter divides a count by a thousand or a million. Nothing in `src/` but
 * `src/lib/format.ts` does, except a line turning milliseconds into seconds.
 */
describe("no second word-count formatter (task 6.69, AC-1)", () => {
  const root = resolve(__dirname, "..");
  const DIVIDES = /\/\s*(1_?000(_?000)?|1e3|1e6)\b/;
  const MILLISECONDS = /Date\.now\(\)|_MS\b/;

  it("leaves no such division outside format.ts", () => {
    const offenders: string[] = [];
    for (const name of readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" })) {
      const rel = `src/${name.replaceAll("\\", "/")}`;
      if (!/\.(ts|tsx)$/.test(rel) || rel === "src/lib/format.ts") continue;
      readFileSync(join(root, rel), "utf8").split("\n").forEach((line, i) => {
        if (DIVIDES.test(line) && !MILLISECONDS.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
