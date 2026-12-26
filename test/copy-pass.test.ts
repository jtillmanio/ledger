// docs/review/copy-pass.md (task 6.27, TASK-164): the copy pass's proposals.
// Every row cites the file:line that holds its string at the commit the file
// names, so a later edit that moves a line never turns this red; every screen
// in design/mockups-index.md has a section or is listed as not built; every
// mark is blank, keep, take or edit:; every rule is one sentence with a
// before → after example taken from the tables.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DOC = readFileSync("docs/review/copy-pass.md", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");

const ENTITIES: Record<string, string> = {
  apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', quot: '"', amp: "&",
  mdash: "—", ndash: "–", middot: "·", hellip: "…", nbsp: " ", minus: "−", rarr: "→",
};

/** Source text as it reads on screen, with every space dropped: entities decoded, HTML comments, string joins (`"a " + "b"`), JSX tags and escapes gone, curly quotes straight. */
function norm(s: string): string {
  return s
    .replace(/&([a-z]+);/g, (m, e: string) => ENTITIES[e] ?? m)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/["'`]\s*\+\s*["'`]/g, "")
    .replace(/\{" "\}/g, " ")
    .replace(/<\/?[A-Za-z][^<>]*>/g, "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\\/g, "")
    .replace(/\s+/g, "");
}

/** Does `text` hold `str`? A `…` in `str` stands for a value the code fills in: the pieces around it must appear in order, at most `gap` characters (spaces dropped) apart. */
function holdsString(text: string, str: string, gap = Infinity): boolean {
  const pieces = str.split("…").map(norm).filter(Boolean);
  if (pieces.length === 0) return false;
  const hay = norm(text);
  for (let at = hay.indexOf(pieces[0]); at !== -1; at = hay.indexOf(pieces[0], at + 1)) {
    let pos = at + pieces[0].length;
    if (pieces.slice(1).every((p) => { const i = hay.indexOf(p, pos); const ok = i !== -1 && i - pos <= gap; pos = i + p.length; return ok; })) return true;
  }
  return false;
}

/** Where a cited file's sentences live now, when a later task moved them out: a row cites the file at the base, so
 * its cite can't follow. The new text must be in one of the two, and the old text in neither. */
const MOVED: Record<string, string> = {
  // Task 6.59: what the book and the title rows of the parked review share.
  "src/components/ParkedRow.tsx": "src/components/useParkedRow.tsx",
};

type Row = { section: string; n: string; str: string; where: { file: string; line: number }[]; proposal: string; mark: string };

const cells = (line: string) => line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

function parse(doc: string) {
  const rows: Row[] = [];
  const sections: string[] = [];
  let section = "";
  for (const line of doc.split(/\r?\n/)) {
    const head = line.match(/^## `([a-z]+)`/);
    if (head) { section = head[1]; sections.push(section); continue; }
    if (line.startsWith("## ")) { section = ""; continue; }
    if (!section || !/^\| \d+ \|/.test(line)) continue;
    const [n, str, where, proposal, , mark] = cells(line);
    rows.push({
      section, n, str, proposal, mark,
      where: [...where.matchAll(/`([^`]+):(\d+)`/g)].map((m) => ({ file: m[1], line: Number(m[2]) })),
    });
  }
  return { rows, sections };
}

const { rows, sections } = parse(DOC);
const base = DOC.match(/commit `([0-9a-f]{7,40})`/)?.[1];

const atBase = new Map<string, string>();
function fileAtBase(file: string): string {
  if (!atBase.has(file)) {
    const r = spawnSync("git", ["show", `${base}:${file}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`git show ${base}:${file} failed: ${r.stderr}`);
    atBase.set(file, r.stdout);
  }
  return atBase.get(file)!;
}
/** The cited line and the three after it: a JSX string may wrap. */
const windowAt = (file: string, line: number) => fileAtBase(file).split(/\r?\n/).slice(line - 1, line + 3).join("\n");
/** The string starts on the cited line (its first 12 characters are there) and is whole within the window. */
function holdsAt(file: string, line: number, str: string): boolean {
  const start = str.split("…").map(norm).find(Boolean)?.slice(0, 12) ?? "";
  const own = fileAtBase(file).split(/\r?\n/)[line - 1] ?? "";
  return start !== "" && norm(own).includes(start) && holdsString(windowAt(file, line), str);
}

describe("docs/review/copy-pass.md", () => {
  it("names the commit its lines refer to, and has rows", () => {
    expect(base).toBeTruthy();
    expect(rows.length).toBeGreaterThan(50);
  });

  it("every cited file:line holds its string at the base", () => {
    const misses: string[] = [];
    for (const r of rows) {
      expect(r.where.length, `row ${r.n} cites no file:line`).toBeGreaterThan(0);
      for (const w of r.where) if (!holdsAt(w.file, w.line, r.str)) misses.push(`#${r.n} ${w.file}:${w.line} ${r.str}`);
    }
    expect(misses).toEqual([]);
  });

  it("the matcher refuses a line that does not hold the string", () => {
    expect(holdsString(`<p>Couldn&apos;t load this book. Nothing was changed.</p>`, "Couldn't load this book. Nothing was changed.")).toBe(true);
    expect(holdsString(`fail({ label: \`Couldn't save \${title}. Nothing changed.\` })`, "Couldn't save …. Nothing changed.")).toBe(true);
    expect(holdsString(`why.push("Two comics can't share "\n  + "a label's id.");`, "Two comics can't share a label's id.")).toBe(true);
    expect(holdsString(`<p>Couldn&apos;t load this book.</p>`, "Couldn't load this book. Nothing was changed.")).toBe(false);
    expect(holdsString(`Nothing changed. Couldn't save it`, "Couldn't save …. Nothing changed.")).toBe(false);
    const first = rows[0];
    const { file, line } = first.where[0];
    expect(holdsAt(file, line, first.str)).toBe(true);
    expect(holdsAt(file, line + 40, first.str)).toBe(false);
    // A cite one line early has the string inside its window, but not on its own line.
    expect(holdsString(windowAt(file, line - 1), first.str)).toBe(true);
    expect(holdsAt(file, line - 1, first.str)).toBe(false);
  });

  it("every screen section has a table or says it has no strings to change", () => {
    const bare = DOC.split(/^(?=## )/m).filter((s) => /^## `[a-z]+`/.test(s))
      .filter((s) => !/^\| \d+ \|/m.test(s) && !/^No strings to change\./m.test(s))
      .map((s) => s.split("\n")[0]);
    expect(sections.length).toBeGreaterThan(30);
    expect(bare).toEqual([]);
  });

  it("every screen in the index has a section or is listed not built", () => {
    const table = INDEX.slice(INDEX.indexOf("| id | Screen |"));
    const ids = [...table.slice(0, table.search(/\n\s*\n/)).matchAll(/^\| `([a-z]+)` \|/gm)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(40);
    const notBuilt = DOC.slice(DOC.indexOf("## Not built"));
    const listed = new Set([...notBuilt.matchAll(/^- `([a-z]+)`/gm)].map((m) => m[1]));
    expect(ids.filter((id) => !sections.includes(id) && !listed.has(id))).toEqual([]);
    expect(ids.filter((id) => sections.includes(id) && listed.has(id))).toEqual([]);
  });

  it("every row has a mark cell: blank, keep, take, or edit: with the owner's text", () => {
    const bad = rows.filter((r) => !(r.mark === "" || /^(keep|take|edit: .+)$/i.test(r.mark)));
    expect(bad.map((r) => `#${r.n} ${r.mark}`)).toEqual([]);
    expect(rows.every((r) => r.proposal.length > 0)).toBe(true);
  });

  // TASK-165 and TASK-166 apply the marks: a section with an *Applied:* line
  // under its table says the new text in every file it cites, today. The
  // proposal (or an *edit:* row's own text) is in each cited file, and the old
  // string is gone from the app and the mockup. A *(cut the line)* row only
  // loses its old string. The feel-pass files are checked for the new text
  // only: their unbuilt screens can still draw an old line (the comics ledes).
  it("applied rows say the new text where they live", () => {
    const CUT = "*(cut the line)*";
    /** A `…` here is a title, a count or a call: never more than this many characters. */
    const GAP = 80;
    const applied = new Set(DOC.split(/^(?=## )/m)
      .filter((s) => /^\*Applied:\* /m.test(s))
      .map((s) => s.match(/^## `([a-z]+)`/)?.[1])
      .filter(Boolean));
    expect(applied.size, "no section is marked applied").toBeGreaterThan(0);
    const now = new Map<string, string>();
    const read = (f: string) => { if (!now.has(f)) now.set(f, [f, MOVED[f]].filter(Boolean).map((p) => readFileSync(p, "utf8")).join("\n")); return now.get(f)!; };
    const misses: string[] = [];
    for (const r of rows.filter((r) => applied.has(r.section))) {
      expect(/^(take|edit: .+)$/.test(r.mark), `#${r.n} is applied but marked ${r.mark || "blank"}`).toBe(true);
      const after = r.mark.startsWith("edit: ") ? r.mark.slice("edit: ".length) : r.proposal;
      for (const file of new Set(r.where.map((w) => w.file))) {
        const text = read(file);
        const app = file.startsWith("src/") || file === "design/mockups.html";
        if (after !== CUT && !holdsString(text, after, GAP)) misses.push(`#${r.n} ${file} lacks: ${after}`);
        if (app && holdsString(text, r.str, GAP)) misses.push(`#${r.n} ${file} still has: ${r.str}`);
      }
    }
    expect(misses).toEqual([]);
  });

  // TASK-166 (AC-3): with the last part applied, no row is left waiting.
  it("every row sits in an applied section or is marked keep", () => {
    const applied = new Set(DOC.split(/^(?=## )/m)
      .filter((s) => /^\*Applied:\* /m.test(s))
      .map((s) => s.match(/^## `([a-z]+)`/)?.[1]));
    const waiting = rows.filter((r) => !applied.has(r.section) && !/^keep$/i.test(r.mark));
    expect(waiting.map((r) => `#${r.n} ${r.section}`)).toEqual([]);
  });

  // TASK-166 (AC-3, roadmap 6.27's Check): the rules live in docs/04-design.md
  // § 11. Interface for the screens to come, each with its example.
  it("every rule is in docs/04-design.md § 11 with its before → after example", () => {
    const design = readFileSync("docs/04-design.md", "utf8");
    const start = design.search(/^## 11\. Interface$/m);
    expect(start, "docs/04-design.md has a § 11. Interface").toBeGreaterThan(-1);
    const section = design.slice(start, design.indexOf("\n## ", start + 1));
    const block = DOC.slice(DOC.indexOf("## Rules"), DOC.indexOf("\n## ", DOC.indexOf("## Rules") + 1));
    const rules = [...block.matchAll(/^\d+\. \*\*(.+?)\*\*.*? "(.+)" → "(.+)"$/gm)];
    expect(rules.length).toBeGreaterThanOrEqual(6);
    const flat = norm(section);
    const missing = rules.filter(([, head, before, after]) =>
      !flat.includes(norm(head)) || !flat.includes(norm(`"${before}" → "${after}"`)));
    expect(missing.map((m) => m[1])).toEqual([]);
  });

  it("the applied check's gap stops a … from reaching an unrelated sentence", () => {
    const text = "fail(`Couldn't save ${title}.`); // " + "x".repeat(100) + ". Nothing changed.";
    expect(holdsString(text, "Couldn't save …. Nothing changed.")).toBe(true);
    expect(holdsString(text, "Couldn't save …. Nothing changed.", 80)).toBe(false);
    expect(holdsString("fail(`Couldn't save ${title}. Nothing changed.`)", "Couldn't save …. Nothing changed.", 80)).toBe(true);
  });

  it("every rule is one sentence with a before → after example from the tables", () => {
    const block = DOC.slice(DOC.indexOf("## Rules"), DOC.indexOf("\n## ", DOC.indexOf("## Rules") + 1));
    const rules = [...block.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]);
    expect(rules.length).toBeGreaterThanOrEqual(4);
    for (const rule of rules) {
      const m = rule.match(/^(.*?) "(.+)" → "(.+)"$/);
      expect(m, rule).toBeTruthy();
      const [, text, before, after] = m!;
      const plain = text.replace(/\*/g, "");
      expect(plain.match(/[.!?](\s|$)/g), `one sentence: ${plain}`).toHaveLength(1);
      expect(plain.trimEnd(), plain).toMatch(/[.!?]$/);
      const row = rows.find((r) => r.str === before);
      expect(row, `example from the tables: ${before}`).toBeTruthy();
      expect(row!.proposal).toBe(after);
    }
  });
});
