// @vitest-environment node
// Task 2.2b (F-22, D-37, D-38, M-07): the plan rail. Task 2.3 part 3 adds the bundle guard at the foot. The layout function and the names are pure
// (AC-2, AC-3), tested with no browser and no database; the roadmap's Check (AC-1) is read against
// the TEST database, rendered with the component and parsed back with happy-dom. Figures in the
// fixture are the fixture's own (D-7): what is asserted is a relationship to the quarter's capacity.
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { acceptedDay, quarterName } from "../src/lib/format";

// The year and quarter you're in count only the time left (task 5.21, D-203): today is fixed in 2026, so 2027's
// capacities are whole quarters and stay so once 2027 comes.
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-06-15" }));
import {
  decisionState, dropReadout, evenOut, evenQuarters, firstQuarterOf, genreHue, handBlocks, HIT_SLACK, hitLift, kWords, labelFit, layoutColumn, layoutLane, planYear, quarterGroups, railName, roomAhead, stackLabel,
  stackName, stripFrame, type RailBook,
} from "../src/lib/plan-rail";
import { testSql, truncateAll } from "./db";

const book = (id: string, words: number, o: Partial<RailBook> = {}): RailBook => ({
  id, title: id.toUpperCase(), words, estimated: false, period: "2027-Q1", genres: [], status: "to_read", ...o,
});

/** The phone's column: 230px stands for 1000k, so a word is 0.00023px. */
const PHONE = { length: 230, scale: 1_000_000 };
const px = (words: number) => words * (230 / 1_000_000);

describe("the layout (AC-2)", () => {
  it("sizes each block at the rail's scale, 1000k filling the column, and stacks them end to end", () => {
    const items = layoutColumn([book("a", 300_000), book("b", 200_000), book("c", 150_000)], { ...PHONE, capacity: 760_000 });
    expect(items.map((i) => i.kind)).toEqual(["block", "block", "block"]);
    expect(items.map((i) => i.size)).toEqual([px(300_000), px(200_000), px(150_000)].map((n) => expect.closeTo(n, 6)));
    // Words decide: a block starts where the words before it end, so the gap never moves anything.
    expect(items.map((i) => i.start)).toEqual([0, px(300_000), px(500_000)].map((n) => expect.closeTo(n, 6)));
  });

  it("marks a block over when its end passes capacity, and only that part: a block wholly past it is wholly over", () => {
    const items = layoutColumn(
      [book("a", 300_000), book("b", 200_000), book("c", 150_000), book("d", 110_000), book("e", 132_000)],
      { ...PHONE, capacity: 760_000 },
    );
    // d ends exactly on the rule: it fits. e starts on it: all of e is over.
    expect(items.map((i) => i.over)).toEqual([false, false, false, false, true]);
    const e = items[4];
    expect(e.overSize).toBeCloseTo(px(132_000), 6);
    expect(e.split).toBeNull();
  });

  it("splits a block that straddles the rule at the rule: plain below it, over above it", () => {
    const [a, b, c] = layoutColumn([book("a", 400_000), book("b", 300_000), book("c", 192_000)], { ...PHONE, capacity: 760_000 });
    expect([a.over, b.over, c.over]).toEqual([false, false, true]);
    // c starts at 700k; the rule is 60k into it, the other 132k is over.
    expect(c.split).toBeCloseTo(px(60_000), 6);
    expect(c.overSize).toBeCloseTo(px(132_000), 6);
    expect((c.split ?? 0) + c.overSize).toBeCloseTo(c.size, 6);
    // The rule is where the plain part ends: its start plus the split is capacity's height.
    expect(c.start + (c.split ?? 0)).toBeCloseTo(px(760_000), 6);
    expect(a.split).toBeNull();
  });

  it("over blocks are the highest ordinals, whatever the sizes", () => {
    const items = layoutColumn(
      [book("a", 120_000), book("b", 400_000), book("c", 120_000), book("d", 120_000), book("e", 120_000)],
      { ...PHONE, capacity: 700_000 },
    );
    const over = items.flatMap((i) => (i.kind === "block" && i.over ? [i.book.id] : []));
    expect(over).toEqual(["d", "e"]);
  });

  it("merges three adjacent blocks each under 24px into one +3 stack with their summed words", () => {
    // 50k, 40k and 60k are 11.5px, 9.2px and 13.8px at 230px / 1000k.
    const items = layoutColumn(
      [book("a", 400_000), book("s1", 50_000), book("s2", 40_000), book("s3", 60_000), book("z", 300_000)],
      { ...PHONE, capacity: 760_000 },
    );
    expect(items.map((i) => i.kind)).toEqual(["block", "stack", "block"]);
    const stack = items[1];
    if (stack.kind !== "stack") throw new Error("not a stack");
    expect(stack.books.map((b) => b.id)).toEqual(["s1", "s2", "s3"]);
    expect(stack.count).toBe(3);
    expect(stackLabel(stack)).toBe("+3 · 150k");
    expect(stack.words).toBe(150_000);
    // It keeps its drawn height (the sum) at its exact word position.
    expect(stack.size).toBeCloseTo(px(150_000), 6);
    expect(stack.start).toBeCloseTo(px(400_000), 6);
  });

  it("merges two, not one: a run of two small blocks is a +2 stack", () => {
    const items = layoutColumn([book("a", 300_000), book("s1", 50_000), book("s2", 50_000), book("b", 300_000)], { ...PHONE, capacity: 760_000 });
    expect(items.map((i) => i.kind)).toEqual(["block", "stack", "block"]);
    expect(items[1].kind === "stack" && items[1].count).toBe(2);
  });

  it("leaves one lone block under 24px unmerged, at its drawn height", () => {
    const items = layoutColumn([book("a", 400_000), book("s", 30_000), book("z", 300_000)], { ...PHONE, capacity: 760_000 });
    expect(items.map((i) => i.kind)).toEqual(["block", "block", "block"]);
    expect(items[1].size).toBeCloseTo(px(30_000), 6);
  });

  it("does not merge small blocks a larger one separates, and a block of exactly 24px is not small", () => {
    const apart = layoutColumn([book("s1", 30_000), book("big", 300_000), book("s2", 30_000)], { ...PHONE, capacity: 760_000 });
    expect(apart.map((i) => i.kind)).toEqual(["block", "block", "block"]);
    const words = 24 / (230 / 1_000_000);
    const edge = layoutColumn([book("a", words), book("b", words)], { ...PHONE, capacity: 760_000 });
    expect(edge.map((i) => i.kind)).toEqual(["block", "block"]);
  });

  it("a stack that holds the rule hatches exactly the words past it", () => {
    // 700k, then 40k + 40k + 40k: the stack runs 700k → 820k, capacity 760k.
    const items = layoutColumn(
      [book("a", 700_000), book("s1", 40_000), book("s2", 40_000), book("s3", 40_000)],
      { ...PHONE, capacity: 760_000 },
    );
    const stack = items[1];
    expect(stack.kind).toBe("stack");
    expect(stack.over).toBe(true);
    expect(stack.overSize).toBeCloseTo(px(60_000), 6);
    expect(stack.split).toBeCloseTo(px(60_000), 6);
  });

  it("lays the fifth lane out largest first, at the foot, and counts it against no capacity", () => {
    const items = layoutLane([book("small", 60_000), book("huge", 400_000), book("mid", 200_000)], PHONE);
    expect(items.map((i) => (i.kind === "block" ? i.book.id : "stack"))).toEqual(["huge", "mid", "small"]);
    expect(items[0].start).toBe(0);
    expect(items.some((i) => i.over)).toBe(false);
  });

  it("breaks a tie in the lane by title, then id, so it never reshuffles", () => {
    const items = layoutLane([book("b", 120_000, { title: "Same" }), book("a", 120_000, { title: "Same" }), book("c", 120_000, { title: "Alpha" })], PHONE);
    expect(items.map((i) => (i.kind === "block" ? i.book.id : "stack"))).toEqual(["c", "a", "b"]);
  });

  it("lays the strip out along its own length: the scale is the plan or the capacity, whichever is more", () => {
    // 812k planned against 760k: the strip stretches to 812k, so the rule sits at 760/812 of it.
    const items = layoutColumn([book("a", 600_000), book("b", 212_000)], { length: 296, scale: 812_000, capacity: 760_000 });
    expect(items[0].size + items[1].size).toBeCloseTo(296, 6);
    expect(items[1].over).toBe(true);
    expect(items[1].split).toBeCloseTo((160_000 / 812_000) * 296, 6);
  });
});

