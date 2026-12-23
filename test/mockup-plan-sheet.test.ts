// Task 5.58, part 1 (TASK-294; D-253): the mockup draws the planning sheet whole, with
// everything 5.58 to 5.64 add, before any of it is built (standing rule 6). The files are
// read as text: design/mockups.html, design/mockups-index.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOCKUP = readFileSync("design/mockups.html", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");
const GLOBALS = readFileSync("src/app/globals.css", "utf8");

type Width = "phone" | "tab" | "desk";
const WIDTHS: Width[] = ["phone", "tab", "desk"];

/** Each frame this task draws, with the task that builds it. */
const PARTS: { part: string; widths: Width[]; builds: string[] }[] = [
  { part: "open", widths: ["phone", "tab", "desk"], builds: ["TASK-296", "TASK-297", "TASK-299", "TASK-301", "TASK-303", "TASK-306"] },
  { part: "open-norecipe", widths: ["phone"], builds: ["TASK-299"] },
  { part: "filters", widths: ["phone"], builds: ["TASK-296"] },
  { part: "filtered", widths: ["phone", "tab"], builds: ["TASK-296"] },
  { part: "filter-none", widths: ["phone"], builds: ["TASK-296"] },
  { part: "recipe", widths: ["phone"], builds: ["TASK-299"] },
  { part: "draft", widths: ["phone", "desk"], builds: ["TASK-301"] },
  { part: "draft-slot", widths: ["phone"], builds: ["TASK-301"] },
  { part: "draft-added", widths: ["phone"], builds: ["TASK-301"] },
  { part: "lookback", widths: ["phone"], builds: ["TASK-303"] },
  { part: "lookback-none", widths: ["phone"], builds: ["TASK-303"] },
  { part: "series", widths: ["phone"], builds: ["TASK-305"] },
  { part: "surprise", widths: ["phone"], builds: ["TASK-306"] },
  { part: "surprise-none", widths: ["phone"], builds: ["TASK-306"] },
];
const FRAMES = PARTS.flatMap((p) => p.widths.map((w) => [p.part, w] as const));

const section = (() => {
  const at = MOCKUP.indexOf('<section class="screen" data-id="plan">');
  return MOCKUP.slice(at, MOCKUP.indexOf("</section>", at));
})();
const [drawing, notes] = section.split('<div class="notes">');

