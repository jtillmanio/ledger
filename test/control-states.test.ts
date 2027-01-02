// Task 1.8a (UX-N01; AC-1, AC-3, AC-5): every interactive class answers hover,
// press, keyboard focus and being unavailable the same way, and globals.css only
// uses the radius scale. The matrix is design/Specimen.dc.html B5; the rules are
// read out of globals.css, so a class that loses a state fails here.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compounds, parseCss, type CssRule } from "../scripts/lib/css-rules.mjs";

type Rule = CssRule;
const rules: Rule[] = parseCss(readFileSync("src/app/globals.css", "utf8"));

// `subject` tests the last compound (the element the state lands on); `within`
// tests the compounds before it. \b-style bounds keep `.row` apart from `.rows`
// and `.row-link`.
const bound = (cls: string) => new RegExp(`${cls.replace(".", "\\.")}(?![\\w-])`);
type Entry = { name: string; subject: RegExp; within?: RegExp };
const MATRIX: Entry[] = [
  { name: ".btn", subject: bound(".btn") },
  { name: ".iconbtn", subject: bound(".iconbtn") },
  { name: ".chip", subject: bound(".chip") },
  { name: ".seg button", subject: /^button(?![\w-])/, within: bound(".seg") },
  { name: ".bar a", subject: /^a(?![\w-])/, within: bound(".bar") },
  { name: ".rail a", subject: /^a(?![\w-])/, within: bound(".rail") },
  { name: ".side a", subject: /^a(?![\w-])/, within: bound(".side") },
  // Search, the icon rail's medium switch and the sidebar's open medium (6.25, TASK-149).
  { name: ".rail button", subject: /^button(?![\w-])/, within: bound(".rail") },
  { name: ".side button", subject: /^button(?![\w-])/, within: bound(".side") },
  { name: ".row", subject: bound(".row") },
  { name: ".switch", subject: bound(".switch") },
  { name: ".stepper button", subject: /^button(?![\w-])/, within: bound(".stepper") },
];

function rulesFor(entry: Entry, state: string): Rule[] {
  return rules.filter((r) =>
    r.selectors.some((sel) => {
      const parts: string[] = compounds(sel);
      const last = parts[parts.length - 1] ?? "";
      if (!last.includes(state) || !entry.subject.test(last)) return false;
      return entry.within ? entry.within.test(parts.slice(0, -1).join(" ")) : true;
    }),
  );
}

const STATES = {
  hover: ":hover",
  active: ":active",
  focus: ":focus-visible",
  disabled: '[aria-disabled="true"]',
} as const;

