// @vitest-environment happy-dom
// Task 3.5, 2 of 3 (TASK-079): what the book sheet and the book page draw, from
// a `bookDetail` row. Reading history lists every read newest first with its
// start, finish and days taken, a listen with the headphones glyph, and the
// header counts reads and listens apart, *Listened* only with a listen or while
// listening (AC-4); an estimated word count carries a `~` and the dotted edge,
// a stated one neither; a book with no summary keeps About's place (AC-5). The
// query is test/book-detail-query.test.ts; the sheet in a browser is
// test/e2e/book-detail.spec.ts.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookDetail as Book, HistoryRead } from "../src/db/book-detail-queries";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh, back: vi.fn() }),
  usePathname: () => "/book/b1",
}));

const { default: BookDetail, BookDetailSkeleton, historyLine } = await import("../src/components/BookDetail");
const { UndoProvider } = await import("../src/components/Undo");

const READ = (r: Partial<HistoryRead>): HistoryRead => ({
  id: 1, format: "text", started_on: null, started_on_precision: "none",
  finished_on: null, finished_on_precision: "none", days_taken: null, year: null, year_rank: null, copy: null, ...r,
});

function book(over: Partial<Book> = {}): Book {
  return {
    id: "b1", title: "The Way of Kings", author: "Brandon Sanderson", series: "Stormlight Archive", series_position: 1,
    universe: null, author_id: null, series_id: null, universe_id: null, genre: "Epic Fantasy", summary: "Roshar is a world of stone and storms.", subjects: ["Magic"],
    page_count: 1007, word_count: 387000, word_count_source: "stated", published_year: 2010, cover_url: null,
    pending: false, status: "to_read", finished_on: null, finished_on_precision: "none",
    started_on: null, started_on_precision: "none", notes: null, plan_level: null, plan_period: null,
    shelves: [], shelf_ids: [], owned: [], copies: [], reads: 0, listens: 0, history: [], names: [], ...over,
  };
}

function render(b: Book, as: "sheet" | "page" = "page") {
  const html = renderToStaticMarkup(createElement(UndoProvider, null, createElement(BookDetail, { book: b, as })));
  return new DOMParser().parseFromString(html, "text/html");
}

const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Read twice (2022, 2025) and listened once (2024), logged in that order. */
const TWICE_HEARD = book({
  status: "read", finished_on: "2025-03-17", finished_on_precision: "exact", reads: 2, listens: 1,
  history: [
    READ({ id: 3, started_on: "2025-03-01", started_on_precision: "exact", finished_on: "2025-03-17",
      finished_on_precision: "exact", days_taken: 16, year: 2025, year_rank: 1 }),
    READ({ id: 2, format: "audio", started_on: "2024-04-10", started_on_precision: "exact", finished_on: "2024-05-01",
      finished_on_precision: "exact", days_taken: 21, year: 2024 }),
    READ({ id: 1, started_on: "2022-04-20", started_on_precision: "exact", finished_on: "2022-05-01",
      finished_on_precision: "exact", days_taken: 11, year: 2022, year_rank: 3 }),
  ],
});

