// Task 9.9, part 1 (TASK-272; D-246, D-247): the mockup draws adding albums from Spotify and
// by hand, and shaping an artist's albums (your order, one release, Bring back, the type, the
// edition, Edit) before any of them is built (standing rule 6). The files are read as text:
// design/mockups.html, design/mockups-index.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOCKUP = readFileSync("design/mockups.html", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");
const GLOBALS = readFileSync("src/app/globals.css", "utf8");

const SCREENS = ["musicaddmissing", "musicfromspotify", "musicbyhand", "musicorder", "musicalbumedit"] as const;
type Screen = (typeof SCREENS)[number];
type Width = "phone" | "p360" | "tab" | "desk";
const WIDTHS: Width[] = ["phone", "p360", "tab", "desk"];

/** One screen's whole section, notes included (scripts/screen.ps1 prints the same span). */
function section(id: string): string {
  const at = MOCKUP.indexOf(`<section class="screen" data-id="${id}">`);
  expect(at, `${id} is a screen`).toBeGreaterThan(-1);
  return MOCKUP.slice(at, MOCKUP.indexOf("</section>", at));
}

const drawing = (id: Screen) => section(id).split('<div class="notes">')[0];
const notes = (id: string) => text(section(id).split('<div class="notes">')[1] ?? "");

