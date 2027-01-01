// @vitest-environment happy-dom
// Task 5.54, part 3 of 3 (TASK-284, D-249): the Collection page as design/mockups.html draws it (`collection`,
// TASK-278). The tab and the format are in the URL (parseCollection, collectionHref); each tab's empty state has
// one way to add, and the format row goes only when the tab is empty on *Both* (AC-2); *Own* on *Paper* reads
// *3 of 5 on paper*, opens to the books in order, and *Want it* on a gap marks it wanted without a reload, Undo
// taking it back (AC-3); the count is words, never a meter, and nothing on the page fills with --ready (AC-4).
// *Got it* and *Remove* on a wanted copy hide the row at once and put it back on failure or Undo. The query is
// test/collection.test.ts (TASK-282); the browser half is test/e2e/collection.spec.ts.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Collection, CollectionBook, CollectionSeries } from "../src/db/collection-queries";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/books/collection" }));
// Add books is its own suite: here it is the button and where it would open.
vi.mock("../src/components/AddBooksButton", () => ({
  default: ({ target, label, className }: { target: { kind: string; format?: string }; label: string; className: string }) => (
    <button type="button" className={className} data-target={`${target.kind}:${target.format ?? ""}`} aria-haspopup="dialog">{label}</button>
  ),
}));

const { collectionHref, parseCollection } = await import("../src/lib/collection");
const { default: CollectionBody } = await import("../src/components/Collection");
const { default: CollectionList } = await import("../src/components/CollectionList");
const { UndoProvider } = await import("../src/components/Undo");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = "2026-12-21";
const copy = (id: number, format: "physical" | "audio", state: "own" | "want", name: string | null = null) => ({ id, format, name, state });
const book = (n: number, state: CollectionBook["state"], copies: CollectionBook["copies"], extra: Partial<CollectionBook> = {}): CollectionBook => ({
  id: `b${n}`, title: ["The Way of Kings", "Words of Radiance", "Oathbringer", "Rhythm of War", "Wind and Truth"][n - 1] ?? `Book ${n}`,
  author: "Brandon Sanderson", author_id: "a1", position: n, cover_url: null, release_date: null, state, copies, ...extra,
});
/** The roadmap's series: five live books, 1 to 3 owned on paper, 4 wanted on paper, 5 a gap. */
const stormlight = (): CollectionSeries => ({
  id: "s1", name: "Stormlight Archive", owned: 3, total: 5,
  books: [
    book(1, "own", [copy(11, "physical", "own")]),
    book(2, "own", [copy(12, "physical", "own")]),
    book(3, "own", [copy(13, "physical", "own")]),
    book(4, "want", [copy(14, "physical", "want")]),
    book(5, null, []),
  ],
});
const wantSide = (): CollectionSeries => ({ ...stormlight(), books: [book(4, "want", [copy(14, "physical", "want")])] });
const hobbit = (): CollectionBook => ({
  ...book(9, "want", [copy(19, "physical", "want", "Folio Society")], { position: null, release_date: "2027-03-02" }),
  id: "b9", title: "The Hobbit", author: "J. R. R. Tolkien", author_id: "a9",
});
const data = (over: Partial<Collection> = {}): Collection => ({ wanted: 0, owned: 0, series: [], loose: [], more: false, ...over });