describe("Reading history (AC-4)", () => {
  it("lists three reads newest first, each with its start, finish and days taken, the listen with the glyph", () => {
    const doc = render(TWICE_HEARD);
    const items = [...doc.querySelectorAll(".detail-history > li")];
    expect(items).toHaveLength(3);
    expect(items.map((li) => text(li.querySelector(".k")))).toEqual(["Read 3", "Read 2", "Read 1"]);
    expect(text(items[0].querySelector(".v"))).toBe("Started 1 Mar 2025 · finished 17 Mar 2025 · 16 days");
    expect(text(items[1].querySelector(".v"))).toBe("Started 10 Apr 2024 · finished 1 May 2024 · 21 days");
    expect(text(items[2].querySelector(".v"))).toBe("Started 20 Apr 2022 · finished 1 May 2022 · 11 days");
    // Only the listen carries the headphones glyph, an image named *Listened*.
    expect(items.map((li) => li.querySelectorAll('svg[role="img"].listen').length)).toEqual([0, 1, 0]);
    expect(items[1].querySelector("svg.listen")?.getAttribute("aria-label")).toBe("Listened");
    // Each ranked read says its place in its year (D-101).
    expect(items.map((li) => text(li.querySelector(".detail-rank")))).toEqual(["#1 in 2025", "", "#3 in 2022"]);
  });

  it("names the copy on the listen that says one, under its dates (task 5.53)", () => {
    const [latest, listen, first] = TWICE_HEARD.history;
    const doc = render({ ...TWICE_HEARD, history: [latest, { ...listen, copy: "Full cast" }, first] });
    const lines = [...doc.querySelectorAll(".detail-history > li .v")];
    expect(lines.map((v) => v.querySelector("br")?.nextSibling?.textContent ?? null)).toEqual([null, "Listened · Full cast", null]);
  });

  it("heads the history Read 2× · Listened 1×", () => {
    expect(text(render(TWICE_HEARD).querySelector(".detail-reads"))).toBe("Read 2× · Listened 1×");
  });

  it("shows no Listened line for a book never listened to and not listening", () => {
    const doc = render(book({ status: "read", reads: 1, history: [READ({ finished_on: "2025-02-01", finished_on_precision: "exact" })] }));
    expect(text(doc.querySelector(".detail-reads"))).toBe("Read 1×");
    expect(text(doc.querySelector(".detail-history"))).not.toContain("Listen");
    expect(doc.querySelectorAll("svg.listen")).toHaveLength(0);
  });

  it("says a listen in progress, though nothing has been listened to yet", () => {
    expect(historyLine({ reads: 1, listens: 0, status: "listening" })).toBe("Read 1× · Listening now");
    expect(historyLine({ reads: 0, listens: 0, status: "reading" })).toBeNull();
  });

  it("offers Read again on a read book only", () => {
    const again = (b: Book) => [...render(b).querySelectorAll("button")].filter((x) => text(x) === "Read again").length;
    expect(again(TWICE_HEARD)).toBe(1);
    expect(again(book({ status: "reading" }))).toBe(0);
    expect(again(book())).toBe(0);
  });

  it("says Not read yet when there is no read", () => {
    expect(text(render(book()).querySelector(".detail-history")) ).toBe("");
    expect(text(render(book()).querySelector(".empty b"))).toBe("Not read yet");
  });

  it("draws All reads from the logged reads it already has, so its load asks for none (task 0.14c)", () => {
    const toggle = (b: Book) => [...render(b).querySelectorAll("button")].map(text).find((t) => t.startsWith("All reads"));
    // Three logged reads: the count is on the page as served, before any fetch could have answered.
    expect(toggle(TWICE_HEARD)).toBe("All reads (3)");
    // The read a Read status holds with no log row is no row the list would load: one logged read, no toggle.
    expect(toggle(book({ status: "read", finished_on: "2025-03-17", finished_on_precision: "exact", reads: 2,
      history: [READ({ id: 1, finished_on: "2025-03-17", finished_on_precision: "exact" }), READ({ id: null })] }))).toBeUndefined();
  });
});

describe("Read again presses (AC-4)", () => {
  it("posts Reading for this book through the status route, the status control's own write", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const { act } = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { default: ReadAgain } = await import("../src/components/ReadAgain");
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      change: null, finish: null, start: { on: "2026-11-16", precision: "exact" }, format: null, offer: null,
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => root.render(createElement(UndoProvider, null, createElement(ReadAgain, { bookId: "b1", title: "Elantris" }))));
      const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "Read again")!;
      await act(async () => button.click());
      expect(fetch).toHaveBeenCalledTimes(1);
      const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("/api/progress/book");
      expect(init.method).toBe("POST");
      expect(JSON.parse(String(init.body))).toEqual({ bookId: "b1", status: "reading" });
    } finally {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});

