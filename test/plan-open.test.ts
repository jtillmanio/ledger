// Task 5.34, part 1 of 4 (TASK-209, D-210): which quarters are open, pure. The quarter today is in is
// open; the next opens N weeks before its first day (the Eastern day, D-67); every later one is closed.
// A bare year and On deck are always open. The writes that keep to it are test/plan-closed-writes.test.ts.
import { describe, expect, it } from "vitest";
import {
  closedReason, closedUntil, DEFAULT_PLAN_OPENS_WEEKS, refusal, isQuarterOpen, openQuarter, opensLabel, PLAN_OPENS_BOUNDS, quarterOpensOn,
} from "../src/lib/plan-open";

describe("the Check's dates (AC-1)", () => {
  it("with N = 2 and today 2026-12-01, 2026-Q4 is open and 2027-Q1 is closed, opening 2026-12-18", () => {
    expect(isQuarterOpen("2026-Q4", "2026-12-01", 2)).toBe(true);
    expect(isQuarterOpen("2027-Q1", "2026-12-01", 2)).toBe(false);
    expect(quarterOpensOn("2027-Q1", 2)).toBe("2026-12-18");
  });

  it("on 2026-12-18, 2027-Q1 is open and 2027-Q2 is not", () => {
    expect(isQuarterOpen("2027-Q1", "2026-12-18", 2)).toBe(true);
    expect(isQuarterOpen("2027-Q2", "2026-12-18", 2)).toBe(false);
    // The day before it opens, it is still closed.
    expect(isQuarterOpen("2027-Q1", "2026-12-17", 2)).toBe(false);
  });

  it("with N = 0, 2027-Q1 opens 2027-01-01", () => {
    expect(quarterOpensOn("2027-Q1", 0)).toBe("2027-01-01");
    expect(isQuarterOpen("2027-Q1", "2026-12-31", 0)).toBe(false);
    expect(isQuarterOpen("2027-Q1", "2027-01-01", 0)).toBe(true);
  });
});

describe("the quarter you plan (5.63, TASK-305)", () => {
  it("is the one you're in until the next opens, then the next, across a year's end too", () => {
    expect(openQuarter("2026-12-17", 2)).toBe("2026-Q4");
    expect(openQuarter("2026-12-18", 2)).toBe("2027-Q1");
    expect(openQuarter("2027-01-01", 2)).toBe("2027-Q1");
    expect(openQuarter("2026-12-31", 0)).toBe("2026-Q4");
  });
});

describe("the rule (AC-2)", () => {
  it("with N = 2, 2027-Q2 opens 2027-03-18 and 2028-Q1 opens 2027-12-18", () => {
    expect(quarterOpensOn("2027-Q2", 2)).toBe("2027-03-18");
    expect(quarterOpensOn("2028-Q1", 2)).toBe("2027-12-18");
  });

  it("with today 2027-03-17 2027-Q2 is closed; with today 2027-03-18 it is open and 2027-Q3 is not", () => {
    expect(isQuarterOpen("2027-Q2", "2027-03-17", 2)).toBe(false);
    expect(isQuarterOpen("2027-Q2", "2027-03-18", 2)).toBe(true);
    expect(isQuarterOpen("2027-Q3", "2027-03-18", 2)).toBe(false);
  });

  it("with N = 12 and today 2026-10-09, 2027-Q1 is open, and 2027-Q2 still is not", () => {
    expect(isQuarterOpen("2027-Q1", "2026-10-09", 12)).toBe(true);
    expect(isQuarterOpen("2027-Q1", "2026-10-08", 12)).toBe(false);
    expect(isQuarterOpen("2027-Q2", "2026-12-31", 12)).toBe(false);
  });

  it("the quarter today is in is open for every N from 0 to 12, on its first and its last day", () => {
    const days: [string, string][] = [
      ["2026-Q4", "2026-10-01"], ["2026-Q4", "2026-12-31"], ["2027-Q1", "2027-01-01"], ["2027-Q1", "2027-03-31"],
      ["2028-Q1", "2028-02-29"], ["2027-Q3", "2027-07-01"],
    ];
    for (let n = PLAN_OPENS_BOUNDS.min; n <= PLAN_OPENS_BOUNDS.max; n++) {
      for (const [period, day] of days) expect(isQuarterOpen(period, day, n), `${period} on ${day}, N = ${n}`).toBe(true);
    }
  });

  it("only the quarter you're in and the next can be open: the one after next is closed for every N", () => {
    for (let n = PLAN_OPENS_BOUNDS.min; n <= PLAN_OPENS_BOUNDS.max; n++) {
      // 2027-Q1 is the shortest quarter (90 days); its last day is as close as the quarter after next ever gets.
      expect(isQuarterOpen("2027-Q3", "2027-03-31", n), `N = ${n}`).toBe(false);
      expect(isQuarterOpen("2027-Q2", "2026-12-31", n), `N = ${n}`).toBe(false);
    }
  });

  it("a bare year and On deck are always open; a quarter already over stays open", () => {
    expect(isQuarterOpen("2030", "2026-12-01", 2)).toBe(true);
    expect(isQuarterOpen("on_deck", "2026-12-01", 2)).toBe(true);
    expect(isQuarterOpen("2026-Q1", "2026-12-01", 2)).toBe(true);
  });
});