type Sent = { method: string; body: Record<string, unknown> };
let sent: Sent[];
let answers: [number, unknown][];
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  sent = [];
  answers = [];
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe("/api/books/owned");
    sent.push({ method: init.method!, body: JSON.parse(String(init.body)) });
    const [status, body] = answers.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const list = (props: Parameters<typeof CollectionList>[0]) =>
  act(async () => root.render(<UndoProvider><h1>Collection</h1><CollectionList {...props} /></UndoProvider>));

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const button = (name: string) => buttons().find((b) => (b.getAttribute("aria-label") ?? text(b)) === name);
const press = async (name: string) => {
  const b = button(name);
  if (!b) throw new Error(`no button ${name}: ${buttons().map((x) => x.getAttribute("aria-label") ?? text(x)).join(" | ")}`);
  await act(async () => b.click());
};
const toast = () => text(host.querySelector(".toast-label"));
const undo = async () => press("Undo");
/** An open series' books as drawn: each row's title and its line. */
const books = () => [...host.querySelectorAll("ol.cp-books > li")].map((li) => `${text(li.querySelector(".rt"))} | ${text(li.querySelector(".rs"))}`);
const wantedRows = () => [...host.querySelectorAll(".cp-row")].map((r) => text(r.querySelector(".rt")));
const change = (id: number, bookId: string, format: string, state: string) => ({ kind: "add", copy: { id, bookId, format, name: null, state } });

describe("the URL (AC-1's tab and format)", () => {
  it("opens on Want and Both, and reads the tab, the format and the page", () => {
    expect(parseCollection({})).toEqual({ tab: "want", format: "both", page: 1 });
    expect(parseCollection({ tab: "own", format: "paper", page: "3" })).toEqual({ tab: "own", format: "physical", page: 3 });
    expect(parseCollection({ tab: "own", format: "audio" })).toEqual({ tab: "own", format: "audio", page: 1 });
    // Anything else is the default, never an error.
    expect(parseCollection({ tab: "wishlist", format: "ebook", page: "-2" })).toEqual({ tab: "want", format: "both", page: 1 });
    expect(parseCollection({ tab: ["own", "want"], page: "x" })).toEqual({ tab: "own", format: "both", page: 1 });
    // A name every object inherits is a word it doesn't know, not a format.
    for (const format of ["constructor", "toString", "__proto__"]) expect(parseCollection({ format }).format).toBe("both");
  });

  it("writes each address back, the defaults left out", () => {
    expect(collectionHref("want", "both")).toBe("/books/collection");
    expect(collectionHref("own", "physical")).toBe("/books/collection?tab=own&format=paper");
    expect(collectionHref("want", "audio", 2)).toBe("/books/collection?format=audio&page=2");
    for (const [tab, format, page] of [["own", "audio", 4], ["want", "physical", 1], ["own", "both", 2]] as const) {
      const q = Object.fromEntries(new URL(collectionHref(tab, format, page), "http://x").searchParams);
      expect(parseCollection(q)).toEqual({ tab, format, page });
    }
  });
});

