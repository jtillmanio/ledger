// Roadmap 1.31 (TASK-115): before the books cutover's final load (1.26),
// every open box under the Owner checklist's *Decisions waiting on you*,
// *Actions from follow-ups* and *Approvals from follow-ups* is settled: ticked
// with where it went, or left open with *after the switch:* and a reason. And
// the full Hardcover run has replaced every Open Library row in
// `etl/data/book_details.csv` (D-94, D-130).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SECTIONS = ["Decisions waiting on you", "Actions from follow-ups", "Approvals from follow-ups"];

type Item = { section: string; ticked: boolean; text: string; name: string };

/** Each `- [ ]` / `- [x]` item of the three sections, with its wrapped lines and sub-bullets joined into one line of text. */
function checklistItems(doc: string): Item[] {
  const items: Item[] = [];
  let section = "";
  let open: { section: string; ticked: boolean; lines: string[] } | null = null;
  const close = () => {
    if (!open) return;
    const text = open.lines.join(" ").replace(/\s+/g, " ").trim();
    // A bold lead is the item's name; otherwise its opening words (a bold word mid-sentence is not a name).
    const bold = text.match(/^- \[[ xX]\] \*\*(.+?)\*\*/);
    const name = (bold ? bold[1] : text.slice(6, 86)).trim();
    items.push({ section: open.section, ticked: open.ticked, text, name });
    open = null;
  };
  for (const line of doc.split(/\r?\n/)) {
    if (/^#{1,6} /.test(line)) {
      close();
      const title = line.replace(/^#+ /, "").trim();
      section = SECTIONS.includes(title) ? title : "";
      continue;
    }
    if (!section) continue;
    const box = line.match(/^- \[( |x|X)\] /);
    if (box) {
      close();
      open = { section, ticked: box[1] !== " ", lines: [line] };
      continue;
    }
    // An unindented line that isn't an item (a rule, a paragraph) ends the item.
    if (/^\S/.test(line)) { close(); continue; }
    if (open) open.lines.push(line);
  }
  close();
  return items;
}

/** An open item is settled only when it carries `*after the switch:*` and a reason after it. */
function deferred(text: string): boolean {
  return /\*after the switch:\*\s*[^\s*][^*]*\w{3}/i.test(text);
}

/** The open items that are neither ticked nor deferred past the switch, by name. */
function unsettled(doc: string): string[] {
  return checklistItems(doc).filter((i) => !i.ticked && !deferred(i.text)).map((i) => `${i.section}: ${i.name}`);
}

/** RFC 4180 rows: quoted fields may hold commas, doubled quotes and newlines. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f !== ""));
}

/** How many `book_details.csv` rows still come from Open Library. */
function openLibraryRows(csv: string): number {
  const [head, ...rows] = csvRows(csv.replace(/^﻿/, ""));
  const at = head.indexOf("source");
  if (at === -1) throw new Error("book_details.csv has no source column");
  return rows.filter((r) => r[at] === "openlibrary").length;
}

describe("the checklist reader", () => {
  const doc = [
    "# Owner checklist",
    "## Before Phase 0 can finish",
    "- [ ] **Not this entry's.** An open box elsewhere is ignored.",
    "## Decisions waiting on you",
    "",
    "- [x] **Done one.** Ticked.",
    "- [ ] **Open one.** Nothing yet.",
    "- [ ] **Deferred one.** Can wait.",
    "      *after the switch:* nothing the load carries depends on it.",
    "- [ ] **Bare marker.** *after the switch:*",
    "## Actions from follow-ups",
    "",
    "Intro paragraph.",
    "",
    "- [ ] Settle the run (from TASK-030):",
    "      - a sub-bullet",
    "",
    "      - *after the switch:* the sub-bullet's reason counts for the item.",
    "- [ ] An action with no **bold** name that runs on past eighty characters so its name is cut short there",
    "## Approvals from follow-ups",
    "- [ ] **Approval.** waiting",
    "",
    "---",
    "",
    "- [ ] **After the rule.** Not in a section any more? It is: the heading still holds.",
  ].join("\n");

  it("reads only the three sections, with wrapped lines and sub-bullets", () => {
    const items = checklistItems(doc);
    expect(items.map((i) => i.section)).not.toContain("Before Phase 0 can finish");
    expect(items.find((i) => i.name === "Deferred one.")?.text).toContain("nothing the load carries");
    expect(items.some((i) => i.text.includes("sub-bullet's reason"))).toBe(true);
  });

  it("names every open box with no reason to wait, and passes ticked and deferred ones", () => {
    expect(unsettled(doc)).toEqual([
      "Decisions waiting on you: Open one.",
      "Decisions waiting on you: Bare marker.",
      "Actions from follow-ups: An action with no **bold** name that runs on past eighty characters so its name",
      "Approvals from follow-ups: Approval.",
      "Approvals from follow-ups: After the rule.",
    ]);
  });

  it("counts Open Library rows, quoted commas and all", () => {
    const csv = 'title,author,source\n"A, B",X,openlibrary\nC,"Y ""Z""",hardcover\r\nD,E,openlibrary\n';
    expect(openLibraryRows(csv)).toBe(2);
    expect(openLibraryRows("title,source\nA,hardcover\n")).toBe(0);
  });
});

describe("1.31: the Owner checklist is settled before the books cutover", () => {
  const doc = readFileSync("docs/OWNER-CHECKLIST.md", "utf8");

  it("has all three sections", () => {
    for (const s of SECTIONS) expect(doc, s).toMatch(new RegExp(`^## ${s}$`, "m"));
    expect(checklistItems(doc).length).toBeGreaterThan(0);
  });

  it("leaves no box open without *after the switch:* and a reason", () => {
    const open = unsettled(doc);
    expect(open, `${open.length} unsettled:\n${open.join("\n")}`).toEqual([]);
  });

  it("holds no Open Library row in book_details.csv (the full enrich:books run replaced them)", () => {
    const n = openLibraryRows(readFileSync("etl/data/book_details.csv", "utf8"));
    expect(n, `${n} openlibrary rows in etl/data/book_details.csv`).toBe(0);
  });
});