/** Every frame of a width in a screen, in order. */
function frames(id: Screen, w: Width): string[] {
  return drawing(id).split(/(?=<div class="frame" data-w=")/).filter((f) => f.startsWith(`<div class="frame" data-w="${w}">`));
}
const phones = (id: Screen) => [...frames(id, "phone"), ...frames(id, "p360")];

/** Markup as its text, the navigation left out: tags out, one space between words. */
function text(html: string): string {
  return html
    .replace(/<nav[\s\S]*?<\/nav>|<aside[\s\S]*?<\/aside>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&middot;/g, "·").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&amp;/g, "&").replace(/&times;/g, "×")
    .replace(/\s+/g, " ");
}

/** The first frame of a width saying `s`. */
function frameWith(id: Screen, w: Width, s: string): string {
  const f = frames(id, w).find((x) => text(x).includes(s));
  expect(f, `${id} ${w}: a frame saying "${s}"`).toBeDefined();
  return f!;
}

// What a phone, a tablet and a desktop frame each draw (AC-2, AC-3). Every entry is in one frame of that width.
const EVERY_WIDTH: Record<Screen, string[][]> = {
  musicaddmissing: [["Nothing on MusicBrainz matches", "From Spotify", "By hand", "Save to inbox"]],
  musicfromspotify: [["Ashgrove Static", "Salt Hours", "2023 · 5 tracks · 22 min", "Add"]],
  musicbyhand: [["Artist", "Title", "Type", "Release year", "Tracks", "optional", "Add album"]],
  musicorder: [["To listen", "Your order", "Left out by type", "Add to To listen", "Not for me", "Bring back"]],
  musicalbumedit: [
    ["Type", "Edition", "Editions on MusicBrainz", "Original", "Deluxe"],
    ["From Spotify", "Title", "Type", "Release date", "Cover", "Tracks", "Save"],
  ],
};

// The empty and error states (AC-4), each on a phone frame.
const STATES: Record<Screen, string[]> = {
  musicaddmissing: ["Nothing on MusicBrainz matches", "MusicBrainz didn’t answer."],
  musicfromspotify: ["Nobody on Spotify matches", "Spotify didn’t answer.", "Spotify is busy.", "Looking on Spotify"],
  musicbyhand: ["Title is required"],
  musicorder: ["No releases left out.", "Nothing to listen to here."],
  musicalbumedit: ["The only edition on MusicBrainz", "Loading the editions", "MusicBrainz is busy.", "MusicBrainz didn’t answer."],
};

// The part that builds each screen, and the decision it draws.
const BUILDS: Record<Screen, [string, string]> = {
  musicaddmissing: ["TASK-275", "D-246"],
  musicfromspotify: ["TASK-275", "D-247"],
  musicbyhand: ["TASK-275", "D-246"],
  musicorder: ["TASK-276", "D-247"],
  musicalbumedit: ["TASK-276", "D-247"],
};

const HEX = /(?<![&%\w])#[0-9a-f]{3,8}\b/i;
const block = () => {
  const from = MOCKUP.indexOf("/* ══ Task 9.9 — albums your way");
  expect(from, "the task's CSS block").toBeGreaterThan(-1);
  const end = MOCKUP.indexOf("/* ══ end 9.9 ══ */", from);
  expect(end, "the block's end").toBeGreaterThan(from);
  return MOCKUP.slice(from, end).replace(/\/\*[\s\S]*?\*\//g, "");
};

describe("9.9 · the mockup's album frames (TASK-272)", () => {
  for (const id of SCREENS) {
    describe(id, () => {
      it("prints whole with scripts/screen.ps1, notes included, and opens from the mockup's side list", () => {
        expect(section(id)).toContain('<div class="notes">');
        expect(MOCKUP).toContain(`<button data-s="${id}">`);
      });

      // AC-2: a phone width (390 or 360), the mockup's 834px tablet and its desktop frame.
      it("draws the whole screen on a phone, a tablet and a desktop frame, each music's", () => {
        for (const own of [phones(id), frames(id, "tab"), frames(id, "desk")]) {
          for (const copy of EVERY_WIDTH[id]) {
            expect(own.some((f) => copy.every((s) => text(f).includes(s))), copy.join(", ")).toBe(true);
          }
        }
        for (const w of WIDTHS) for (const f of frames(id, w)) expect(f, w).toContain('data-medium="music"');
        for (const f of frames(id, "tab")) expect(f, "the tablet rail").toContain('<nav class="rail"');
        for (const f of frames(id, "desk")) expect(f, "the desktop sidebar").toContain('<aside class="side">');
      });

      // AC-4: the empty and error states.
      it("draws its empty and error states on a phone frame", () => {
        for (const s of STATES[id]) expect(phones(id).some((f) => text(f).includes(s)), s).toBe(true);
      });

      // AC-4: every control on a phone frame sits inside the .al rule that holds it at 44px.
      it("puts every phone frame's content and sheet under the 44px rule", () => {
        for (const f of phones(id)) {
          const body = f.replace(/<nav[\s\S]*?<\/nav>/g, "");
          const boxes = [...body.matchAll(/<div class="(wrap|dsheet)\b([^"]*)"/g)];
          expect(boxes.length, "a content column").toBeGreaterThan(0);
          for (const b of boxes) expect(` ${b[1]}${b[2]} `, b[0]).toContain(" al ");
          const first = body.indexOf(boxes[0][0]);
          expect(body.slice(0, first), "controls before the content column").not.toMatch(/<(a|button|input|textarea)[\s>]|role="(button|radio|checkbox|menuitem)"/);
        }
      });

      it("names every control and field", () => {
        const own = drawing(id).replace(/<nav[\s\S]*?<\/nav>|<aside[\s\S]*?<\/aside>/g, "");
        for (const [all, attrs, inner] of own.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)) {
          expect(/aria-label="[^"]+"/.test(attrs) || text(inner).trim() !== "", all).toBe(true);
        }
        const fors = new Set([...own.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]));
        for (const [all] of own.matchAll(/<(?:input|textarea)[^>]*>/g)) {
          const own = /\bid="([^"]+)"/.exec(all)?.[1];
          expect(/aria-label="[^"]+"/.test(all) || (own !== undefined && fors.has(own)), all).toBe(true);
        }
        // The ids are the document's own, once each.
        for (const i of fors) expect(MOCKUP.split(`id="${i}"`).length - 1, i).toBe(1);
      });

      it("uses tokens only, square covers, and red only for a field's error", () => {
        const own = drawing(id);
        for (const [, style] of own.matchAll(/\s(?:style|fill|stroke)="([^"]*)"/g)) expect(style).not.toMatch(HEX);
        expect(own).not.toContain("--danger");
        expect(own).not.toMatch(/class="[^"]*\bdgr?\b/);
        // MR-D12: album covers are square, never the portrait .cv / .tb-cv.
        expect(own).not.toMatch(/class="(?:tb-)?cv[ "]/);
      });

      it("draws the phone bar as D-178 does: Ledger · Music · search · gear", () => {
        const bars = [...section(id).matchAll(/<nav class="bar"[^>]*>[\s\S]*?<\/nav>/g)].map((m) => m[0]);
        expect(bars.length).toBe(phones(id).length);
        for (const bar of bars) {
          expect(bar).toMatch(/<span class="home">Ledger<\/span><button class="medbtn" data-medium="music" aria-label="Music, switch medium"/);
          expect(bar).toContain('<a class="iconbtn search" aria-label="Search (Ctrl K)">');
        }
      });
    });
  }

  // D-246: MusicBrainz first; a failure or no match offers all three, as TASK-275's AC-2 asks.
  it("offers From Spotify, By hand and Save to inbox both when nothing matches and when MusicBrainz fails", () => {
    for (const s of ["Nothing on MusicBrainz matches", "MusicBrainz didn’t answer."]) {
      const f = text(frameWith("musicaddmissing", "phone", s));
      for (const b of ["From Spotify", "By hand", "Save to inbox"]) expect(f, `${s}: ${b}`).toContain(b);
    }
    expect(text(frameWith("musicaddmissing", "phone", "MusicBrainz didn’t answer.")), "a retry").toContain("Try again");
  });

  // AC-3, D-247: a single of 4 to 6 tracks under 30 minutes is offered as an EP, and the type can be changed first.
  it("offers the 5-track, 22-minute single as an EP, with the type control on every release", () => {
    for (const w of ["phone", "tab", "desk"] as const) {
      const f = frameWith("musicfromspotify", w, "Salt Hours");
      const rows = f.split(/(?=<div class="row ay-rel")/).slice(1);
      expect(rows.length, `${w}: releases`).toBeGreaterThan(3);
      for (const r of rows) {
        expect(r, "a type control").toMatch(/<button class="chip ay-type" aria-haspopup="menu" aria-expanded="(true|false)" aria-label="Type of [^"]+: (Studio album|EP|Single|Live|Compilation)"/);
      }
      const salt = rows.find((r) => r.includes("Salt Hours"))!;
      expect(salt, w).toContain('aria-label="Type of Salt Hours: EP"');
      expect(text(salt), w).toContain("a single on Spotify");
      // A 3-track single stays a single (TASK-274's AC-2).
      expect(rows.find((r) => r.includes("Night Ferry"))!, w).toContain('aria-label="Type of Night Ferry: Single"');
    }
    const open = phones("musicfromspotify").find((f) => f.includes('role="menu" aria-label="Type of Salt Hours"'));
    expect(open, "the type menu, open").toBeDefined();
    const menu = /role="menu" aria-label="Type of Salt Hours">([\s\S]*?)<\/div>/.exec(open!)![1];
    expect(text(menu).trim()).toMatch(/^Studio album .*EP .*Single .*Live .*Compilation/);
  });

  it("shows one tap's result: the toast naming the album, with Undo", () => {
    expect(text(frameWith("musicfromspotify", "phone", "Added Salt Hours"))).toMatch(/Added Salt Hours.*Undo/);
  });

  it("keeps By hand and Save to inbox when Spotify finds nobody or fails", () => {
    for (const s of ["Nobody on Spotify matches", "Spotify didn’t answer."]) {
      const f = text(frameWith("musicfromspotify", "phone", s));
      expect(f, s).toContain("By hand");
      expect(f, s).toContain("Save to inbox");
    }
  });

  // D-246: the repo is public, so no real artist's Spotify answer is drawn.
  it("says the Spotify frames' artist is invented, and draws no real one", () => {
    for (const id of ["musicaddmissing", "musicfromspotify", "musicbyhand"] as const) {
      expect(text(drawing(id)), id).not.toMatch(/Bring Me the Horizon|Sempiternal|Thornhill|Gojira/i);
    }
    expect(notes("musicfromspotify")).toMatch(/invented/);
  });

  // AC-3: the source line, for an album from Spotify and one added by hand.
  it("draws the album sheet's source line, and Edit only on an album you added", () => {
    const spotify = phones("musicalbumedit").filter((f) => /Source From Spotify/.test(text(f)));
    const hand = phones("musicalbumedit").filter((f) => /Source Added by hand/.test(text(f)));
    expect(spotify.some((f) => text(f).includes("Open in Spotify")), "a link to Spotify").toBe(true);
    expect(hand.length, "an album added by hand").toBeGreaterThan(0);
    for (const f of [...spotify, ...hand]) expect(text(f), "no edition off MusicBrainz").not.toContain("Edition");
    for (const w of WIDTHS) {
      for (const f of frames("musicalbumedit", w).filter((x) => /Source MusicBrainz/.test(text(x)))) {
        expect(f, "Edit on a MusicBrainz album").not.toMatch(/>Edit</);
        expect(text(f)).toContain("Edition");
      }
    }
    expect(spotify.some((f) => />Edit</.test(f)) && hand.some((f) => />Edit</.test(f)), "Edit on both").toBe(true);
  });

  it("draws the sheet's type menu and an edition chosen from several", () => {
    const type = phones("musicalbumedit").find((f) => f.includes('role="menu" aria-label="Type of Sempiternal"'));
    expect(type, "the type menu").toBeDefined();
    const picker = /<div class="group ay-eds" role="radiogroup"[\s\S]*?<\/div><\/div><\/div>/.exec(drawing("musicalbumedit"))?.[0] ?? "";
    expect(picker.split('role="radio"').length - 1, "editions").toBeGreaterThan(1);
    expect(picker.split('aria-checked="true"').length - 1, "one chosen").toBe(1);
  });

  // The Check's 360px clause: the reorder at 360px, a handle where the pointer is fine, the ⋯ menu everywhere.
  it("draws the reorder at 360px, with the handle only where the pointer is fine", () => {
    expect(frames("musicorder", "p360").some((f) => text(f).includes("Your order")), "a 360px frame").toBe(true);
    const listed = (f: string) => f.split(/(?=<div class="row al-row ay-ord")/).slice(1);
    for (const w of WIDTHS) {
      for (const f of frames("musicorder", w)) {
        for (const r of listed(f)) {
          expect(r, `${w}: the ⋯`).toContain('<button class="menubtn"');
          if (w === "desk") expect(r, "the handle").toContain('<button class="drag"');
        }
        if (w !== "desk") expect(f, `${w}: no handle on touch`).not.toContain('class="drag"');
      }
    }
    const menu = /<div class="menu al-menu" role="menu"[\s\S]*?<\/div>/.exec(drawing("musicorder"))?.[0] ?? "";
    expect(text(menu)).toMatch(/Move to top Move up/);
    expect(text(menu), "the last row can't move down").not.toContain("Move down");
  });

  // The order starts in release order; the moved frame reads C, A, B, numbered 1 to 3 (the Check).
  it("draws the to-listen albums in release order, then C, A, B after a move, numbered from 1", () => {
    const order = (f: string) => [...f.matchAll(/<span class="al-ord mono">(\d+)<\/span>[\s\S]*?<a class="rt" href="#">([^<]+)</g)].map((m) => [m[1], m[2]]);
    const start = order(frameWith("musicorder", "phone", "Left out by type"));
    expect(start.map((r) => r[0])).toEqual(["1", "2", "3"]);
    const years = start.map(([, t]) => Number(new RegExp(`${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</a>[\\s\\S]*?<div class="rs">(\\d{4})`).exec(drawing("musicorder"))![1]));
    expect(years, "release order").toEqual([...years].sort((a, b) => a - b));
    const moved = order(frames("musicorder", "p360").find((f) => text(f).includes("Undo"))!);
    const [a, b, c] = start.map((r) => r[1]);
    expect(moved).toEqual([["1", c], ["2", a], ["3", b]]);
  });

  // D-244: an album's rating is 0.5 to 5; artist_progress counts skipped and parked albums, so the page shows them.
  it("rates albums out of 5, and gives every counted album a place on the page", () => {
    for (const id of SCREENS) expect(text(drawing(id)), id).not.toMatch(/\d\s*\/\s*10\b/);
    expect(text(drawing("musicorder"))).toMatch(/\d(\.5)? \/ 5 /);
    for (const w of WIDTHS) {
      for (const f of frames("musicorder", w)) {
        const listed = Number(/<b class="mono">\d+ \/ (\d+)<\/b>/.exec(f)![1]);
        const n = (label: string) => Number(new RegExp(`<div class="ghead">${label} <span class="mu-n">(\\d+)<`).exec(f)![1]);
        expect(n("To listen") + n("Everything else"), `${w}: the groups hold every listed album`).toBe(listed);
      }
    }
    expect(text(frameWith("musicorder", "phone", "No releases left out."))).toContain("⊘ skipped");
    expect(notes("musicorder")).toMatch(/skipped or parked/);
  });

  // C11's button stays: TASK-276 redraws musicalbum from this sheet.
  it("keeps Rank these songs by the tracks", () => {
    for (const w of ["phone", "tab", "desk"] as const) {
      expect(text(frameWith("musicalbumedit", w, "Editions on MusicBrainz")), w).toContain("Rank these songs");
    }
  });

  it("points the artist page's and album sheet's notes at the variants", () => {
    expect(notes("musicartist")).toContain("musicorder");
    expect(notes("musicalbum")).toContain("musicalbumedit");
  });

  it("holds the fields at 44px, with tokens only, in the task's CSS block", () => {
    const css = block();
    expect(css).toMatch(/\.ay-form :is\(input,textarea\)\{[^}]*min-height:44px/);
    expect(css).not.toMatch(HEX);
    // Red is a validation failure's, and only its (.claude/rules/ui.md): the shared .field-err, outside this block.
    expect(css).not.toContain("--danger");
    expect(MOCKUP).toMatch(/\n\.field-err\{[^}]*color:var\(--danger\)\}/);
    expect(drawing("musicbyhand")).toMatch(/aria-invalid="true" aria-describedby="([^"]+)"[\s\S]*?<p class="field-err" id="\1">/);
    // 9.8's rule holds the buttons and links: .al on every phone frame's content.
    expect(MOCKUP).toMatch(/\.frame:is\(\[data-w="phone"\],\[data-w="p360"\]\) \.al :is\(a,button,[^)]*\)\{min-height:44px\}/);
    const defined = new Set([...GLOBALS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...(css + SCREENS.map(drawing).join("")).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([]);
  });
});