describe("the setting and the reason", () => {
  it("defaults to 2 weeks, bounded 0 to 12", () => {
    expect(DEFAULT_PLAN_OPENS_WEEKS).toBe(2);
    expect(PLAN_OPENS_BOUNDS).toEqual({ min: 0, max: 12, step: 1 });
  });

  it("names the day a quarter opens, as the chip will: 18 Dec, 1 Jan", () => {
    expect(opensLabel("2026-12-18")).toBe("18 Dec");
    expect(opensLabel("2027-01-01")).toBe("1 Jan");
    expect(closedReason("2027-Q2", "2027-03-18")).toBe("Q2 2027 opens 18 Mar.");
  });
});

describe("closedUntil: what the screens draw (task 5.34, TASK-211)", () => {
  it("answers the day a closed quarter opens, and null once it is open", () => {
    // N = 2, today 2026-12-18: 2027-Q1 has just opened; Q2-Q4 are closed until their days.
    expect(closedUntil("2026-Q4", "2026-12-18", 2)).toBeNull();
    expect(closedUntil("2027-Q1", "2026-12-18", 2)).toBeNull();
    expect(closedUntil("2027-Q2", "2026-12-18", 2)).toBe("2027-03-18");
    expect(closedUntil("2027-Q3", "2026-12-18", 2)).toBe("2027-06-17");
    expect(closedUntil("2027-Q4", "2026-12-18", 2)).toBe("2027-09-17");
    // N = 0: 2027-Q1 opens on its first day.
    expect(closedUntil("2027-Q1", "2026-12-18", 0)).toBe("2027-01-01");
  });

  it("a bare year, On deck, Someday and a quarter already over are never closed", () => {
    for (const period of ["2027", "on_deck", "someday", "2026-Q1"]) expect(closedUntil(period, "2026-12-18", 2), period).toBeNull();
  });
});

describe("refusal: what a screen says when a write is refused (TASK-211)", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("a closed quarter's 409 says the server's reason", async () => {
    expect(await refusal(json(409, { error: "Q2 2027 opens 18 Mar.", reason: "closed", period: "2027-Q2", opensOn: "2027-03-18" }), "Couldn't move it."))
      .toBe("Q2 2027 opens 18 Mar.");
  });

  it("anything else keeps the screen's own line", async () => {
    expect(await refusal(json(500, { error: "boom" }), "Couldn't move it.")).toBe("Couldn't move it.");
    expect(await refusal(json(409, { error: "Couldn't undo." }), "Couldn't move it.")).toBe("Couldn't move it.");
    expect(await refusal(new Response("not json", { status: 409 }), "Couldn't place it.")).toBe("Couldn't place it.");
  });
});