/** One frame of this task, by its part and width. */
function frame(part: string, w: Width): string {
  const own = drawing.split(/(?=<div class="frame[ "])/).filter((f) => f.startsWith(`<div class="frame pq-f" data-w="${w}" data-part="${part}">`));
  expect(own.length, `one ${w} frame of ${part}`).toBe(1);
  return own[0];
}
/** A frame's sheet alone: the page behind it, and its navigation, left out. */
function sheet(part: string, w: Width): string {
  const f = frame(part, w);
  const at = f.search(/<(?:div|aside) class="sheet pq"/);
  expect(at, `${part} ${w} has a sheet`).toBeGreaterThan(-1);
  return f.slice(at);
}
/** Markup as its text: tags and comments out, one space between words. */
const text = (html: string) => html
  .replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")
  .replace(/&middot;/g, "·").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&amp;/g, "&").replace(/&#8249;/g, "‹")
  .replace(/\s+/g, " ");
/** Each string is there, each after the one before it. */
function inOrder(own: string, names: string[], what: string) {
  let from = 0;
  for (const n of names) {
    const at = own.indexOf(n, from);
    expect(at, `${what}: ${n}, in its order`).toBeGreaterThan(-1);
    from = at + n.length;
  }
}
/** Word counts (`41k`, `~30k`) in the titles of a piece of markup, in thousands. */
const words = (html: string) => [...html.matchAll(/<span class="rm mono">~?(\d+)k<\/span>/g)].map((m) => Number(m[1]));
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

describe("AC-2 · the sheet, opened", () => {
  for (const w of WIDTHS) {
    it(`${w}: the parts in the agreed order`, () => {
      inOrder(text(sheet("open", w)), [
        "Plan Q1 2027", "Q4 2026: 6 planned, 4 read", "Title, author, series or universe", "View", "Recommended", "By reason",
        "Q1 2027 · 233k of 760k · 527k room", "Your recipe", "Draft my quarter", "Surprise me", "Filter", "Left from Q4",
        ...(w === "tab" ? ["Recommended"] : ["Catch up before the next one", "On deck"]),
        "Owned and unread", "Waiting longest", "Like your favourites", "Done", "Done planning",
      ], w);
    });
    it(`${w}: everything else is one tap away, folded`, () => {
      const own = sheet("open", w);
      expect(own).toMatch(/<button class="pq-fold" aria-expanded="false"/);
      expect(own).toMatch(/aria-expanded="false"[^>]*>Filter</);
      for (const open of ["pq-filters", "pq-draft", "pq-editor", "pq-surprise"]) expect(own, open).not.toContain(`class="${open}"`);
    });
  }
  it("draws the catch-up line with its date and what is left", () => {
    for (const w of WIDTHS) expect(text(sheet("open", w))).toMatch(/Catch up: book \d is out 4 May · \d to go/);
  });
  it("draws the desktop's sheet beside the page and the others over it", () => {
    expect(frame("open", "desk")).toContain('<aside class="sheet pq"');
    expect(frame("open", "tab")).toContain('<nav class="rail"');
    for (const w of ["phone", "tab"] as const) expect(frame("open", w)).toMatch(/<div class="scrim"><\/div>/);
  });
});

describe("AC-2 · each part, opened", () => {
  it.each(FRAMES)("%s at %s is drawn", (part, w) => {
    expect(sheet(part, w).length).toBeGreaterThan(400);
  });
  it("has no frame the index and this list don't know", () => {
    const drawn = [...drawing.matchAll(/<div class="frame pq-f" data-w="(\w+)" data-part="([\w-]+)">/g)].map((m) => `${m[2]} ${m[1]}`);
    expect(drawn.sort()).toEqual(FRAMES.map(([p, w]) => `${p} ${w}`).sort());
  });

  it("the filters: five, each choice with its count", () => {
    const own = sheet("filters", "phone");
    inOrder(text(own), ["Genre", "Tag", "Length", "Short", "Medium", "Long", "Own it", "Paper", "Audiobook", "Ebook", "Series", "Standalone", "In a series"], "filters");
    const n = (label: string) => Number(new RegExp(`>${label}<span class="n">(\\d+)</span>`).exec(own)![1]);
    const all = Number(/(\d+) books: \d+ have no word count/.exec(text(own))![1]);
    expect(n("Standalone") + n("In a series"), "standalone and in a series are all of them").toBe(all);
    const none = Number(/(\d+) have no word count/.exec(text(own))![1]);
    expect(n("Short") + n("Medium") + n("Long") + none, "a book of unknown length is in no length").toBe(all);
  });
  it("the filters in force: in words, removable, and everything that matches under the groups", () => {
    for (const w of ["phone", "tab"] as const) {
      const own = sheet("filtered", w);
      expect(text(own)).toContain("Take off Fantasy");
      expect(text(own)).toContain("Take off Short");
      inOrder(text(own), ["Clear", "5 books match", "Owned and unread", "Everything that matches"], w);
      const groups = own.slice(own.indexOf("books match"));
      expect(words(groups).length, "the rows are the count").toBe(5);
      for (const k of words(groups)) expect(k, "Short").toBeLessThan(80);
    }
  });
  it("the recipe's editor: a stepper and a menu a slot, and a whole save", () => {
    const own = sheet("recipe", "phone");
    expect(own.match(/class="stepper"/g)!.length).toBe(own.match(/class="menubtn"/g)!.length);
    inOrder(text(own), ["Long", "Short", "A reread", "A new author", "Owned on paper", "Add a slot", "Cancel", "Save recipe"], "recipe");
  });
  it("the draft: stands in for the groups, adds up, and has one primary button", () => {
    for (const w of ["phone", "desk"] as const) {
      const own = sheet("draft", w);
      const draft = own.slice(own.indexOf('class="pq-draft"'));
      const picks = words(draft);
      expect(picks.length).toBe(6);
      expect(text(draft)).toContain(`6 books · ${sum(picks)}k`);
      expect(text(draft)).toContain(`${233 + sum(picks)}k of 760k`);
      expect(233 + sum(picks), "never over the budget").toBeLessThanOrEqual(760);
      for (const verb of ["Keep", "Swap", "Drop"]) expect(draft.match(new RegExp(`>${verb}<span class="sr-only">`, "g"))!.length, verb).toBe(6);
      inOrder(text(draft), ["Not now", "Reshuffle", "Add these 6"], w);
      expect([...own.matchAll(/<button class="btn(?: sm)?"/g)].length, "one primary").toBe(1);
      for (const group of ["On deck</h3>", "Catch up before", "Done planning"]) expect(own, group).not.toContain(group);
    }
  });
  it("after Add these 6: what was added, one Undo, the budget followed", () => {
    const own = text(sheet("draft-added", "phone"));
    expect(own).toMatch(/Added 6 books to Q1.*Undo/);
    const picks = sum(words(sheet("draft", "phone").slice(sheet("draft", "phone").indexOf('class="pq-draft"'))));
    expect(own).toContain(`Q1 2027 · ${233 + picks}k of 760k`);
  });
  it("the look back: planned and read, what moved, the pace, and a budget at that pace", () => {
    const own = text(sheet("lookback", "phone"));
    inOrder(own, ["6 planned", "4 read", "You read about 31 minutes a day. Your setting is 45.", "Plan at 31 minutes a day", "Keep 45"], "look back");
    expect(own).toMatch(/every budget/i);
    // Carried is the count its close recorded, and the line names the quarter it is about (TASK-303, as built).
    expect(own).toContain("Carried into Q1 1 book");
    expect(own).toContain("Q1 holds 523k words, not 760k.");
  });
  it("a slot that is filled names its book, whatever else is open", () => {
    for (const [p, w] of FRAMES.filter(([x]) => !["open-norecipe", "recipe", "series"].includes(x))) {
      const own = sheet(p, w);
      const line = /<p class="pq-filled">([\s\S]*?)<\/p>/.exec(own)?.[1] ?? "";
      expect(text(line), `${p} ${w}`).toContain("Long: Morning Star");
      const n = Number(/(\d) of 6 filled/.exec(text(own))?.[1] ?? 2); // a draft's own picks name the rest
      expect(line.match(/class="ok"/g)!.length, `${p} ${w}`).toBe(n);
    }
  });
  it("a swap is drawn only where another book fits", () => {
    expect(text(sheet("draft", "phone"))).toContain("swapped in for");
    expect(text(sheet("draft-slot", "phone"))).not.toContain("swapped in");
  });
  it("with nothing matching no group is listed; with nothing fitting, only what matches and is too long", () => {
    expect(sheet("filter-none", "phone")).not.toContain('<li class="row"');
    const own = sheet("surprise-none", "phone");
    const room = Number(/(\d+)k room/.exec(text(own))![1]);
    const rows = own.match(/<li class="row">[\s\S]*?<\/li>/g)!;
    for (const r of rows) {
      expect(text(r), "owned on paper, as the filter asks").toContain("On your shelf in paper");
      expect(words(r)[0], "longer than the room").toBeGreaterThan(room);
    }
  });
  it("Finish this series: the books in order, the line between the two, and both halves in the button", () => {
    const own = sheet("series", "phone");
    inOrder(text(own), ["Back to planning", "Finish The Stormlight Archive", "about 2 quarters", "if you read nothing else", "Q1 2027", "Read fewer in Q1", "Read more in Q1", "2027", "Put 2 in Q1 and 3 in 2027"], "series");
    const [quarter, year] = own.split('class="pq-line"');
    expect(words(quarter).length).toBe(2);
    expect(233 + sum(words(quarter)), "the quarter's half fits").toBeLessThanOrEqual(760);
    expect(year).toContain("Already in Q2 2027");
    // What is left to plan is both halves less the book already planned, the uncounted one named apart.
    expect(text(own)).toContain(`${sum(words(own.replace(/<li class="row" data-planned>[\s\S]*?<\/li>/g, "")))}k words`);
  });
  it("Surprise me: a cover, its line, why it fits, and Another", () => {
    const own = sheet("surprise", "phone");
    expect(own).toMatch(/class="cv m/);
    expect(own, "its title is a heading (5.64)").toMatch(/<h3 class="rt">The Haunting of Hill House<\/h3>/);
    inOrder(text(own), ["fits the 527k left", "a genre you haven’t read this year", "Put in Q1", "Another"], "surprise");
  });
});

describe("AC-3 · the states that carry the rules, on a phone frame", () => {
  it.each([
    ["no recipe yet", "open-norecipe", "No recipe yet."],
    ["a draft that couldn't fill a slot", "draft-slot", "Owned on paper stays open."],
    ["no book that fits", "surprise-none", "Nothing fits."],
    ["a quarter with no look back figures", "lookback-none", "What you planned for Q4 wasn’t recorded"],
    ["a book of unknown length, in a group", "open", "no count"],
    ["a book of unknown length, in no length", "filters", "have no word count, so no length shows them"],
    ["a book of unknown length, in a series", "series", "no count"],
    ["a book of unknown length, left out of the pace", "lookback", "has no word count, so it isn’t in the pace"],
    ["a book left out of the pace, where no plan was recorded", "lookback-none", "has no word count, so it isn’t in the pace"],
    ["filters nothing matches", "filter-none", "Nothing matches Horror and Audiobook."],
  ])("%s", (_, part, line) => {
    expect(text(sheet(part, "phone"))).toContain(line);
  });
  it("a planned figure is never drawn where none was recorded", () => {
    expect(text(sheet("lookback-none", "phone"))).not.toMatch(/\d+ planned|carried/);
  });
  it("an open slot or an empty answer is grey, never amber", () => {
    for (const [p, w] of FRAMES) expect(sheet(p, w), `${p} ${w}`).not.toMatch(/--blocked|class="[^"]*\b(?:decide|bl)\b/);
  });
});

describe("AC-4 · targets, colour, words and tokens", () => {
  const from = MOCKUP.indexOf("/* ══ Task 5.58 — the planning sheet whole");
  const css = from < 0 ? "" : MOCKUP.slice(from, MOCKUP.indexOf("/* ══ end 5.58 ══ */", from)).replace(/\/\*[\s\S]*?\*\//g, "");
  const HEX = /(?<![&%\w])#[0-9a-f]{3,8}\b/i;

  it("holds every phone control at 44px in one rule, and sets none smaller", () => {
    const rule = /\.frame\[data-w="phone"\] \.pq :is\(([^)]*)\)\{([^}]*)\}/.exec(css);
    expect(rule, "the 44px rule").not.toBeNull();
    for (const sel of ["a", "button", "input", '[role="radio"]']) expect(rule![1].split(",").map((s) => s.trim()), sel).toContain(sel);
    expect(rule![2]).toMatch(/(^|;)min-height:44px(;|$)/);
    expect(rule![2]).toMatch(/(^|;)min-width:44px(;|$)/);
    for (const [p, w] of FRAMES.filter(([, x]) => x === "phone")) {
      expect(sheet(p, w), `${p}: no inline size under 44px`).not.toMatch(/min-(?:height|width):(?!44px)\d/);
    }
  });
  it("is never red, and never says behind", () => {
    for (const [p, w] of FRAMES) {
      const f = frame(p, w);
      expect(f, `${p} ${w}`).not.toContain("--danger");
      expect(f, `${p} ${w}`).not.toMatch(/class="[^"]*\b(?:dg|dgr|no)\b/);
      const read = [text(f), ...[...f.matchAll(/\saria-label="([^"]*)"/g)].map((m) => m[1])].join(" ");
      expect(read, `${p} ${w}`).not.toMatch(/\bbehind\b/i);
    }
    expect(css).not.toContain("--danger");
  });
  it("uses only tokens globals.css defines, and no literal colour", () => {
    const own = FRAMES.map(([p, w]) => frame(p, w)).join("");
    const defined = new Set([...GLOBALS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...(css + own).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([]);
    expect(css).not.toMatch(HEX);
    for (const [, style] of own.matchAll(/\s(?:style|fill|stroke)="([^"]*)"/g)) expect(style).not.toMatch(HEX);
  });
  it("gives every field its label, and no id twice", () => {
    const own = FRAMES.map(([p, w]) => sheet(p, w)).join("");
    const ids = [...own.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(MOCKUP.split(` id="${id}"`).length - 1, id).toBe(1);
    for (const [, id] of own.matchAll(/<input id="([^"]+)"/g)) expect(own).toContain(`<label for="${id}">`);
    for (const [, id] of own.matchAll(/aria-(?:labelledby|controls)="([^"]+)"/g)) expect(ids, id).toContain(id);
  });
});

describe("AC-5 · design/mockups-index.md and the notes", () => {
  const row = INDEX.split("\n").find((l) => l.startsWith("| `plan` |"))!;

  it("names each new frame with the task that builds it", () => {
    const own = row.slice(row.indexOf("the sheet whole (task 5.58, TASK-294"));
    expect(row).toContain("the sheet whole (task 5.58, TASK-294");
    for (const { part, widths, builds } of PARTS) {
      const entry = own.split(";").find((e) => e.includes(`\`${part}\``));
      expect(entry, part).toBeDefined();
      for (const t of builds) expect(entry, `${part}: ${t}`).toContain(t);
      for (const w of widths) expect(entry, `${part}: ${w}`).toContain({ phone: "phone", tab: "834px", desk: "desktop" }[w]);
    }
  });
  it("gives the row the lines its section really spans", () => {
    const [, a, b] = /\| (\d+)–(\d+) \|\s*$/.exec(row)!;
    const lines = MOCKUP.split("\n");
    expect(lines[Number(a) - 1]).toContain('data-id="plan"');
    expect(lines[Number(b) - 1]).toContain("</section>");
  });
  it("the notes name every task that builds from the frames, and the order on opening", () => {
    for (const t of PARTS.flatMap((p) => p.builds)) expect(notes, t).toContain(t);
    expect(text(notes)).toMatch(/On opening, top to bottom:/);
  });
});