describe("a column holds 1000k: what runs past its top folds into one +N more stack", () => {
  it("keeps the scale and folds the books that would pass the top, from the first one that does", () => {
    // 400k, 300k, 200k fill 900k; 150k would end at 1050k and 120k after it: both fold. The rule stays at 760k.
    const items = layoutColumn(
      [book("a", 400_000), book("b", 300_000), book("c", 200_000), book("d", 150_000), book("e", 120_000)],
      { ...PHONE, capacity: 760_000 },
    );
    expect(items.map((i) => i.kind)).toEqual(["block", "block", "block", "stack"]);
    const more = items[3];
    if (more.kind !== "stack") throw new Error("not a stack");
    expect(more.fold).toBe(true);
    expect(more.books.map((b) => b.id)).toEqual(["d", "e"]);
    expect(more.count).toBe(2);
    expect(more.words).toBe(270_000);
    expect(stackLabel(more)).toBe("+2 more · 270k");
    // It stands where its first book starts and runs to the top of the column.
    expect(more.start).toBeCloseTo(px(900_000), 6);
    expect(more.start + more.size).toBeCloseTo(230, 6);
    // The blocks before it are drawn at their words, as ever.
    expect(items[0].size).toBeCloseTo(px(400_000), 6);
  });

  it("hatches a folded stack only where it passes the rule, up to the top of the column", () => {
    const items = layoutColumn(
      [book("a", 400_000), book("b", 400_000), book("c", 300_000), book("d", 200_000)],
      { ...PHONE, capacity: 760_000 },
    );
    const more = items[2];
    expect(more.kind === "stack" && more.fold).toBe(true);
    // c starts at 800k, past the 760k rule: all of what is drawn of it is over.
    expect(more.over).toBe(true);
    expect(more.overSize).toBeCloseTo(more.size, 6);
    expect(more.split).toBeNull();
  });

  it("keeps a lone book past the top as its own block, clipped there, so it keeps its name and its tap", () => {
    const items = layoutColumn([book("a", 900_000), book("b", 150_000)], { ...PHONE, capacity: 760_000 });
    expect(items.map((i) => i.kind)).toEqual(["block", "block"]);
    const b = items[1];
    if (b.kind !== "block") throw new Error("not a block");
    expect(b.book.id).toBe("b");
    // It is drawn from where its words start to the top of the column, not to the end of its words.
    expect(b.start).toBeCloseTo(px(900_000), 6);
    expect(b.start + b.size).toBeCloseTo(230, 6);
    // Past the rule all the way: what is drawn of it is over.
    expect(b.over).toBe(true);
    expect(b.overSize).toBeCloseTo(b.size, 6);
  });

  it("clips a lone straddling book's hatch to what is drawn: the rule is still where its words cross it", () => {
    // 600k, then 500k: it starts under the 760k rule and would end past the top at 1100k.
    const [, b] = layoutColumn([book("a", 600_000), book("b", 500_000)], { ...PHONE, capacity: 760_000 });
    expect(b.split).toBeCloseTo(px(160_000), 6);
    expect(b.overSize).toBeCloseTo(px(240_000), 6);
    expect(b.split! + b.overSize).toBeCloseTo(b.size, 6);
  });

  it("folds a fifth lane taller than the column, smallest last, and counts it against no capacity", () => {
    const lane = [book("l1", 455_000), book("l2", 400_000), book("l3", 204_000), book("l4", 191_000), book("l5", 60_000)];
    const items = layoutLane(lane, PHONE);
    expect(items.map((i) => (i.kind === "block" ? i.book.id : "more"))).toEqual(["l1", "l2", "more"]);
    const more = items[2];
    expect(more.kind === "stack" && more.books.map((b) => b.id)).toEqual(["l3", "l4", "l5"]);
    expect(more.over).toBe(false);
  });

  it("leaves a column that fits alone: nothing folds at exactly 1000k", () => {
    const items = layoutColumn([book("a", 500_000), book("b", 500_000)], { ...PHONE, capacity: 760_000 });
    expect(items.map((i) => i.kind)).toEqual(["block", "block"]);
  });
});

describe("a lone small block's hit area comes from the side with room (task 2.10, AC-5)", () => {
  const cols = { ...PHONE, capacity: 760_000 };
  const lift = (items: ReturnType<typeof layoutColumn>, id: string) => {
    const item = items.find((i) => i.kind === "block" && i.book.id === id);
    return item?.lift;
  };

  it("at the foot, under a 110k block: the 24px reaches below the foot, so the 110k keeps its whole 24px", () => {
    const items = layoutColumn([book("small", 30_000), book("big", 110_000), book("pad", 300_000)], cols);
    const missing = 24 - px(30_000);
    const l = lift(items, "small")!;
    // Above it, the 110k (25.3px) spares 0.3px (it keeps a px of slack beyond its 24); the rest is taken below.
    expect((1 - l) * missing).toBeCloseTo(px(110_000) - 24 - HIT_SLACK, 6);
    expect(l).toBeGreaterThan(0.9);
  });

  it("at the top, above a 110k block: the 24px reaches above, so the 110k keeps its whole 24px", () => {
    const items = layoutColumn([book("big", 110_000), book("small", 30_000)], cols);
    const missing = 24 - px(30_000);
    const l = lift(items, "small")!;
    expect(l * missing).toBeCloseTo(px(110_000) - 24 - HIT_SLACK, 6);
    expect(l).toBeLessThan(0.1);
  });

  it("between neighbours with px to spare, it stays the even split", () => {
    const items = layoutColumn([book("a", 300_000), book("small", 30_000), book("b", 300_000)], cols);
    expect(lift(items, "small")).toBe(0.5);
  });

  it("between two 110k blocks neither side has room, so it falls back to the even split, and only then", () => {
    const squeezed = layoutColumn([book("a", 110_000), book("small", 30_000), book("b", 110_000)], cols);
    expect(lift(squeezed, "small")).toBe(0.5);
    // One side with room is enough to take the px from it.
    const oneSide = layoutColumn([book("a", 110_000), book("small", 30_000), book("b", 400_000)], cols);
    expect(lift(oneSide, "small")).toBeCloseTo((px(110_000) - 24 - HIT_SLACK) / (24 - px(30_000)), 6);
  });

  it("is set for a small block and nothing else: a block of 24px or more, and a stack, carry none", () => {
    const items = layoutColumn([book("s1", 30_000), book("big", 300_000), book("s2", 30_000), book("s3", 30_000)], cols);
    expect(items.map((i) => i.kind)).toEqual(["block", "block", "stack"]);
    expect(items.map((i) => i.lift !== undefined)).toEqual([true, false, false]);
  });

  it("hitLift takes the missing px from the roomy side and never more than a side has", () => {
    expect(hitLift(10, { below: Infinity, above: 1 })).toBeCloseTo(0.9, 6);
    expect(hitLift(10, { below: 2, above: Infinity })).toBeCloseTo(0.2, 6);
    expect(hitLift(10, { below: Infinity, above: Infinity })).toBe(0.5);
    expect(hitLift(10, { below: 1, above: 1 })).toBe(0.5);
  });
});

describe("what a block says of itself on the full-size rail (task 2.10, AC-5; D-135, D-138)", () => {
  it("shows nothing under the words floor, its words from it, its title and words from tall enough", () => {
    expect(labelFit(px(30_000))).toEqual({ phone: 0, desk: 0 });
    // 100k is 23px on the phone: words. On the desktop's 300px it is 30px: still words.
    expect(labelFit(px(100_000))).toEqual({ phone: 1, desk: 1 });
    // 150k is 34.5px on the phone: title and words, and on the desktop too.
    expect(labelFit(px(150_000))).toEqual({ phone: 2, desk: 2 });
  });

  it("the desktop fits a title the phone cannot: a block between the two heights", () => {
    // 110k is 25.3px on the phone (words only) and 33px on the desktop (title and words).
    expect(labelFit(px(110_000))).toEqual({ phone: 1, desk: 2 });
    // 45k is 10.4px on the phone (nothing) and 13.5px on the desktop: still under the floor; 50k is 15px there.
    expect(labelFit(px(45_000)).desk).toBe(0);
    expect(labelFit(px(50_000))).toEqual({ phone: 0, desk: 1 });
  });
});

