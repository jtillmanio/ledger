// Task 5.48 (D-227 (2); docs/05-roadmap.md § 5.48): the book lists' *Sort*, the Library's sorts on Status' *In flight*
// and *Done*, an author's page and *Coming out*, each list's own order first by name. What each list offers, how the
// URL reads and is built, and what the dropdown and its chip say. The orders themselves are the queries' (status,
// author-universe-pages and releases tests); the dropdown in a browser is the three specs'.
import { describe, expect, it } from "vitest";
import {
  BOOK_LIST_DEFAULT, BOOK_LIST_SORTS, bookListChipName, bookListChipText, bookListChoices, bookListHref, parseBookListSort,
} from "../src/lib/library-sort";

describe("what each book list offers", () => {
  it("its own order first, by name, then the Library's sorts that apply: no Author on an author's page", () => {
    expect(BOOK_LIST_DEFAULT.inflight.name).toBe("Reading first");
    expect(BOOK_LIST_DEFAULT.done.name).toBe("Latest finish");
    expect(BOOK_LIST_DEFAULT.author.name).toBe("By year");
    expect(BOOK_LIST_DEFAULT.releases.name).toBe("Release date");
    expect(bookListChoices("/books/authors/king", "author", null).map((c) => c.label))
      .toEqual(["By year", "Series", "Title", "Length", "Published", "Finished"]);
    expect(bookListChoices("/books/status?tab=done", "done", null).map((c) => c.label))
      .toEqual(["Latest finish", "Series", "Title", "Author", "Length", "Published", "Finished"]);
    expect(BOOK_LIST_SORTS.inflight).not.toContain("finished");
    expect(BOOK_LIST_SORTS.releases).not.toContain("finished");
    for (const list of Object.values(BOOK_LIST_SORTS)) expect(list).not.toContain("plan");
  });
});

describe("parseBookListSort", () => {
  it("nothing, or the default's own key, is the list's own order (null)", () => {
    expect(parseBookListSort("done")).toBeNull();
    expect(parseBookListSort("done", "latest-finish")).toBeNull();
    expect(parseBookListSort("releases", "release-date", "desc")).toBeNull();
  });

  it("a Library sort opens in its own direction unless one is named; a repeated parameter reads its first", () => {
    expect(parseBookListSort("done", "title")).toEqual({ sort: "title", dir: "asc" });
    expect(parseBookListSort("done", "length")).toEqual({ sort: "length", dir: "desc" });
    expect(parseBookListSort("done", "length", "asc")).toEqual({ sort: "length", dir: "asc" });
    expect(parseBookListSort("inflight", ["title", "length"], ["desc"])).toEqual({ sort: "title", dir: "desc" });
  });

  it("a sort the list doesn't offer, or an unknown direction, is its own order, never an error", () => {
    expect(parseBookListSort("author", "author")).toBeNull();
    expect(parseBookListSort("inflight", "finished")).toBeNull();
    expect(parseBookListSort("releases", "plan")).toBeNull();
    expect(parseBookListSort("done", "title", "up")).toBeNull();
    expect(parseBookListSort("done", "by-year")).toBeNull();
  });
});

describe("bookListHref", () => {
  it("keeps the list's own parameters, adds the sort, and the direction only when it isn't the sort's own", () => {
    expect(bookListHref("/books/status?tab=done&format=audio", "done", { sort: "title", dir: "asc" }))
      .toBe("/books/status?tab=done&format=audio&sort=title");
    expect(bookListHref("/books/releases", "releases", { sort: "length", dir: "asc" })).toBe("/books/releases?sort=length&dir=asc");
  });

  it("leaves the default out, unless the dropdown names it", () => {
    expect(bookListHref("/books/status?tab=done", "done", null)).toBe("/books/status?tab=done");
    expect(bookListHref("/books/releases", "releases", null)).toBe("/books/releases");
    expect(bookListHref("/books/status?tab=done", "done", null, true)).toBe("/books/status?tab=done&sort=latest-finish");
  });
});

describe("the dropdown and its chip", () => {
  it("with the default chosen: it is current, and no direction is listed (the default has none)", () => {
    const choices = bookListChoices("/books/status?tab=inflight", "inflight", null);
    expect(choices.filter((c) => c.current).map((c) => c.label)).toEqual(["Reading first"]);
    expect(choices.some((c) => c.divider)).toBe(false);
    expect(choices[0].href).toBe("/books/status?tab=inflight&sort=reading-first");
    expect(choices.find((c) => c.label === "Title")?.href).toBe("/books/status?tab=inflight&sort=title");
    expect(bookListChipText("inflight", null)).toBe("Sort: Reading first");
    expect(bookListChipName("inflight", null)).toBe("Sort: Reading first");
  });

  it("with a Library sort chosen: it is current, then its two directions, as the Library's dropdown", () => {
    const choices = bookListChoices("/books/authors/king", "author", { sort: "length", dir: "asc" });
    expect(choices.slice(-2)).toEqual([
      { label: "Longest first", href: "/books/authors/king?sort=length", current: false, divider: true },
      { label: "Shortest first", href: "/books/authors/king?sort=length&dir=asc", current: true },
    ]);
    expect(choices.filter((c) => c.current).map((c) => c.label)).toEqual(["Length", "Shortest first"]);
    expect(bookListChipText("author", { sort: "length", dir: "asc" })).toBe("Sort: Length");
    expect(bookListChipName("author", { sort: "title", dir: "asc" })).toBe("Sort: Title, A–Z");
  });
});