describe("9.9 · design/mockups-index.md (TASK-272)", () => {
  const table = INDEX.slice(INDEX.indexOf("| id | Screen |"));
  const rows = table.slice(0, table.search(/\n\s*\n/)).split("\n");
  const row = (id: string) => rows.find((l) => l.startsWith(`| \`${id}\` |`));

  // AC-5: one row per id, its line range, the part that builds it.
  it("has one row per screen: a line range, the part that builds it, and its decision", () => {
    for (const id of SCREENS) {
      expect(rows.filter((l) => l.startsWith(`| \`${id}\` |`)), id).toHaveLength(1);
      const l = row(id);
      expect(l, `${id}: a line range`).toMatch(/\| \d+–\d+ \|$/);
      expect(l, `${id}: the part that builds it`).toContain(BUILDS[id][0]);
      expect(l, `${id}: its decision`).toContain(BUILDS[id][1]);
      expect(l, `${id}: drawn by this task`).toContain("TASK-272");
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

  it("points the artist page's and album sheet's rows at the variants, and lists the ids in the review table", () => {
    expect(row("musicartist")).toContain("`musicorder`");
    expect(row("musicalbum")).toContain("`musicalbumedit`");
    const l = INDEX.split("\n").find((x) => x.startsWith("| `musicdash`, "));
    for (const id of SCREENS) expect(l).toContain(`\`${id}\``);
  });
});
