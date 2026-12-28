// Task 9.0 (TASK-227, roadmap 9.0, D-178): the mockup draws the music screens the
// later Phase 9 tasks build, at phone, tablet and desktop, before any code. The
// files are read as text: design/mockups.html, design/mockups-index.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOCKUP = readFileSync("design/mockups.html", "utf8");
const INDEX = readFileSync("design/mockups-index.md", "utf8");
const GLOBALS = readFileSync("src/app/globals.css", "utf8");

const SCREENS = ["musicdash", "musicempty", "musicartist", "musicalbum", "musicrank", "musicadd"] as const;
type Screen = (typeof SCREENS)[number];

/** One screen's whole section, notes included. */
function section(id: Screen): string {
  const at = MOCKUP.search(new RegExp(`<section class="screen" data-id="${id}">`));
  expect(at, `${id} is a screen`).toBeGreaterThan(-1);
  return MOCKUP.slice(at, MOCKUP.indexOf("</section>", at));
}

/** Every frame of a width in a screen, in order (the notes are not part of the last). */
function frames(id: Screen, w: "phone" | "p360" | "tab" | "desk"): string[] {
  const own = section(id).split('<div class="notes">')[0];
  return own.split(/(?=<div class="frame" data-w=")/).filter((f) => f.startsWith(`<div class="frame" data-w="${w}">`));
}

/** A screen's frames, every width, without the notes. */
function drawing(id: Screen): string {
  return section(id).split('<div class="notes">')[0];
}

/** Markup as its text, the navigation left out: tags and entities out, one space between words. */
function text(html: string): string {
  return html
    .replace(/<nav[\s\S]*?<\/nav>|<aside[\s\S]*?<\/aside>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&middot;/g, "·").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&amp;/g, "&")
    .replace(/&mdash;/g, "—").replace(/&#10003;/g, "✓").replace(/&#9680;/g, "◐").replace(/&#8250;/g, "›")
    .replace(/\s+/g, " ");
}

// The copy each screen carries from its C frames (boards MR-C-Music-1 and -2).
const COPY: Record<Screen, string[]> = {
  musicdash: [
    "Track 8 of Sempiternal next.", "Up now", "Sempiternal", "Bring Me the Horizon", "11 tracks · 46 min",
    "of 11 listened · 1 skipped · next:", "8 · Seen It All Before", "Mark Sempiternal listened", "Up next",
    "All", "New", "Added from your Spotify follows", "Coming Mar 14",
    "From artists you follow · oldest added first · All 24", "Discography · release order",
    "Measured against the discography you chose", "Artists to get into", "Start Sundowning",
    "2026 so far", "relistens",
  ],
  musicempty: [
    "Albums by the artists you follow.", "Find an artist", "Search MusicBrainz after three letters.",
    "Try", "Radiohead", "Nina Simone",
    "Or bring in who you follow on Spotify", "Nothing plays, and nothing is matched by guess.", "Connect Spotify",
    "Catalogue from MusicBrainz. Covers from the Cover Art Archive. Follows from Spotify.",
  ],
  musicartist: [
    "Bring Me the Horizon", "Sheffield, England · rock / metalcore · since 2004", "studio albums listened",
    "Listening", "Following", "Not following", "Studio albums", "EPs", "Singles", "Live", "Compilations",
    "Year, newest", "Favourites", "median rank", "in your top 10", "ranked", "Post Human: Nex Gen",
    "Not for me", "Rank songs", "+ Add albums",
  ],
  musicalbum: [
    "Sempiternal", "2013 · 11 tracks · 46 min", "◐ 6 / 11", "To listen", "Listening", "Listened", "Skipped",
    "Park", "Rank these songs", "Can You Feel My Heart", "skipped", "Seen It All Before", "Hospital for Souls",
    "Mark Sempiternal listened", "Started", "Log a relisten",
  ],
  musicrank: [
    "Songs", "Your ranking, across every artist.", "Which do you like more?", "Just listened",
    "Hospital for Souls", "Mantra", "Pick 3 of at most 8", "Skip", "Pick up where you left off?",
    "are placed and stay where you put them.", "Place the next song", "Not now",
  ],
  // As built (9.2, TASK-231): C17's results and C18's trim.
  musicadd: [
    "UK rock band", "US hardcore band", "2 found.", "◐ listening", "Open", "Following Genesis",
    "Studio albums", "EPs", "Singles", "Live", "Compilations", "Not for me", "Done",
  ],
};

// What every frame of a screen says, whatever its width (the check above is the whole screen's).
const FRAME_COPY: Record<Screen, string[]> = {
  musicdash: ["Mark Sempiternal listened", "Up next"],
  musicempty: ["Find an artist", "Connect Spotify"],
  musicartist: ["studio albums listened"],
  musicalbum: ["Can You Feel My Heart", "Mark Sempiternal listened"],
  musicrank: ["Your ranking, across every artist."],
  musicadd: ["Genesis", "Catalogue from MusicBrainz."],
};

const HEX = /(?<![&%\w])#[0-9a-f]{3,8}\b/i;

describe("9.0 · the mockup's music frames", () => {
  for (const id of SCREENS) {
    describe(id, () => {
      // scripts/screen.ps1 stops at the first </section>, so a screen holds no inner one.
      it("prints whole with scripts/screen.ps1, notes included", () => {
        expect(section(id)).toContain('<div class="notes">');
      });

      it("has a phone, a tablet and a desktop frame, each music's", () => {
        for (const w of ["phone", "tab", "desk"] as const) {
          const own = frames(id, w);
          expect(own.length, `${w} frame`).toBeGreaterThan(0);
          for (const f of own) expect(f, w).toContain('data-medium="music"');
        }
      });

      it("carries its C frames' copy", () => {
        const all = text(drawing(id));
        for (const s of COPY[id]) expect(all, s).toContain(s);
      });

      it("draws the screen in every frame, with the tablet's rail and the desktop's sidebar", () => {
        for (const w of ["phone", "tab", "desk"] as const) {
          for (const f of frames(id, w)) {
            const own = text(f);
            for (const s of FRAME_COPY[id]) expect(own, `${w}: ${s}`).toContain(s);
            // The ranker's frames are a comparison or the resume prompt; only a comparison has covers.
            if (id === "musicrank") expect(own, w).toMatch(/Which do you like more\?|Pick up where you left off\?/);
            const covered = id !== "musicempty" && id !== "musicadd" && !own.includes("Pick up where you left off?");
            if (covered) expect(f, `${w}: a square cover`).toContain('class="sq-cv"');
            if (w === "tab") expect(f, "the tablet rail").toContain('<nav class="rail"');
            if (w === "desk") expect(f, "the desktop sidebar").toContain('<aside class="side">');
          }
        }
      });

      it("uses tokens only, and draws no cover in a portrait shape", () => {
        const own = drawing(id);
        for (const [, style] of own.matchAll(/\s(?:style|fill|stroke)="([^"]*)"/g)) expect(style).not.toMatch(HEX);
        expect(own).not.toContain("--danger");
        // MR-D12: album covers are square. Every cover is .sq, and none the portrait .cv / .tb-cv.
        expect(own).not.toMatch(/class="(?:tb-)?cv[ "]/);
      });

      // AC-4 (D-178): the current medium is a button, not a fourth tab in a media bar.
      it("draws the phone bar as Ledger · Music · search · gear", () => {
        const bars = [...section(id).matchAll(/<nav class="bar"[^>]*>[\s\S]*?<\/nav>/g)].map((m) => m[0]);
        expect(bars.length).toBeGreaterThan(0);
        for (const bar of bars) {
          expect(bar).toMatch(/<span class="home">Ledger<\/span><button class="medbtn" data-medium="music" aria-label="Music, switch medium"/);
          expect(bar).toContain('<a class="iconbtn search" aria-label="Search (Ctrl K)">');
          expect(bar).toContain('<a class="iconbtn" aria-label="Settings">');
          expect(bar).not.toContain('class="tab"');
        }
      });
    });
  }

  it("draws the dashboard at 360px too (C2)", () => {
    expect(frames("musicdash", "p360")).toHaveLength(1);
    expect(frames("musicdash", "p360")[0]).toContain("Mark Sempiternal listened");
  });

  it("gives the music accent and the square cover their rules", () => {
    const css = MOCKUP.slice(0, MOCKUP.indexOf("</style>"));
    expect(css).toContain('.app[data-medium="music"]{--m:var(--m-music)}');
    expect(css).toContain('.bar .medbtn[data-medium="music"]{--mb:var(--m-music)}');
    const sq = /\n\.sq-cv\{([^}]*)\}/.exec(css)?.[1];
    expect(sq, ".sq-cv").toMatch(/(^|;)aspect-ratio:1(;|$)/);
  });

  it("uses only custom properties src/app/globals.css defines, and no literal hex", () => {
    const from = MOCKUP.indexOf("/* ══ Task 9.0 — music");
    const start = MOCKUP.indexOf("<!-- ══ MUSIC (task 9.0) ══ -->");
    const end = MOCKUP.indexOf("<!-- ══ /MUSIC ══ -->");
    expect(Math.min(from, start, end), "the task's CSS block and its screens").toBeGreaterThan(-1);
    const block = MOCKUP.slice(from, MOCKUP.indexOf("</style>", from));
    expect(block.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(HEX);
    const defined = new Set([...GLOBALS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...(block + MOCKUP.slice(start, end)).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([]);
  });
});

describe("9.0 · design/mockups-index.md", () => {
  const table = INDEX.slice(INDEX.indexOf("| id | Screen |"));
  const rows = table.slice(0, table.search(/\n\s*\n/)).split("\n");
  const row = (id: Screen) => rows.find((l) => l.startsWith(`| \`${id}\` |`));

  it("has a row per screen: a line range, C frames, a Phase 9 entry and D-178", () => {
    for (const id of SCREENS) {
      const l = row(id);
      expect(l, id).toBeDefined();
      expect(l, `${id}: a line range`).toMatch(/\| \d+–\d+ \|$/);
      expect(l, `${id}: its C frames`).toMatch(/\bC\d+/);
      expect(l, `${id}: the entry that builds it`).toMatch(/\b9\.[2-7]\b/);
      expect(l, `${id}: the navigation decision`).toContain("D-178");
    }
  });

  it("names every C frame, C1 to C20, in a music row or the review table", () => {
    const review = INDEX.slice(INDEX.indexOf("## Nov 2026, mediums review")).split("\n").filter((l) => /music/i.test(l));
    const named = [...SCREENS.map((id) => row(id) ?? ""), ...review].join("\n");
    for (let n = 1; n <= 20; n++) expect(named, `C${n}`).toMatch(new RegExp(`\\bC${n}\\b`));
  });

  it("points the review table's music row at the new ids", () => {
    expect(INDEX).not.toMatch(/\| — \(new\) music \|/);
    const l = INDEX.split("\n").find((x) => x.startsWith("| — (music)") || x.startsWith("| `musicdash`, "));
    expect(l, "the review table's music row").toBeDefined();
    for (const id of SCREENS) expect(l).toContain(`\`${id}\``);
  });
});
