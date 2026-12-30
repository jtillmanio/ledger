// Task 5.55 (TASK-287, D-250): what *Select all* checks, per destination, and
// one choice per book however it was found. Pure rules (src/lib/book-choice.ts);
// the screen is test/add-book-sheet.test.tsx.
import { describe, expect, it } from "vitest";
import type { LibraryMatch } from "../src/db/book-add-queries";
import type { Target } from "../src/lib/book-add";
import { chosenOf, hadWords, hasAlready, selectable, renamed, renamedChoice } from "../src/lib/book-choice";

const mine = (over: Partial<LibraryMatch> = {}): LibraryMatch =>
  ({ id: "b", title: "B", status: null, owned: [], wanted: [], shelves: [], planned: false, releasing: false, ...over });

const PAPER: Target = { kind: "owned", format: "physical" };
const WANT: Target = { kind: "want", format: "audio" };
const SHELF: Target = { kind: "shelf", shelfId: "cosmere", name: "Cosmere" };

describe("what the destination already has", () => {
  it.each<[string, Target, Partial<LibraryMatch>, boolean]>([
    ["a format you own is had", PAPER, { owned: ["physical"] }, true],
    ["the other format is not", PAPER, { owned: ["audio", "ebook"], status: "read" }, false],
    ["a wanted copy is not an owned one", PAPER, { wanted: ["physical"] }, false],
    ["an owned format is not wanted", WANT, { owned: ["audio"] }, true],
    ["a wanted copy is had", WANT, { wanted: ["audio"] }, true],
    ["the other format's wish is not", WANT, { wanted: ["physical"] }, false],
    ["on that shelf", SHELF, { shelves: ["x", "cosmere"] }, true],
    ["on another shelf", SHELF, { shelves: ["x"], status: "read" }, false],
    ["Someday: a status", { kind: "someday" }, { status: "read" }, true],
    ["Someday: Unlisted moves", { kind: "someday" }, { status: "unlisted" }, false],
    ["Someday: Parked moves", { kind: "someday" }, { status: "parked" }, false],
    ["Someday: no status", { kind: "someday" }, {}, false],
    ["On deck: reading", { kind: "on_deck" }, { status: "reading" }, true],
    ["On deck: To read moves", { kind: "on_deck" }, { status: "to_read" }, false],
    ["a quarter: planned already", { kind: "period", period: "2027-Q1" }, { status: "to_read", planned: true }, true],
    ["a year: Parked moves", { kind: "period", period: "2027" }, { status: "parked" }, false],
    ["a year: Read stays", { kind: "period", period: "2027" }, { status: "read" }, true],
    ["Coming out: any status", { kind: "release" }, { status: "to_read" }, true],
    ["Coming out: on it already", { kind: "release" }, { releasing: true }, true],
    ["Coming out: none", { kind: "release" }, {}, false],
    ["a new shelf has nothing", { kind: "new_shelf", name: "N" }, { owned: ["physical"], status: "read", shelves: ["x"] }, false],
  ])("%s", (_, target, library, had) => {
    expect(hasAlready(target, mine(library))).toBe(had);
  });

  it("a book you don't have is never had", () => {
    expect(hasAlready(PAPER, null)).toBe(false);
  });

  it("says why in the destination's words", () => {
    expect([PAPER, WANT, SHELF, { kind: "someday" } as Target].map(hadWords))
      .toEqual(["already owned", "already owned or wanted", "already on Cosmere", "already listed"]);
  });
});

describe("Select all", () => {
  const books = [
    { name: "owned", year: 1990, library: mine({ owned: ["physical"] }) },
    { name: "mine", year: 1991, library: mine() },
    { name: "new", year: null, library: null },
    { name: "this year", year: 2026, library: null },
    { name: "announced", year: 2031, library: null },
  ];

  it("leaves out what you own and, for a copy, what isn't out yet, and counts each", () => {
    const got = selectable(books, PAPER, 2026);
    expect(got.picks.map((b) => b.name)).toEqual(["mine", "new", "this year"]);
    expect([got.had, got.unreleased]).toEqual([1, 1]);
  });

  it("a book not out yet can be planned, wanted or waited for", () => {
    for (const target of [{ kind: "someday" }, WANT, { kind: "release" }] as Target[]) {
      expect(selectable(books, target, 2026).picks.map((b) => b.name)).toContain("announced");
      expect(selectable(books, target, 2026).unreleased).toBe(0);
    }
  });
});