describe("the room line (task 2.10, AC-4)", () => {
  const q = (n: number, planned: number, books = planned > 0 ? 1 : 0, capacity = 760_000) =>
    ({ quarter: n, capacity, plannedWords: planned, books });
  const TODAY = "2027-05-10";

  it("sums capacity less what is held across the empty quarters ahead, named as a range", () => {
    const room = roomAhead([q(1, 900_000), q(2, 0), q(3, 0), q(4, 0)], 2027, TODAY);
    expect(room?.words).toBe(3 * 760_000);
    expect(room?.quarters).toEqual([2, 3, 4]);
    expect(room?.text).toBe("2.3M of room across Q2–Q4");
  });

  it("counts what the quarters ahead already hold, and names non-adjacent ones as a list", () => {
    const room = roomAhead([q(1, 0), q(2, 0), q(3, 800_000), q(4, 100_000)], 2027, TODAY);
    // Q2 (this quarter) and Q4 have room; Q3 is over and left out; Q1 is behind.
    expect(room?.quarters).toEqual([2, 4]);
    expect(room?.words).toBe(760_000 + 660_000);
    expect(room?.text).toBe("1.4M of room across Q2 and Q4");
  });

  it("says in Qn for one quarter, and leaves out a quarter that is over", () => {
    const room = roomAhead([q(1, 0), q(2, 500_000), q(3, 900_000), q(4, 0)], 2027, TODAY);
    expect(room?.quarters).toEqual([2, 4]);
    const one = roomAhead([q(1, 0), q(2, 500_000), q(3, 900_000), q(4, 900_000)], 2027, TODAY);
    // A quarter that holds books still has room: the line is the room, not the emptiness.
    expect(one?.text).toBe("260k of room in Q2");
    const single = roomAhead([q(1, 0), q(2, 500_000), q(3, 900_000), q(4, 0)].map((x) => (x.quarter === 2 ? { ...x, plannedWords: 900_000 } : x)), 2027, TODAY);
    expect(single?.text).toBe("760k of room in Q4");
  });

  it("a later year offers all four quarters, and a past year none", () => {
    expect(roomAhead([q(1, 0), q(2, 0), q(3, 0), q(4, 0)], 2028, TODAY)?.text).toBe("3M of room across Q1–Q4");
    expect(roomAhead([q(1, 0), q(2, 0), q(3, 0), q(4, 0)], 2026, TODAY)).toBeNull();
  });

  it("counts quarters that hold books, as the mockup's 893k across Q2–Q4 does, and is not drawn when none ahead has room", () => {
    const held = roomAhead([q(1, 0), q(2, 700_000), q(3, 700_000), q(4, 700_000)], 2027, TODAY);
    expect(held?.text).toBe("180k of room across Q2–Q4");
    expect(roomAhead([q(1, 0), q(2, 900_000), q(3, 900_000), q(4, 900_000)], 2027, TODAY)).toBeNull();
  });
});

describe("the year switch (task 2.10)", () => {
  it("is this year by default and for anything outside this year and the next four", () => {
    for (const raw of [undefined, "", "abc", "2026", "2032", "20271", "-2027", ["2028", "2029"]]) {
      expect(planYear(raw, "2027-05-10"), String(raw)).toBe(2027);
    }
  });

  it("takes this year and each of the next four", () => {
    for (const y of [2027, 2028, 2029, 2030, 2031]) expect(planYear(String(y), "2027-05-10")).toBe(y);
  });
});

describe("the year you're in opens on the quarter you're in (task 5.22, AC-1, AC-2)", () => {
  const four = [1, 2, 3, 4].map((quarter) => ({ quarter, period: `2026-Q${quarter}` }));
  const nums = (qs: { quarter: number | null }[]) => qs.map((q) => q.quarter);

  it("in Q4 draws Q4 alone ahead and folds Q1–Q3 away, in order", () => {
    const { ahead, earlier } = quarterGroups(four, 4, true);
    expect(nums(ahead)).toEqual([4]);
    expect(nums(earlier)).toEqual([1, 2, 3]);
  });

  it("in Q2 draws Q2, Q3, Q4 and folds Q1 alone", () => {
    const { ahead, earlier } = quarterGroups(four, 2, true);
    expect(nums(ahead)).toEqual([2, 3, 4]);
    expect(nums(earlier)).toEqual([1]);
  });

  it("in Q1 folds nothing away", () => {
    const { ahead, earlier } = quarterGroups(four, 1, true);
    expect(nums(ahead)).toEqual([1, 2, 3, 4]);
    expect(earlier).toEqual([]);
  });

  it("draws any other year Q1–Q4, whatever the quarter you're in", () => {
    for (const focus of [1, 2, 3, 4]) {
      const { ahead, earlier } = quarterGroups(four, focus, false);
      expect(nums(ahead)).toEqual([1, 2, 3, 4]);
      expect(earlier).toEqual([]);
    }
  });

  it("keeps Q1–Q4 order however the quarters arrive", () => {
    const { ahead, earlier } = quarterGroups([four[3], four[1], four[0], four[2]], 3, true);
    expect(nums(ahead)).toEqual([3, 4]);
    expect(nums(earlier)).toEqual([1, 2]);
  });
});

describe("the names (AC-3)", () => {
  it("name the title, the words to the k, estimated when the count is, and the period", () => {
    expect(railName(book("pir", 65_000, { title: "Piranesi", estimated: true }))).toBe("Piranesi, 65k words, estimated, Q1 2027");
  });

  it("a stated count leaves out the word", () => {
    expect(railName(book("pir", 65_400, { title: "Piranesi" }))).toBe("Piranesi, 65k words, Q1 2027");
  });

  it("a fifth-lane book ends with the bare year", () => {
    expect(railName(book("y", 191_000, { title: "A Fire Upon the Deep", period: "2027" }))).toBe("A Fire Upon the Deep, 191k words, 2027");
  });

  it("a stack says how many books and how many words", () => {
    const books = [book("a", 30_000), book("b", 30_000), book("c", 24_000)];
    expect(stackName(books)).toBe("3 books, 84k words");
  });

  it("the period reads as the plan says it", () => {
    expect(quarterName("2027-Q4")).toBe("Q4 2027");
    expect(quarterName("2027")).toBe("2027");
  });

  it("a million words and over read as M, as the strip said them", () => {
    expect(kWords(615_000)).toBe("615k");
    expect(kWords(1_200_000)).toBe("1.2M");
    expect(kWords(1_000_000)).toBe("1M");
  });
});

describe("a book's hue: its top-level genre's family (task 4.5, AC-5)", () => {
  it("maps each family onto its hue, the owner's table at 4.5's plan gate", () => {
    const families: [string, string[]][] = [
      ["--g1", ["Fantasy"]],
      ["--g2", ["Science Fiction"]],
      ["--g3", ["Young Adult", "Childrens"]],
      ["--g4", ["Thriller", "Mystery", "Crime"]],
      ["--g5", ["Horror", "Paranormal"]],
      ["--g6", ["History", "Science", "Biography", "Autobiography", "Nonfiction", "Politics", "Business", "Religion",
        "Christian", "Psychology", "Philosophy", "Sociology", "Ecomonics", "Health", "Food", "Travel", "Sports",
        "Popular Culture", "Games", "Video Games", "Survival"]],
    ];
    for (const [hue, genres] of families) for (const g of genres) expect(genreHue([g]), g).toBe(hue);
  });

  it("puts every other genre, and one added to Calibre later, on --g7", () => {
    for (const g of ["Historical Fiction", "Classics", "Contemporary", "Humor", "Erotica", "Romance", "Fan Fiction", "Comics", "Memoir", "Sci-Fi"]) {
      expect(genreHue([g]), g).toBe("--g7");
    }
  });

  it("is --g8 for a book with no genre at all", () => {
    expect(genreHue([])).toBe("--g8");
    expect(genreHue([" "])).toBe("--g8");
  });

  it("ignores case and spacing", () => {
    expect(genreHue(["  fantasy "])).toBe("--g1");
    expect(genreHue(["science fiction"])).toBe("--g2");
  });

  it("takes the first family in --g1…--g7 order that the book has, whatever order its genres come in", () => {
    expect(genreHue(["Young Adult", "Fantasy"])).toBe("--g1");
    expect(genreHue(["Young Adult", "Science Fiction"])).toBe("--g2");
    expect(genreHue(["Horror", "Young Adult"])).toBe("--g3");
    expect(genreHue(["Romance", "Paranormal"])).toBe("--g5");
    expect(genreHue(["History", "Classics"])).toBe("--g6");
  });
});

// ── The Check, on the TEST database ──────────────────────────────────────────────────────────

const USER = "test-user";
const sql = testSql();
let q: typeof import("../src/db/plan-queries");
let w: typeof import("../src/db/plan-writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-queries");
  w = await import("../src/db/plan-writes");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

/**
 * 2027-Q1, in the owner's order: 906,500 words against the default quarter (45 min × 185 wpm). Every
 * book is over 105k words, so none is under 24px on the phone and none folds into a stack.
 */
