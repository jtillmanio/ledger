// Task 8.7, part 3 of 3 (TASK-197; D-31, D-179): the telescope's geometry, a pure function (docs/04-design.md
// § 5. The telescope, § 5.3 Worked numbers; STYLE_GUIDE §2.2, §2.4, §2.5). The worked numbers are allocate()'s
// outputs for given inputs, so they are asserted here to the tenth the docs print; 2.5 reuses the module.
import { describe, expect, it } from "vitest";
import { allocate, fitLabel, layoutRail, type RailItem } from "../src/components/telescope/layout";

const tenth = (n: number) => Math.round(n * 10) / 10;
const widths = (items: RailItem[]) => items.map((i) => tenth(i.w));
/** Widths plus gaps: the rail's width, within 0.5px (§5). */
const span = (items: RailItem[], gap = 2) => items.reduce((t, i) => t + i.w, 0) + gap * (items.length - 1);

describe("allocate() (§5.3)", () => {
  it.each([
    [[6, 381], 282, 14, [17.9, 262.1], [true, false]],
    [[6, 381], 832, 16, [28.4, 801.6], [true, false]],
    [[66, 6, 381, 47, 90], 282, 14, [36.8, 16.1, 145.7, 30.3, 45.1], [false, true, false, false, false]],
    [[66, 6, 381, 47, 90], 832, 16, [99.2, 23.6, 496.4, 75.3, 129.5], [false, true, false, false, false]],
    [[664, 214, 301, 268, 352, 211, 170], 282, 14, [66.4, 30.9, 37.7, 35.1, 41.8, 30.6, 27.4], null],
    [[664, 214, 301, 268, 352, 211, 170], 832, 16, [231.6, 85.5, 113.8, 103, 130.3, 84.5, 71.2], null],
  ])("%j on a %ipx rail, min %i: the docs' widths, floored where the share is under min", (counts, W, min, want, floored) => {
    const items = allocate(counts, W, 2, min);
    expect(widths(items)).toEqual(want);
    if (floored) expect(items.map((i) => i.kind === "cell" && i.floored)).toEqual(floored);
    expect(Math.abs(span(items) - W)).toBeLessThan(0.5);
  });

  it("places each cell after the one before and its gap", () => {
    // avail 96, rest 54: 27.5 · 27.5 · 41.
    const items = allocate([1, 1, 2], 100, 2, 14);
    expect(items.map((i) => tenth(i.x))).toEqual([0, 29.5, 59]);
  });

  it("gives equal counts equal widths (a show's seasons)", () => {
    expect(widths(allocate([1, 1], 282, 2, 14))).toEqual([140, 140]);
  });
});

describe("overflow (§2.5)", () => {
  const sixty = Array.from({ length: 60 }, (_, i) => 10 + (i % 7) * 9);

  it("keeps the head and two either side, folding the rest into a stub before and after, each min wide", () => {
    const items = layoutRail(sixty, 282, { gap: 2, min: 14, head: 27 });
    expect(items.map((i) => (i.kind === "stub" ? `stub ${i.side} ${i.count}` : i.index))).toEqual(
      ["stub before 25", 25, 26, 27, 28, 29, "stub after 30"]);
    const [before, , , , , , after] = items;
    expect([before.w, after.w]).toEqual([14, 14]);
    // A stub carries what it folds: the count and the units summed, for its accessible name.
    expect(before.kind === "stub" && before.units).toBe(sixty.slice(0, 25).reduce((t, c) => t + c, 0));
    expect(Math.abs(span(items) - 282)).toBeLessThan(0.5);
    for (const i of items) if (i.kind === "cell") expect(i.w).toBeGreaterThanOrEqual(14);
  });

  it("shifts the window at an edge so five cells are always kept, with one stub", () => {
    const first = layoutRail(sixty, 282, { gap: 2, min: 14, head: 0 });
    expect(first.map((i) => (i.kind === "stub" ? `stub ${i.side} ${i.count}` : i.index))).toEqual([0, 1, 2, 3, 4, "stub after 55"]);
    const last = layoutRail(sixty, 282, { gap: 2, min: 14, head: 59 });
    expect(last.map((i) => (i.kind === "stub" ? `stub ${i.side} ${i.count}` : i.index))).toEqual(["stub before 55", 55, 56, 57, 58, 59]);
    expect(Math.abs(span(last) - 282)).toBeLessThan(0.5);
  });

  it("draws every cell when they fit, the head changing nothing", () => {
    const fourteen = [...Array(10).fill(1), 3, 1, 2, 1];
    const items = layoutRail(fourteen, 250, { gap: 2, min: 14, head: 12 });
    expect(items.every((i) => i.kind === "cell")).toBe(true);
    expect(widths(items)).toEqual(widths(allocate(fourteen, 250, 2, 14)));
  });
});

describe("fitLabel() (§2.4)", () => {
  it("takes the longest candidate that fits, chars × 6.7 + 12 in mono", () => {
    expect(fitLabel(["S12"], 32.1, true)).toBe("S12");
    expect(fitLabel(["S12"], 32, true)).toBeNull();
    expect(fitLabel(["1 · Foundations", "1"], 40, false)).toBe("1");
    expect(fitLabel(["1 · Foundations", "1"], 200, false)).toBe("1 · Foundations");
  });
});