describe("Details and About (AC-5)", () => {
  const words = (doc: Document) => doc.querySelector(".detail .words");

  it("draws an estimated count with a ~ and the dotted edge, and flags it estimated", () => {
    const doc = render(book({ word_count: 65000, word_count_source: "estimated" }));
    expect(text(words(doc))).toBe("~65,000");
    expect(words(doc)?.getAttribute("data-wc")).toBe("estimated");
    expect(text(words(doc)?.nextElementSibling ?? null)).toBe("estimated");
  });

  it("draws a stated count with neither", () => {
    const doc = render(book());
    expect(text(words(doc))).toBe("387,000");
    expect(words(doc)?.getAttribute("data-wc")).toBe("stated");
    expect(text(words(doc)?.nextElementSibling ?? null)).toBe("stated");
  });

  it("keeps About's place with no summary: the same sections, in the same order", () => {
    const heads = (doc: Document) => [...doc.querySelectorAll("h2.s")].map((h) => text(h));
    const withOne = render(book());
    const without = render(book({ summary: null }));
    expect(heads(without)).toEqual(heads(withOne));
    expect(heads(without)).toEqual(["About", "Details", "Your record", "Reading history"]);
    expect(text(without.querySelector(".detail-about"))).toBe("No summary yet.");
    expect(text(withOne.querySelector(".detail-about"))).toContain("Roshar is a world of stone and storms.");
  });

  // Task 5.9, 3 of 3 (TASK-125, AC-3): the Series fact names the series as a link to its page, named by the
  // series, the `#n` after it; the hero's author and place line link the same way; no series, no series link.
  const links = (el: Element | null) =>
    [...(el?.querySelectorAll("a") ?? [])].map((a) => [text(a), a.getAttribute("href")]);
  const fact = (doc: Document, k: string) =>
    [...doc.querySelectorAll(".frow")].find((r) => text(r.querySelector(".k")) === k) ?? null;
  const placed = { author_id: "brandon-sanderson", series_id: "stormlight-archive", universe_id: "cosmere" };

  it("names the series in the Series fact as a link to its page (AC-3)", () => {
    const doc = render(book({ ...placed }));
    const series = fact(doc, "Series");
    expect(text(series?.querySelector(".v") ?? null)).toBe("Stormlight Archive #1");
    expect(links(series)).toEqual([["Stormlight Archive", "/books/series/stormlight-archive"]]);
  });

  it("links the hero's author and place line: Cosmere, then the series", () => {
    const doc = render(book({ ...placed, universe: "Cosmere" }));
    expect(links(doc.querySelector(".detail-by"))).toEqual([["Brandon Sanderson", "/books/authors/brandon-sanderson"]]);
    expect(text(doc.querySelector(".detail-place"))).toBe("Cosmere · Stormlight Archive #1 · 2010");
    expect(links(doc.querySelector(".detail-place"))).toEqual([
      ["Cosmere", "/books/universes/cosmere"], ["Stormlight Archive", "/books/series/stormlight-archive"],
    ]);
  });

  it("draws no series link for a book with no series (AC-3)", () => {
    const doc = render(book({ ...placed, series: null, series_id: null, series_position: null }));
    expect(fact(doc, "Series")).toBeNull();
    expect([...doc.querySelectorAll("a")].filter((a) => a.getAttribute("href")?.startsWith("/books/series/"))).toEqual([]);
  });

  it("leaves out a fact the book doesn't have, never a —", () => {
    const doc = render(book({ published_year: null, page_count: null, subjects: null }));
    const keys = [...doc.querySelectorAll(".frow .k")].map((k) => text(k));
    expect(keys).not.toContain("Published");
    expect(keys).not.toContain("Pages");
    expect(text(doc.body)).not.toContain("—");
  });
});

describe("the loading and error states (AC-6)", () => {
  it("draws the skeleton in the loaded geometry: the hero's cover box, then the same four sections", () => {
    const html = renderToStaticMarkup(createElement(BookDetailSkeleton, { as: "page" }));
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelector(".detail")?.getAttribute("aria-busy")).toBe("true");
    expect(doc.querySelector(".detail-hero .detail-cover.cv")).not.toBeNull();
    expect([...doc.querySelectorAll("h2.s")].map((h) => text(h))).toEqual(["About", "Details", "Your record", "Reading history"]);
    // Named for a screen reader while it loads.
    expect(text(doc.querySelector("h1"))).toBe("Loading book");
  });

  it("says a failed load neutrally, with a grey × and a way to try again", async () => {
    const { default: PageError } = await import("../src/app/book/[id]/error");
    const html = renderToStaticMarkup(createElement(PageError, { error: new Error("x"), reset: () => {} }));
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(text(doc.querySelector('[role="alert"]'))).toBe("× Couldn't load this book.");
    expect(doc.querySelector('[role="alert"] span')?.getAttribute("aria-hidden")).toBe("true");
    expect(text(doc.querySelector("button"))).toBe("Try again");
  });
});

