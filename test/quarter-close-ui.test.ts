// Task 5.35, part 2 of 2 (TASK-214; D-210): what the review's line, the folded plan line and the carried toast say.
import { describe, expect, it } from "vitest";
import { carriedLine, closeLine, folds, leftFrom } from "../src/lib/quarter-close";

describe("the review's words", () => {
  it("reads the line as a plain fact, singular for one", () => {
    expect(closeLine({ quarter: "2026-Q4", left: 3 })).toBe("Close Q4 2026: 3 books left");
    expect(closeLine({ quarter: "2026-Q4", left: 1 })).toBe("Close Q4 2026: 1 book left");
  });

  it("says how many are left from which quarter", () => {
    expect(leftFrom({ quarter: "2026-Q4", left: 2 })).toBe("2 left from Q4");
  });

  it("names the carry by the quarter it went into", () => {
    expect(carriedLine(2, "2027-Q1")).toBe("2 books carried into Q1 2027");
    expect(carriedLine(1, "2027-Q3")).toBe("1 book carried into Q3 2027");
  });
});

describe("folding the review into the plan step", () => {
  const due = { into: "2027-Q1", due: true };
  it("folds when the plan is due for the quarter the books move into", () => {
    expect(folds("2027-Q1", due)).toBe(true);
  });
  it("stays apart when the plan is due for another quarter, or the review is not due, or no plan is", () => {
    expect(folds("2027-Q2", due)).toBe(false);
    expect(folds("2027-Q1", { into: "2027-Q1", due: false })).toBe(false);
    expect(folds(null, due)).toBe(false);
  });
});