const Q1: [string, { words?: number; pages?: number; genre?: string }][] = [
  ["f1", { words: 200_000, genre: "Fantasy" }],
  ["f2", { words: 150_000, genre: "Fantasy" }],
  ["f3", { words: 140_000, genre: "Mystery" }],
  ["f4", { words: 140_000, genre: "Mystery" }],
  ["f5", { words: 150_000, genre: "Horror" }],
  ["f6", { pages: 460 }], // 460 pages at 275 words a page: 126,500, estimated
];
const WORDS: Record<string, number> = { f1: 200_000, f2: 150_000, f3: 140_000, f4: 140_000, f5: 150_000, f6: 126_500 };

/** The oracle: a book is over when its cumulative words, in this order, pass the capacity. */
const overBy = (order: string[], capacity: number) => {
  let run = 0;
  return order.flatMap((id) => ((run += WORDS[id]) > capacity ? [id] : []));
};

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  const rows: [string, { words?: number; pages?: number; genre?: string }, string, number | null][] = [
    ...Q1.map(([id, o], n) => [id, o, "2027-Q1", n + 1] as [string, typeof o, string, number | null]),
    ["q2a", { words: 120_000 }, "2027-Q2", 1],
    ["yr", { words: 120_000, genre: "Memoir" }, "2027", null],
    ["deck", { words: 80_000 }, "on_deck", 1],
  ];
  for (const [id, o, period, ordinal] of rows) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source, page_count)
      VALUES (${id}, ${"Title " + id}, ${o.words ?? null}, ${o.words == null ? null : "stated"}, ${o.pages ?? null})`;
    if (o.genre) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${o.genre})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
  }
});

/** Renders the rail the way the page does, and parses it back. */
async function rail() {
  const { default: PlanRail } = await import("../src/components/PlanRail");
  const books = await q.planRail(USER, 2027);
  const { quarters } = await q.planCapacity(USER, 2027);
  const html = renderToStaticMarkup(createElement(PlanRail, { year: 2027, books, quarters }));
  const window = new Window();
  window.document.body.innerHTML = html;
  return { html, doc: window.document, quarters };
}

type Doc = Awaited<ReturnType<typeof rail>>["doc"];
const ids = (doc: Doc, selector: string) =>
  [...doc.querySelectorAll(selector)].map((el) => el.getAttribute("data-book"));
const cssVar = (el: { getAttribute(name: string): string | null } | null, name: string) => {
  const m = new RegExp(`${name}:\\s*([-\\d.]+)`).exec(el?.getAttribute("style") ?? "");
  return m ? Number(m[1]) : null;
};

describe("the Check: a quarter past capacity hatches exactly the words past it (AC-1)", () => {
  it("hatches the blocks past capacity, and they are the quarter's highest ordinals", async () => {
    const { doc, quarters } = await rail();
    const q1 = quarters[0];
    expect(q1.plannedWords).toBeGreaterThan(q1.capacity);
    // The oracle: a book is over when its cumulative words, in order, pass the quarter's capacity.
    const expected = overBy(Q1.map(([id]) => id), q1.capacity);
    expect(expected).toEqual(["f5", "f6"]);
    expect(ids(doc, '.qcol[data-period="2027-Q1"] button.qb.over')).toEqual(expected);
    // The highest ordinals: the order the stack is drawn in is the order of the plan.
    expect(ids(doc, '.qcol[data-period="2027-Q1"] button.qb')).toEqual(Q1.map(([id]) => id));
    expect(expected).toEqual(Q1.slice(-expected.length).map(([id]) => id));
  });

  it("hatches a straddling block above the rule and leaves it plain below: the layer is exactly the words past capacity", async () => {
    const { doc, quarters } = await rail();
    const f5 = doc.querySelector('[data-book="f5"]');
    // f5 runs 630,000 → 780,000; the rule is at the quarter's capacity.
    const past = 780_000 - quarters[0].capacity;
    expect(past).toBeGreaterThan(0);
    expect(past).toBeLessThan(150_000);
    // The hatch layer is a child of the block and takes its share of the block from the block's --ov.
    expect(f5?.querySelector(".ov")).not.toBeNull();
    expect(cssVar(f5 ?? null, "--ov")).toBeCloseTo(past / 150_000, 3);
    // f4 ends before the rule and is plain; f6 is wholly over.
    expect(doc.querySelector('[data-book="f4"] .ov')).toBeNull();
    expect(doc.querySelector('[data-book="f6"] .ov')).not.toBeNull();
    expect(cssVar(doc.querySelector('[data-book="f6"]'), "--ov")).toBeCloseTo(1, 3);
  });

  it("moving the last hatched book to the top renders it plain and leaves the quarter's total unchanged", async () => {
    const before = await rail();
    const total = before.quarters[0].plannedWords;
    expect(await w.moveInQuarter(USER, "f6", "2027-Q1", 1)).toBe(1);
    const after = await rail();
    expect(after.quarters[0].plannedWords).toBe(total);
    expect(ids(after.doc, '[data-period="2027-Q1"] button.qb')[0]).toBe("f6");
    expect(after.doc.querySelector('[data-book="f6"]')?.classList.contains("over")).toBe(false);
    expect(after.doc.querySelector('[data-book="f6"] .ov')).toBeNull();
    // What is over now is the end of the new order, by the same rule.
    const order = ["f6", "f1", "f2", "f3", "f4", "f5"];
    expect(ids(after.doc, '[data-period="2027-Q1"] button.qb.over')).toEqual(overBy(order, after.quarters[0].capacity));
  });

  it("a book with period 2027 is in the fifth lane and in no column; On deck is on the rail nowhere", async () => {
    const { doc } = await rail();
    expect(ids(doc, ".qcol.nq button.qb")).toEqual(["yr"]);
    expect(doc.querySelector(".qcol.nq")?.getAttribute("data-period")).toBe("2027");
    expect(doc.querySelectorAll(".qcol:not(.nq) [data-book=\"yr\"]")).toHaveLength(0);
    expect(doc.querySelectorAll('[data-book="deck"]')).toHaveLength(0);
    expect(doc.querySelector(".qcol.nq button.qb")?.classList.contains("un")).toBe(true);
  });

  it("every block is a real button with its name; an estimated one carries data-wc and the ~ label; nothing is a Month control", async () => {
    const { doc, html } = await rail();
    const f6 = doc.querySelector('[data-book="f6"]');
    expect(f6?.tagName).toBe("BUTTON");
    expect(f6?.getAttribute("data-wc")).toBe("estimated");
    expect(f6?.getAttribute("aria-label")).toBe("Title f6, 127k words, estimated, Q1 2027");
    expect(f6?.querySelector(".ql")?.textContent).toBe("~127k");
    expect(doc.querySelector('[data-book="f1"]')?.hasAttribute("data-wc")).toBe(false);
    expect(doc.querySelector('[data-book="yr"]')?.getAttribute("aria-label")).toBe("Title yr, 120k words, 2027");
    expect(html).not.toMatch(/month/i);
    expect(html).not.toContain('role="tablist"');
    // No colour of its own: custom properties and tokens only.
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|danger/i);
  });

  it("its words add up to 2.1's figures: each quarter, and the quarters plus the fifth lane for the year", async () => {
    const rows = await q.planRail(USER, 2027);
    const { year, quarters } = await q.planCapacity(USER, 2027);
    const sum = (period: string) => rows.filter((r) => r.period === period).reduce((n, r) => n + r.words, 0);
    quarters.forEach((cap) => expect(sum(cap.period), cap.period).toBe(cap.plannedWords));
    expect(sum("2027") + quarters.reduce((n, cap) => n + sum(cap.period), 0)).toBe(year.plannedWords);
    // On deck is on no rail, and an estimate is flagged as one.
    expect(rows.some((r) => r.id === "deck")).toBe(false);
    expect(rows.find((r) => r.id === "f6")?.estimated).toBe(true);
    expect(rows.find((r) => r.id === "f1")?.estimated).toBe(false);
  });

  it("a soft-deleted book is on no rail and in no strip (Hard rule 4)", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id IN ('f2', 'yr')`;
    expect((await q.planRail(USER, 2027)).some((r) => r.id === "yr" || r.id === "f2")).toBe(false);
    expect((await q.quarterBlocks(USER, "2027-Q1")).some((r) => r.id === "f2")).toBe(false);
  });

  it("each quarter's footer says its planned words, and an over one says what it is over, amber, never red", async () => {
    const { doc, quarters } = await rail();
    const over = quarters[0].plannedWords - quarters[0].capacity;
    const foot = doc.querySelector('.qcol[data-period="2027-Q1"] .qfoot');
    expect(foot?.textContent).toContain(kWords(quarters[0].plannedWords));
    expect(foot?.querySelector(".bdg.bl.phone")?.textContent).toBe(`+${kWords(over)}`);
    expect(foot?.querySelector(".bdg.bl.desk")?.textContent).toBe(`over ${kWords(over)}`);
    expect(foot?.querySelector(".bdg.dn")).toBeNull();
    // Q2 has room: only the desktop footer says so, and the phone's has no badge at all.
    const q2 = doc.querySelector('.qcol[data-period="2027-Q2"] .qfoot');
    const room = quarters[1].capacity - quarters[1].plannedWords;
    expect(q2?.querySelector(".bdg.dn.desk")?.textContent).toBe(`${kWords(room)} room`);
    expect(q2?.querySelector(".bdg.phone")).toBeNull();
  });
});

