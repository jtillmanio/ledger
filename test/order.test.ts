// Task 6.76 (TASK-363; AR-4, D-282): the one rule for moving an item in a list you order by hand. Pure, so no
// database: test/list-moves.test.ts proves the two shelves and a quarter use it.
import { describe, expect, it } from "vitest";
import { moveTo } from "@/lib/order";

const LIST = ["a", "b", "c", "d"];

describe("moveTo", () => {
  it.each([
    ["to the first place", "c", 1, ["c", "a", "b", "d"]],
    ["to the last place", "b", 4, ["a", "c", "d", "b"]],
    ["up, before the item now at that place", "d", 2, ["a", "d", "b", "c"]],
    ["down, after the item now at that place", "a", 3, ["b", "c", "a", "d"]],
    ["to the place it has", "b", 2, ["a", "b", "c", "d"]],
  ])("%s", (_name, id, place, after) => {
    expect(moveTo(LIST, id, place)).toEqual(after);
  });

  it.each([
    ["0 is the first place", 0, ["b", "a", "c", "d"]],
    ["a negative place is the first", -3, ["b", "a", "c", "d"]],
    ["past the end is the last place", 99, ["a", "c", "d", "b"]],
    ["one past the end is the last place", 5, ["a", "c", "d", "b"]],
    ["a fraction is cut to its whole number", 3.9, ["a", "c", "b", "d"]],
  ])("out of range: %s", (_name, place, after) => {
    expect(moveTo(LIST, "b", place)).toEqual(after);
  });

  it("an item that isn't in the list has no move, even one named live", () => {
    expect(moveTo(LIST, "x", 1)).toBeNull();
    expect(moveTo(LIST, "x", 1, new Set(["a", "x"]))).toBeNull();
    expect(moveTo([], "a", 1)).toBeNull();
  });

  it("a removed item can't be moved", () => {
    expect(moveTo(LIST, "b", 1, new Set(["a", "c", "d"]))).toBeNull();
  });

  it("a list of one stays as it is, wherever it is sent", () => {
    for (const place of [0, 1, 7]) expect(moveTo(["a"], "a", place)).toEqual(["a"]);
  });

  it("leaves the order it was given alone", () => {
    const order = [...LIST];
    moveTo(order, "d", 1);
    expect(order).toEqual(LIST);
  });

  // b and d are removed: the places are a 1, c 2, e 3.
  describe("with removed items, the place counts the live ones and a removed one keeps its neighbours", () => {
    const order = ["a", "b", "c", "d", "e"];
    const live = new Set(["a", "c", "e"]);
    it.each([
      ["e to 2 goes just before c, after the removed b", "e", 2, ["a", "b", "e", "c", "d"]],
      ["e to 1 goes before a", "e", 1, ["e", "a", "b", "c", "d"]],
      ["a to 2 goes before e, after the removed d", "a", 2, ["b", "c", "d", "a", "e"]],
      ["a to 3 goes after e", "a", 3, ["b", "c", "d", "e", "a"]],
      ["past the end counts the live ones too", "a", 5, ["b", "c", "d", "e", "a"]],
    ])("%s", (_name, id, place, after) => {
      expect(moveTo(order, id, place, live)).toEqual(after);
    });

    it("the last place is just after the last live item, before removed ones at the end", () => {
      expect(moveTo(["a", "c", "d"], "a", 2, new Set(["a", "c"]))).toEqual(["c", "a", "d"]);
    });

    it("the only live item stays where it is among the removed ones", () => {
      for (const place of [0, 1, 9]) expect(moveTo(["b", "a", "d"], "a", place, new Set(["a"]))).toEqual(["b", "a", "d"]);
    });
  });
});
