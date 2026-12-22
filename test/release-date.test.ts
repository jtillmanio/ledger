// Task 5.57, 2 of 3 (TASK-292, D-252): the day an add to Coming out sends for a book, where it came from, and
// how it reads. Pure rules (src/lib/release-date.ts); the screen is test/add-book-sheet.test.tsx.
import { describe, expect, it } from "vitest";
import { releaseOf, releaseWords } from "../src/lib/release-date";

const THEIRS = "2027-05-04";
const NOW = new Date("2026-12-22T17:00:00Z");

describe("the day an add sends", () => {
  it("is Hardcover's until you choose, and yours once it differs", () => {
    expect(releaseOf(undefined, THEIRS)).toEqual({ date: THEIRS, source: "hardcover" });
    expect(releaseOf({ date: "2027-06-01", none: false }, THEIRS)).toEqual({ date: "2027-06-01", source: "hand" });
    expect(releaseOf({ date: THEIRS, none: false }, THEIRS)).toEqual({ date: THEIRS, source: "hardcover" });
    expect(releaseOf({ date: THEIRS, none: false })).toEqual({ date: THEIRS, source: "hand" });
  });

  it("is null only for No date yet; with neither, or a day that isn't one, there is none to send", () => {
    expect(releaseOf({ date: "", none: true }, THEIRS)).toEqual({ date: null });
    expect(releaseOf(undefined)).toBeUndefined();
    expect(releaseOf({ date: "", none: false }, THEIRS)).toBeUndefined();
    expect(releaseOf({ date: "2027-02-30", none: false })).toBeUndefined();
  });
});

describe("how it reads", () => {
  const theirs = (date: string) => releaseWords({ date, source: "hardcover" }, NOW);

  it("says Out, or Out since once the day has come", () => {
    expect(theirs(THEIRS)).toBe("Out 4 May 2027");
    expect(theirs("2026-12-23")).toBe("Out 23 Dec");
    expect(theirs("2026-12-22")).toBe("Out since 22 Dec");
    expect(theirs("2025-05-04")).toBe("Out since 4 May 2025");
    expect(releaseWords({ date: null }, NOW)).toBe("No date yet");
  });

  it("a 1 January or 31 December from Hardcover is its year alone; one you typed is that day", () => {
    expect(theirs("2027-01-01")).toBe("Out 2027");
    expect(theirs("2026-12-31")).toBe("Out 2026");
    expect(theirs("2026-01-01")).toBe("Out 2026");
    expect(theirs("2025-01-01")).toBe("Out since 2025");
    expect(releaseWords({ date: "2027-01-01", source: "hand" }, NOW)).toBe("Out 1 Jan 2027");
  });
});