describe("one book, one choice", () => {
  const listed = {
    hardcoverId: 7, title: "T", subtitle: "S", authors: ["A", "B"], authorIds: [1, 2], series: "Cycle", seriesId: 3,
    position: 2, year: 2001, releaseDate: null, pages: 300, coverUrl: null,
  };

  it("a book you have is keyed by its library id, from a search or a list", () => {
    expect(chosenOf({ ...listed, library: mine({ id: "t-a" }) })).toEqual({ key: "lib:t-a", title: "T", author: "A and B", item: { use: "t-a" } });
  });

  it("a Hardcover book carries only what the add saves", () => {
    expect(chosenOf(listed)).toEqual({
      key: "hc:7", title: "T", author: "A and B",
      item: { hardcover: { hardcoverId: 7, title: "T", authors: ["A", "B"], year: 2001, pages: 300, coverUrl: null, series: "Cycle", position: 2 } },
    });
  });
});

describe("your own name on a Hardcover result (task 5.56, TASK-289)", () => {
  const listed = {
    hardcoverId: 7, title: "T", subtitle: "S", authors: ["A", "B"], authorIds: [1, 2], series: "Cycle", seriesId: 3,
    position: 2, year: 2001, releaseDate: null, pages: 300, coverUrl: null,
  };

  it("keeps Hardcover's title and first author beside yours, and the other authors", () => {
    expect(renamed(listed, { title: "Mine", author: "Me" })).toEqual({
      ...listed, title: "Mine", authors: ["Me", "B"], hardcoverTitle: "T", hardcoverAuthor: "A",
    });
  });

  it("a field left as Hardcover's is not yours, and typing Hardcover's back leaves nothing", () => {
    const one = renamed(listed, { title: "Mine", author: "A" });
    expect(one).toMatchObject({ title: "Mine", hardcoverTitle: "T" });
    expect("hardcoverAuthor" in one).toBe(false);
    // From a name already typed over: Hardcover's own is what it starts from, never yours.
    expect(renamed(one, { title: "Other", author: "A" })).toMatchObject({ title: "Other", hardcoverTitle: "T" });
    expect(renamed(one, { title: "T", author: "A" })).toEqual(listed);
  });

  it("a checked book is sent under your name with Hardcover's; a library book is left alone", () => {
    const c = renamedChoice(chosenOf(listed), { title: "Mine", author: "A" });
    expect(c).toMatchObject({ key: "hc:7", title: "Mine", author: "A and B", item: { hardcover: { title: "Mine", hardcoverTitle: "T" } } });
    expect(chosenOf(renamed(listed, { title: "Mine", author: "A" }))).toEqual(c);
    const lib = chosenOf({ ...listed, library: mine({ id: "t-a" }) });
    expect(renamedChoice(lib, { title: "Mine", author: "A" })).toBe(lib);
  });
});

describe("Hardcover's release date on a checked book (task 5.57, TASK-292)", () => {
  const dated = {
    hardcoverId: 7, title: "T", subtitle: null, authors: ["A"], authorIds: [1], series: null, seriesId: null,
    position: null, year: 2027, releaseDate: "2027-05-04", pages: null, coverUrl: null,
  };

  it("is kept beside the book, yours or not, and is no part of what the add saves of it", () => {
    const fresh = chosenOf(dated);
    expect(fresh.releaseDate).toBe("2027-05-04");
    expect(fresh.item).not.toHaveProperty("hardcover.releaseDate");
    expect(chosenOf({ ...dated, library: mine({ id: "t-a" }) }).releaseDate).toBe("2027-05-04");
    expect(renamedChoice(fresh, { title: "Mine", author: "A" }).releaseDate).toBe("2027-05-04");
    expect(chosenOf({ ...dated, releaseDate: null })).not.toHaveProperty("releaseDate");
  });
});