describe("a plan taller than the rail keeps the scale (decision: fixed 1000k, overflow folds)", () => {
  it("a 1.3M fifth lane folds into a +N more button and moves nothing in the four quarters", async () => {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const cap = (n: number, planned: number) => ({
      period: `2027-Q${n}`, year: 2027, quarter: n, capacity: 760_000, plannedWords: planned, statedWords: planned,
      estimatedWords: 0, books: 0, readBooks: 0, unknownBooks: 0, load: planned / 760_000, estimatedShare: 0,
    });
    const quarters = [1, 2, 3, 4].map((n) => cap(n, n === 1 ? 300_000 : 0));
    const lane = ["l1", "l2", "l3", "l4", "l5", "l6"].map((id, n) => book(id, [455_000, 300_000, 204_000, 191_000, 90_000, 60_000][n], { period: "2027" }));
    const render = (books: RailBook[]) => {
      const window = new Window();
      window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, { year: 2027, books, quarters }));
      return window.document;
    };
    const withLane = render([book("a", 300_000), ...lane]);
    const without = render([book("a", 300_000)]);
    // The quarter's block and the rule are where they were: the lane drives nothing.
    expect(cssVar(withLane.querySelector('[data-book="a"]'), "--sz")).toBe(cssVar(without.querySelector('[data-book="a"]'), "--sz"));
    expect(withLane.querySelector(".planrail")?.getAttribute("style")).toBe(without.querySelector(".planrail")?.getAttribute("style"));
    expect(cssVar(withLane.querySelector('[data-book="a"]'), "--sz")).toBeCloseTo(300_000 / 1_000_000, 4);
    // The lane's first books stand at the foot; the rest are one stack button that says what it holds.
    expect([...withLane.querySelectorAll(".qcol.nq button.qb:not(.stack)")].map((b) => b.getAttribute("data-book"))).toEqual(["l1", "l2", "l3"]);
    const more = withLane.querySelector(".qcol.nq button.stack");
    // The name starts with what the button says, then says it in words (6.86).
    expect(more?.getAttribute("aria-label")).toBe("+3 more · 341k, 3 books, 341k words");
    expect(more?.querySelector(".ql")?.textContent).toBe("+3 more · 341k");
  });
});

describe("the strip's stacks", () => {
  const cap = {
    period: "2027-Q1", year: 2027, quarter: 1, capacity: 760_000, plannedWords: 360_000, statedWords: 360_000, estimatedWords: 0,
    books: 5, readBooks: 0, unknownBooks: 0, load: 0.47, estimatedShare: 0,
  };
  async function strip(books: RailBook[]) {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, { axis: "row", year: 2027, books, quarters: [cap] }));
    return window.document;
  }

  it("a narrow stack says how many books, not their words, and is a live button with no reason beside it (task 2.3, AC-3)", async () => {
    // 30k each is 12px of 296 at 760k: three of them are one 35px stack, too narrow for '+3 · 90k'.
    const doc = await strip([book("a", 200_000), book("s1", 30_000), book("s2", 30_000), book("s3", 30_000), book("z", 70_000)]);
    const stack = doc.querySelector("button.stack");
    expect(stack?.querySelector(".ql")?.textContent).toBe("+3");
    expect(stack?.getAttribute("aria-label")).toBe("+3, 3 books, 90k words");
    // It opens the list sheet now: not disabled, and nothing explains why it does nothing.
    expect(stack?.hasAttribute("aria-disabled")).toBe(false);
    expect(stack?.hasAttribute("aria-describedby")).toBe(false);
    expect(doc.querySelector(".qnote")).toBeNull();
    expect(doc.body.textContent).not.toContain("plan editor");
  });

  it("a strip draws no form: a block is a button that opens the picker, not a GET to the Library (task 2.3, AC-2)", async () => {
    const doc = await strip([book("a", 200_000), book("s1", 30_000), book("s2", 30_000), book("s3", 30_000), book("z", 70_000)]);
    expect(doc.querySelectorAll("form")).toHaveLength(0);
    expect(doc.querySelector('input[name="q"]')).toBeNull();
    for (const id of ["a", "z"]) {
      const block = doc.querySelector(`[data-book="${id}"]`);
      expect(block?.tagName).toBe("BUTTON");
      expect(block?.getAttribute("type")).toBe("button");
    }
  });

  it("a strip with no stack has no reason to give", async () => {
    const doc = await strip([book("a", 200_000), book("b", 160_000)]);
    expect(doc.querySelector("button.stack")).toBeNull();
    expect(doc.querySelector(".qnote")).toBeNull();
  });

  it("a wide stack keeps its words", async () => {
    // Five 40k books at 760k scale are 15.6px each: one 78px stack, wide enough for '+5 · 200k'.
    const doc = await strip([book("a", 100_000), ...["s1", "s2", "s3", "s4", "s5"].map((id) => book(id, 40_000)), book("z", 120_000)]);
    expect(doc.querySelector("button.stack .ql")?.textContent).toBe("+5 · 200k");
  });
});

