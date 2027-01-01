// Task 6.106 (TASK-420): `.btn:focus-visible` draws its ring as a `box-shadow`, so a rule that flattens a button
// with `box-shadow:none` must leave a focused one alone, or the keyboard's place is handed to a button that
// doesn't show it. A button waiting on something (`aria-disabled`) has its own look.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CSS = readFileSync("src/app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Each innermost rule's selectors, one by one, with its declarations. */
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .flatMap(([, selectors, body]) => selectors.split(",").map((s) => ({ selector: s.trim(), body })));

const BUTTON = /\.(?:btn|start|start-reading|pf-quiet)(?![\w-])/;
const flat = RULES.filter((r) => BUTTON.test(r.selector) && /box-shadow\s*:\s*none/.test(r.body));

describe("a flat button still shows the keyboard's ring (6.106)", () => {
  it("no rule takes a button's shadow without leaving the focused one", () => {
    const hidden = flat.map((r) => r.selector)
      .filter((s) => !s.includes("[aria-disabled") && !s.includes(":not(:focus-visible)"));
    expect(hidden).toEqual([]);
  });

  it("the flat buttons are found: without them the test above would pass on nothing", () => {
    expect(flat.map((r) => r.selector)).toContain(".queue-verbs .btn:not(:focus-visible)");
  });
});
