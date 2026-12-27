// docs/review/copy-pass.md (task 6.27, TASK-164): the copy pass's proposals.
// The pass is finished, so its tables are read only at the commit the file names:
// moving or rewording a message, or adding a screen, never turns this red (task
// 6.71, D-281). What still binds a new screen is the rules, which must stay in
// docs/04-design.md § 11.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DOC = readFileSync("docs/review/copy-pass.md", "utf8");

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

/** Does `text` hold `str`? A `…` in `str` stands for a value the code fills in: the pieces around it must appear in order. */
function holdsString(text: string, str: string): boolean {
  const pieces = str.split("…").map(norm).filter(Boolean);
  if (pieces.length === 0) return false;
  const hay = norm(text);
  for (let at = hay.indexOf(pieces[0]); at !== -1; at = hay.indexOf(pieces[0], at + 1)) {
    let pos = at + pieces[0].length;
    if (pieces.slice(1).every((p) => { const i = hay.indexOf(p, pos); pos = i + p.length; return i !== -1; })) return true;
  }
  return false;
}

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

const DESIGN = readFileSync("docs/04-design.md", "utf8").replace(/\r\n/g, "\n");

/** The record's rules, each a numbered line: its bold head and its before → after example. */
const RULES = [...DOC.slice(DOC.indexOf("## Rules"), DOC.indexOf("\n## ", DOC.indexOf("## Rules") + 1))
  .matchAll(/^\d+\. \*\*(.+?)\*\*.*? "(.+)" → "(.+)"$/gm)]
  .map(([, head, before, after]) => ({ head, before, after }));

/** The heads of the rules `design`'s § 11. Interface lacks, by head or by example. */
function missingRules(design: string): string[] {
  const start = design.search(/^## 11\. Interface$/m);
  expect(start, "docs/04-design.md has a § 11. Interface").toBeGreaterThan(-1);
  const flat = norm(design.slice(start, design.indexOf("\n## ", start + 1)));
  return RULES.filter((r) => !flat.includes(norm(r.head)) || !flat.includes(norm(`"${r.before}" → "${r.after}"`))).map((r) => r.head);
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

  it("every row has a mark cell: blank, keep, take, or edit: with the owner's text", () => {
    const bad = rows.filter((r) => !(r.mark === "" || /^(keep|take|edit: .+)$/i.test(r.mark)));
    expect(bad.map((r) => `#${r.n} ${r.mark}`)).toEqual([]);
    expect(rows.every((r) => r.proposal.length > 0)).toBe(true);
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
    expect(RULES.length).toBeGreaterThanOrEqual(6);
    expect(missingRules(DESIGN)).toEqual([]);
  });

  it("the rules check names a rule taken out of § 11", () => {
    for (const { head } of RULES) {
      // Found by its head, so the rest of a rule can be reworded there.
      const lines = DESIGN.split("\n").filter((l) => l.includes(`**${head}**`));
      expect(lines, `docs/04-design.md holds the rule once: ${head}`).toHaveLength(1);
      const [line] = lines;
      expect(missingRules(DESIGN.replace(line, () => ""))).toEqual([head]);
      // The rule moved out of § 11, to the end of the file, is missing too.
      expect(missingRules(`${DESIGN.replace(line, () => "")}\n${line}\n`)).toEqual([head]);
    }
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