describe("the books in hand you didn't plan (task 5.45b, D-224)", () => {
  // Today is 2026-06-15 (the mock above), so the quarter you're in is 2026-Q2. One and Two are planned there.
  const HERE = "2026-Q2";
  type Hand = { title?: string; status?: string; percent?: number | null; words?: number | null; pages?: number; started?: string | null };
  async function inHand(id: string, o: Hand = {}) {
    const words = o.words === undefined ? 200_000 : o.words;
    const started = o.started === undefined ? "2026-06-01" : o.started;
    await sql`INSERT INTO books (id, title, word_count, word_count_source, page_count)
      VALUES (${id}, ${o.title ?? "Title " + id}, ${words}, ${words === null ? null : "stated"}, ${o.pages ?? null})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision, position_percent)
      VALUES (${USER}, ${id}, ${o.status ?? "reading"}, ${started}, ${started === null ? "none" : "exact"}, ${o.percent ?? null})`;
  }
  const plan = (id: string, period: string, ordinal: number | null) =>
    sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
  const unplanned = async (period = HERE) => (await q.unplannedInHand(USER, period)).map((b) => [b.id, b.words]);

  beforeEach(async () => {
    await inHand("one", { status: "to_read", words: 92_000, started: null });
    await plan("one", HERE, 1);
    await inHand("two", { status: "to_read", words: 30_000, started: null });
    await plan("two", HERE, 2);
  });

  it("answers each one with its words left, the one started first first, then by title, a start unknown last (AC-2)", async () => {
    await inHand("c", { started: null, words: 50_000 });
    await inHand("a", { started: "2026-06-10", words: 80_000, title: "Second by title" });
    await inHand("b", { started: "2026-06-10", words: 120_000, title: "First by title" });
    await inHand("z", { started: "2026-05-02", percent: 40 });
    expect(await unplanned()).toEqual([["z", 120_000], ["b", 120_000], ["a", 80_000], ["c", 50_000]]);
    // They run ahead of the quarter's ranked books, as plan_overage_on runs them: One's running end starts after all four.
    const [first] = await sql`SELECT book_id, end_words FROM plan_overage_on('2026-06-15'::date)
      WHERE user_id = ${USER} AND period = ${HERE} ORDER BY ordinal LIMIT 1`;
    expect([first.book_id, Number(first.end_words)]).toEqual(["one", 370_000 + 92_000]);
    const [z] = await q.unplannedInHand(USER, HERE);
    expect(z).toEqual({ id: "z", title: "Title z", author: null, words: 120_000, estimated: false, period: HERE });
  });

  it("with the quarter's rows, on the strip, the rail and the list, their words add up to plan_capacity's (AC-3)", async () => {
    await inHand("hero", { percent: 40 });
    await inHand("paged", { words: null, pages: 400 }); // 400 pages at 275 words a page, estimated
    const { quarters } = await q.planCapacity(USER, 2026);
    const sum = (rows: { words: number | null }[]) => rows.reduce((n, r) => n + (r.words ?? 0), 0);
    const hand = await q.unplannedInHand(USER, HERE);
    expect(hand.map((b) => [b.id, b.words, b.estimated])).toEqual([["hero", 120_000, false], ["paged", 110_000, true]]);
    const here = (rows: { period: string; words: number | null }[]) => rows.filter((r) => r.period === HERE);
    expect(quarters[1].plannedWords).toBe(122_000 + 230_000);
    expect(sum(await q.quarterBlocks(USER, HERE)) + sum(hand)).toBe(quarters[1].plannedWords);
    expect(sum(here(await q.planRail(USER, 2026))) + sum(hand)).toBe(quarters[1].plannedWords);
    expect(sum(here(await q.planRows(USER, 2026))) + sum(hand)).toBe(quarters[1].plannedWords);
    // The three reads still answer planned books only: nothing there has no row to move.
    expect((await q.quarterBlocks(USER, HERE)).map((b) => b.id)).toEqual(["one", "two"]);
  });

  it("answers none for a book in hand that is planned, or a quarter you're not in (AC-5)", async () => {
    await inHand("hero");
    expect(await unplanned()).toEqual([["hero", 200_000]]);
    expect(await unplanned("2026")).toEqual([["hero", 200_000]]);
    for (const other of ["2026-Q1", "2026-Q3", "2027-Q2", "2027"]) expect(await unplanned(other), other).toEqual([]);
    // On deck is no plan (D-37); a quarter or a bare year anywhere is.
    await plan("hero", "on_deck", 2);
    expect(await unplanned()).toEqual([["hero", 200_000]]);
    await sql`UPDATE reading_plan SET period = '2027', ordinal = NULL WHERE book_id = 'hero'`;
    expect(await unplanned()).toEqual([]);
    await sql`UPDATE reading_plan SET period = ${HERE}, ordinal = 3 WHERE book_id = 'hero'`;
    expect(await unplanned()).toEqual([]);
  });

  it("a listen, a finished book and a removed one are none of them", async () => {
    await inHand("hero");
    expect(await unplanned()).toHaveLength(1);
    await sql`UPDATE book_status SET status = 'listening' WHERE book_id = 'hero'`;
    expect(await unplanned()).toEqual([]);
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'hero'`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'hero'`;
    expect(await unplanned()).toEqual([]);
    await sql`UPDATE books SET deleted_at = NULL WHERE id = 'hero'`;
    expect(await unplanned()).toHaveLength(1);
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-06-14', finished_on_precision = 'exact' WHERE book_id = 'hero'`;
    expect(await unplanned()).toEqual([]);
  });

  it("a book of unknown length is answered with no words and adds nothing (AC-6)", async () => {
    const before = (await q.planCapacity(USER, 2026)).quarters[1].plannedWords;
    await inHand("blank", { words: null });
    const [blank] = await q.unplannedInHand(USER, HERE);
    expect(blank).toMatchObject({ id: "blank", words: null, estimated: false });
    expect((await q.planCapacity(USER, 2026)).quarters[1].plannedWords).toBe(before);
  });
});

describe("the book in hand you didn't plan is drawn (task 5.45b, TASK-318, D-224)", () => {
  /** The dashboard's "reading" fixture: the hero's 146k with no plan row, then One, Two (read) and Three. */
  const hero = { ...book("hero", 146_000), status: "reading" as const, unplanned: true as const };
  const planned = [book("one", 92_000), book("two", 30_000, { status: "read" }), book("three", 100_000)];
  const at = (items: ReturnType<typeof layoutColumn>) => items.map((i) =>
    [i.kind === "block" ? i.book.id : i.books.map((b) => b.id).join("+"), Math.round(i.start), Math.round(i.size), i.over]);

  it("the strip is drawn against the plan or capacity, the rule at capacity, with no allowance: its words are a block's now (AC-2)", () => {
    expect(stripFrame({ plannedWords: 222_000, capacity: 300_000 })).toEqual({ scale: 300_000, rule: 1 });
    expect(stripFrame({ plannedWords: 368_000, capacity: 300_000 })).toEqual({ scale: 368_000, rule: 300_000 / 368_000 });
    expect(stripFrame({ plannedWords: 500_000, capacity: 100_000 })).toEqual({ scale: 500_000, rule: 0.2 });
    expect(stripFrame({ plannedWords: 0, capacity: 0 })).toEqual({ scale: 1, rule: 0 });
  });

  it("lays it first, the planned books after its words, and the four fill the strip to their total: no words drawn twice (AC-1, AC-2)", () => {
    const { scale } = stripFrame({ plannedWords: 368_000, capacity: 300_000 });
    const items = layoutColumn([hero, ...planned], { length: 368, scale, capacity: 300_000 });
    // 368px for 368k: a px a thousand words, so each starts where the words before it end.
    expect(at(items)).toEqual([["hero", 0, 146, false], ["one", 146, 92, false], ["two", 238, 30, false], ["three", 268, 100, true]]);
    expect(items.reduce((n, i) => n + i.size, 0)).toBeCloseTo(368, 6);
    // Three is the one the rule runs through, 32k in: plan_overage_on's running end, which starts from the hero's words.
    expect(items[3].split).toBeCloseTo(32, 6);
  });

  it("goes first whatever order it is given in, and is never over, even with the rule inside it", () => {
    const items = layoutColumn([...planned, hero], { length: 368, scale: 368_000, capacity: 100_000 });
    expect(at(items)).toEqual([["hero", 0, 146, false], ["one", 146, 92, true], ["two", 238, 30, true], ["three", 268, 100, true]]);
    expect([items[0].overSize, items[0].split]).toEqual([0, null]);
  });

  it("a small one never joins a stack of planned books, and each keeps its own 24px: it reaches down, the stack up", () => {
    const few = { ...hero, id: "few", words: 40_000 };
    const items = layoutColumn([few, book("s1", 30_000), book("s2", 30_000), book("big", 300_000)], { length: 230, scale: 1_000_000, capacity: 760_000 });
    expect(at(items).map(([id]) => id)).toEqual(["few", "s1+s2", "big"]);
    expect([items[0].lift, items[1].lift]).toEqual([1, 0]);
    expect([items[0].tight, items[1].tight, items[2].tight]).toEqual([true, true, undefined]);
  });

  it("two small ones are one stack of their own", () => {
    const two = [{ ...hero, id: "u1", words: 40_000 }, { ...hero, id: "u2", words: 44_000 }];
    const items = layoutColumn([...two, book("one", 200_000)], { length: 230, scale: 1_000_000, capacity: 760_000 });
    expect(at(items).map(([id]) => id)).toEqual(["u1+u2", "one"]);
    expect(items[0]).toMatchObject({ kind: "stack", count: 2, words: 84_000, over: false });
  });

  it("more than a column of it is clipped, and the planned books fold into the 24px left at the top", () => {
    const vast = { ...hero, id: "vast", words: 1_400_000 };
    const alone = layoutColumn([vast], { length: 230, scale: 1_000_000, capacity: 760_000 });
    expect(at(alone)).toEqual([["vast", 0, 230, false]]);
    const items = layoutColumn([vast, ...planned], { length: 230, scale: 1_000_000, capacity: 760_000 });
    expect(at(items)).toEqual([["vast", 0, 206, false], ["one+two+three", 206, 24, true]]);
    expect(items[1]).toMatchObject({ kind: "stack", fold: true, count: 3, words: 222_000 });
    // One planned book alone keeps its own block, as past any column's top (D-138).
    expect(layoutColumn([vast, planned[0]], { length: 230, scale: 1_000_000, capacity: 760_000 })[1]).toMatchObject({ kind: "block", start: 206, size: 24 });
  });

  it("only one with words left is drawn: an unknown length or nothing left takes no room (AC-5)", () => {
    const row = (id: string, words: number | null) => ({ id, title: id, words, estimated: false, period: "2026-Q2" });
    expect(handBlocks([row("a", 5_000), row("blank", null), row("done", 0)])).toEqual([
      { id: "a", title: "a", words: 5_000, estimated: false, period: "2026-Q2", genres: [], status: "reading", unplanned: true },
    ]);
  });

  it("past the column's top the planned books are over only by what passes capacity, which can be above 1000k", () => {
    const long = { ...hero, words: 1_100_000 };
    const top = (capacity: number, words: number) => layoutColumn([long, book("p", words)], { length: 230, scale: 1_000_000, capacity })[1];
    // 1.2M of 1.5M fits: no hatch, whatever the column can draw.
    expect(top(1_500_000, 100_000)).toMatchObject({ kind: "block", size: 24, over: false, overSize: 0, split: null });
    // 1.5M of 1.2M: the last 300k of its 400k are past the rule, so three quarters of its 24px are.
    expect(top(1_200_000, 400_000)).toMatchObject({ size: 24, over: true, overSize: 18, split: 6 });
    expect(top(760_000, 100_000)).toMatchObject({ size: 24, over: true, overSize: 24, split: null });
  });

  it("says in its name that it isn't planned, and that its words are what is left (AC-6)", () => {
    expect(railName({ ...hero, title: "Hero", period: "2026-Q4" })).toBe("Hero, 146k words left, not planned, Q4 2026");
    expect(railName({ ...hero, title: "Hero", period: "2026-Q4", estimated: true })).toBe("Hero, 146k words left, estimated, not planned, Q4 2026");
    expect(stackName([hero, { ...hero, id: "h2", words: 40_000 }])).toBe("2 books in hand, not planned, 186k words left");
    expect(stackName(planned)).toBe("3 books, 222k words");
  });
});