describe("control states (UX-N01)", () => {
  for (const entry of MATRIX) {
    describe(entry.name, () => {
      it("has a hover rule inside @media (hover:hover)", () => {
        const found = rulesFor(entry, STATES.hover);
        expect(found.length).toBeGreaterThan(0);
        for (const r of found) expect(r.media.join(" ")).toContain("(hover:hover)");
      });

      it("has a pressed rule that moves 1px down", () => {
        const found = rulesFor(entry, STATES.active);
        expect(found.length).toBeGreaterThan(0);
        expect(found.some((r) => /translateY\(1px\)/.test(r.decls.transform ?? ""))).toBe(true);
      });

      it("has a :focus-visible rule drawn with --focus-ring", () => {
        const found = rulesFor(entry, STATES.focus);
        expect(found.length).toBeGreaterThan(0);
        expect(found.some((r) => (r.decls["box-shadow"] ?? "").includes("var(--focus-ring)"))).toBe(true);
      });

      it('has an [aria-disabled="true"] rule that dims it and shows not-allowed', () => {
        const found = rulesFor(entry, STATES.disabled);
        expect(found.length).toBeGreaterThan(0);
        expect(found.some((r) => r.decls.opacity !== undefined && /not-allowed/.test(r.decls.cursor ?? ""))).toBe(true);
      });
    });
  }

  it("each state-matrix control has hover, active, focus-visible and aria-disabled rules", () => {
    const missing = MATRIX.flatMap((e) =>
      Object.entries(STATES)
        .filter(([, state]) => rulesFor(e, state).length === 0)
        .map(([name]) => `${e.name} ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it("a hover rule never lands on an unavailable control", () => {
    for (const e of MATRIX) {
      for (const r of rulesFor(e, STATES.hover)) {
        const subjects = r.selectors.filter((s) => compounds(s).at(-1)?.includes(":hover") && e.subject.test(compounds(s).at(-1) ?? ""));
        for (const s of subjects) expect(s, `${e.name} hover`).toContain(':not([aria-disabled="true"])');
      }
    }
  });
});

// Task 6.24 (MR-D18, MR-Q18; STYLE_GUIDE §9, §17.9): every stepper's track is --sunk, the batch and
// finish sheets' as Settings' is. The buttons on it stay raised, so only a rule on the track itself counts.
describe("stepper surface (task 6.24)", () => {
  const isTrack = (sel: string) => {
    const parts: string[] = compounds(sel);
    const last = parts[parts.length - 1] ?? "";
    return bound(".stepper").test(last) && !/^(button|input|output)/.test(last);
  };
  const trackRules = rules.filter((r) => r.selectors.some(isTrack));

  it("the base .stepper rule draws the track on var(--sunk)", () => {
    const base = trackRules.find((r) => r.selectors.includes(".stepper") && r.media.length === 0);
    expect(base, "a base .stepper rule").toBeDefined();
    expect(base!.decls.background).toBe("var(--sunk)");
  });

  it("no rule on a .stepper track sets it on --raise", () => {
    const raised = trackRules.filter((r) => /var\(--raise\)/.test(`${r.decls.background ?? ""} ${r.decls["background-color"] ?? ""}`));
    expect(raised.map((r) => r.selectors.join(", "))).toEqual([]);
  });
});

// Task 6.98 (D-71; SA-41, SA-43): a secondary or icon button, and the badge that opens a control, keep the
// --faint-deco outline wherever they are drawn. --rule-2 is under 3:1 on every surface.
describe("control outlines (D-71, task 6.98)", () => {
  const split = (sel: string) => {
    const parts: string[] = compounds(sel);
    return { last: parts[parts.length - 1] ?? "", before: parts.slice(0, -1).join(" ") };
  };
  const base = (sel: string) => rules.find((r) => r.media.length === 0 && r.selectors.includes(sel));

  it("no place gives a secondary or icon button a fainter outline", () => {
    const button = (c: string) =>
      (bound(".btn").test(c) && bound(".sec").test(c)) || bound(".iconbtn").test(c) || bound(".start").test(c);
    const place = /\.(actionbar|headverbs|shelf|slot-head)(?![\w-])/;
    // Every button in a slot's heading is a secondary one (6.100), so its bare `.btn` counts there.
    const placed = rules.filter((r) =>
      r.selectors.some((s) => {
        const { last, before } = split(s);
        return place.test(before) && (button(last) || (bound(".slot-head").test(before) && bound(".btn").test(last)));
      }),
    );
    expect(placed.length).toBeGreaterThan(0);
    const redrawn = placed.filter((r) => r.decls.border !== undefined || r.decls["border-color"] !== undefined);
    expect(redrawn.map((r) => `${r.selectors.join(", ")}: ${r.decls.border ?? r.decls["border-color"]}`)).toEqual([]);
    expect(base(".btn.sec")?.decls["border-color"]).toBe("var(--faint-deco)");
    expect(base(".iconbtn")?.decls.border).toBe("1px solid var(--faint-deco)");
  });

  it("6.100: a genre arrow's disc has the outline too", () => {
    const disc = rules.filter((r) => r.selectors.includes(".genre-arrow span"));
    expect(disc.map((r) => r.decls.border).filter(Boolean)).toEqual(["1px solid var(--faint-deco)"]);
  });

  it("the badge that opens a control has the outline, and no other badge does", () => {
    expect(base(".status-toggle")?.decls.border).toBe("1px solid var(--faint-deco)");
    expect(base('.status-toggle[aria-expanded="true"]')?.decls).toEqual({ "border-color": "var(--ink)" });

    const badge = (c: string) => bound(".bdg").test(c) && !bound(".status-toggle").test(c.replace(/:not\([^)]*\)/g, ""));
    const outlined = rules.filter(
      (r) =>
        r.selectors.some((s) => badge(split(s).last)) &&
        ["border", "border-color", "outline"].some((p) => r.decls[p] !== undefined),
    );
    expect(outlined.map((r) => r.selectors.join(", "))).toEqual([]);

    // The dark hairline under a grey badge would sit inside the outline, so it leaves the toggle out.
    const hairlines = rules
      .filter((r) => r.decls["box-shadow"] !== undefined)
      .flatMap((r) => r.selectors)
      .filter((s) => bound(".bdg").test(split(s).last) && bound(".dn").test(split(s).last));
    expect(hairlines.length).toBeGreaterThan(0);
    for (const s of hairlines) expect(split(s).last).toContain(":not(.status-toggle)");
  });
});

describe("radius scale (UX-N04)", () => {
  it("border-radius values are var(--r-*) or 50%", () => {
    const bad: string[] = [];
    for (const r of rules) {
      const v = r.decls["border-radius"];
      if (v === undefined) continue;
      const parts = v.split(/\s+(?![^(]*\))/);
      if (!parts.every((p) => /^var\(--r-[\w-]+\)$/.test(p) || p === "50%")) bad.push(`${r.selectors.join(", ")}: ${v}`);
    }
    expect(bad).toEqual([]);
  });

  it("the raw-text grep agrees: nothing but var(--r-*) and 50% follows border-radius:", () => {
    const text = readFileSync("src/app/globals.css", "utf8");
    const values = [...new Set([...text.matchAll(/border-radius:([^;}]+)/g)].map((m) => m[1].trim()))];
    for (const v of values) expect(v).toMatch(/^(var\(--r-[\w-]+\)|50%)( (var\(--r-[\w-]+\)|50%))*$/);
  });
});

describe("reduced motion (AC-3)", () => {
  const reduced = rules.filter((r) => r.media.some((m) => m.includes("prefers-reduced-motion")));

  it("the reduced-motion block stops animation on everything but .spin", () => {
    const stop = reduced.find((r) => r.selectors.includes("*:not(.spin)"));
    expect(stop, "a *:not(.spin) rule").toBeDefined();
    expect(stop!.decls.animation).toMatch(/^none\s*!important$/);
    expect(stop!.selectors).toEqual(expect.arrayContaining(["*::before", "*::after"]));
  });

  it(".spin keeps spinning: no reduced-motion rule names it or stops it", () => {
    for (const r of reduced) {
      if (r.selectors.includes("*:not(.spin)")) continue;
      if (r.decls.animation !== undefined) expect(r.selectors.join(",")).not.toMatch(/\.spin/);
    }
    const spin = rules.find((r) => r.selectors.includes(".spin") && r.media.length === 0);
    expect(spin?.decls.animation).toMatch(/^spin\b/);
  });
});
