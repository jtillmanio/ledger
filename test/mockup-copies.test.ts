// Tasks 5.53 and 5.54, drawn first (TASK-278; D-249): the mockup draws a book's named copies,
// the listen question, the Collection page and Add books' Want destinations before any of them
// is built (standing rule 6). The files are read as text: design/mockups.html, mockups-index.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOCKUP = readFileSync("design/mockups.html", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");
const GLOBALS = readFileSync("src/app/globals.css", "utf8");

type Width = "phone" | "p360" | "tab" | "desk";
const CHANGED = ["bookdetail", "blist", "add", "collection"] as const;
type Screen = (typeof CHANGED)[number];

/** One screen's whole section, notes included (scripts/screen.ps1 prints the same span). */
function section(id: string): string {
  const at = MOCKUP.indexOf(`<section class="screen" data-id="${id}">`);
  expect(at, `${id} is a screen`).toBeGreaterThan(-1);
  return MOCKUP.slice(at, MOCKUP.indexOf("</section>", at));
}

const drawing = (id: Screen) => section(id).split('<div class="notes">')[0];
const notes = (id: Screen) => section(id).split('<div class="notes">')[1] ?? "";

/** Every frame of a width in a screen, in order. */
function frames(id: Screen, w: Width): string[] {
  return drawing(id).split(/(?=<div class="frame" data-w=")/).filter((f) => f.startsWith(`<div class="frame" data-w="${w}">`));
}

/** Markup as its text, the navigation left out: comments and tags out, one space between words. */
function text(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<nav[\s\S]*?<\/nav>|<aside[\s\S]*?<\/aside>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&middot;/g, "·").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&#8943;/g, "⋯")
    .replace(/\s+/g, " ");
}

/** The frames of a width whose text holds every one of these. */
const holding = (id: Screen, w: Width, ...all: string[]) => frames(id, w).filter((f) => all.every((s) => text(f).includes(s)));
/** The options of the first radio group with this name, in order, and the one chosen. */
function radios(html: string, name: string): { all: string[]; on: string[] } {
  const g = new RegExp(`role="radiogroup" aria-label="${name}"[^>]*>([\\s\\S]*?)</div>`).exec(html)?.[1] ?? "";
  const each = [...g.matchAll(/aria-checked="(true|false)"[^>]*>([^<]+)</g)];
  return { all: each.map((m) => m[2]), on: each.filter((m) => m[1] === "true").map((m) => m[2]) };
}
/** The words of every menu in a frame. */
const menus = (html: string) => [...html.matchAll(/role="menu"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/g)].map((m) =>
  [...`${m[1]}</div>`.matchAll(/role="menuitem"[^>]*>([\s\S]*?)<\/(?:div|button)>/g)].map((i) => text(i[1]).trim()));

const WANT = "The copies you want";
const OWN = "The copies you own";
const NO_WANT = "Nothing wanted yet";
const NO_OWN = "No copies yet";

describe("5.54 · the Collection page (TASK-278, AC-2)", () => {
  it("prints whole with scripts/screen.ps1, notes included, and is in the mockup's own menu", () => {
    expect(notes("collection")).toContain("/books/collection");
    expect(MOCKUP).toContain('<button data-s="collection">');
  });

  for (const w of ["phone", "tab", "desk"] as const) {
    it(`${w}: draws Want, Own, and each one's empty state`, () => {
      for (const s of [WANT, OWN, NO_WANT, NO_OWN]) expect(holding("collection", w, s).length, s).toBeGreaterThan(0);
      for (const f of frames("collection", w)) {
        const tabs = /<nav class="cp-tabs" aria-label="Collection">([\s\S]*?)<\/nav>/.exec(f)?.[1] ?? "";
        expect(text(tabs).trim(), "the tabs, with their counts").toMatch(/^Want \d+ Own \d+$/);
        expect(tabs.match(/aria-current="page"/g), "one tab is current").toHaveLength(1);
        const current = /aria-current="page"[^>]*>(\w+)/.exec(tabs)![1];
        expect(current).toBe([WANT, NO_WANT].some((s) => text(f).includes(s)) ? "Want" : "Own");
        expect(f, "its own nav item is current").toMatch(/aria-current="page"[^>]*>(?:<span class="pill">[\s\S]{0,400}?<\/span><span class="rl">)?Collection</);
      }
    });

    it(`${w}: the format is a choice of Paper, Audiobook and Both`, () => {
      for (const f of [...holding("collection", w, WANT), ...holding("collection", w, OWN)]) {
        const g = /role="group" aria-label="Format">([\s\S]*?)<\/div>/.exec(f)?.[1] ?? "";
        expect(text(g).trim()).toBe("Paper Audiobook Both");
        expect(g.match(/aria-current="true"/g)).toHaveLength(1);
      }
    });

    it(`${w}: Want has Got it, a format, and the date of a book not out yet`, () => {
      const f = holding("collection", w, WANT)[0];
      for (const s of ["Rhythm of War", "Stormlight Archive", "Sphere of Ash", "Out 2 Mar 2027", "Full cast", "Not in a series"]) expect(text(f), s).toContain(s);
      const rows = f.match(/<div class="row cp-row"/g)!.length;
      expect(f.match(/aria-label="Got it: [^"]+">Got it</g)).toHaveLength(rows);
      expect(f.match(/<button class="menubtn" aria-haspopup="menu"/g)).toHaveLength(rows);
    });

    // TASK-284 AC-3 and the roadmap's Check: 3 of 5, the five books in order, 4 wanted, 5 a gap.
    it(`${w}: Own opens a series at 3 of 5 on paper, its gaps showing`, () => {
      const f = holding("collection", w, OWN, "3 of 5 on paper")[0];
      expect(f, "a frame on Paper").toBeDefined();
      const open = /<ol class="cp-books" aria-label="Books in Stormlight Archive">([\s\S]*?)<\/ol>/.exec(f)![1];
      const books = open.split("<li").slice(1);
      expect(books.map((b) => /#(\d)/.exec(text(b))![1])).toEqual(["1", "2", "3", "4", "5"]);
      expect(books.map((b) => (/data-gap/.test(b) ? "gap" : "own"))).toEqual(["own", "own", "own", "gap", "gap"]);
      expect(text(books[3])).toMatch(/Rhythm of War.*Wanted.*Got it/);
      expect(books[3], "a wanted gap can be unwanted here too").toContain('class="menubtn"');
      expect(text(books[4])).toMatch(/Wind and Truth.*Not owned.*Want it/);
    });
  }

  it("the counts are the rows drawn, the same at every width", () => {
    const counts = (f: string) => text(/<nav class="cp-tabs"[^>]*>([\s\S]*?)<\/nav>/.exec(f)![1]).trim();
    for (const w of ["phone", "tab", "desk"] as const) {
      for (const f of holding("collection", w, WANT)) {
        expect(counts(f), w).toContain(`Want ${f.match(/<div class="row cp-row"/g)!.length} Own`);
      }
    }
    const all = (["phone", "tab", "desk"] as const).map((w) => counts(holding("collection", w, WANT)[0]));
    expect(new Set(all).size).toBe(1);
  });

  it("Want it asks the format on Both alone, and Remove is the wanted row's one menu item, never red", () => {
    const both = frames("collection", "phone").find((f) => menus(f).some((m) => m.join() === "On paper,The audiobook"))!;
    expect(both, "Want it open on Both").toBeDefined();
    expect(both).toMatch(/aria-current="true"[^>]*>Both</);
    expect(frames("collection", "phone").some((f) => menus(f).some((m) => m.join() === "Remove"))).toBe(true);
    expect(text(drawing("collection"))).toMatch(/Got it: [^·]+Undo/);
  });

  // D-26, TASK-284 AC-4: green is read. Owning is a count in words, never a meter.
  it("draws no meter and nothing in --ready", () => {
    expect(drawing("collection")).not.toMatch(/class="(?:[^"]* )?(?:meter|emeter)\b|--ready|class="bdg r[dg]/);
    const block = css();
    expect(block).not.toMatch(/--ready|--danger/);
  });
});

describe("5.53 · a book's copies on its sheet (TASK-278, AC-3)", () => {
  it("one unnamed copy keeps today's line and toggles, with one button to the list", () => {
    for (const w of ["phone", "desk"] as const) {
      const f = frames("bookdetail", w)[0];
      expect(text(f), w).toContain("Physical · Ebook");
      expect(f, w).toContain('aria-label="I own it on paper"');
      expect(text(f), w).toContain("Name or add a copy");
    }
  });

  for (const w of ["phone", "tab", "desk"] as const) {
    it(`${w}: lists the paper copy, Jim Dale and Full cast, each with its own menu`, () => {
      const f = holding("bookdetail", w, "Jim Dale", "Full cast", "Add a copy")[0];
      expect(f).toBeDefined();
      for (const name of ["the paper copy", "Jim Dale", "Full cast"]) expect(f, name).toContain(`aria-label="More for ${name}"`);
      expect(f, "the list replaces the toggles").not.toContain('aria-label="I own the audiobook"');
    });
  }

  it("draws rename, remove with its Undo, and an add refused under its field", () => {
    expect(frames("bookdetail", "phone").some((f) => menus(f).some((m) => m.join() === "Rename,Remove this copy"))).toBe(true);
    const add = holding("bookdetail", "phone", "You already have an audiobook called Jim Dale.")[0];
    expect(radios(add, "Format")).toEqual({ all: ["Paper", "Audiobook"], on: ["Audiobook"] });
    expect(radios(add, "This copy")).toEqual({ all: ["I own it", "I want it"], on: ["I own it"] });
    expect(add, "nothing is saved").toContain('aria-disabled="true">Save<');
    const rename = frames("bookdetail", "phone").find((f) => f.includes('aria-label="Name of Full cast"'))!;
    expect(text(rename)).toMatch(/Save Cancel/);
    expect(text(rename)).toMatch(/Removed .* Undo/);
  });

  it("lists the copy on the read it was", () => {
    expect(holding("bookdetail", "phone", "Listened · Full cast").length).toBeGreaterThan(0);
  });

  it("offers a format you don't own as a want, and not one you do (5.54)", () => {
    const own = frames("bookdetail", "phone")[0];
    expect(text(own)).toContain("I want the audiobook");
    expect(text(own)).not.toContain("I want it on paper");
  });
});

describe("5.53, 5.54 · the Library's row menu and the finish (TASK-278, AC-3)", () => {
  it("the menu of a book with two audiobook copies opens the sheet; paper keeps its toggle", () => {
    for (const w of ["phone", "desk"] as const) {
      const m = frames("blist", w).flatMap(menus).find((x) => x.includes("Audiobook copies (2)…"))!;
      expect(m, w).toBeDefined();
      expect(m).toContain("I don’t own it on paper");
      expect(m).not.toContain("I don’t own the audiobook");
      expect(m, "an owned format isn't offered as a want").not.toContain("I want the audiobook");
    }
  });

  it("the menu of a book you own in neither format offers both wants, after the owns", () => {
    const m = frames("blist", "phone").flatMap(menus).find((x) => x.includes("I want it on paper"))!;
    expect(m.slice(-4)).toEqual(["I own it on paper", "I own the audiobook", "I want it on paper", "I want the audiobook"]);
  });

  it("asks which one you listened to, Not sure first and chosen, after the dates", () => {
    for (const w of ["phone", "desk"] as const) {
      const f = holding("blist", w, "Which one did you listen to?")[0];
      expect(f, w).toBeDefined();
      expect(radios(f, "Which one did you listen to\\?")).toEqual({ all: ["Not sure", "Jim Dale", "Full cast"], on: ["Not sure"] });
      const t = text(f);
      expect(t.indexOf("Finished")).toBeLessThan(t.indexOf("Which one did you listen to?"));
    }
  });

  it("All reads names the copy on the listen alone, and can change it", () => {
    const f = holding("blist", "phone", "Listened · Full cast")[0];
    const reads = /<ol class="reads"[\s\S]*?<\/ol>/.exec(f)![0].split("<li").slice(1);
    expect(reads).toHaveLength(2);
    expect(text(reads[0]), "a text read has none").not.toContain("Listened");
    expect(reads[1]).toMatch(/<button class="btn sec sm" aria-expanded="true">Listened &middot; Full cast</);
    expect(radios(f, "Which one, read 2")).toEqual({ all: ["Not sure", "Jim Dale", "Full cast"], on: ["Full cast"] });
  });
});

describe("5.54 · Add books' Want destinations (TASK-278, AC-3)", () => {
  it("every frame's copies are a row of their own under Add to, all four, with one choice in all", () => {
    const all = [...frames("add", "phone"), ...frames("add", "desk")];
    // Task 5.56 added a phone, a tablet and a desktop frame to Add books and to the book, some with a copy in them;
    // task 5.57 two phones and a desktop, dating a result for Coming out.
    expect(all.length).toBe(17);
    for (const f of all) {
      const plan = /role="group" aria-label="Add to"[^>]*>([\s\S]*?)<\/div>/.exec(f)![1];
      const copy = /role="group" aria-label="Or a copy"[^>]*>([\s\S]*?)<\/div>/.exec(f)![1];
      expect(text(copy).trim()).toBe("Or a copy Physical copy Audiobook Want on paper Want the audiobook");
      expect(text(plan)).not.toContain("copy");
      expect((plan + copy).match(/aria-pressed="true"/g)).toHaveLength(1);
    }
  });

  it("Search adds a Hardcover result to Want on paper, and a pasted list says what was there already", () => {
    const search = frames("add", "phone").find((f) => /data-on>Want on paper</.test(f))!;
    expect(text(search)).toMatch(/From Hardcover.*Add to Want on paper/);
    const paste = frames("add", "phone").find((f) => /data-on>Want the audiobook</.test(f))!;
    for (const s of ["Already want the audiobook.", "Already own the audiobook.", "New: creates the book, with no status.", "1 will be added", "Add 1 book to Want the audiobook"]) {
      expect(text(paste), s).toContain(s);
    }
  });
});

/** The task's CSS block, comments out. */
function css(): string {
  const from = MOCKUP.indexOf("/* ══ Tasks 5.53, 5.54");
  expect(from, "the task's CSS block").toBeGreaterThan(-1);
  return MOCKUP.slice(from, MOCKUP.indexOf("/* ══", from + 10)).replace(/\/\*[\s\S]*?\*\//g, "");
}
/** This task's frames: every one of collection's, and those of the other three that hold the .cp rule's class. */
const mine = () => CHANGED.flatMap((id) => drawing(id).split(/(?=<div class="frame" data-w=")/)
  .filter((f) => f.startsWith('<div class="frame"') && (id === "collection" || /class="[^"]*\bcp\b/.test(f))).map((f) => ({ id, f })));

describe("AC-4 · 44px, tokens, nothing red (TASK-278)", () => {
  it("one rule holds every phone control at 44px", () => {
    const rule = /\.frame:is\(\[data-w="phone"\],\[data-w="p360"\]\) \.cp :is\(([^)]*\)[^)]*)\)\{([^}]*)\}/.exec(css());
    expect(rule, "the 44px rule").not.toBeNull();
    for (const sel of ["a:not(.plink)", "button", '[role="button"]', '[role="radio"]', '[role="menuitem"]']) {
      expect(rule![1].split(",").map((s) => s.trim()), sel).toContain(sel);
    }
    expect(rule![2]).toMatch(/(^|;)min-height:44px(;|$)/);
  });

  it("a series name that stands alone is 44px on the phone, in Want's headings and Own's", () => {
    expect(css()).toMatch(/\.frame:is\(\[data-w="phone"\],\[data-w="p360"\]\) \.cp :is\(\.cp-sh,\.ghead\) a\.cp-sname\{min-height:44px\}/);
    const heads = frames("collection", "phone").flatMap((f) => f.match(/<h2[\s\S]*?<\/h2>/g) ?? []).filter((h) => h.includes("<a "));
    expect(heads.length).toBeGreaterThan(8);
    for (const h of heads) expect(h).toMatch(/<a class="plink cp-sname"/);
  });

  it("every phone frame this task draws or changes keeps its controls under that rule", () => {
    const phones = mine().filter(({ f }) => /data-w="(phone|p360)"/.test(f));
    const n = (id: Screen) => phones.filter((p) => p.id === id).length;
    expect([n("collection"), n("bookdetail"), n("blist"), n("add")]).toEqual([6, 5, 4, 13]);
    for (const { id, f } of phones) {
      const body = f.replace(/<nav class="(?:bar|tabrow)"[\s\S]*?<\/nav>/g, "");
      const own = body.slice(body.search(/<div class="[^"]*\bcp\b/));
      const before = body.slice(0, body.length - own.length);
      expect(before, `${id}: a control outside .cp`).not.toMatch(/<button[\s>]|role="(button|radio|menuitem)"/);
    }
  });

  it("uses tokens globals.css defines only: no hex, no --danger, nothing red", () => {
    const defined = new Set([...GLOBALS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const block = css();
    expect(block).not.toMatch(/(?<![&%\w])#[0-9a-f]{3,8}\b/i);
    const used = [...block.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    const inline = mine().flatMap(({ f }) => [...f.matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]));
    for (const s of inline) expect(s).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    for (const s of inline) used.push(...[...s.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([]);
    for (const id of ["collection", "bookdetail", "blist"] as const) {
      expect(drawing(id), id).not.toContain("--danger");
      expect(drawing(id), id).not.toMatch(/class="[^"]*\bdgr?\b/);
    }
  });
});

describe("AC-5 · design/mockups-index.md (TASK-278)", () => {
  const table = INDEX.slice(INDEX.indexOf("| id | Screen |"));
  const rows = table.slice(0, table.search(/\n\s*\n/)).split("\n");
  const row = (id: string) => rows.find((l) => l.startsWith(`| \`${id}\` |`)) ?? "";

  it("names each new or changed frame with the task that builds it", () => {
    for (const [id, builds] of [
      ["bookdetail", ["TASK-280", "TASK-281", "TASK-284"]],
      ["blist", ["TASK-280", "TASK-281", "TASK-284"]],
      ["add", ["TASK-283"]],
      ["collection", ["TASK-284"]],
    ] as const) {
      expect(row(id), id).toContain("TASK-278");
      expect(row(id), `${id}: its decision`).toContain("D-249");
      for (const t of builds) expect(row(id), `${id}: ${t}`).toContain(t);
    }
  });

  it("gives the four rows the lines their sections span", () => {
    const lines = MOCKUP.split("\n");
    for (const id of CHANGED) {
      const [, a, b] = /\| (\d+)–(\d+) \|$/.exec(row(id))!;
      expect(lines[Number(a) - 1], `${id} starts at ${a}`).toContain(`data-id="${id}"`);
      expect(lines[Number(b) - 1], `${id} ends at ${b}`).toBe("</section>");
    }
  });
});