describe("the strip's tiny stacks", () => {
  it("a stack drawn under 24px has no chip: it would cover its neighbour's label, so its name carries the count", async () => {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const cap = {
      period: "2027-Q1", year: 2027, quarter: 1, capacity: 760_000, plannedWords: 190_000, statedWords: 190_000, estimatedWords: 0,
      books: 4, readBooks: 0, unknownBooks: 0, load: 0.25, estimatedShare: 0,
    };
    const window = new Window();
    // Two 8k books are 3px each of 296 at 760k: one 6px stack beside a 91k block.
    window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, {
      axis: "row", year: 2027, quarters: [cap],
      books: [book("a", 91_000), book("s1", 8_000), book("s2", 8_000), book("z", 83_000)],
    }));
    const stack = window.document.querySelector("button.stack");
    expect(stack?.getAttribute("aria-label")).toBe("2 books, 16k words");
    expect(stack?.querySelector(".ql")).toBeNull();
    expect(window.document.querySelector(".qnote")).toBeNull();
    expect(stack?.hasAttribute("aria-disabled")).toBe(false);
  });
});

describe("a stack in the markup (AC-3)", () => {
  it("is one button that says how many books and words it holds, and a lone small block stays its own button", async () => {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const cap = (period: string, quarter: number | null, planned: number) => ({
      period, year: 2027, quarter, capacity: 760_000, plannedWords: planned, statedWords: planned, estimatedWords: 0,
      books: 0, readBooks: 0, unknownBooks: 0, load: planned / 760_000, estimatedShare: 0,
    });
    const quarters = [1, 2, 3, 4].map((n) => cap(`2027-Q${n}`, n, n === 1 ? 500_000 : 0));
    const small = (id: string, words: number) => book(id, words, { title: `Small ${id}` });
    const books = [book("big", 300_000), small("s1", 30_000), small("s2", 30_000), small("s3", 24_000), book("big2", 100_000 + 20_000), small("lone", 30_000)];
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, { year: 2027, books, quarters }));
    const stack = window.document.querySelector("button.qb.stack");
    expect(stack?.getAttribute("type")).toBe("button");
    // Task 2.3: it opens the list sheet, so it is not disabled and the legend gives no reason for it.
    expect(stack?.hasAttribute("aria-disabled")).toBe(false);
    expect(stack?.hasAttribute("aria-describedby")).toBe(false);
    expect(window.document.querySelector(".qlegend")?.textContent).not.toContain("plan editor");
    expect(window.document.querySelectorAll("form")).toHaveLength(0);
    expect(window.document.querySelectorAll("[aria-disabled]")).toHaveLength(0);
    expect(stack?.getAttribute("aria-label")).toBe("+3 · 84k, 3 books, 84k words");
    expect(stack?.querySelector(".ql")?.textContent).toBe("+3 · 84k");
    // The three small books are in the stack and have no button of their own; the lone one keeps its own.
    expect(window.document.querySelector('[data-book="s1"]')).toBeNull();
    expect(window.document.querySelector('[data-book="lone"]')?.getAttribute("aria-label")).toBe("Small lone, 30k words, Q1 2027");
    // A block's title and its words are read as two words, not run together (6.86).
    expect(window.document.querySelector('[data-book="big"] .qt + .ql')).not.toBeNull();
    expect(window.document.querySelector('[data-book="big"]')?.textContent).toBe("BIG 300k");
  });
});

describe("each column against its own quarter's capacity", () => {
  it("hatches a later quarter's book past that quarter's rule, and none a smaller Q1 would have hatched", async () => {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const capacities = [300_000, 800_000, 200_000, 500_000];
    const quarters = capacities.map((capacity, n) => ({
      period: `2027-Q${n + 1}`, year: 2027, quarter: n + 1, capacity, plannedWords: 400_000, statedWords: 400_000, estimatedWords: 0,
      books: 2, readBooks: 0, unknownBooks: 0, load: 400_000 / capacity, estimatedShare: 0,
    }));
    // The same 250k and 150k in each: past Q1's 300k and Q3's 200k, within Q2's 800k and Q4's 500k.
    const books = [1, 2, 3, 4].flatMap((n) => [
      book(`first${n}`, 250_000, { period: `2027-Q${n}` }), book(`second${n}`, 150_000, { period: `2027-Q${n}` }),
    ]);
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, { year: 2027, books, quarters }));
    expect([...window.document.querySelectorAll(".qb.over")].map((b) => b.getAttribute("data-book")))
      .toEqual(["second1", "first3", "second3"]);
  });
});

describe("the drag's readout (task 2.10, 2 of 2; Plan Rail Spec A4.4)", () => {
  const moving = book("m", 118_000, { period: "2027-Q2" });
  const q3 = { period: "2027-Q3", quarter: 3, plannedWords: 415_000, capacity: 760_000 };

  it("a quarter reads its name, the book's words, its total after and its capacity, from the quarter's own figures", () => {
    expect(dropReadout(moving, q3)).toBe("Q3 +118k → 533k / 760k");
  });

  it("a quarter the drop would put over capacity reads the same way: the total after is past the capacity", () => {
    expect(dropReadout(moving, { ...q3, plannedWords: 700_000 })).toBe("Q3 +118k → 818k / 760k");
  });

  it("the fifth lane counts against no capacity: its year, the words and the lane's total after", () => {
    expect(dropReadout(moving, { period: "2027", quarter: null, plannedWords: 1_182_000, capacity: null })).toBe("2027 +118k → 1.3M");
  });

  it("the book's own quarter takes nothing: it says the book is already there", () => {
    expect(dropReadout(moving, { ...q3, period: "2027-Q2", quarter: 2 })).toBe("Q2 · already here");
  });

  it("a quarter not open yet takes no drop: it says when it opens, no total after (task 5.34, TASK-211)", () => {
    expect(dropReadout(moving, { ...q3, opensOn: "2027-06-17" })).toBe("Q3 opens 17 Jun");
    expect(dropReadout(moving, { ...q3, opensOn: null })).toBe("Q3 +118k → 533k / 760k");
  });
});