describe("the page's frame", () => {
  const html = (d: Collection, tab: "want" | "own", format: "physical" | "audio" | "both", page = 1) =>
    renderToStaticMarkup(<UndoProvider><CollectionBody data={d} tab={tab} format={format} page={page} today={TODAY} /></UndoProvider>);
  const draw = (...a: Parameters<typeof html>) => { host.innerHTML = html(...a); };

  it("draws Want · Own as links with their counts, the current one said, each keeping the format", () => {
    draw(data({ wanted: 4, owned: 14, series: [wantSide()] }), "want", "physical");
    const tabs = [...host.querySelectorAll("nav.cp-tabs a")];
    expect(tabs.map(text)).toEqual(["Want 4", "Own 14"]);
    expect(tabs.map((a) => a.getAttribute("aria-current"))).toEqual(["page", null]);
    expect(tabs.map((a) => a.getAttribute("href"))).toEqual(["/books/collection?format=paper", "/books/collection?tab=own&format=paper"]);
    const chips = [...host.querySelectorAll('[role="group"][aria-label="Format"] a')];
    expect(chips.map(text)).toEqual(["Paper", "Audiobook", "Both"]);
    expect(chips.map((a) => a.getAttribute("aria-current"))).toEqual(["true", null, null]);
    expect(chips.map((a) => a.getAttribute("href"))).toEqual(["/books/collection?format=paper", "/books/collection?format=audio", "/books/collection"]);
    // One h1, then the groups' h2s: headings in order (AC-5).
    expect([...host.querySelectorAll("h1, h2")].map((h) => h.tagName)).toEqual(["H1", "H2"]);
    // *Add a book* in the head, on Want in this format.
    expect([...host.querySelectorAll("button[data-target]")].map((b) => `${text(b)} ${b.getAttribute("data-target")}`)).toEqual(["Add a book want:physical"]);
  });

  it("AC-2: an empty tab on Both is its slate with one way to add, and no format row", () => {
    draw(data({ owned: 14 }), "want", "both");
    expect(text(host.querySelector(".slate b"))).toBe("Nothing wanted yet");
    expect(host.querySelector('[aria-label="Format"]')).toBeNull();
    expect([...host.querySelectorAll("button[data-target]")].map((b) => `${text(b)} ${b.getAttribute("data-target")}`)).toEqual(["Add a book want:physical"]);
    expect(host.querySelector(".slate button")).not.toBeNull();

    draw(data(), "own", "both");
    expect(text(host.querySelector(".slate b"))).toBe("No copies yet");
    expect(host.querySelector('[aria-label="Format"]')).toBeNull();
    expect([...host.querySelectorAll("button[data-target]")].map((b) => `${text(b)} ${b.getAttribute("data-target")}`)).toEqual(["Add a book owned:physical"]);
  });

  it("AC-2: a tab empty in one format keeps the row and names the format, so Both is a tap away", () => {
    draw(data({ wanted: 2 }), "want", "audio");
    expect(text(host.querySelector(".slate b"))).toBe("No audiobooks wanted");
    expect(host.querySelector('[aria-label="Format"]')).not.toBeNull();
    expect([...host.querySelectorAll("button[data-target]")].map((b) => b.getAttribute("data-target"))).toEqual(["want:audio"]);

    draw(data(), "own", "physical");
    expect(text(host.querySelector(".slate b"))).toBe("No paper copies yet");
    expect(host.querySelector('[aria-label="Format"]')).not.toBeNull();
  });

  it("links to the next page when there is one, and back from a later one", () => {
    draw(data({ owned: 60, series: [stormlight()], more: true }), "own", "physical");
    expect([...host.querySelectorAll('nav[aria-label="Pages"] a')].map((a) => `${text(a)} ${a.getAttribute("href")}`))
      .toEqual(["Next page /books/collection?tab=own&format=paper&page=2"]);
    draw(data({ owned: 60, series: [stormlight()] }), "own", "physical", 2);
    expect([...host.querySelectorAll('nav[aria-label="Pages"] a')].map((a) => `${text(a)} ${a.getAttribute("href")}`))
      .toEqual(["Previous page /books/collection?tab=own&format=paper"]);
  });

  it("AC-4: the count is words, never a meter, and nothing on the page fills with --ready", () => {
    const own = html(data({ owned: 3, series: [stormlight()] }), "own", "physical");
    const want = html(data({ wanted: 2, series: [wantSide()], loose: [hobbit()] }), "want", "both");
    for (const page of [own, want]) {
      expect(page).not.toMatch(/meter|progressbar|--ready/);
    }
    expect(own).toContain("3 of 5</span> on paper");
    // The page's own rules: none fills with --ready (hard rule 6).
    const css = readFileSync("src/app/globals.css", "utf8");
    const rules = css.split("}").filter((r) => /\.cp[-\s.{]/.test(r) || /\.cp-/.test(r));
    expect(rules.length).toBeGreaterThan(5);
    for (const r of rules) expect(r).not.toMatch(/--ready|--danger|#[0-9a-f]{3,6}\b/i);
  });
});

describe("the route's loading and error states (AC-5)", () => {
  it("loading: the loaded geometry in --sunk, busy, rows that are not the loaded rows", async () => {
    const { default: Loading } = await import("../src/app/books/collection/loading");
    host.innerHTML = renderToStaticMarkup(<Loading />);
    expect(host.querySelector("main")?.getAttribute("aria-busy")).toBe("true");
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
    // The head, the two tabs, the three chips, then rows of cover, title, line and the row's button.
    expect(host.querySelectorAll(".cp-head .sk")).toHaveLength(2);
    expect(host.querySelectorAll(".cp-tabs .sk")).toHaveLength(2);
    expect(host.querySelectorAll(".cp-formats .sk")).toHaveLength(3);
    expect(host.querySelectorAll(".sk-bookrow").length).toBeGreaterThanOrEqual(4);
    expect(host.querySelectorAll(".cp-row, .book-row, button, a")).toHaveLength(0);
  });

  it("error: a neutral alert and Try again, nothing danger", async () => {
    const { default: CollectionError } = await import("../src/app/books/collection/error");
    const retry = vi.fn();
    await act(async () => root.render(<CollectionError error={new Error("x")} retry={retry} />));
    expect(text(host.querySelector("h1"))).toBe("Collection");
    expect(text(host.querySelector('[role="alert"]'))).toMatch(/Couldn.t load your collection/);
    expect(host.innerHTML).not.toMatch(/danger/);
    // 44px on a phone, as the page's other buttons (globals.css `.cp .btn.cp-retry`).
    expect(button("Try again")?.classList.contains("cp-retry")).toBe(true);
    expect(readFileSync("src/app/globals.css", "utf8")).toMatch(/\.cp \.btn\.cp-retry[^{]*\{min-height:44px/);
    await press("Try again");
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("Own (AC-3)", () => {
  it("reads 3 of 5 on paper, and its button opens the five books in order, the gaps marked", async () => {
    await list({ tab: "own", format: "physical", series: [stormlight()], loose: [], today: TODAY });
    const op = button("Stormlight Archive, 3 of 5 on paper")!;
    expect(op.tagName).toBe("BUTTON");
    expect(text(op)).toBe("3 of 5 on paper");
    expect(op.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("ol.cp-books")).toBeNull();
    // The name is a link to the series' page.
    expect(host.querySelector(".cp-sh h2 a")?.getAttribute("href")).toBe("/books/series/s1");

    await act(async () => op.click());
    expect(op.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector(`#${CSS.escape(op.getAttribute("aria-controls")!)}`)?.getAttribute("aria-label")).toBe("Books in Stormlight Archive");
    expect(books()).toEqual([
      "The Way of Kings | #1 · Paper",
      "Words of Radiance | #2 · Paper",
      "Oathbringer | #3 · Paper",
      "Rhythm of War | #4 · Wanted on paper",
      "Wind and Truth | #5 · Not owned",
    ]);
    expect([...host.querySelectorAll("ol.cp-books > li")].map((li) => li.hasAttribute("data-gap"))).toEqual([false, false, false, true, true]);
    expect(button("Got it: Rhythm of War")).toBeDefined();
    expect(button("Want it: Wind and Truth on paper")).toBeDefined();
  });

  it("Want it on book 5 marks it wanted without a reload, and Undo takes it back", async () => {
    await list({ tab: "own", format: "physical", series: [stormlight()], loose: [], today: TODAY });
    await press("Stormlight Archive, 3 of 5 on paper");
    const made = change(20, "b5", "physical", "want");
    answers.push([200, { ok: true, change: made }]);
    await press("Want it: Wind and Truth on paper");
    expect(sent).toEqual([{ method: "POST", body: { bookId: "b5", format: "physical", name: null, state: "want" } }]);
    expect(books()[4]).toBe("Wind and Truth | #5 · Wanted on paper");
    expect(button("Got it: Wind and Truth")).toBeDefined();
    expect(button("Want it: Wind and Truth on paper")).toBeUndefined();
    expect(router.refresh).toHaveBeenCalled();
    expect(toast()).toBe("You want it on paper");
    // Wanting isn't owning: the count stays.
    expect(button("Stormlight Archive, 3 of 5 on paper")).toBeDefined();

    answers.push([200, { ok: true }]);
    await undo();
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: made } });
    expect(books()[4]).toBe("Wind and Truth | #5 · Not owned");
  });

  it("a failed Want it puts the gap back and says so", async () => {
    await list({ tab: "own", format: "physical", series: [stormlight()], loose: [], today: TODAY });
    await press("Stormlight Archive, 3 of 5 on paper");
    answers.push([500, {}]);
    await press("Want it: Wind and Truth on paper");
    expect(books()[4]).toBe("Wind and Truth | #5 · Not owned");
    expect(toast()).toBe("Couldn't save Wind and Truth.");
  });

  it("Got it on a wanted book counts it at once, 4 of 5, and Undo puts both back", async () => {
    await list({ tab: "own", format: "physical", series: [stormlight()], loose: [], today: TODAY });
    await press("Stormlight Archive, 3 of 5 on paper");
    const got = { kind: "add", copy: { id: 14, bookId: "b4", format: "physical", name: null, state: "own" }, was: { name: null, unlisted: false } };
    answers.push([200, { ok: true, change: got }]);
    await press("Got it: Rhythm of War");
    expect(sent).toEqual([{ method: "PATCH", body: { copyId: 14, got: true } }]);
    expect(button("Stormlight Archive, 4 of 5 on paper")).toBeDefined();
    expect(books()[3]).toBe("Rhythm of War | #4 · Paper");
    expect(toast()).toBe("Got it: Rhythm of War");

    answers.push([200, { ok: true }]);
    await undo();
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: got } });
    expect(button("Stormlight Archive, 3 of 5 on paper")).toBeDefined();
    expect(books()[3]).toBe("Rhythm of War | #4 · Wanted on paper");
  });

  it("on Both, Want it asks the format, and the count is either format, once", async () => {
    const both: CollectionSeries = {
      id: "s2", name: "Harry Potter", owned: 2, total: 3,
      books: [
        book(1, "own", [copy(31, "physical", "own"), copy(32, "audio", "own", "Jim Dale"), copy(33, "audio", "own", "Full cast")], { id: "h1", title: "Sorcerer's Stone" }),
        book(2, "own", [copy(34, "audio", "own", "Jim Dale")], { id: "h2", title: "Chamber of Secrets" }),
        book(3, null, [], { id: "h3", title: "Prisoner of Azkaban" }),
      ],
    };
    await list({ tab: "own", format: "both", series: [both], loose: [], today: TODAY });
    await press("Harry Potter, 2 of 3");
    expect(books()).toEqual([
      "Sorcerer's Stone | #1 · Paper · Audiobook: Jim Dale, Full cast",
      "Chamber of Secrets | #2 · Audiobook: Jim Dale",
      "Prisoner of Azkaban | #3 · Not owned",
    ]);
    await press("Want it: Prisoner of Azkaban");
    expect([...host.querySelectorAll('[role="menuitem"]')].map(text)).toEqual(["On paper", "The audiobook"]);
    answers.push([200, { ok: true, change: change(40, "h3", "audio", "want") }]);
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')][1].click());
    expect(sent).toEqual([{ method: "POST", body: { bookId: "h3", format: "audio", name: null, state: "want" } }]);
    expect(books()[2]).toBe("Prisoner of Azkaban | #3 · Wanted as an audiobook");
  });

  it("books in no series follow under their heading, with what you own of each", async () => {
    const own = { ...hobbit(), state: "own" as const, copies: [copy(19, "physical", "own", "Folio Society")] };
    await list({ tab: "own", format: "physical", series: [], loose: [own], today: TODAY });
    expect(text(host.querySelector("h2.ghead"))).toBe("Not in a series 1");
    expect(text(host.querySelector(".row .rs"))).toBe("J. R. R. Tolkien · Paper: Folio Society");
    expect(host.querySelector(".row .rs a")?.getAttribute("href")).toBe("/books/authors/a9");
    expect(host.querySelector(".row button")).toBeNull();
  });
});

describe("Want: Got it and Remove", () => {
  const props = () => ({ tab: "want" as const, format: "both" as const, series: [wantSide()], loose: [hobbit()], today: TODAY });

  it("lists each wanted copy under its series, then Not in a series, with its format, name and release date", async () => {
    await list(props());
    expect([...host.querySelectorAll("h2.ghead")].map(text)).toEqual(["Stormlight Archive 1", "Not in a series 1"]);
    expect(host.querySelector("h2.ghead a")?.getAttribute("href")).toBe("/books/series/s1");
    expect(wantedRows()).toEqual(["Rhythm of War", "The Hobbit"]);
    const rows = [...host.querySelectorAll(".cp-row")];
    expect(text(rows[0].querySelector(".rs"))).toBe("Brandon Sanderson · #4");
    const tags = (r: Element) => [...r.querySelectorAll(".cp-tags > span")].map(text);
    expect(tags(rows[0])).toEqual(["Paper"]);
    expect(tags(rows[1])).toEqual(["Paper", "Folio Society", "Out 2 Mar 2027"]);
  });

  it("Got it hides the row at once, says what you own, and Undo brings it back", async () => {
    await list(props());
    const got = { kind: "add", copy: { id: 14, bookId: "b4", format: "physical", name: null, state: "own" }, was: { name: null, unlisted: true } };
    answers.push([200, { ok: true, change: got }]);
    // The keyboard is on the button (6.106): happy-dom sends no pointer event, so a click() from here is its press.
    button("Got it: Rhythm of War")!.focus();
    await press("Got it: Rhythm of War");
    expect(sent).toEqual([{ method: "PATCH", body: { copyId: 14, got: true } }]);
    expect(wantedRows()).toEqual(["The Hobbit"]);
    // The emptied series' heading goes with its row.
    expect([...host.querySelectorAll("h2.ghead")].map(text)).toEqual(["Not in a series 1"]);
    expect(toast()).toBe("Got it: Rhythm of War");
    expect(text(host.querySelector(".toast-detail"))).toBe("You own it on paper");
    // Focus moves to the next row's Got it, never to the body.
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Got it: The Hobbit");
    expect(router.refresh).toHaveBeenCalled();

    answers.push([200, { ok: true }]);
    await undo();
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: got } });
    expect(wantedRows()).toEqual(["Rhythm of War", "The Hobbit"]);
  });

  it("a refused Got it brings focus back to that row's Got it (6.106 AC-4)", async () => {
    await list(props());
    answers.push([409, { error: "You already have a paper copy with no name." }]);
    button("Got it: Rhythm of War")!.focus();
    await press("Got it: Rhythm of War");
    expect(wantedRows()).toEqual(["Rhythm of War", "The Hobbit"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Got it: Rhythm of War");
  });

  it("Remove, from the row's ⋯, hides it with an Undo; a refusal puts it back with the route's words", async () => {
    await list(props());
    const removed = { kind: "remove", copy: { id: 19, bookId: "b9", format: "physical", name: "Folio Society", state: "want" }, reads: [] };
    answers.push([200, { ok: true, change: removed }]);
    await press("More for The Hobbit");
    expect([...host.querySelectorAll('[role="menuitem"]')].map(text)).toEqual(["Remove"]);
    expect(host.querySelector('[role="menuitem"]')?.className).not.toContain("danger");
    await act(async () => host.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click());
    expect(sent).toEqual([{ method: "PATCH", body: { copyId: 19, remove: true } }]);
    expect(wantedRows()).toEqual(["Rhythm of War"]);
    expect(toast()).toBe("Removed: The Hobbit");

    answers.push([409, { error: "Couldn't undo. This book's copies have changed since." }]);
    await undo();
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: removed } });

    // A Got it the route refuses keeps the row and says why.
    answers.push([409, { error: "You already have a paper copy with no name." }]);
    await press("Got it: Rhythm of War");
    expect(wantedRows()).toContain("Rhythm of War");
    expect(toast()).toBe("You already have a paper copy with no name.");
  });
});