describe("one layout, two chromes", () => {
  it("is an h1 page and an h3-sectioned sheet, with the Library's status control open", () => {
    const page = render(book(), "page");
    expect(text(page.querySelector("h1"))).toBe("The Way of Kings");
    const sheet = render(book(), "sheet");
    expect([...sheet.querySelectorAll("h3.s")].map((h) => text(h))).toEqual(["About", "Details", "Your record", "Reading history"]);
    // BookStatus, drawn open: its button group with the current value pressed.
    const group = sheet.querySelector('.detail-record [role="group"]');
    expect(group?.getAttribute("aria-label")).toBe("Status of The Way of Kings");
    expect(group?.querySelector('[aria-pressed="true"]')?.textContent).toBe("To read");
  });

  it("says where it sits in your plan, its shelves, what you own and your notes", () => {
    const doc = render(book({
      plan_level: "quarter", plan_period: "2027-Q1", shelves: ["Comfort", "Cosmere"], owned: ["physical", "ebook"],
      notes: "Start after Q4 clears.",
    }));
    const row = (k: string) => [...doc.querySelectorAll(".detail-record .frow")].find((r) => text(r.querySelector(".k")) === k);
    expect(text(row("Planned for")!.querySelector(".v"))).toBe("Q1 2027");
    expect(text(doc.querySelector(".detail-tags .bdg"))).toBe("planned · Q1 2027");
    expect(text(row("Shelves")!.querySelector(".v"))).toBe("Comfort, Cosmere");
    expect(text(row("Owned")!.querySelector(".v"))).toBe("Physical · Ebook");
    expect(text(row("Notes")!.querySelector(".lede"))).toBe("Start after Q4 clears.");
  });

  it("draws the toggles on Owned for one unnamed copy, and your copies once one has a name (task 5.53)", () => {
    const owned = (copies: Book["copies"]) => {
      const doc = render(book({ owned: ["audio"], copies }), "sheet");
      return [...doc.querySelectorAll(".detail-record .frow")].find((r) => text(r.querySelector(".k")) === "Owned")!;
    };
    const plain = owned([{ id: 1, format: "audio", name: null }]);
    expect([...plain.querySelectorAll("button")].map(text)).toEqual(["Paper", "Audiobook", "Name or add a copy"]);
    const named = owned([{ id: 1, format: "audio", name: "Jim Dale" }, { id: 2, format: "audio", name: "Full cast" }]);
    expect([...named.querySelectorAll(".copy-name")].map(text)).toEqual(["Jim Dale", "Full cast"]);
    expect([...named.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? text(b)))
      .toEqual(["More for Jim Dale", "More for Full cast", "Add a copy"]);
    // The line above still says each format once.
    expect(text(named.querySelector(".v"))).toBe("Audiobook");
  });

  it("offers Move for a to-read book; one that isn't shows Planned for only with a plan row, no Move, no badge; Shelves always has Edit (task 3.5b)", () => {
    const rows = (b: Book) => {
      const doc = render(b, "sheet");
      const row = (k: string) => [...doc.querySelectorAll(".detail-record .frow")].find((r) => text(r.querySelector(".k")) === k);
      return { doc, plan: row("Planned for"), shelves: row("Shelves") };
    };
    const toRead = rows(book({ plan_level: "year", plan_period: "2027" }));
    expect(text(toRead.plan!.querySelector("button"))).toBe("Move The Way of Kings in your plan");
    // Someday is a place too: a to-read book with no plan row can be moved.
    expect(rows(book()).plan!.querySelector("button")).not.toBeNull();

    const reading = rows(book({ status: "reading", plan_level: "year", plan_period: "2027" }));
    expect(text(reading.plan!.querySelector(".v"))).toBe("2027");
    expect(reading.plan!.querySelector("button")).toBeNull();
    expect(reading.doc.querySelector(".detail-tags .bdg")).toBeNull();
    expect(rows(book({ status: "read" })).plan).toBeUndefined();

    // On no shelf: the row is still drawn, with nothing but *Edit*.
    const bare = rows(book());
    expect(bare.shelves!.querySelector(".v")).toBeNull();
    expect(text(bare.shelves!.querySelector("button"))).toBe("Edit the shelves for The Way of Kings");
  });

  it("offers Queue to listen under Listen next, named for the book, but not while Listening or Parked (task 5.14)", () => {
    const listen = (b: Book) => [...render(b).querySelectorAll(".detail-record .frow")].find((r) => text(r.querySelector(".k")) === "Listen next");
    for (const status of ["to_read", "reading", "read", "dnf"] as const) {
      const button = listen(book({ status }))?.querySelector("button");
      expect(button?.getAttribute("aria-label"), status).toBe("Queue to listen: The Way of Kings");
      expect(text(button!), status).toBe("Queue to listen");
    }
    for (const status of ["listening", "parked"] as const) expect(listen(book({ status: status as Book["status"] })), status).toBeUndefined();
  });
});