describe("the rail stays out of every skeleton route's bundle (task 2.3; Lighthouse)", () => {
  // PlanRail is a client component now (it owns the sheets). Skeleton is on every route's loading boundary:
  // importing the legend from PlanRail put the whole rail into each of those bundles, +5.7 KB and a request.
  it("draws the legend from a module that is not a client component, and Skeleton imports nothing from PlanRail", () => {
    const skeleton = readFileSync("src/components/Skeleton.tsx", "utf8");
    expect(skeleton).not.toMatch(/from\s+["']@\/components\/PlanRail["']/);
    expect(skeleton).toMatch(/from\s+["']@\/components\/RailLegend["']/);
    expect(readFileSync("src/components/RailLegend.tsx", "utf8")).not.toMatch(/^\s*["']use client["']/m);
    // And the rail itself is the client component that owns the sheets.
    expect(readFileSync("src/components/PlanRail.tsx", "utf8")).toMatch(/^"use client";/);
  });
});

describe("a year accepted as a stretch year (task 2.7, 2 of 2; Plan Rail Spec A4.2)", () => {
  it("decides fits, over or settled from the year's words, its capacity and the figure accepted", () => {
    const year = { plannedWords: 3_585_000, capacity: 3_038_625 };
    expect(decisionState({ ...year, plannedWords: 3_038_625 }, null)).toBe("fits");
    // An acceptance left behind on a year back under capacity reads fits, not settled.
    expect(decisionState({ ...year, plannedWords: 3_000_000 }, 3_585_000)).toBe("fits");
    expect(decisionState(year, null)).toBe("over");
    expect(decisionState(year, 3_585_000)).toBe("settled");
    expect(decisionState(year, 3_584_999)).toBe("over");
  });

  it("evens out by each book's midpoint: the order kept, the quarters never out of sequence, the count unchanged", () => {
    const words = [400, 300, 200, 100, 700, 150, 500, 400, 300].map((k) => k * 1000);
    const quarters = evenQuarters(words);
    expect(quarters).toHaveLength(words.length);
    // Never a step back: a book ahead of another is never put in a later quarter than it.
    expect(quarters.every((n, i) => i === 0 || n >= quarters[i - 1])).toBe(true);
    // 3,050k across four: 762.5k each. Midpoints 200, 550, 800, 950, 1350, 1775, 2100, 2550, 2900.
    expect(quarters).toEqual([1, 1, 2, 2, 2, 3, 3, 4, 4]);
    expect(evenQuarters([0, 0])).toEqual([1, 1]);
  });

  it("evens out around the words fixed in one quarter: the planned books fill what is left of an even share (task 5.45b)", () => {
    const words = [400, 100, 100, 180, 220].map((k) => k * 1000);
    // 1,000k alone: 250k a quarter.
    expect(evenQuarters(words)).toEqual([1, 2, 3, 3, 4]);
    // 200k fixed in Q2 makes 1,200k, 300k a quarter: Q2 has room for 100k, and no midpoint falls in it.
    expect(evenQuarters(words, [{ quarter: 2, words: 200_000 }])).toEqual([1, 3, 3, 3, 4]);
    // Nothing fixed is the rule as it was, and so is a book of unknown words (0).
    expect(evenQuarters(words, [])).toEqual(evenQuarters(words));
    expect(evenQuarters(words, [{ quarter: 2, words: 0 }])).toEqual(evenQuarters(words));
  });

  it("a book bigger than an even share has its quarter to itself, and the other three share the rest in order", () => {
    // 600k planned and 900k fixed: 375k a quarter, so the fixed quarter is full and the others take 200k each.
    const words = [100, 100, 100, 100, 100, 100].map((k) => k * 1000);
    expect(evenQuarters(words, [{ quarter: 1, words: 900_000 }])).toEqual([2, 2, 3, 3, 4, 4]);
    expect(evenQuarters(words, [{ quarter: 2, words: 900_000 }])).toEqual([1, 1, 3, 3, 4, 4]);
    expect(evenQuarters(words, [{ quarter: 4, words: 900_000 }])).toEqual([1, 1, 2, 2, 3, 3]);
    expect(evenQuarters([0, 0], [{ quarter: 2, words: 900_000 }])).toEqual([1, 1]);
  });

  it("only the quarter you're in and the later ones share out, and two full quarters are both left alone (task 5.68)", () => {
    const words = [100, 100, 100, 100].map((k) => k * 1000);
    expect(evenQuarters(words, [], 3)).toEqual([3, 3, 4, 4]);
    expect(evenQuarters(words, [], 4)).toEqual([4, 4, 4, 4]);
    expect(evenQuarters([0, 0], [], 3)).toEqual([3, 3]);
    // Q2 is over the first share (325k), and without it Q3 is over the next (250k): Q1 and Q4 take 200k each.
    expect(evenQuarters(words, [{ quarter: 2, words: 550_000 }, { quarter: 3, words: 350_000 }])).toEqual([1, 1, 4, 4]);
    // Two holds in one quarter count together.
    expect(evenQuarters(words, [{ quarter: 3, words: 100_000 }, { quarter: 3, words: 100_000 }], 3)).toEqual([3, 4, 4, 4]);
  });

  it("which of a year's quarters Even out touches: from the one you're in, all of a later year, none of one that is over", () => {
    expect(["2026-01-01", "2026-03-31", "2026-09-20", "2026-12-31"].map((d) => firstQuarterOf(2026, d))).toEqual([1, 1, 3, 4]);
    expect([firstQuarterOf(2027, "2026-12-31"), firstQuarterOf(2025, "2026-01-01")]).toEqual([1, 5]);
  });

  it("evenOut leaves a finished book and a quarter already over as they are, and evens the rest around them (task 5.68)", () => {
    const row = (quarter: number, k: number, done = false) => ({ quarter, words: k * 1000, done });
    // Q1's unread book stays; Q3's finished 100k counts to its share: 500k over Q3 and Q4 is 250k each.
    expect(evenOut([row(1, 100), row(3, 100, true), row(3, 100), row(3, 100), row(3, 200)], 3)).toEqual([1, 3, 3, 4, 4]);
    // A year that is over, or with nothing of known length to move, is left as it is.
    expect(evenOut([row(1, 100), row(2, 300)], 5)).toEqual([1, 2]);
    expect(evenOut([row(3, 0), row(4, 0), row(3, 100, true)], 3)).toEqual([3, 4, 3]);
  });

  it("says the day it was accepted as Eastern's day and month, the year added outside this one", () => {
    const now = new Date("2027-11-13T12:00:00Z");
    expect(acceptedDay("2027-09-14T15:00:00.000Z", now)).toBe("14 Sep");
    // 02:00 UTC on the 15th is still the 14th in New York.
    expect(acceptedDay("2027-09-15T02:00:00.000Z", now)).toBe("14 Sep");
    expect(acceptedDay("2026-09-14T15:00:00.000Z", now)).toBe("14 Sep 2026");
  });

  it("marks the rail settled, greys its overage badges and keys the grey hatch as over, accepted (settled)", async () => {
    const { default: PlanRail } = await import("../src/components/PlanRail");
    const books = await q.planRail(USER, 2027);
    const { quarters } = await q.planCapacity(USER, 2027);
    const render = (settled: boolean) => {
      const window = new Window();
      window.document.body.innerHTML = renderToStaticMarkup(createElement(PlanRail, { year: 2027, books, quarters, settled }));
      return window.document;
    };
    const held = render(false);
    const settled = render(true);
    // The overage is still drawn: the same blocks are over, with the same hatch layers.
    expect(ids(settled, "button.qb.over")).toEqual(ids(held, "button.qb.over"));
    expect(settled.querySelectorAll(".ov")).toHaveLength(held.querySelectorAll(".ov").length);
    expect(held.querySelector(".planrail")?.hasAttribute("data-settled")).toBe(false);
    expect(settled.querySelector(".planrail")?.getAttribute("data-settled")).toBe("true");
    // Q1's footer still says the overage, in grey: no amber badge left on a settled rail's quarters.
    const foot = (doc: Doc) => [...doc.querySelectorAll('.qcol[data-period="2027-Q1"] .qfoot .bdg')].map((b) => b.className);
    expect(foot(held)).toEqual(["bdg bl phone", "bdg bl desk"]);
    expect(foot(settled)).toEqual(["bdg dn phone", "bdg dn desk"]);
    expect(settled.querySelector(".qlegend")?.textContent).toContain("over, accepted (settled)");
    expect(settled.querySelector(".qlegend")?.textContent).not.toContain("over the limit");
    expect(settled.querySelector(".lg.ovr")?.className).toBe("lg ovr settled");
    expect(held.querySelector(".qlegend")?.textContent).toContain("over the limit");
    expect(held.querySelector(".qlegend")?.textContent).toContain("combined when small, or folded past the top");
  });

  it("marks the dashboard's strip settled and turns its figure grey (the strip is the same rail, M-07)", async () => {
    const { default: QuarterStrip } = await import("../src/components/QuarterStrip");
    const blocks = await q.quarterBlocks(USER, "2027-Q1");
    const { quarters } = await q.planCapacity(USER, 2027);
    const render = (settled: boolean) => {
      const window = new Window();
      window.document.body.innerHTML = renderToStaticMarkup(createElement(QuarterStrip, { cap: quarters[0], blocks, inHand: null, settled }));
      return window.document;
    };
    const held = render(false);
    const settled = render(true);
    expect(held.querySelector(".qfig")?.className).toBe("qfig over");
    expect(held.querySelector(".qfig .bdg")?.className).toBe("bdg bl");
    expect(settled.querySelector(".planrail.strip")?.getAttribute("data-settled")).toBe("true");
    expect(settled.querySelector(".qfig")?.className).toBe("qfig");
    expect(settled.querySelector(".qfig .bdg")?.className).toBe("bdg dn");
    expect(settled.querySelector(".planrail.strip")?.getAttribute("aria-label")).toMatch(/over, accepted as a stretch year$/);
    expect(settled.querySelectorAll(".ov").length).toBe(held.querySelectorAll(".ov").length);
  });
});