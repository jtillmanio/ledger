// Task 9.8, part 1 (TASK-266; D-242, D-243, D-245): the mockup draws the genre lists,
// the backlog, Someday, Add from Someday, the genre suggestion, Settings' genre mapping
// and the dashboard's new Up next before any of them is built (standing rule 6). The
// files are read as text: design/mockups.html, design/mockups-index.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOCKUP = readFileSync("design/mockups.html", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");
const GLOBALS = readFileSync("src/app/globals.css", "utf8");

const SCREENS = [
  "musicbacklog", "musiclist", "musicsomeday", "musicaddsomeday", "musicgenre", "musicgenremap", "musicupnext",
] as const;
type Screen = (typeof SCREENS)[number];
type Width = "phone" | "p360" | "tab" | "desk";

/** One screen's whole section, notes included (scripts/screen.ps1 prints the same span). */
function section(id: string): string {
  const at = MOCKUP.indexOf(`<section class="screen" data-id="${id}">`);
  expect(at, `${id} is a screen`).toBeGreaterThan(-1);
  return MOCKUP.slice(at, MOCKUP.indexOf("</section>", at));
}

/** A screen's frames, every width, without the notes. */
function drawing(id: Screen): string {
  return section(id).split('<div class="notes">')[0];
}

/** Every frame of a width in a screen, in order. */
function frames(id: Screen, w: Width): string[] {
  return drawing(id).split(/(?=<div class="frame" data-w=")/).filter((f) => f.startsWith(`<div class="frame" data-w="${w}">`));
}

/** Markup as its text, the navigation left out: tags out, one space between words. */
function text(html: string): string {
  return html
    .replace(/<nav[\s\S]*?<\/nav>|<aside[\s\S]*?<\/aside>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&middot;/g, "·").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&amp;/g, "&")
    .replace(/&rarr;/g, "→").replace(/&#8250;/g, "›")
    .replace(/\s+/g, " ");
}

// The copy each screen draws, across its frames (D-242, D-243, D-245; the task's Context).
const COPY: Record<Screen, string[]> = {
  musicbacklog: [
    "Artists", "Lists", "Someday", "Your genre lists, each in your order. The first on each is next.",
    "Metal", "Hip hop", "Post-hardcore", "Sleep Token", "Knocked Loose", "Kendrick Lamar", "Turnstile",
    "next", "+ New list",
  ],
  musiclist: [
    "Metal", "3 artists, in your order. The first is next.", "Sleep Token", "Knocked Loose", "Spiritbox", "next",
    "Start Sleep Token", "Add from Someday", "Move to top", "Move up", "Move down", "Put on another list…",
    "Take off Metal", "Started Sleep Token", "Undo",
  ],
  musicsomeday: [
    "Someday", "Artists you follow and mean to get to, on no list.", "All", "Metal", "Hip hop", "No genre",
    "Put on a list", "Deftones", "Put Deftones on",
  ],
  musicaddsomeday: [
    "Add from Someday", "to Metal", "Carrying Metal", "No genre yet", "Deftones", "Gojira", "Add 2 to Metal",
    "Artists carrying another genre are left out.",
  ],
  musicgenre: [
    "Gojira", "Genres", "Suggested: Metal", "from progressive metal", "Accept Metal", "Pick a genre…",
    "Nothing is saved until you choose.", "No genre yet", "Gojira is Metal",
  ],
  musicgenremap: [
    "Music genres", "Settings", "djent", "2 artists", "Map to", "Ignore", "Mapped", "progressive metal → Metal",
    "djent → Metal",
  ],
  musicupnext: [
    "Up next", "Continue", "New", "Start next", "Start Sleep Token", "Next on Metal", "Next on Hip hop",
    "Artists to get into", "Mark Sempiternal listened", "Suicide Season",
  ],
};

// Each screen's empty state (AC-4): a frame drawing it says one of these.
const EMPTY: Record<Screen, string[]> = {
  musicbacklog: ["No lists yet."],
  musiclist: ["Nothing on Metal yet."],
  musicsomeday: ["Someday is empty."],
  musicaddsomeday: ["Nothing in Someday to add."],
  musicgenre: ["MusicBrainz has no genre for Loathe.", "Couldn’t reach MusicBrainz"],
  musicgenremap: ["No new genres."],
  musicupnext: ["No lists yet."],
};

// What every frame that isn't an empty state says, whatever its width.
const FRAME_COPY: Record<Screen, string[]> = {
  musicbacklog: ["Metal", "next"],
  musiclist: ["Sleep Token", "Add from Someday"],
  musicsomeday: ["Put on a list"],
  musicaddsomeday: ["Carrying Metal", "No genre yet"],
  musicgenre: ["Gojira", "Genres"], // the accepted frame holds Metal, so it suggests nothing
  musicgenremap: ["djent", "Ignore"],
  musicupnext: ["Continue", "Start next", "Artists to get into"],
};

// The part that builds each screen, and the decision it draws.
const BUILDS: Record<Screen, [string, string]> = {
  musicbacklog: ["TASK-269", "D-242"],
  musiclist: ["TASK-269", "D-242"],
  musicsomeday: ["TASK-269", "D-242"],
  musicaddsomeday: ["TASK-269", "D-243"],
  musicgenre: ["TASK-270", "D-243"],
  musicgenremap: ["TASK-270", "D-243"],
  musicupnext: ["TASK-271", "D-245"],
};

const HEX = /(?<![&%\w])#[0-9a-f]{3,8}\b/i;
const isEmpty = (id: Screen, f: string) => EMPTY[id].some((s) => text(f).includes(s));

describe("9.8 · the mockup's artist-list frames (TASK-266)", () => {
  for (const id of SCREENS) {
    describe(id, () => {
      it("prints whole with scripts/screen.ps1, notes included", () => {
        expect(section(id)).toContain('<div class="notes">');
      });

      // AC-2: a phone width (390 or 360), the mockup's 834px tablet and its desktop frame.
      it("has a phone, a tablet and a desktop frame that draw the screen, each music's", () => {
        const phones = [...frames(id, "phone"), ...frames(id, "p360")];
        for (const [w, own] of [["phone", phones], ["tab", frames(id, "tab")], ["desk", frames(id, "desk")]] as const) {
          expect(own.filter((f) => !isEmpty(id, f)).length, `${w}: a frame of the screen`).toBeGreaterThan(0);
          for (const f of own) expect(f, w).toContain('data-medium="music"');
        }
        for (const f of frames(id, "tab")) expect(f, "the tablet rail").toContain('<nav class="rail"');
        for (const f of frames(id, "desk")) expect(f, "the desktop sidebar").toContain('<aside class="side">');
      });

      it("carries its copy, and every frame says what the screen is", () => {
        const all = text(drawing(id));
        for (const s of COPY[id]) expect(all, s).toContain(s);
        for (const w of ["phone", "p360", "tab", "desk"] as const) {
          for (const f of frames(id, w).filter((x) => !isEmpty(id, x))) {
            for (const s of FRAME_COPY[id]) expect(text(f), `${w}: ${s}`).toContain(s);
          }
        }
      });

      // AC-4: the empty state is drawn, on a phone frame.
      it("draws its empty state on a phone frame", () => {
        const phones = [...frames(id, "phone"), ...frames(id, "p360")];
        for (const s of EMPTY[id]) expect(phones.some((f) => text(f).includes(s)), s).toBe(true);
      });

      // AC-4: every control on a phone frame sits inside the .al rule that holds it at 44px.
      it("puts every phone frame's content and sheet under the 44px rule", () => {
        for (const f of [...frames(id, "phone"), ...frames(id, "p360")]) {
          const body = f.replace(/<nav[\s\S]*?<\/nav>/g, "");
          const boxes = [...body.matchAll(/<div class="(wrap|dsheet)\b([^"]*)"/g)];
          expect(boxes.length, "a content column").toBeGreaterThan(0);
          for (const b of boxes) expect(` ${b[1]}${b[2]} `, b[0]).toContain(" al ");
          // Nothing interactive outside them: the content starts at the first box.
          const first = body.indexOf(boxes[0][0]);
          expect(body.slice(0, first), "controls before the content column").not.toMatch(/<(a|button)[\s>]|role="(button|radio|checkbox|menuitem)"/);
        }
      });

      it("uses tokens only, square covers, and nothing red", () => {
        const own = drawing(id);
        for (const [, style] of own.matchAll(/\s(?:style|fill|stroke)="([^"]*)"/g)) expect(style).not.toMatch(HEX);
        expect(own).not.toContain("--danger");
        expect(own).not.toMatch(/class="[^"]*\bdgr?\b/);
        // MR-D12: artist and album covers are square, never the portrait .cv / .tb-cv.
        expect(own).not.toMatch(/class="(?:tb-)?cv[ "]/);
        if (id !== "musicgenremap") expect(own).toContain('class="sq-cv"');
      });

      it("draws the phone bar as D-178 does: Ledger · Music · search · gear", () => {
        const bars = [...section(id).matchAll(/<nav class="bar"[^>]*>[\s\S]*?<\/nav>/g)].map((m) => m[0]);
        expect(bars.length).toBeGreaterThan(0);
        for (const bar of bars) {
          expect(bar).toMatch(/<span class="home">Ledger<\/span><button class="medbtn" data-medium="music" aria-label="Music, switch medium"/);
          expect(bar).toContain('<a class="iconbtn search" aria-label="Search (Ctrl K)">');
        }
      });
    });
  }

  // The Check measures the list screen at 360px; the dashboard has its 360 frame as 9.0's does.
  it("draws the list and the dashboard at 360px", () => {
    for (const id of ["musiclist", "musicupnext"] as const) {
      expect(frames(id, "p360").filter((f) => !isEmpty(id, f)).length, id).toBeGreaterThan(0);
    }
  });

  // A handle with a fine pointer, Move to… on touch and keyboard (D-242, as ReorderList draws them).
  it("gives the list a handle on the desktop and the ⋯ menu everywhere, the handle only where the pointer is fine", () => {
    for (const f of frames("musiclist", "desk").filter((x) => !isEmpty("musiclist", x))) {
      expect(f).toContain('<button class="drag"');
      expect(f).toContain('<button class="menubtn"');
    }
    for (const f of [...frames("musiclist", "p360"), ...frames("musiclist", "phone"), ...frames("musiclist", "tab")]) {
      expect(f, "no handle on touch").not.toContain('class="drag"');
    }
    const menu = drawing("musiclist").match(/<div class="menu al-menu" role="menu"[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(text(menu)).toMatch(/Move to top.*Move up.*Move down.*Put on another list….*Take off Metal/);
  });

  // ReorderList leaves out the moves a row can't make, rather than greying them.
  it("leaves out the moves a row can't make", () => {
    expect(drawing("musiclist")).not.toContain("aria-disabled");
    const from = MOCKUP.indexOf("/* ══ Task 9.8 — artist lists");
    expect(MOCKUP.slice(from, MOCKUP.indexOf("</style>", from)), "no style for a disabled move").not.toContain("aria-disabled");
    expect(text(section("musiclist").split('<div class="notes">')[1]), "the notes say so").toMatch(/left out.*ReorderList/);
  });

  // The frames agree with each other: the lists in one order, Someday's counts with Add from Someday's groups.
  it("draws the lists in one order everywhere, and Someday's counts as Add from Someday groups them", () => {
    const lists = [...new Set([...frames("musicbacklog", "phone")[0].matchAll(/<a class="al-lname" href="#">([^<]+)</g)].map((m) => m[1]))];
    expect(lists, "by name").toEqual([...lists].sort());
    expect(lists.length).toBeGreaterThan(1);
    const order = (s: string) => lists.filter((l) => s.includes(l)).sort((a, b) => s.indexOf(a) - s.indexOf(b));
    const chips = /<div class="chips" role="group" aria-label="Genre">([\s\S]*?)<\/div>/.exec(drawing("musicsomeday"))![1];
    expect(order(text(chips)), "Someday's chips").toEqual(lists);
    // The index row TASK-269 reads first names the same chips.
    const indexRow = INDEX.split("\n").find((l) => l.startsWith("| `musicsomeday` |"))!;
    expect(/the genre chips \(\*([^)]*)\*\)/.exec(indexRow)?.[1], "the index row's chips").toBe(["All", ...lists, "No genre"].join(" · "));
    const next = text(frames("musicupnext", "phone")[0]);
    expect(order(next.slice(next.indexOf("Start next"))).slice(0, lists.length), "Start next").toEqual(lists);
    const count = (label: string) => Number(new RegExp(`${label} (\\d+)`).exec(text(chips))![1]);
    const group = (label: string) => Number(new RegExp(`<div class="ghead">${label}<span class="n">(\\d+)</span>`).exec(drawing("musicaddsomeday"))![1]);
    expect(group("Carrying Metal")).toBe(count("Metal"));
    expect(group("No genre yet")).toBe(count("No genre"));
  });

  // D-243: nothing is stored until you accept, so the suggestion never reads as a genre you hold.
  it("draws the suggestion as a suggestion, and its accept with an Undo", () => {
    const own = text(drawing("musicgenre"));
    expect(own).toMatch(/Genres No genre yet Suggested: Metal/);
    expect(own).toMatch(/Gojira is Metal.*Undo/);
    // On the add screen and on the artist page at every width.
    const add = frames("musicgenre", "phone").filter((f) => f.includes('<a aria-current="page">Add</a>'));
    expect(add.some((f) => text(f).includes("Suggested: Metal")), "after an add").toBe(true);
    for (const w of ["phone", "tab", "desk"] as const) {
      expect(frames("musicgenre", w).filter((f) => !f.includes('<a aria-current="page">Add</a>')).some((f) => text(f).includes("Suggested: Metal")), `${w}: on the artist page`).toBe(true);
    }
  });

  // D-245: Continue, New, Start next in that order; the 9.0 order is gone from the variant.
  it("draws Up next's three groups in order, and Situation from the lists", () => {
    for (const w of ["phone", "p360", "tab", "desk"] as const) {
      for (const f of frames("musicupnext", w).filter((x) => !isEmpty("musicupnext", x))) {
        const own = text(f);
        expect(own.indexOf("Continue"), w).toBeLessThan(own.indexOf("Start next"));
        expect(own.indexOf("Continue"), w).toBeLessThan(own.lastIndexOf(" New "));
        expect(own.lastIndexOf(" New "), w).toBeLessThan(own.indexOf("Start next"));
        expect(own, w).not.toContain("oldest added first");
        expect(own, w).toMatch(/Artists to get into.*Sleep Token.*Next on Metal/);
      }
    }
  });

  it("holds the phone controls at 44px, with tokens only, in the task's CSS block", () => {
    const from = MOCKUP.indexOf("/* ══ Task 9.8 — artist lists");
    expect(from, "the task's CSS block").toBeGreaterThan(-1);
    const block = MOCKUP.slice(from, MOCKUP.indexOf("</style>", from)).replace(/\/\*[\s\S]*?\*\//g, "");
    const rule = /\.frame:is\(\[data-w="phone"\],\[data-w="p360"\]\) \.al :is\(([^)]*)\)\{([^}]*)\}/.exec(block);
    expect(rule, "the 44px rule").not.toBeNull();
    for (const sel of ["a", "button", '[role="button"]', '[role="radio"]', '[role="checkbox"]', '[role="menuitem"]']) {
      expect(rule![1].split(",").map((s) => s.trim()), sel).toContain(sel);
    }
    expect(rule![2]).toMatch(/(^|;)min-height:44px(;|$)/);
    expect(block).not.toMatch(HEX);
    const defined = new Set([...GLOBALS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...(block + SCREENS.map(drawing).join("")).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([]);
  });
});

describe("9.8 · design/mockups-index.md (TASK-266)", () => {
  const table = INDEX.slice(INDEX.indexOf("| id | Screen |"));
  const rows = table.slice(0, table.search(/\n\s*\n/)).split("\n");
  const row = (id: string) => rows.find((l) => l.startsWith(`| \`${id}\` |`));

  // AC-5: one row per id, its line range, the part that builds it.
  it("has a row per screen: a line range, the part that builds it, and its decision", () => {
    for (const id of SCREENS) {
      const l = row(id);
      expect(l, id).toBeDefined();
      expect(l, `${id}: a line range`).toMatch(/\| \d+–\d+ \|$/);
      expect(l, `${id}: the part that builds it`).toContain(BUILDS[id][0]);
      expect(l, `${id}: its decision`).toContain(BUILDS[id][1]);
      expect(l, `${id}: drawn by this task`).toContain("TASK-266");
    }
  });

  it("gives each row the lines its section really spans", () => {
    const lines = MOCKUP.split("\n");
    for (const id of SCREENS) {
      const [, a, b] = /\| (\d+)–(\d+) \|$/.exec(row(id)!)!;
      expect(lines[Number(a) - 1], `${id} starts at ${a}`).toContain(`data-id="${id}"`);
      expect(lines[Number(b) - 1], `${id} ends at ${b}`).toBe("</section>");
    }
  });

  // AC-3: the dashboard's variant is named where the dashboard is.
  it("points musicdash's row and notes at the variant", () => {
    expect(row("musicdash")).toContain("`musicupnext`");
    expect(section("musicdash")).toMatch(/<div class="notes">[\s\S]*musicupnext/);
  });

  it("lists the new ids in the review table's music row", () => {
    const l = INDEX.split("\n").find((x) => x.startsWith("| `musicdash`, "));
    expect(l, "the review table's music row").toBeDefined();
    for (const id of SCREENS) expect(l).toContain(`\`${id}\``);
  });
});