// Task 5.56, 2 of 3 (TASK-289, D-251): the title and author edited on the sheet.
describe("Edit title or author on the sheet (task 5.56, TASK-289)", () => {
  let host: HTMLDivElement;
  let root: Root;
  let sent: { method: string; body: Record<string, unknown>; keep?: true }[];
  let answer: () => Response | Promise<Response>;
  const CHANGE = { bookId: "b1", prior: { authorId: "brandon-sanderson" }, now: { authorId: "brandon-sanderson" } };
  const draw = (over: Partial<Book> = {}) => act(async () => root.render(
    createElement(UndoProvider, null, createElement(BookDetail, { book: book({ author_id: "brandon-sanderson", ...over }), as: "page" }))));

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    sent = [];
    answer = () => Response.json({ ok: true, change: CHANGE });
    refresh.mockReset();
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/books/name" && url !== "/api/books/name/keep") throw new Error(`unexpected fetch ${url}`);
      sent.push({ method: init!.method!, body: JSON.parse(init!.body as string), ...(url.endsWith("/keep") && { keep: true }) });
      return answer();
    }));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  const press = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
  const named = (name: string) => [...document.querySelectorAll("button")].find((b) => text(b) === name)!;
  const form = () => host.querySelector<HTMLFormElement>(".name-form");
  const fields = () => [...form()!.querySelectorAll<HTMLInputElement>("input")];
  const title = () => text(host.querySelector(".detail-title"));
  const typeIn = (el: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const enter = () => act(async () => { form()!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });

  it("Enter saves only the field that changed, shows it at once and refreshes; Undo sends the change back and the old title returns (AC-4)", async () => {
    await draw();
    await press(named("Edit title or author"));
    expect(fields().map((f) => [f.labels![0].textContent, f.value])).toEqual([["Title", "The Way of Kings"], ["Author", "Brandon Sanderson"]]);
    expect(document.activeElement).toBe(fields()[0]);
    await typeIn(fields()[0], "Kings, Mostly");
    await enter();
    expect(sent).toEqual([{ method: "POST", body: { bookId: "b1", title: "Kings, Mostly" } }]);
    expect(title()).toBe("Kings, Mostly");
    expect(form()).toBeNull();
    expect(document.activeElement).toBe(named("Edit title or author"));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(text(document.querySelector(".toast-label"))).toBe("Title saved");
    await press(document.querySelector(".toast-undo")!);
    expect(sent[1]).toEqual({ method: "DELETE", body: { change: CHANGE } });
    expect(title()).toBe("The Way of Kings");
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("an empty title says so beneath it and nothing is sent; an unchanged name closes, sending nothing (AC-3)", async () => {
    await draw();
    await press(named("Edit title or author"));
    await typeIn(fields()[0], " ");
    await enter();
    const why = form()!.querySelector(".field-err")!;
    expect(text(why)).toBe("! Title is required");
    expect(fields()[0].getAttribute("aria-describedby")).toBe(why.id);
    await typeIn(fields()[0], "The Way of Kings ");
    await enter();
    expect(form()).toBeNull();
    expect(sent).toEqual([]);
  });

  it("another book's name is refused under the title, the text kept; a save that fails says so in grey and offers Retry", async () => {
    await draw();
    await press(named("Edit title or author"));
    await typeIn(fields()[0], "Words of Radiance");
    answer = () => Response.json({ reason: "taken", error: "You already have Words of Radiance by this author", bookId: "b2" }, { status: 409 });
    await enter();
    expect(text(form()!.querySelector(".field-err"))).toBe("! You already have Words of Radiance by this author");
    expect(fields()[0].getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(fields()[0]);
    answer = () => new Response("{}", { status: 500 });
    await enter();
    expect(form()!.querySelector(".field-err")).toBeNull();
    expect(text(form()!.querySelector(".sheet-error"))).toBe("× The name didn't save. Check your connection and try again.");
    expect(fields()[0].value).toBe("Words of Radiance");
    answer = () => Response.json({ ok: true, change: CHANGE });
    expect(named("Retry")).toBeDefined();
    await enter();
    expect(title()).toBe("Words of Radiance");
  });

  it("the author spelled another way is refused under Author, and the sheet keeps the name that is stored", async () => {
    await draw();
    await press(named("Edit title or author"));
    await typeIn(fields()[1], "brandon sanderson");
    answer = () => Response.json({ error: "This author is in your library as Brandon Sanderson", field: "author" }, { status: 409 });
    await enter();
    expect(text(form()!.querySelectorAll(".hfield")[1].querySelector(".field-err"))).toBe("! This author is in your library as Brandon Sanderson");
    expect(document.activeElement).toBe(fields()[1]);
    expect(text(host.querySelector(".detail-by"))).toBe("Brandon Sanderson");
    expect(document.querySelector(".toast-label")).toBeNull();
  });

  it("a source's name that has gone says so, with nothing to retry; Cancel waits for a save that is out", async () => {
    await draw({ names: [{ source: "calibre", field: "title", theirs: "Way of Kings, The", hidden: true }] });
    await press(named("Edit title or author"));
    answer = () => Response.json({ error: "There is no name to take. The book has changed since." }, { status: 409 });
    await press(named("Use Calibre's title"));
    expect(text(form()!.querySelector(".sheet-error"))).toBe("× There is no name to take. The book has changed since.");
    expect(named("Save")).toBeDefined();
    let fail: (r: Response) => void = () => {};
    answer = () => new Promise<Response>((r) => { fail = r; });
    await typeIn(fields()[0], "Kings, Mostly");
    await enter();
    await press(named("Cancel"));
    await act(async () => fail(new Response("{}", { status: 500 })));
    expect(fields()[0].value).toBe("Kings, Mostly");
    expect(named("Retry")).toBeDefined();
    await press(named("Cancel"));
    expect(form()).toBeNull();
  });

  it("a source's author that changes no spelling shows the stored one once the page is fresh", async () => {
    const names: Book["names"] = [{ source: "hardcover", field: "author", theirs: "brandon sanderson", hidden: true }];
    await draw({ names });
    await press(named("Edit title or author"));
    await press(named("Use Hardcover's author"));
    await draw({ names: [] });
    expect(text(host.querySelector(".detail-by"))).toBe("Brandon Sanderson");
  });

  it("each source's differing name is under its own field, and Use Calibre's takes it with an Undo", async () => {
    await draw({ names: [{ source: "calibre", field: "title", theirs: "Way of Kings, The", hidden: true }, { source: "hardcover", field: "author", theirs: "B. Sanderson", hidden: true }] });
    expect(host.textContent).not.toContain("Use Calibre's");
    await press(named("Edit title or author"));
    const under = [...form()!.querySelectorAll(".hfield")].map((f) => [...f.querySelectorAll(".name-source")].map(text));
    expect(under).toEqual([["Calibre: Way of Kings, TheUse Calibre's title"], ["Hardcover: B. SandersonUse Hardcover's author"]]);
    await press(named("Use Calibre's title"));
    expect(sent).toEqual([{ method: "POST", body: { bookId: "b1", use: "calibre", field: "title" } }]);
    expect(title()).toBe("Way of Kings, The");
    await press(document.querySelector(".toast-undo")!);
    expect(title()).toBe("The Way of Kings");
  });

  // --- told when a source's name differs (TASK-290) ---
  const CALIBRE = { source: "calibre", field: "title", theirs: "Way of Kings, The", hidden: false } as const;
  const HARDCOVER = { source: "hardcover", field: "title", theirs: "Kings", hidden: false } as const;
  const lines = () => [...host.querySelectorAll(".source-line")].map((l) => text(l.querySelector(".source-says")));
  const labelled = (label: string) => host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;

  it("a line for each source that differs, one kept left out; none while the form is open (TASK-290 AC-2)", async () => {
    await draw({ names: [CALIBRE, HARDCOVER] });
    expect(lines()).toEqual(["Calibre calls this “Way of Kings, The”", "Hardcover calls this “Kings”"]);
    await press(named("Edit title or author"));
    expect(lines()).toEqual([]);
    await draw({ names: [{ ...CALIBRE, hidden: true }, { source: "hardcover", field: "author", theirs: "B. Sanderson", hidden: false }] });
    await press(named("Cancel"));
    expect(lines()).toEqual(["Hardcover has the author as “B. Sanderson”"]);
  });

  it("Keep mine sends the name shown, takes that line alone away with focus on the hero's button, and Undo brings it back (TASK-290)", async () => {
    await draw({ names: [CALIBRE, HARDCOVER] });
    await press(labelled("Keep mine, not Calibre's: The Way of Kings"));
    expect(sent).toEqual([{ method: "POST", body: { bookId: "b1", source: "calibre", title: "Way of Kings, The" }, keep: true }]);
    expect(lines()).toEqual(["Hardcover calls this “Kings”"]);
    expect(document.activeElement).toBe(named("Edit title or author"));
    expect(text(document.querySelector(".toast-label"))).toBe("Kept your name");
    await press(document.querySelector(".toast-undo")!);
    expect(sent[1]).toEqual({ method: "DELETE", body: { bookId: "b1", source: "calibre" }, keep: true });
    expect(lines()).toHaveLength(2);
    expect(title()).toBe("The Way of Kings");
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("Use Calibre's takes both when title and author differ, shows them at once with no line left, and Undo puts yours back (TASK-290)", async () => {
    await draw({ names: [CALIBRE, { source: "calibre", field: "author", theirs: "B. Sanderson", hidden: false }, HARDCOVER] });
    expect(lines()[0]).toBe("Calibre calls this “Way of Kings, The” by B. Sanderson");
    await press(labelled("Use Calibre's: The Way of Kings"));
    expect(sent).toEqual([{ method: "POST", body: { bookId: "b1", use: "calibre", field: "both" } }]);
    expect(title()).toBe("Way of Kings, The");
    expect(text(host.querySelector(".detail-by"))).toBe("B. Sanderson");
    expect(lines()).toEqual([]);
    await press(document.querySelector(".toast-undo")!);
    expect(sent[1]).toEqual({ method: "DELETE", body: { change: CHANGE } });
    expect(title()).toBe("The Way of Kings");
    expect(lines()).toHaveLength(2);
  });

  it("a refusal or a failed press says so in grey under the line, which stays (TASK-290)", async () => {
    await draw({ names: [CALIBRE] });
    const why = () => text(host.querySelector(".source-line .neutral-error"));
    answer = () => Response.json({ reason: "taken", error: "You already have Way of Kings, The by this author", bookId: "b2" }, { status: 409 });
    await press(labelled("Use Calibre's: The Way of Kings"));
    expect(why()).toBe("× You already have Way of Kings, The by this author");
    answer = () => new Response("{}", { status: 500 });
    await press(labelled("Keep mine, not Calibre's: The Way of Kings"));
    expect(why()).toBe("× That didn't save. Check your connection and try again.");
    expect(refresh).not.toHaveBeenCalled();
    // The source's name has changed since: the page is read again.
    answer = () => Response.json({ error: "Calibre's name for this book has changed. Check it and choose again." }, { status: 409 });
    await press(labelled("Keep mine, not Calibre's: The Way of Kings"));
    expect(why()).toContain("has changed");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(lines()).toHaveLength(1);
    expect(document.querySelector(".toast-label")).toBeNull();
  });
});
