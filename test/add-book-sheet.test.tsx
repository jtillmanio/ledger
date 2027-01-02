// @vitest-environment happy-dom
// Task 1.4c on screen: the Add books sheet. Since task 1.22 Search runs as you
// type (3 characters and a 500 ms pause, fake timers here; the pause itself is
// test/use-search.test.ts) and every row has one tag saying where it came from. Add to names the destination and
// every result's button says it (AC-3); Search runs on submit, your library
// before Hardcover (AC-2; Hardcover since task 1.4f, with its subtitle, authors
// and not-set-up state); By hand needs a title and an author and says so
// under the field (AC-2); a record with no external one is *metadata pending*
// (AC-4); the search's states, labelled inputs, and the sheet's focus, inert
// and every way it closes (AC-6). *On deck* is a real choice from task 1.7
// (its AC-4); *Year or quarter…* is the plan picker from task 2.3 (its AC-4). The writes, against the
// database, are test/add-book.test.ts and test/plan-period.test.ts.
// Task 5.55 (TASK-287): checking several results across searches, the bar, and
// a whole series or author's list with *Select all* (AC-2 to AC-5).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookListAnswer, ListedBook } from "../src/app/api/books/search/list/route";
import type { BookSearchAnswer } from "../src/app/api/books/search/route";
import AddBooks from "../src/components/AddBooks";
import AddBooksButton from "../src/components/AddBooksButton";
import IssueSearch from "../src/components/IssueSearch";
import { UndoProvider } from "../src/components/Undo";
import type { LibraryHit, LibraryMatch } from "../src/db/book-add-queries";
import type { Target } from "../src/lib/book-add";
import { coverSrc } from "../src/lib/covers";
import { easternYear } from "../src/lib/settings";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BLADE: LibraryHit = {
  id: "the-blade-itself-joe-abercrombie", title: "The Blade Itself", author: "Joe Abercrombie", series: "First Law",
  author_id: "joe-abercrombie", series_id: "first-law", universe_id: null,
  series_position: 1, universe: null, published_year: null, page_count: null, word_count: null, word_count_source: null,
  cover_url: null, hardcover_id: null, pending: true, status: "read", level: null, period: null, calibre: false, shelves: 2,
  listened: false,
};
const SAKEY_ITEM = {
  hardcoverId: 1, title: "The Blade Itself", authors: ["Marcus Sakey"], year: 2009, pages: 320,
  coverUrl: "https://assets.hardcover.app/edition/1/sakey.jpeg", series: null as string | null, position: null as number | null,
};
/** A Hardcover result as the search lists it; the add sends SAKEY_ITEM's fields of it. */
const SAKEY = { ...SAKEY_ITEM, authorIds: [11], subtitle: null, seriesId: null, releaseDate: null };
const COSMERE: Target = { kind: "shelf", shelfId: "cosmere", name: "Cosmere" };

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
/** What the search answers; a function may hold it. */
let searchAnswer: (q: string) => Promise<Response> | Response;
let added: Record<string, unknown>;

/** The plan picker's chips: five years from `first`, each year and quarter with some words planned. */
const planned = (period: string, plannedWords: number) => ({ period, plannedWords, capacity: 760_000 });
const planYears = (first: number) => Array.from({ length: 5 }, (_, i) => ({
  year: planned(String(first + i), 1_300_000),
  quarters: [1, 2, 3, 4].map((q) => planned(`${first + i}-Q${q}`, q * 100_000)),
}));

const answer = (over: Partial<BookSearchAnswer> = {}): BookSearchAnswer =>
  ({ query: "blade", status: "ok", library: [BLADE], hardcover: [SAKEY], offers: { series: [], authors: [] }, wordsPerPage: 275, ...over });

/** What the series' or author's list answers, and what the add of several answers (task 5.55). */
let listAnswer: () => Response | Promise<Response>;
/** The book you have by the name typed over a result (task 5.56). */
let matched: { id: string; title: string } | null;
/** The author typed, as your library spells them; null when that is how they were typed. */
let spelled: string | null;
let bulkAnswer: (body: { picked: unknown[]; destination: unknown; note?: number }) => Response | Promise<Response>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  searchAnswer = () => Response.json(answer());
  matched = null;
  spelled = null;
  added = {
    ok: true, destination: { kind: "someday" }, bookId: "the-blade-itself-marcus-sakey", title: "The Blade Itself",
    reused: false, status: null, created: ["the-blade-itself-marcus-sakey"], added: ["the-blade-itself-marcus-sakey"],
    statused: [],
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(init.body as string) : null;
    if (url === "/api/books/search") return searchAnswer(body.q);
    if (url === "/api/shelves") return Response.json({ shelves: [{ id: "cosmere", name: "Cosmere" }] });
    if (url === "/api/books/search/list") return listAnswer();
    if (url === "/api/books/match") return Response.json({ book: matched, author: spelled });
    if (url === "/api/books/bulk" && body.picked) return bulkAnswer(body);
    if (url === "/api/books/bulk") {
      return body.dryRun
        ? Response.json({ answers: body.lines.map(() => ({ match: null, near: null })) })
        : Response.json({ ok: true, destination: body.destination, created: ["golden-son-pierce-brown"], matched: [],
          added: ["golden-son-pierce-brown"] });
    }
    if (url.startsWith("/api/plan?firstYear=")) return Response.json({ years: planYears(Number(url.split("=")[1])) });
    if (url.startsWith("/api/plan?to=")) {
      return Response.json({ budget: { period: new URL(url, "http://x").searchParams.get("to"), plannedWords: 533_000, capacity: 760_000, over: null } });
    }
    if (url === "/api/books" && init?.method === "POST") return Response.json(added);
    if (url === "/api/books" && init?.method === "DELETE") return Response.json({ ok: true });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  router.push.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const click = (el: Element) => act(async () => {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
});
const key = (el: Element | Window, k: string) => act(async () => {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
});
async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = (form: Element) => act(async () => {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
});

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const opener = () => container.querySelector<HTMLButtonElement>("button")!;
const chips = () => [...dialog()!.querySelectorAll<HTMLButtonElement>(".addto > .chip")];
const chip = (name: string) => chips().find((c) => c.textContent === name)!;
const seg = (name: string) => [...dialog()!.querySelectorAll<HTMLButtonElement>(".seg button")].find((b) => b.textContent === name)!;
const button = (name: string, scope: ParentNode = dialog()!) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name && !b.closest("[hidden]"));
const resultButtons = () => [...dialog()!.querySelectorAll<HTMLButtonElement>(".res-add")];
const searches = () => fetchMock.mock.calls.filter(([u]) => u === "/api/books/search");
const adds = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/books" && i?.method === "POST")
  .map(([, i]) => JSON.parse(i.body));

async function open(target?: Target) {
  act(() => root.render(<UndoProvider><AddBooksButton target={target} /></UndoProvider>));
  await click(opener());
  // Add books' code loads with its sheet (task 1.30): wait for the body, past its loading state, on
  // setImmediate ticks so the fake setTimeout below never moves. test/add-books-loading.test.tsx is the wait itself.
  // The first open in a worker compiles the module, so the bound is time, not ticks.
  for (const until = Date.now() + 10_000; Date.now() < until && !dialog()?.querySelector(".addb");) {
    await act(async () => { await new Promise((r) => setImmediate(r)); });
  }
}

async function search(q = "blade") {
  await type(dialog()!.querySelector<HTMLInputElement>("#book-q")!, q);
  await submit(dialog()!.querySelector('form[role="search"]')!);
}

describe("Add to (AC-3)", () => {
  it("opened from Add books, it is Someday; Year or quarter… is enabled, with no reason line (task 2.3, AC-4)", async () => {
    await open();
    // It opens on its segmented control, Search selected, and Add to follows (ui.md; mockup `add`).
    const control = dialog()!.querySelector(".seg")!;
    expect(control.compareDocumentPosition(dialog()!.querySelector(".addto")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(seg("Search").getAttribute("aria-pressed")).toBe("true");
    // Search shows Or paste a list under it, as drawn; By hand is the form alone.
    expect(dialog()!.querySelector(".pane-paste")!.hasAttribute("hidden")).toBe(false);
    expect(chips().map((c) => [c.textContent, c.getAttribute("aria-pressed"), c.getAttribute("aria-disabled")])).toEqual([
      ["Someday", "true", null], ["On deck", "false", null], ["Year or quarter…", "false", null], ["Shelf…", "false", null],
      ["Coming out", "false", null], // task 5.7
      ["Physical copy", "false", null], ["Audiobook", "false", null], // task 5.17b: in every mode
      ["Want on paper", "false", null], ["Want the audiobook", "false", null], // task 5.54: the second row, *Or a copy*
    ]);
    expect(chip("On deck").hasAttribute("aria-describedby")).toBe(false);
    expect(chip("Year or quarter…").hasAttribute("aria-describedby")).toBe(false);
    expect(dialog()!.textContent).not.toContain("arrives with the plan editor");
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual(["Add to Someday", "Add to Someday"]);
  });

  it("On deck (task 1.7) is a real choice: every button says Add to On deck, and the add and its undo send it", async () => {
    added = { ...added, destination: { kind: "on_deck" }, statused: ["the-blade-itself-marcus-sakey"] };
    await open();
    await click(chip("On deck"));
    expect(chip("On deck").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Someday").getAttribute("aria-pressed")).toBe("false");
    expect(chip("Year or quarter…").hasAttribute("aria-disabled")).toBe(false);
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual(["Add to On deck", "Add to On deck"]);
    await click(resultButtons()[1]);
    expect(adds()).toEqual([{ item: { hardcover: SAKEY_ITEM }, destination: { kind: "on_deck" } }]);
    expect(resultButtons()[1].textContent).toBe("✓ Added to On deck");
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to On deck");
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body)]).toEqual(["DELETE", {
      destination: { kind: "on_deck" }, created: ["the-blade-itself-marcus-sakey"],
      added: ["the-blade-itself-marcus-sakey"], statused: ["the-blade-itself-marcus-sakey"],
    }]);
    await click(seg("By hand"));
    expect(dialog()!.querySelector<HTMLButtonElement>('.byhand button[type="submit"]')!.textContent).toBe("Add to On deck");
  });

  it("a planned book the add moved: the toast says where it was, and Undo's DELETE carries the rows it left (D-300)", async () => {
    const moved = [{ bookId: BLADE.id, prior: [{ period: "2028", ordinal: null }, { period: "on_deck", ordinal: 2, addedAt: "2026-05-01T12:00:00.000Z" }] }];
    added = { ...added, destination: { kind: "on_deck" }, bookId: BLADE.id, reused: true, status: "to_read", created: [], added: [BLADE.id], moved };
    await open();
    await click(chip("On deck"));
    await search();
    await click(resultButtons()[0]);
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · was 2028 and On deck");
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body)]).toEqual(["DELETE", {
      destination: { kind: "on_deck" }, created: [], added: [BLADE.id], statused: [], moved,
    }]);
  });

  it("opened from a shelf's + Add to shelf, Add to shows that shelf and every result says Add to <shelf>", async () => {
    await open(COSMERE);
    expect(chip("Cosmere").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Someday").getAttribute("aria-pressed")).toBe("false");
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual(["Add to Cosmere", "Add to Cosmere"]);
    await click(resultButtons()[1]);
    expect(adds()[0].destination).toEqual({ kind: "shelf", shelfId: "cosmere" });
    await click(seg("By hand"));
    expect(dialog()!.querySelector<HTMLButtonElement>('.byhand button[type="submit"]')!.textContent).toBe("Add to Cosmere");
  });

  it("Shelf… asks for your shelves only when tapped, and choosing one renames every button", async () => {
    await open();
    expect(fetchMock).not.toHaveBeenCalled();
    await click(chip("Shelf…"));
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual(["/api/shelves"]);
    await click(button("Cosmere", dialog()!.querySelector('[aria-label="Your shelves"]')!)!);
    expect(chip("Cosmere").getAttribute("aria-pressed")).toBe("true");
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual(["Add to Cosmere", "Add to Cosmere"]);
  });
});

// Task 5.1 (TASK-097): *New shelf…* ends the picker; the add makes the shelf, one Undo takes both.
describe("New shelf… (task 5.1, TASK-097)", () => {
  const picked = () => [...dialog()!.querySelectorAll<HTMLButtonElement>('[aria-label="Your shelves"] button')];
  const nameField = () => dialog()!.querySelector<HTMLInputElement>("#addto-new-name");
  const why = () => dialog()!.querySelector<HTMLElement>("#addto-new-why");
  const DARK_TOWER = { destination: { kind: "shelf", shelfId: "dark-tower" }, newShelf: true };

  async function newShelf() {
    await click(chip("Shelf…"));
    await click(picked().at(-1)!);
    // The field takes focus on the next frame.
    await act(async () => { await new Promise((r) => requestAnimationFrame(r)); });
  }

  it("is the picker's last choice; it shows a labelled Shelf name field, focused, and Shelf… stays pressed", async () => {
    await open();
    await newShelf();
    expect(picked().map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Cosmere", "false"], ["New shelf…", "true"]]);
    expect(chip("Shelf…").getAttribute("aria-pressed")).toBe("true");
    const field = nameField()!;
    expect(dialog()!.querySelector(`label[for="${field.id}"]`)!.textContent).toBe("Shelf name");
    expect(field.maxLength).toBe(300);
    expect(document.activeElement).toBe(field);
    // Outside the picker's polite live region: typing is not announced as a status.
    expect(field.closest('[role="status"]')).toBeNull();
  });

  it("with no shelves, it follows No shelves yet", async () => {
    await open();
    fetchMock.mockImplementationOnce(async () => Response.json({ shelves: [] }));
    await click(chip("Shelf…"));
    expect(dialog()!.textContent).toContain("No shelves yet.");
    expect(picked().map((b) => b.textContent)).toEqual(["New shelf…"]);
  });

  it("adding sends the name, the toast names the shelf, Shelf… becomes it, and Undo's DELETE carries newShelf, then puts New shelf… back", async () => {
    added = { ...added, ...DARK_TOWER };
    await open();
    await newShelf();
    await type(nameField()!, "  Dark   Tower ");
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual(["Add to Dark Tower", "Add to Dark Tower"]);
    await click(resultButtons()[1]);
    expect(adds()).toEqual([{ item: { hardcover: SAKEY_ITEM }, destination: { kind: "new_shelf", name: "  Dark   Tower " } }]);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to Dark Tower");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · new shelf");
    // The shelf is made: Add to is it now, and the open picker lists it, chosen, before New shelf….
    expect(chip("Dark Tower").getAttribute("aria-pressed")).toBe("true");
    expect(picked().map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Cosmere", "false"], ["Dark Tower", "true"], ["New shelf…", "false"]]);
    expect(nameField()).toBeNull();
    expect(resultButtons()[1].textContent).toBe("✓ Added to Dark Tower");

    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body)]).toEqual(["DELETE", { ...DARK_TOWER, created: ["the-blade-itself-marcus-sakey"],
      added: ["the-blade-itself-marcus-sakey"], statused: [] }]);
    // The shelf is gone again: New shelf… is chosen with its name, the picker no longer lists it, the result is addable.
    expect(picked().map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Cosmere", "false"], ["New shelf…", "true"]]);
    expect(nameField()!.value).toBe("Dark Tower");
    expect(resultButtons()[1].textContent).toBe("Add to Dark Tower");
  });

  it("once the add has made the shelf, the next add goes to that shelf, not another new one", async () => {
    added = { ...added, ...DARK_TOWER };
    await open();
    await newShelf();
    await type(nameField()!, "Dark Tower");
    await search();
    await click(resultButtons()[1]);
    added = { ...added, newShelf: undefined, bookId: BLADE.id, reused: true, created: [], added: [BLADE.id] };
    await click(resultButtons()[0]);
    expect(adds().map((a) => a.destination)).toEqual([
      { kind: "new_shelf", name: "Dark Tower" }, { kind: "shelf", shelfId: "dark-tower" }]);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to Dark Tower");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · already in your library");
  });

  it("an empty name sends nothing and says so under the field, which takes focus; typing clears it", async () => {
    await open();
    await newShelf();
    await search();
    expect(resultButtons()[1].textContent).toBe("Add to a new shelf");
    await click(resultButtons()[1]);
    expect(adds()).toEqual([]);
    expect(why()!.textContent).toBe("! Give the shelf a name.");
    expect(why()!.getAttribute("role")).toBe("alert");
    expect(why()!.className).toBe("field-err");
    expect(nameField()!.getAttribute("aria-invalid")).toBe("true");
    expect(nameField()!.getAttribute("aria-describedby")).toBe("addto-new-why");
    expect(document.activeElement).toBe(nameField());
    await type(nameField()!, "D");
    expect(why()).toBeNull();
    expect(nameField()!.hasAttribute("aria-invalid")).toBe(false);
  });

  it("a name in use: the route's reason under the field, focus on it, and nothing else changes", async () => {
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (url === "/api/books" && init?.method === "POST"
      ? Response.json({ reason: "taken", error: "You already have a shelf called Dark Tower." }, { status: 409 })
      : base(url, init)));
    await open();
    await newShelf();
    await type(nameField()!, "dark tower");
    await search();
    await click(resultButtons()[1]);
    expect(adds()).toHaveLength(1);
    expect(why()!.textContent).toBe("! You already have a shelf called Dark Tower.");
    expect(nameField()!.getAttribute("aria-describedby")).toBe("addto-new-why");
    expect(document.activeElement).toBe(nameField());
    // Not the add's own failure line, no toast, and the result is still addable to the name typed.
    expect(dialog()!.querySelector(".add-failed")).toBeNull();
    expect(document.querySelector(".toast-label")).toBeNull();
    expect(resultButtons()[1].textContent).toBe("Add to dark tower");
    expect(picked().at(-1)!.getAttribute("aria-pressed")).toBe("true");
  });

  it("a paste to a new shelf with no name sends nothing and says so under the field", async () => {
    await open();
    await click(seg("Paste a list"));
    await newShelf();
    await type(dialog()!.querySelector<HTMLTextAreaElement>("#books-text")!, "Golden Son - Pierce Brown");
    await click(button("Check 1 line")!);
    await click(button("Add 1 book")!);
    expect(fetchMock.mock.calls.filter(([u, i]) => u === "/api/books/bulk" && !JSON.parse(i.body).dryRun)).toEqual([]);
    expect(why()!.textContent).toBe("! Give the shelf a name.");
    expect(document.activeElement).toBe(nameField());
  });
});

/** Every library place a row can say, one book each (task 1.22, AC-3). */
const at = (
  id: string, status: string | null, level: string | null, period: string | null, calibre = false, listened = false,
): LibraryHit =>
  ({ ...BLADE, id, title: `Book ${id}`, pending: false, shelves: 0, status, level: level as LibraryHit["level"], period, calibre, listened });
const PLACES: [LibraryHit, string][] = [
  [at("someday", "to_read", "someday", null), "Someday"],
  [at("someday-calibre", "to_read", "someday", null, true), "Someday"],
  [at("on-deck", "to_read", "on_deck", "on_deck"), "On deck"],
  [at("quarter", "to_read", "quarter", "2027-Q1"), "Q1 2027"],
  [at("year", "to_read", "year", "2027"), "2027"],
  [at("reading", "reading", null, null), "Reading"],
  [at("listening", "listening", null, null), "Listening"],
  [at("read", "read", null, null), "Read"],
  [at("read-listened", "read", null, null, false, true), "Read"],
  [at("dnf", "dnf", null, null), "DNF"],
  [at("unlisted", "unlisted", null, null), "Unlisted"],
  [at("unlisted-calibre", "unlisted", null, null, true), "Unlisted · Calibre"],
  // Put away on purpose (task 5.15, TASK-109 AC-4): Calibre is named only on an Unlisted book.
  [at("parked", "parked", null, null), "Parked"],
  [at("parked-calibre", "parked", null, null, true), "Parked"],
  [at("shelf-only", null, null, null), "Not on your list"],
];
/** A row's accessible name, as aria-labelledby builds it. */
const nameOf = (li: Element) => li.getAttribute("aria-labelledby")!.split(" ")
  .map((id) => document.getElementById(id)!.textContent).join(" ");

describe("Search as you type (task 1.22: AC-2, AC-4, AC-6)", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
  afterEach(() => { vi.useRealTimers(); });
  const pause = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
  const box = () => dialog()!.querySelector<HTMLInputElement>("#book-q")!;

  it("searches 500 ms after 3 characters, without Enter; 2 characters send nothing and clear the list", async () => {
    await open();
    await type(box(), "b");
    await type(box(), "bl");
    await pause(600);
    expect(searches()).toHaveLength(0);
    await type(box(), "bla");
    await pause(499);
    expect(searches()).toHaveLength(0);
    await pause(1);
    expect(searches().map(([, i]) => JSON.parse(i.body))).toEqual([{ q: "bla" }]);
    expect(dialog()!.querySelectorAll(".pane-search .row.res")).toHaveLength(2);
    await type(box(), "bl");
    expect(dialog()!.querySelectorAll(".pane-search .row.res")).toHaveLength(0);
    await pause(600);
    expect(searches()).toHaveLength(1);
  });

  it("the request carries an abort signal, and a newer query aborts the older one", async () => {
    let release!: () => void;
    searchAnswer = (q) => (q === "bla" ? new Promise((r) => { release = () => r(Response.json(answer())); })
      : Response.json(answer({ query: q, library: [], hardcover: [SAKEY] })));
    await open();
    await type(box(), "bla");
    await pause(500);
    await type(box(), "blade");
    await pause(500);
    const [first, second] = searches().map(([, i]) => i.signal as AbortSignal);
    expect([first.aborted, second.aborted]).toEqual([true, false]);
    await act(async () => release());
    // The older answer, late, is dropped: the list is the newer query's.
    expect([...dialog()!.querySelectorAll(".pane-search .row.res .rt")].map((t) => t.textContent)).toEqual(["The Blade Itself"]);
    expect(dialog()!.querySelector('[aria-label="In your library"]')).toBeNull();
  });

  it("the hint says it searches as you type", async () => {
    await open();
    expect(dialog()!.querySelector(".pane-search .seg-note")!.textContent)
      .toBe("Searches your library, then Hardcover.");
  });

  it("searching is announced once a request in the polite live region, not once a keystroke", async () => {
    let release!: () => void;
    searchAnswer = () => new Promise((r) => { release = () => r(Response.json(answer())); });
    await open();
    const live = dialog()!.querySelector('.pane-search [role="status"]')!;
    expect(live.getAttribute("aria-live")).toBe("polite");
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(live.textContent ?? ""));
    watch.observe(live, { childList: true, subtree: true, characterData: true });
    for (const t of ["b", "bl", "bla", "blad", "blade"]) await type(box(), t);
    await pause(500);
    await act(async () => release());
    await act(async () => {});
    watch.disconnect();
    expect(seen.filter((t) => t.startsWith("Searching"))).toEqual(["Searching your library, then Hardcover…"]);
  });

  it("a rate-limited answer to typing is the amber countdown, and while it counts typing asks nothing (AC-4)", async () => {
    searchAnswer = () => Response.json(answer({ status: "rate_limited", retryIn: 40, hardcover: [] }));
    await open();
    await type(box(), "the way");
    await pause(500);
    expect(dialog()!.querySelector(".statusline.wait")!.textContent).toContain("Hardcover is busy. Retrying in 40s.");
    await type(box(), "the way of kings");
    await pause(600);
    expect(searches()).toHaveLength(1);
  });
});

describe("Search (AC-2, AC-6)", () => {
  it("Enter searches at once and lists your library before Hardcover, each row with one tag", async () => {
    await open();
    await search("bl");
    expect(searches().map(([, i]) => JSON.parse(i.body))).toEqual([{ q: "bl" }]);
    const heads = [...dialog()!.querySelectorAll(".pane-search h3.s")].map((h) => h.firstChild!.textContent);
    expect(heads).toEqual(["In your library", "From Hardcover"]);
    const rows = [...dialog()!.querySelectorAll(".pane-search .row.res")];
    expect(rows[0].textContent).toContain("Joe Abercrombie");
    expect([...rows[0].querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Read"]);
    expect(rows[0].textContent).toContain("on 2 shelves");
    expect(rows[1].textContent).toContain("Marcus Sakey · 320 pages");
    expect([...rows[1].querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Hardcover"]);
    expect(rows[1].textContent).toContain("est 88k words");
  });

  it("every library row says where the book sits, a Hardcover row Hardcover, as text in the row's name (task 1.22, AC-3)", async () => {
    searchAnswer = () => Response.json(answer({ library: PLACES.map(([b]) => b) }));
    await open();
    await search("book");
    const library = [...dialog()!.querySelectorAll('[aria-label="In your library"] > li')];
    expect(library.map((li) => [...li.querySelectorAll(".tag")].map((t) => t.textContent))).toEqual(PLACES.map(([, tag]) => [tag]));
    expect(library.map(nameOf)).toEqual(PLACES.map(([b, tag]) => `${b.title} ${tag}`));
    const hc = dialog()!.querySelector('[aria-label="From Hardcover"] > li')!;
    expect(nameOf(hc)).toBe("The Blade Itself Hardcover");
    // Text, never hidden: a screen reader reads it where it sits too.
    for (const tag of dialog()!.querySelectorAll(".pane-search .res-tags .tag")) expect(tag.closest("[aria-hidden]")).toBeNull();
    const heads = [...dialog()!.querySelectorAll(".pane-search h3.s")].map((h) => h.firstChild!.textContent);
    expect(heads).toEqual(["In your library", "From Hardcover"]);
  });

  it("the headphones glyph sits beside the tag of a book being listened to or listened to before, named, and nowhere else (task 1.23, AC-6)", async () => {
    searchAnswer = () => Response.json(answer({ library: PLACES.map(([b]) => b) }));
    await open();
    await search("book");
    const library = [...dialog()!.querySelectorAll('[aria-label="In your library"] > li')];
    const glyphs = library.map((li) => {
      const svg = li.querySelector('.res-tags svg[role="img"]');
      return svg && [li.querySelector(".rt")!.textContent, svg.getAttribute("aria-label")];
    }).filter(Boolean);
    expect(glyphs).toEqual([["Book listening", "Listening"], ["Book read-listened", "Listened"]]);
    // Beside the tag, not inside it: the row's name stays its title and its place.
    for (const svg of dialog()!.querySelectorAll('.res-tags svg[role="img"]')) expect(svg.closest(".tag")).toBeNull();
  });

  it("a Hardcover result's subtitle follows its title, muted and in its button's name; every author and the series show (task 1.4f, AC-3)", async () => {
    const WOK = {
      hardcoverId: 386446, title: "The Way of Kings", subtitle: "Book One of the Stormlight Archive",
      authors: ["Brandon Sanderson", "Michael Whelan"], authorIds: [204214, null], series: "The Stormlight Archive", seriesId: 997, position: 1,
      year: 2010, pages: 1007, coverUrl: null, releaseDate: null,
    };
    searchAnswer = () => Response.json(answer({ library: [], hardcover: [WOK] }));
    await open();
    await search("the way of kings");
    const row = dialog()!.querySelector(".pane-search .row.res")!;
    const head = row.querySelector(".rh")!;
    // The title and the muted subtitle are one run of text, then the year.
    expect([...head.children].map((c) => c.textContent)).toEqual([
      "The Way of Kings Book One of the Stormlight Archive", "2010"]);
    expect([...head.children[0].children].map((c) => [c.className, c.textContent])).toEqual([
      ["rt", "The Way of Kings"], ["rsub muted", "Book One of the Stormlight Archive"]]);
    expect(row.querySelector(".rs")!.textContent)
      .toBe("Brandon Sanderson and Michael Whelan · The Stormlight Archive #1 · 1007 pages");
    expect(resultButtons()[0].getAttribute("aria-label"))
      .toBe("Add to Someday: The Way of Kings: Book One of the Stormlight Archive");
    await click(resultButtons()[0]);
    // The add sends the title alone; the subtitle is not saved.
    expect(adds()).toEqual([{ item: { hardcover: {
      hardcoverId: 386446, title: "The Way of Kings", authors: ["Brandon Sanderson", "Michael Whelan"],
      year: 2010, pages: 1007, coverUrl: null, series: "The Stormlight Archive", position: 1,
    } }, destination: { kind: "someday" } }]);
  });

  it("with no Hardcover token, says so with By hand and no Try again; your library's rows stay (task 1.4f)", async () => {
    searchAnswer = () => Response.json(answer({ status: "unconfigured", hardcover: [] }));
    await open();
    await search();
    const line = dialog()!.querySelector(".pane-search .statusline")!;
    expect(line.textContent).toContain("Hardcover isn't set up. Only your library was searched.");
    expect(button("Try again", line)).toBeFalsy();
    expect(button("Add it by hand", line)).toBeTruthy();
    expect(dialog()!.querySelectorAll(".pane-search .row.res")).toHaveLength(1);
  });

  it("loading is a status line and skeleton rows", async () => {
    let release!: () => void;
    const ok = answer();
    searchAnswer = () => new Promise((r) => { release = () => r(Response.json(ok)); });
    await open();
    await search();
    const line = dialog()!.querySelector('[role="status"] .statusline')!;
    expect(line.textContent).toBe("Searching your library, then Hardcover…");
    expect(dialog()!.querySelectorAll(".pane-search .row.res .sk")).not.toHaveLength(0);
    await act(async () => release());
    expect(dialog()!.querySelector(".pane-search .statusline")).toBeNull();
  });

  it("rate-limited is amber, counts down, and Add it by hand carries the search over as the title", async () => {
    searchAnswer = () => Response.json(answer({ status: "rate_limited", retryIn: 40, hardcover: [] }));
    await open();
    await search("the way of kings");
    const line = dialog()!.querySelector(".statusline.wait")!;
    expect(line.textContent).toContain("Hardcover is busy. Retrying in 40s.");
    // Your library still answered.
    expect(dialog()!.querySelectorAll(".pane-search .row.res")).toHaveLength(1);
    await click(button("Add it by hand", line)!);
    expect(seg("By hand").getAttribute("aria-pressed")).toBe("true");
    expect(dialog()!.querySelector<HTMLInputElement>("#hand-title")!.value).toBe("the way of kings");
  });

  it("an error is a grey × that says nothing was added, with Try again; your library's rows stay", async () => {
    searchAnswer = () => Response.json(answer({ status: "error", hardcover: [] }));
    await open();
    await search();
    const line = dialog()!.querySelector(".statusline.err")!;
    expect(line.querySelector('.x[aria-hidden="true"]')!.textContent).toBe("×");
    expect(line.textContent).toContain("Hardcover didn't respond.");
    expect(dialog()!.querySelectorAll(".pane-search .row.res")).toHaveLength(1);
    await click(button("Try again", line)!);
    expect(searches()).toHaveLength(2);
    expect(button("Add it by hand", dialog()!.querySelector(".statusline")!)).toBeTruthy();
  });

  it("nothing found says so, with By hand", async () => {
    searchAnswer = () => Response.json(answer({ library: [], hardcover: [] }));
    await open();
    await search("zzz");
    const line = dialog()!.querySelector(".pane-search .statusline")!;
    expect(line.textContent).toContain("Nothing in your library or on Hardcover for zzz.");
    expect(button("Add it by hand", line)).toBeTruthy();
  });

  it("adding a result sends it, marks it added, and pushes one undo that sends back what it wrote", async () => {
    await open();
    await search();
    await click(resultButtons()[1]);
    expect(adds()).toEqual([{ item: { hardcover: SAKEY_ITEM }, destination: { kind: "someday" } }]);
    expect(resultButtons()[1].textContent).toBe("✓ Added to Someday");
    expect(resultButtons()[1].getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to Someday");
    // The sheet is still open, and its toast is not inert behind it: Undo is right there.
    expect(dialog()).not.toBeNull();
    expect(document.querySelector(".toast-region")!.closest("[inert]")).toBeNull();
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body)]).toEqual(["DELETE",
      { destination: { kind: "someday" }, created: ["the-blade-itself-marcus-sakey"], added: ["the-blade-itself-marcus-sakey"],
        statused: [] }]);
    // The undo takes the result's Added back with it (TASK-040's note): it can be added again.
    expect(resultButtons()[1].textContent).toBe("Add to Someday");
    expect(resultButtons()[1].hasAttribute("aria-disabled")).toBe(false);
  });

  it("a book you already have says so, and with nothing written there is nothing to undo", async () => {
    added = { ...added, bookId: BLADE.id, reused: true, status: "read", created: [], added: [] };
    await open();
    await search();
    await click(resultButtons()[0]);
    expect(adds()[0].item).toEqual({ use: BLADE.id });
    expect(resultButtons()[0].textContent).toBe("✓ Already there");
    expect(document.querySelector(".toast-label")!.textContent).toBe("Already in your library");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · read");
    expect(document.querySelector(".toast-undo")).toBeNull();
  });

  // Task 6.78 (TASK-372 AC-3): an add that writes nothing says where the book already is, and offers no Undo.
  it.each([
    ["on the shelf", COSMERE, null, "already on Cosmere"],
    ["owned", undefined, "Physical copy", "already owned on paper"],
    ["wanted", undefined, "Want on paper", "already wanted on paper"],
  ] as const)("a book already on the shelf, already owned or already wanted says which: %s", async (_name, target, choice, words) => {
    added = { ...added, bookId: BLADE.id, reused: true, status: "read", created: [], added: [] };
    await open(target);
    if (choice) await click(chip(choice));
    await search();
    await click(resultButtons()[0]);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Already in your library");
    expect(document.querySelector(".toast-detail")!.textContent).toBe(`The Blade Itself · ${words}`);
    expect(document.querySelector(".toast-undo")).toBeNull();
  });
});

// Task 6.78: the add's writes go through `send`. Each refusal, a 500 and a dropped connection keep their words, and a
// refused Undo says the route's reason.
describe("an add that doesn't save keeps its words (task 6.78)", () => {
  /** What the next `method` of `route` answers: a response, or no answer at all. */
  function answers(method: string, route: string, res: () => Response) {
    const rest = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (
      url === route && init?.method === method ? res() : rest(url, init)));
  }
  const dropped = () => { throw new TypeError("Failed to fetch"); };
  const refusal = (status: number) => () => Response.json({ error: "internal words" }, { status });
  const failed = () => dialog()!.querySelector(".add-failed")?.textContent;

  const cases: [string, () => Response, string][] = [
    ["a 409 with no reason", refusal(409), "That book or shelf no longer exists. Search again."],
    ["a 400", refusal(400), "Couldn't add it."],
    ["a 500", refusal(500), "Couldn't add it."],
    ["a dropped connection", dropped, "Couldn't add it."],
  ];

  it.each(cases)("from a search result: %s", async (_name, res, line) => {
    await open();
    await search();
    answers("POST", "/api/books", res);
    await click(resultButtons()[0]);
    expect(failed()).toBe(`× ${line}`);
    expect(document.querySelector(".toast-label")).toBeNull();
  });

  it.each(cases)("By hand: %s", async (_name, res, line) => {
    await open();
    await click(seg("By hand"));
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-title")!, "A Small Book");
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-author")!, "New Author");
    answers("POST", "/api/books", res);
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(failed()).toBe(`× ${line}`);
    // Nothing is cleared: what was typed is still there to send again.
    expect(dialog()!.querySelector<HTMLInputElement>("#hand-title")!.value).toBe("A Small Book");
  });

  it("an add's Undo, refused with a reason, shows it", async () => {
    await open();
    await search();
    await click(resultButtons()[0]);
    answers("DELETE", "/api/books", () => Response.json({ error: "It has changed since." }, { status: 409 }));
    await click(document.querySelector(".toast-undo")!);
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(document.body.textContent).toContain("It has changed since.");
    });
    expect(document.body.textContent).toContain("Couldn't undo");
  });

  it.each<[string, () => Response]>([["a refusal", refusal(400)], ["a 500", refusal(500)], ["a dropped connection", dropped]])(
    "a search: %s says it failed", async (_name, res) => {
      searchAnswer = res;
      await open();
      await search();
      expect(dialog()!.querySelector(".statusline.err")!.textContent).toContain("The search failed. Try again.");
      expect(dialog()!.textContent).not.toContain("internal words");
    });
});

describe("A library result names its universe and series (task 2.2l, D-134)", () => {
  const MISTBORN: LibraryHit = {
    ...BLADE, id: "the-well-of-ascension-brandon-sanderson", title: "The Well of Ascension", author: "Brandon Sanderson",
    universe: "Cosmere", series: "Mistborn", series_position: 4, page_count: 330, status: "to_read", level: "someday",
  };
  const rs = () => [...dialog()!.querySelectorAll(".pane-search .row.res .rs")].map((el) => el.textContent);
  const planFor = async (i: number) => {
    await click(dialog()!.querySelectorAll<HTMLButtonElement>(".res-plan")[i]);
    await vi.waitFor(() => {
      if (!dialog()?.querySelector(".pp-chips .pp-chip")) throw new Error("the picker hasn't loaded");
    });
    await act(async () => {});
    return dialog()!.querySelector(".pp-by")!.textContent;
  };

  it("is author · universe · series #n, then its pages; the plan sheet's header is the same line, then its words (AC-1)", async () => {
    searchAnswer = () => Response.json(answer({ library: [MISTBORN], hardcover: [] }));
    await open();
    await search("mistborn");
    expect(rs()).toEqual(["Brandon Sanderson · Cosmere · Mistborn #4 · 330 pages"]);
    expect(await planFor(0)).toBe("Brandon Sanderson · Cosmere · Mistborn #4 · ~91k words");
  });

  it("a hit with no universe reads as it does today, and a Hardcover hit is unchanged (AC-1)", async () => {
    await open();
    await search();
    expect(rs()).toEqual(["Joe Abercrombie · First Law #1", "Marcus Sakey · 320 pages"]);
  });

  it("names a series that contains the universe's name once; no series and no universe is author · pages (AC-3)", async () => {
    const WATCH: LibraryHit = {
      ...MISTBORN, id: "night-watch", title: "Night Watch", author: "Terry Pratchett", universe: "Discworld",
      series: "Discworld City Watch", series_position: 2, page_count: 400,
    };
    const LONE: LibraryHit = {
      ...MISTBORN, id: "a-lone-book", title: "A Lone Book", author: "Some Author", universe: null, series: null,
      series_position: null, page_count: 250,
    };
    searchAnswer = () => Response.json(answer({ library: [WATCH, LONE], hardcover: [] }));
    await open();
    await search("book");
    expect(rs()).toEqual(["Terry Pratchett · Discworld City Watch #2 · 400 pages", "Some Author · 250 pages"]);
    // The sheet's header is a line only this task draws, and it names the series once too.
    expect(await planFor(0)).toBe("Terry Pratchett · Discworld City Watch #2 · ~110k words");
  });

  it("a Hardcover result's plan sheet stays author · words (AC-4)", async () => {
    await open();
    await search();
    expect(await planFor(1)).toBe("Marcus Sakey · ~88k words");
  });
});

describe("A result's place line links its names (task 5.9b, TASK-142: AC-2, AC-5)", () => {
  const MISTBORN: LibraryHit = {
    ...BLADE, id: "the-well-of-ascension-brandon-sanderson", title: "The Well of Ascension", author: "Brandon Sanderson",
    author_id: "brandon-sanderson", universe: "Cosmere", universe_id: "cosmere", series: "Mistborn", series_id: "mistborn",
    series_position: 4, page_count: 330, status: "to_read", level: "someday",
  };
  const res = (i: number) => dialog()!.querySelectorAll(".pane-search .row.res")[i];
  const links = (el: Element) => [...el.querySelectorAll<HTMLAnchorElement>(".rs a")]
    .map((a) => [a.textContent, a.getAttribute("href")]);

  it("a library book's author, universe and series are links to their pages; the #n and the pages stay text (AC-2)", async () => {
    searchAnswer = () => Response.json(answer({ library: [MISTBORN], hardcover: [SAKEY] }));
    await open();
    await search("mistborn");
    expect(links(res(0))).toEqual([
      ["Brandon Sanderson", "/books/authors/brandon-sanderson"],
      ["Cosmere", "/books/universes/cosmere"],
      ["Mistborn", "/books/series/mistborn"],
    ]);
    // The line reads as it did: the series link's name is the series alone, its #4 and the pages follow as text.
    expect(res(0).querySelector(".rs")!.textContent).toBe("Brandon Sanderson · Cosmere · Mistborn #4 · 330 pages");
  });

  it("a Hardcover-only result has no ids to link: its names are text, no <a> (AC-2)", async () => {
    searchAnswer = () => Response.json(answer({ library: [MISTBORN], hardcover: [{ ...SAKEY, series: "Some Series", position: 2 }] }));
    await open();
    await search("mistborn");
    expect(res(1).querySelector(".rs")!.textContent).toBe("Marcus Sakey · Some Series #2 · 320 pages");
    expect(res(1).querySelectorAll("a")).toHaveLength(0);
  });

  it("a library book with no series draws no series link; with no ids at all, no links (AC-1)", async () => {
    const LONE: LibraryHit = { ...MISTBORN, id: "lone", title: "Lone", series: null, series_id: null, series_position: null, universe: null, universe_id: null };
    const ORPHAN: LibraryHit = { ...LONE, id: "orphan", title: "Orphan", author_id: null };
    searchAnswer = () => Response.json(answer({ library: [LONE, ORPHAN], hardcover: [] }));
    await open();
    await search("lone");
    expect(links(res(0))).toEqual([["Brandon Sanderson", "/books/authors/brandon-sanderson"]]);
    expect(links(res(1))).toEqual([]);
    expect(res(1).querySelector(".rs")!.textContent).toBe("Brandon Sanderson · 330 pages");
  });

  it("the row is still named by its title and its tag alone, whatever its links say (AC-5)", async () => {
    searchAnswer = () => Response.json(answer({ library: [MISTBORN], hardcover: [] }));
    await open();
    await search("mistborn");
    expect(nameOf(res(0))).toBe("The Well of Ascension Someday");
  });

  it("the line is the row's one place line, class res-place on .rs, for the place-link style (AC-5)", async () => {
    searchAnswer = () => Response.json(answer({ library: [MISTBORN], hardcover: [SAKEY] }));
    await open();
    await search("mistborn");
    expect(dialog()!.querySelectorAll(".pane-search .row.res .rs.res-place")).toHaveLength(2);
  });
});

describe("Year or quarter… (task 2.3, AC-4)", () => {
  const Y = easternYear() + 1;
  const Q3 = `${Y}-Q3`;
  const pp = (name: string) => [...dialog()!.querySelectorAll<HTMLButtonElement>(".pp-chip")].find((b) => b.textContent!.startsWith(name))!;
  const primary = () => dialog()!.querySelector<HTMLButtonElement>(".pp .btnrow .btn:not(.sec)")!;
  const planButtons = () => [...dialog()!.querySelectorAll<HTMLButtonElement>(".res-plan")];
  const planCalls = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith("/api/plan?to="));
  /** Opens the picker and waits for it: Add books loads it on first use (next/dynamic), not with the page. */
  const opening = async (opener: Element) => {
    await click(opener);
    await vi.waitFor(() => {
      if (!dialog()?.querySelector(".pp-chips .pp-chip")) throw new Error("the picker hasn't loaded");
    });
    await act(async () => {});
  };
  const choosing = async (quarter = "Q3") => {
    await click(pp(String(Y)));
    await click(pp(quarter));
  };

  it("the chip opens the picker inside the same dialog; choosing a quarter sets Add to, and every result says it", async () => {
    await open();
    await opening(chip("Year or quarter…"));
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    const heading = dialog()!.querySelector("h2")!;
    expect(heading.textContent).toBe("Year or quarter");
    expect(document.activeElement).toBe(heading);
    expect(dialog()!.querySelector(".addb")!.hasAttribute("hidden")).toBe(true);
    // The next five years, then On deck and Someday; a year opens No quarter yet and Q1–Q4.
    expect([...dialog()!.querySelector(".pp-chips")!.querySelectorAll(".pp-chip")].map((b) => b.firstChild!.textContent))
      .toEqual([0, 1, 2, 3, 4].map((i) => String(Y - 1 + i)).concat(["On deck", "Someday"]));
    expect(dialog()!.textContent).not.toContain("planned ·");
    await choosing();
    expect(primary().textContent).toBe(`Choose Q3 ${Y}`);
    await click(primary());
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Add books");
    expect(dialog()!.querySelector(".addb")!.hasAttribute("hidden")).toBe(false);
    expect(chip(`Q3 ${Y}`).getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(chip(`Q3 ${Y}`));
    added = { ...added, destination: { kind: "period", period: Q3 }, statused: ["the-blade-itself-marcus-sakey"] };
    await search();
    expect(resultButtons().map((b) => b.textContent)).toEqual([`Add to Q3 ${Y}`, `Add to Q3 ${Y}`]);
    await click(resultButtons()[1]);
    expect(adds()).toEqual([{ item: { hardcover: SAKEY_ITEM }, destination: { kind: "period", period: Q3 } }]);
  });

  it("a result's own Year or quarter… adds that book at the end of a quarter, and Undo makes the row addable again", async () => {
    added = { ...added, destination: { kind: "period", period: Q3 }, statused: ["the-blade-itself-marcus-sakey"] };
    await open();
    await search();
    expect(planButtons().map((b) => b.textContent)).toEqual(["Year or quarter…", "Year or quarter…"]);
    await opening(planButtons()[1]);
    expect(dialog()!.querySelector("h2")!.textContent).toBe("The Blade Itself");
    // A book not planned yet: no *currently planned* badge. Its words come from the pages, 320 x 275.
    expect(dialog()!.textContent).not.toContain("planned ·");
    expect(dialog()!.textContent).toContain("~88k words");
    await choosing();
    expect(planCalls().at(-1)).toBe(`/api/plan?to=${Q3}&words=88000`);
    expect(primary().textContent).toBe(`Add to Q3 ${Y}`);
    await click(primary());
    expect(adds()).toEqual([{ item: { hardcover: SAKEY_ITEM }, destination: { kind: "period", period: Q3 } }]);
    // The Add to target is untouched; the row says where it went.
    expect(chip("Someday").getAttribute("aria-pressed")).toBe("true");
    expect(resultButtons()[1].textContent).toBe(`✓ Added to Q3 ${Y}`);
    expect(resultButtons()[0].textContent).toBe("Add to Someday");
    expect(document.querySelector(".toast-label")!.textContent).toBe(`Added to Q3 ${Y}`);
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect(init.method).toBe("DELETE");
    expect(JSON.parse(init.body).destination).toEqual({ kind: "period", period: Q3 });
    expect(resultButtons()[1].textContent).toBe("Add to Someday");
    expect(resultButtons()[1].hasAttribute("aria-disabled")).toBe(false);
    expect(planButtons()[1].hasAttribute("aria-disabled")).toBe(false);
  });

  it("‹ Add books and Cancel go back with focus on the control that opened the picker, writing nothing", async () => {
    await open();
    await search();
    await opening(planButtons()[0]);
    await click(button("‹ Add books")!);
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Add books");
    expect(document.activeElement).toBe(planButtons()[0]);
    await opening(planButtons()[0]);
    await click(button("Cancel", dialog()!.querySelector(".pp")!)!);
    expect(document.activeElement).toBe(planButtons()[0]);
    expect(adds()).toEqual([]);
  });

  it("the primary stays unavailable, with its reason, until a year and a quarter are chosen", async () => {
    await open();
    await opening(chip("Year or quarter…"));
    expect(primary().getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(primary().getAttribute("aria-describedby")!)!.textContent).toBe("Choose where it goes first.");
    await click(pp(String(Y)));
    expect(primary().getAttribute("aria-disabled")).toBe("true");
    await click(pp("No quarter yet"));
    expect(primary().textContent).toBe(`Choose ${Y}`);
    expect(primary().hasAttribute("aria-disabled")).toBe(false);
    await click(pp("Someday"));
    expect(dialog()!.querySelector(".pp-quarters")).toBeNull();
    expect(primary().textContent).toBe("Choose Someday");
  });
});

describe("By hand (AC-2)", () => {
  it("without a title and an author says so under each field and writes nothing", async () => {
    await open();
    await click(seg("By hand"));
    await submit(dialog()!.querySelector("form.byhand")!);
    for (const [field, message] of [["title", "Title is required"], ["author", "Author is required"]]) {
      const input = dialog()!.querySelector<HTMLInputElement>(`#hand-${field}`)!;
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toBe(`! ${message}`);
    }
    expect(document.activeElement).toBe(dialog()!.querySelector("#hand-title"));
    expect(adds()).toEqual([]);
  });

  it("sends what you typed, then clears for the next one", async () => {
    await open();
    await click(seg("By hand"));
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-title")!, " A Small Book ");
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-author")!, "New Author");
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-words")!, "85,000");
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(adds()).toEqual([{
      item: { hand: { title: "A Small Book", author: "New Author", series: null, position: null, pages: null, words: 85000 } },
      destination: { kind: "someday" },
    }]);
    expect(dialog()!.querySelector<HTMLInputElement>("#hand-title")!.value).toBe("");
  });
});

// The full page (`/books/add`), where a series page's gap row *Add* lands (task 5.9b, TASK-142: AC-3, AC-4).
describe("By hand from a gap row (task 5.9b, TASK-142: AC-3, AC-4)", () => {
  const page = async (props: { query?: string; hand?: { series: string; position: string; seriesId?: string } | null } = {}) => {
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} {...props} /></UndoProvider>));
    await act(async () => { await new Promise((r) => setImmediate(r)); });
  };
  const addb = () => container.querySelector<HTMLElement>(".addb")!;
  const field = (f: string) => container.querySelector<HTMLInputElement>(`#hand-${f}`)!;
  const pressed = () => [...container.querySelectorAll<HTMLButtonElement>(".seg button")]
    .filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent);

  it("opens with By hand selected, Series and # filled, and focus on Title, the first empty field (AC-3)", async () => {
    await page({ hand: { series: "The Dark Tower", position: "6" } });
    expect(pressed()).toEqual(["By hand"]);
    expect(addb().dataset.mode).toBe("hand");
    expect(field("series").value).toBe("The Dark Tower");
    expect(field("position").value).toBe("6");
    expect(field("title").value).toBe("");
    expect(field("author").value).toBe("");
    expect(document.activeElement).toBe(field("title"));
  });

  it("a number that wasn't one leaves # empty, and the series is still filled (AC-3)", async () => {
    await page({ hand: { series: "The Dark Tower", position: "" } });
    expect(field("series").value).toBe("The Dark Tower");
    expect(field("position").value).toBe("");
    expect(document.activeElement).toBe(field("title"));
  });

  it("saving sends the book in that series at that number, then clears for the next (AC-3)", async () => {
    await page({ hand: { series: "The Dark Tower", position: "6" } });
    await type(field("title"), "Song of Susannah");
    await type(field("author"), "Stephen King");
    await submit(container.querySelector("form.byhand")!);
    expect(adds()).toEqual([{
      item: { hand: { title: "Song of Susannah", author: "Stephen King", series: "The Dark Tower", position: 6, pages: null, words: null } },
      destination: { kind: "someday" },
    }]);
  });

  /** The one add so far, as it was sent: the book. */
  const sent = () => adds().at(-1).item.hand as Record<string, unknown>;
  const save = async (values: Record<string, string>) => {
    for (const [f, v] of Object.entries(values)) await type(field(f), v);
    await submit(container.querySelector("form.byhand")!);
  };
  const FOO = { series: "Foo.", position: "3", seriesId: "foo-x" };

  it("a link's series id goes with the book while Series holds the name it came with, case and spacing aside (task 5.19)", async () => {
    await page({ hand: FOO });
    await save({ title: "One", author: "Ann One" });
    expect(sent()).toMatchObject({ series: "Foo.", seriesId: "foo-x", position: 3 });
    act(() => root.unmount());
    root = createRoot(container);
    await page({ hand: FOO });
    await save({ title: "Two", author: "Ann One", series: "  fOO. " });
    expect(sent()).toMatchObject({ title: "Two", series: "fOO.", seriesId: "foo-x" });
  });

  it("Series changed to another name: the name goes alone (task 5.19, AC-3)", async () => {
    await page({ hand: FOO });
    await save({ title: "One", author: "Ann One", series: "Foo" });
    expect(sent()).toMatchObject({ series: "Foo", position: 3 });
    expect(sent()).not.toHaveProperty("seriesId");
  });

  it("the id is the first book's alone: once it is added, a series typed is a name (task 5.19)", async () => {
    await page({ hand: FOO });
    await save({ title: "One", author: "Ann One" });
    await save({ title: "Two", author: "Bob Two", series: "Foo." });
    expect(adds()).toHaveLength(2);
    expect(sent()).toMatchObject({ title: "Two", series: "Foo." });
    expect(sent()).not.toHaveProperty("seriesId");
  });

  it("a refused series is said under Series, tied to the field, with focus there and what was typed kept (task 5.19, AC-6)", async () => {
    const why = "You have 2 series called Foo, and the author doesn't say which.";
    await page({ hand: { series: "Foo", position: "3" } });
    const post = fetchMock.getMockImplementation() as typeof fetch;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (url === "/api/books" && init?.method === "POST"
      ? Response.json({ reason: "series", error: why }, { status: 409 }) : post(url, init)));
    await save({ title: "One", author: "Cy Three", pages: "300" });
    const err = container.querySelector("#hand-series-err")!;
    expect(err.textContent).toContain(why);
    expect(field("series").getAttribute("aria-invalid")).toBe("true");
    expect(field("series").getAttribute("aria-describedby")).toBe("hand-series-err");
    expect(document.activeElement).toBe(field("series"));
    // Said once, under the field, never as the page's own failure too.
    expect(container.querySelector(".add-failed")).toBeNull();
    expect(Object.fromEntries(["title", "author", "series", "position", "pages"].map((f) => [f, field(f).value])))
      .toEqual({ title: "One", author: "Cy Three", series: "Foo", position: "3", pages: "300" });
    // Another series typed goes through, and the line goes with it.
    fetchMock.mockImplementation(post);
    await save({ series: "Bar" });
    expect(sent()).toMatchObject({ title: "One", series: "Bar" });
    expect(container.querySelector("#hand-series-err")).toBeNull();
  });

  it("a series the Ledger doesn't hold is filled in all the same: the write makes it, as typing it does (AC-3)", async () => {
    await page({ hand: { series: "A Shared Link Series", position: "2" } });
    expect(field("series").value).toBe("A Shared Link Series");
  });

  it("with no new parameter, Search is selected and empty, as before (AC-4)", async () => {
    await page();
    expect(pressed()).toEqual(["Search"]);
    expect(addb().dataset.mode).toBe("search");
    expect(container.querySelector<HTMLInputElement>("#book-q")!.value).toBe("");
    expect(field("series").value).toBe("");
    expect(field("position").value).toBe("");
    expect(document.activeElement).not.toBe(field("title"));
  });

  it("?q= alone: Search holds the text, as before (AC-4)", async () => {
    await page({ query: "Dark Tower", hand: null });
    expect(pressed()).toEqual(["Search"]);
    expect(container.querySelector<HTMLInputElement>("#book-q")!.value).toBe("Dark Tower");
    expect(field("series").value).toBe("");
  });
});

describe("Coming out (task 5.7, TASK-100: AC-2, AC-3, AC-6)", () => {
  const dateField = () => dialog()!.querySelector<HTMLInputElement>("#release-date");
  const noDate = () => dialog()!.querySelector<HTMLInputElement>("#release-none");
  const check = (el: HTMLInputElement) => click(el);
  async function byHand(title = "Wind and Truth") {
    await click(seg("By hand"));
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-title")!, title);
    await type(dialog()!.querySelector<HTMLInputElement>("#hand-author")!, "Brandon Sanderson");
  }

  it("is offered in Search and By hand, not Paste; choosing it shows a labelled date field and a named No date yet", async () => {
    await open();
    expect(chip("Coming out")).toBeDefined();
    expect(dateField()).toBeNull();
    await click(chip("Coming out"));
    expect(chip("Coming out").getAttribute("aria-pressed")).toBe("true");
    // On Search each result has its own date (task 5.57), so the one field is By hand's.
    expect(dateField()).toBeNull();
    await click(seg("By hand"));
    expect(dateField()!.type).toBe("date");
    expect(dialog()!.querySelector(`label[for="release-date"]`)!.textContent).toBe("Release date");
    expect(noDate()!.type).toBe("checkbox");
    expect(dialog()!.querySelector(`label[for="release-none"]`)!.textContent).toBe("No date yet");
    expect(chip("Coming out").getAttribute("aria-pressed")).toBe("true");
    expect(button("Add to Coming out")).toBeDefined();
    // Paste a list is a list, and a release is one book's date (owner, Q3): leaving for it goes back to Someday.
    await click(seg("Paste a list"));
    expect(chips().map((c) => c.textContent)).not.toContain("Coming out");
    expect(chip("Someday").getAttribute("aria-pressed")).toBe("true");
    expect(dateField()).toBeNull();
  });

  it("with neither a date nor No date yet, the add is refused under the field, focus goes there, and nothing is sent", async () => {
    await open();
    await click(chip("Coming out"));
    await byHand();
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(dateField()!.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(dateField()!.getAttribute("aria-describedby")!)!.textContent)
      .toBe("! Pick a release date, or No date yet");
    expect(document.activeElement).toBe(dateField());
    expect(adds()).toEqual([]);
    // What you typed is still there.
    expect(dialog()!.querySelector<HTMLInputElement>("#hand-title")!.value).toBe("Wind and Truth");
    // A date that isn't a calendar day is refused the same way.
    await type(dateField()!, "2026-02-30");
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(adds()).toEqual([]);
    expect(dateField()!.getAttribute("aria-invalid")).toBe("true");
  });

  it("By hand with a date sends it as the destination; the error clears once it is right", async () => {
    added = { ...added, destination: { kind: "release", date: "2026-12-06", source: "hand" } };
    await open();
    await click(chip("Coming out"));
    await byHand();
    await submit(dialog()!.querySelector("form.byhand")!);
    await type(dateField()!, "2026-12-06");
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(adds()).toEqual([{
      item: { hand: { title: "Wind and Truth", author: "Brandon Sanderson", series: null, position: null, pages: null, words: null } },
      destination: { kind: "release", date: "2026-12-06", source: "hand" },
    }]);
    expect(dateField()!.hasAttribute("aria-invalid")).toBe(false);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to Coming out");
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body).destination]).toEqual(["DELETE", { kind: "release", date: "2026-12-06", source: "hand" }]);
  });

  it("No date yet clears the date and sends null; typing a date unticks it", async () => {
    await open();
    await click(chip("Coming out"));
    await byHand();
    await type(dateField()!, "2026-12-06");
    await check(noDate()!);
    expect(noDate()!.checked).toBe(true);
    expect(dateField()!.value).toBe("");
    await type(dateField()!, "2027-01-02");
    expect(noDate()!.checked).toBe(false);
    await check(noDate()!);
    await submit(dialog()!.querySelector("form.byhand")!);
    expect(adds()[0].destination).toEqual({ kind: "release", date: null });
  });

  it("a book you have on your list, or Unlisted, gets nothing, and the toast says where it is (owner, Q1)", async () => {
    added = { ...added, bookId: BLADE.id, reused: true, status: "unlisted", created: [], added: [] };
    await open();
    await click(chip("Coming out"));
    await search();
    await click(resultButtons()[0]);
    await click(dialog()!.querySelector(`[id="release-none-lib:${BLADE.id}"]`)!);
    await click(resultButtons()[0]);
    expect(adds()[0].destination).toEqual({ kind: "release", date: null });
    expect(document.querySelector(".toast-label")!.textContent).toBe("Already in your library");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · Unlisted");
    expect(document.querySelector(".toast-undo")).toBeNull();
  });

  it("a search result says Add to Coming out and sends the date; a book already coming out says so", async () => {
    added = { ...added, bookId: BLADE.id, reused: true, status: null, created: [], added: [] };
    await open();
    await click(chip("Coming out"));
    await search();
    expect(resultButtons()[0].textContent).toBe("Add to Coming out");
    await click(resultButtons()[0]);
    expect(adds()).toEqual([]);
    await type(dialog()!.querySelector<HTMLInputElement>(`[id="release-date-lib:${BLADE.id}"]`)!, "2026-12-06");
    await click(resultButtons()[0]);
    expect(adds()).toEqual([{ item: { use: BLADE.id }, destination: { kind: "release", date: "2026-12-06", source: "hand" } }]);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Already in your library");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · already on Coming out");
  });
});

describe("Coming out takes Hardcover's date (task 5.57, TASK-292: AC-1 to AC-3, AC-5)", () => {
  const DATED = { ...SAKEY, releaseDate: "2097-05-04" };
  const line = () => dialog()!.querySelector<HTMLElement>(".pane-search .res-release");
  const field = () => dialog()!.querySelector<HTMLInputElement>('[id="release-date-hc:1"]');
  const none = () => dialog()!.querySelector<HTMLInputElement>('[id="release-none-hc:1"]')!;
  const change = () => dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Change date: The Blade Itself"]');
  const sent = () => adds().map((a) => a.destination);
  async function comingOut(book: BookSearchAnswer["hardcover"][number]) {
    searchAnswer = () => Response.json(answer({ library: [], hardcover: [book] }));
    await open();
    await search();
    await click(chip("Coming out"));
  }

  it("a dated result says its date; one tap adds it with that date, and the toast names it (AC-1, AC-2)", async () => {
    await comingOut(DATED);
    expect(line()!.textContent).toBe("Out 4 May 2097 · Hardcover");
    expect(field()).toBeNull();
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "release", date: "2097-05-04", source: "hardcover" }]);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added to Coming out");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · out 4 May 2097");
  });

  it("Change date opens the field filled in; a date typed over it is sent as yours (AC-1)", async () => {
    await comingOut(DATED);
    expect(change()!.getAttribute("aria-expanded")).toBe("false");
    await click(change()!);
    expect(change()!.getAttribute("aria-expanded")).toBe("true");
    expect(field()!.value).toBe("2097-05-04");
    await act(async () => { await vi.waitFor(() => expect(document.activeElement).toBe(field())); });
    await type(field()!, "2097-06-01");
    // Closed again, the row says your date, without Hardcover's name on it.
    await click(change()!);
    expect(field()).toBeNull();
    expect(line()!.textContent).toBe("Out 1 Jun 2097");
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "release", date: "2097-06-01", source: "hand" }]);
  });

  it("a dated result's field cleared is refused; closed blank, Hardcover's date is back and is what the add sends", async () => {
    await comingOut(DATED);
    await click(change()!);
    await type(field()!, "");
    await click(resultButtons()[0]);
    expect(adds()).toEqual([]);
    expect(field()!.getAttribute("aria-invalid")).toBe("true");
    await click(change()!);
    expect(line()!.textContent).toBe("Out 4 May 2097 · Hardcover");
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "release", date: "2097-05-04", source: "hardcover" }]);
  });

  it("a dateless result says so; its add opens the field, tied to that line, and writes nothing until you choose (AC-3)", async () => {
    await comingOut(SAKEY);
    expect(line()!.textContent).toBe("No release date on Hardcover");
    expect(change()).toBeNull();
    expect(field()).toBeNull();
    await click(resultButtons()[0]);
    await act(async () => { await vi.waitFor(() => expect(document.activeElement).toBe(field())); });
    expect(document.getElementById(field()!.getAttribute("aria-describedby")!)!.textContent).toBe("No release date on Hardcover");
    expect(field()!.closest('[role="group"]')!.getAttribute("aria-label")).toBe("Release date: The Blade Itself");
    expect(field()!.hasAttribute("aria-invalid")).toBe(false);
    // Pressed again with neither: refused under the field, both lines tied to it.
    await click(resultButtons()[0]);
    expect(adds()).toEqual([]);
    expect(field()!.getAttribute("aria-invalid")).toBe("true");
    expect(field()!.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)!.textContent))
      .toEqual(["No release date on Hardcover", "! Pick a release date, or No date yet"]);
    await click(none());
    expect(field()!.hasAttribute("aria-invalid")).toBe(false);
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "release", date: null }]);
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The Blade Itself · no date yet");
    expect(field()).toBeNull();
  });

  it("a date typed for a dateless result is sent as yours", async () => {
    await comingOut(SAKEY);
    await click(resultButtons()[0]);
    await type(field()!, "2097-07-08");
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "release", date: "2097-07-08", source: "hand" }]);
  });

  it("any other destination shows no release date, and asks for none (AC-5)", async () => {
    await comingOut(SAKEY);
    await click(resultButtons()[0]);
    expect(field()).not.toBeNull();
    for (const other of ["Someday", "On deck", "Physical copy", "Want on paper"]) {
      await click(chip(other));
      expect([line(), field(), change()], other).toEqual([null, null, null]);
    }
    await click(resultButtons()[0]);
    expect(sent()).toEqual([{ kind: "want", format: "physical" }]);
  });
});

describe("a Hardcover result whose series is two of yours (task 5.19)", () => {
  it("says the route's reason, not that a book or shelf is gone", async () => {
    const why = "You have 2 series called Foo, and the author doesn't say which.";
    await open();
    await search();
    const post = fetchMock.getMockImplementation() as typeof fetch;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (url === "/api/books" && init?.method === "POST"
      ? Response.json({ reason: "series", error: why }, { status: 409 }) : post(url, init)));
    await click(resultButtons().at(-1)!);
    expect(adds()).toHaveLength(1);
    expect(dialog()!.querySelector(".add-failed")!.textContent).toContain(why);
    expect(dialog()!.querySelector("#hand-series-err")).toBeNull();
  });
});

describe("metadata pending (AC-4)", () => {
  it("a library book with no external record has the dashed cover and the italic line", async () => {
    await open();
    await search();
    const [mine, theirs] = [...dialog()!.querySelectorAll(".pane-search .row.res")];
    expect(mine.querySelector(".cv")!.getAttribute("data-enrich")).toBe("pending");
    expect(mine.querySelector(".enrich")!.textContent).toBe("metadata pending");
    expect(theirs.querySelector(".cv > img")!.getAttribute("src")).toBe(coverSrc(SAKEY.coverUrl, 40));
    expect(theirs.querySelector('[data-enrich="pending"]')).toBeNull();
  });

  it("an issue made by Add issues without Metron data is pending in Add issues' search too", async () => {
    fetchMock.mockImplementation(async () => Response.json({
      query: "thor 1", status: "ok", metron: [], catalog: [{
        key: "thor (1966) #1", label: "Thor (1966) #1", issueId: "thor-1966-1", metronId: null, coverDate: null,
        coverUrl: null, runs: 1, runTitles: ["Thor"], inThisRun: false, unparseable: false, idTaken: false, pending: true,
      }],
    }));
    act(() => root.render(<IssueSearch runId="thor" staged={new Set()} placed={new Set()} onToggle={() => {}} onAnswer={() => {}} onTypeInstead={() => {}} />));
    await type(container.querySelector<HTMLInputElement>("#issue-q")!, "thor 1");
    await submit(container.querySelector('form[role="search"]')!);
    const row = container.querySelector(".row.res")!;
    expect(row.querySelector(".cv")!.getAttribute("data-enrich")).toBe("pending");
    expect(row.querySelector(".enrich")!.textContent).toBe("metadata pending");
  });
});

describe("the sheet (AC-6)", () => {
  it("is a dialog labelled by its heading, which takes focus; the page behind is inert; nothing is asked on open", async () => {
    await open();
    const h = dialog()!.querySelector("h2")!;
    expect(h.textContent).toBe("Add books");
    expect(dialog()!.getAttribute("aria-labelledby")).toBe(h.id);
    expect(document.activeElement).toBe(h);
    // Everything behind it but the undo toast, which stays live above a sheet.
    const behind = [...container.children].filter((el) => !el.classList.contains("toast-region"));
    expect(behind.length).toBeGreaterThan(0);
    expect(behind.every((el) => el.hasAttribute("inert"))).toBe(true);
    expect(container.querySelector(".toast-region")!.closest("[inert]")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("labels every input", async () => {
    await open();
    for (const name of ["Search", "Paste a list", "By hand"]) {
      await click(seg(name));
      for (const input of dialog()!.querySelectorAll<HTMLElement>(".pane:not([hidden]) input, .pane:not([hidden]) textarea")) {
        expect(dialog()!.querySelector(`label[for="${input.id}"]`), input.id).not.toBeNull();
      }
    }
  });

  const routes: [string, () => Promise<void>][] = [
    ["Esc", async () => key(document.activeElement!, "Escape")],
    ["Back", async () => act(async () => { window.dispatchEvent(new PopStateEvent("popstate")); })],
    ["Cancel under Search", async () => click(button("Cancel")!)],
    ["By hand's Cancel", async () => { await click(seg("By hand")); await click(button("Cancel")!); }],
    ["Paste's confirm", async () => {
      await click(seg("Paste a list"));
      await type(dialog()!.querySelector("textarea")!, "Golden Son - Pierce Brown");
      await click(button("Check 1 line")!);
      await click(button("Add 1 book")!);
    }],
  ];
  for (const [name, close] of routes) {
    it(`closes by ${name}, and focus goes back to Add books`, async () => {
      await open();
      await close();
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(opener());
      expect(container.querySelector("[inert]")).toBeNull();
    });
  }

  it("Paste's confirm refreshes the page behind and leaves an undo", async () => {
    await open();
    await routes[4][1]();
    expect(router.refresh).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    expect(document.querySelector(".toast-label")!.textContent).toBe("1 book added to Someday");
  });
});

describe("checking several, and a whole series (task 5.55, TASK-287)", () => {
  const TBI = "The Blade Itself by Joe Abercrombie";
  const SAKEYS = "The Blade Itself by Marcus Sakey";
  const SOLO = { ...SAKEY, hardcoverId: 2, title: "Golden Son", authors: ["Pierce Brown"] };
  const OFFERS = { series: [{ id: 70, name: "Lanterns" }], authors: [{ id: 80, name: "Ada Quill" }] };
  const have = (over: Partial<LibraryMatch>): LibraryMatch =>
    ({ id: "x", title: "x", status: null, owned: [], wanted: [], shelves: [], planned: false, releasing: false, ...over });
  const listed = (hardcoverId: number, title: string, library: LibraryMatch | null = null, year = 2001): ListedBook => ({
    hardcoverId, title, subtitle: null, authors: ["Ada Quill"], authorIds: [80], series: "Lanterns", seriesId: 70,
    position: hardcoverId, year, releaseDate: null, pages: 300, coverUrl: null, library,
  });
  const list = (over: Partial<BookListAnswer> = {}): BookListAnswer => ({
    status: "ok", name: "Lanterns", more: false, wordsPerPage: 275,
    books: [listed(1, "One", have({ id: "one", owned: ["physical"] })), listed(2, "Two"), listed(3, "Three"), listed(4, "Four", null, 2999)],
    extras: [listed(5, "A Small Flame")], ...over,
  });

  beforeEach(() => {
    searchAnswer = () => Response.json(answer({ offers: OFFERS }));
    listAnswer = () => Response.json(list());
    bulkAnswer = (body) => Response.json({
      ok: true, destination: body.destination, books: [], created: ["c1"], added: ["c1", "the-blade-itself-joe-abercrombie"],
      statused: [], promoted: [], unparked: [],
    });
  });

  const box = (name: string) => dialog()!.querySelector<HTMLInputElement>(`input[type="checkbox"][aria-label="${name}"]`)!;
  const boxes = () => [...dialog()!.querySelectorAll<HTMLInputElement>('.res-check input')].filter((i) => !i.closest("[hidden]"));
  const bar = () => dialog()!.querySelector<HTMLElement>(".choicebar");
  const addChosen = () => bar()!.querySelector<HTMLButtonElement>(".choice-add")!;
  const bulks = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/books/bulk" && JSON.parse(i.body).picked)
    .map(([, i]) => JSON.parse(i.body));
  const lists = () => fetchMock.mock.calls.filter(([u]) => u === "/api/books/search/list").map(([, i]) => JSON.parse(i.body));
  const count = () => dialog()!.querySelector<HTMLElement>(".wl-count")!;
  const selectAll = () => dialog()!.querySelector<HTMLButtonElement>(".wl-all")!;
  /** The list's code loads on the first open, as the picker's does: wait on real ticks. */
  async function openList(name = "Whole series: Lanterns") {
    const offer = button(name)!;
    offer.focus();
    await click(offer);
    for (const until = Date.now() + 10_000; Date.now() < until && !dialog()!.querySelector(".wl-row, .wl .statusline");) {
      await act(async () => { await new Promise((r) => setImmediate(r)); });
    }
  }

  it("every result has a checkbox named for its book; the choice stays across searches and destinations, and unchecking the last takes the bar away (AC-2)", async () => {
    await open();
    await search();
    expect(boxes().map((b) => b.getAttribute("aria-label"))).toEqual([TBI, SAKEYS]);
    expect(bar()).toBeNull();
    await click(box(TBI));
    await click(box(SAKEYS));
    expect(addChosen().textContent).toBe("Add 2 to Someday");
    expect(button("2 checked")).toBeDefined();

    searchAnswer = () => Response.json(answer({ query: "golden", library: [], hardcover: [SOLO] }));
    await search("golden");
    expect(addChosen().textContent).toBe("Add 2 to Someday");
    await click(box("Golden Son by Pierce Brown"));
    await click(chip("Physical copy"));
    expect(addChosen().textContent).toBe("Add 3 to Physical copy");

    // What is checked can be seen, taken off one at a time, or cleared, with focus kept off the body.
    await click(button("3 checked")!);
    expect(button("3 checked")!.getAttribute("aria-expanded")).toBe("true");
    expect([...bar()!.querySelectorAll("li")].map((li) => li.querySelector("span")!.textContent)).toEqual([TBI, SAKEYS, "Golden Son by Pierce Brown"]);
    await click(bar()!.querySelector(`button[aria-label="Remove ${TBI}"]`)!);
    await click(bar()!.querySelector(`button[aria-label="Remove ${SAKEYS}"]`)!);
    expect(addChosen().textContent).toBe("Add 1 to Physical copy");
    await click(box("Golden Son by Pierce Brown"));
    expect(bar()).toBeNull();
    await click(box("Golden Son by Pierce Brown"));
    await click(button("Clear")!);
    expect(bar()).toBeNull();
    expect(box("Golden Son by Pierce Brown").checked).toBe(false);
    expect(document.activeElement).not.toBe(document.body);
  });

  it("one tap adds what is checked, once, with one toast whose Undo takes it all back", async () => {
    await open();
    await search();
    await click(chip("Physical copy"));
    await click(box(TBI));
    await click(box(SAKEYS));
    let release!: (r: Response) => void;
    const body = bulkAnswer;
    bulkAnswer = () => new Promise<Response>((r) => { release = r; });
    await click(addChosen());
    await click(addChosen());
    await act(async () => { release(await body(bulks()[0])); });
    expect(bulks()).toEqual([{
      picked: [{ use: "the-blade-itself-joe-abercrombie" }, { hardcover: { ...SAKEY_ITEM, series: null, position: null } }],
      destination: { kind: "owned", format: "physical" },
    }]);
    expect(bar()).toBeNull();
    expect(box(TBI).checked).toBe(false);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added 2 to Physical copy");
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body)]).toEqual(["DELETE", {
      destination: { kind: "owned", format: "physical" }, created: ["c1"], added: ["c1", "the-blade-itself-joe-abercrombie"], statused: [],
    }]);
  });

  it("planned books the add moved: the toast counts them, and Undo's DELETE carries the rows they left (D-300)", async () => {
    const moved = [{ bookId: "the-blade-itself-joe-abercrombie", prior: [{ period: "2028", ordinal: null }] }];
    bulkAnswer = (body) => Response.json({
      ok: true, destination: body.destination, books: [], created: ["c1"], added: ["c1", "the-blade-itself-joe-abercrombie"],
      statused: ["c1"], promoted: [], unparked: [], moved,
    });
    await open();
    await search();
    await click(chip("On deck"));
    await click(box(TBI));
    await click(box(SAKEYS));
    await click(addChosen());
    expect(document.querySelector(".toast-detail")!.textContent).toBe("1 moved from another place in your plan");
    await click(document.querySelector(".toast-undo")!);
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect([init.method, JSON.parse(init.body).moved]).toEqual(["DELETE", moved]);
  });

  it("a failed add keeps the choice, and Try again sends it once (AC-4)", async () => {
    await open();
    await search();
    await click(box(TBI));
    await click(box(SAKEYS));
    const ok = bulkAnswer;
    bulkAnswer = () => new Response("down", { status: 500 });
    await click(addChosen());
    expect(bar()!.querySelector('[role="alert"]')!.textContent).toContain("Couldn't add them.");
    expect(addChosen().textContent).toBe("Try again");
    expect([box(TBI).checked, box(SAKEYS).checked]).toEqual([true, true]);
    expect(document.querySelector(".toast-label")).toBeNull();
    bulkAnswer = ok;
    await click(addChosen());
    expect(bulks()).toHaveLength(2);
    expect(bulks()[1]).toEqual(bulks()[0]);
    expect(bar()).toBeNull();
  });

  it("a book removed meanwhile is a 409 whose words are the route's", async () => {
    await open();
    await search();
    await click(box(TBI));
    bulkAnswer = () => Response.json({ error: "The Blade Itself is no longer in your library. Search again.", missing: [] }, { status: 409 });
    await click(addChosen());
    expect(bar()!.querySelector('[role="alert"]')!.textContent).toContain("The Blade Itself is no longer in your library.");
    expect(box(TBI).checked).toBe(true);
  });

  // Task 6.78: the add of several goes through `send`; each refusal keeps its words.
  it("several to a shelf name in use: the route's reason under the name, and nothing else", async () => {
    await open();
    await search();
    await click(chip("Shelf…"));
    await click(button("New shelf…")!);
    await click(box(TBI));
    await type(dialog()!.querySelector<HTMLInputElement>("#addto-new-name")!, "Dark Tower");
    bulkAnswer = () => Response.json({ reason: "taken", error: "You already have a shelf called Dark Tower." }, { status: 409 });
    await click(addChosen());
    expect(dialog()!.querySelector("#addto-new-why")!.textContent).toBe("! You already have a shelf called Dark Tower.");
    expect(bar()!.querySelector('[role="alert"]')).toBeNull();
    expect(box(TBI).checked).toBe(true);
  });

  it.each<[number, string]>([[400, "internal words"], [404, "Couldn't add them."]])(
    "several refused with a %i says: %s", async (status, line) => {
      await open();
      await search();
      await click(box(TBI));
      bulkAnswer = () => Response.json({ error: "internal words" }, { status });
      await click(addChosen());
      const said = bar()!.querySelector('[role="alert"]')!.textContent;
      expect(said).toContain(line);
      expect(said!.includes("internal words")).toBe(status === 400);
    });

  it("leaving a list stops its request", async () => {
    listAnswer = () => new Promise<Response>(() => {});
    await open();
    await search();
    await click(button("Whole series: Lanterns")!);
    const asked = () => fetchMock.mock.calls.filter(([u]) => u === "/api/books/search/list");
    for (const until = Date.now() + 10_000; Date.now() < until && asked().length === 0;) {
      await act(async () => { await new Promise((r) => setImmediate(r)); });
    }
    const signal = asked()[0][1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    await click(button("‹ Results")!);
    expect(signal.aborted).toBe(true);
  });

  it("a series opens on its heading, Select all is announced with its count, and going back returns to the series' button (AC-3)", async () => {
    await open();
    await search();
    await click(chip("Physical copy"));
    await openList();
    expect(lists()).toEqual([{ series: 70 }]);
    const heading = dialog()!.querySelector<HTMLElement>(".wl h3")!;
    expect(heading.textContent).toBe("Lanterns");
    expect(document.activeElement).toBe(heading);
    expect(dialog()!.querySelector<HTMLElement>("#book-q")!.closest("[hidden]")).not.toBeNull();
    // One is owned, one not out yet: the other two are what Select all checks.
    expect(count().textContent).toBe("2 of 4 · 1 already owned · 1 not out yet");
    expect(count().getAttribute("role")).toBe("status");
    expect(selectAll().getAttribute("aria-describedby")).toBe(count().id);
    expect(dialog()!.querySelector(".wl")!.textContent).toContain("Novellas and extras");
    expect(dialog()!.querySelector(".wl")!.textContent).toContain("Owned on paper");
    await click(selectAll());
    expect(boxes().filter((b) => b.checked).map((b) => b.getAttribute("aria-label"))).toEqual(["Two by Ada Quill", "Three by Ada Quill"]);
    expect(addChosen().textContent).toBe("Add 2 to Physical copy");
    expect(selectAll().textContent).toBe("Unselect all");
    await click(selectAll());
    expect(bar()).toBeNull();

    await click(button("‹ Results")!);
    expect(document.activeElement).toBe(button("Whole series: Lanterns"));
    expect(button("Add to Physical copy")).toBeDefined();
    // Another opening asks again (the server's cache answers it).
    listAnswer = () => Response.json(list({ name: "Ada Quill", extras: [] }));
    await openList("Everything by Ada Quill");
    expect(lists().at(-1)).toEqual({ author: 80 });
    expect(dialog()!.querySelector(".wl h3")!.textContent).toBe("Everything by Ada Quill");
  });

  it("a list says when it was cut, and when there is nothing, and an add asks it again", async () => {
    listAnswer = () => Response.json(list({ more: true }));
    await open();
    await search();
    await openList();
    expect(dialog()!.querySelector(".wl")!.textContent).toContain("Only the first 200 are listed.");
    await click(box("Two by Ada Quill"));
    listAnswer = () => Response.json(list({ books: [listed(2, "Two", have({ id: "two", owned: ["physical"] }))], extras: [] }));
    await click(addChosen());
    expect(lists()).toHaveLength(2);
    expect(dialog()!.querySelector(".wl")!.textContent).toContain("Owned on paper");
    await click(button("‹ Results")!);
    listAnswer = () => Response.json(list({ name: null, books: [], extras: [] }));
    await openList();
    expect(dialog()!.querySelector(".wl")!.textContent).toContain("Hardcover has nothing for this series.");
  });

  it("when Hardcover is busy the list shows the wait, retries once, and the search results stay (AC-5)", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      listAnswer = () => Response.json(list({ status: "rate_limited", retryIn: 3, name: null, books: [], extras: [] }));
      await open();
      await search();
      await openList();
      const wl = () => dialog()!.querySelector(".wl")!;
      expect(wl().querySelector(".statusline.wait")!.textContent).toContain("Hardcover is busy. Retrying in 3s.");
      for (let i = 0; i < 3; i++) await act(async () => { vi.advanceTimersByTime(1000); });
      expect(lists()).toHaveLength(2);
      for (let i = 0; i < 3; i++) await act(async () => { vi.advanceTimersByTime(1000); });
      expect(lists()).toHaveLength(2);
      expect(wl().textContent).toContain("Hardcover is busy. Try again later.");
      await click(button("‹ Results")!);
      expect(resultButtons().filter((b) => !b.closest("[hidden]"))).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the countdown's own retry lists the books and leaves focus where it was", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      listAnswer = () => Response.json(list({ status: "rate_limited", retryIn: 2, name: null, books: [], extras: [] }));
      await open();
      await search();
      await openList();
      const back = button("‹ Results")!;
      back.focus();
      listAnswer = () => Response.json(list());
      for (let i = 0; i < 2; i++) await act(async () => { vi.advanceTimersByTime(1000); });
      expect(lists()).toHaveLength(2);
      expect(dialog()!.querySelectorAll(".wl-row")).toHaveLength(5);
      expect(dialog()!.querySelector(".wl .statusline")).toBeNull();
      expect(document.activeElement).toBe(back);
    } finally {
      vi.useRealTimers();
    }
  });

  it("while Hardcover is asked, the list says so over skeleton rows", async () => {
    let release!: (r: Response) => void;
    listAnswer = () => new Promise<Response>((r) => { release = r; }) as unknown as Response;
    await open();
    await search();
    await openList();
    const wl = () => dialog()!.querySelector(".wl")!;
    expect(wl().querySelector('[role="status"] .statusline')!.textContent).toBe("Asking Hardcover…");
    expect(wl().querySelectorAll(".sk").length).toBeGreaterThan(0);
    expect(wl().querySelector(".wl-row")).toBeNull();
    await act(async () => { release(Response.json(list())); });
    expect(wl().textContent).not.toContain("Asking Hardcover…");
    expect(wl().querySelectorAll(".sk")).toHaveLength(0);
    expect(wl().querySelectorAll(".wl-row")).toHaveLength(5);
  });

  it.each([["unconfigured", "Hardcover isn't set up."], ["error", "Hardcover didn't respond."]] as const)(
    "a list answered %s says so, with no rows", async (status, words) => {
      listAnswer = () => Response.json(list({ status, name: null, books: [], extras: [] }));
      await open();
      await search();
      await openList();
      const wl = dialog()!.querySelector(".wl")!;
      expect(wl.querySelector(".statusline.err")!.textContent).toContain(words);
      expect(wl.querySelector(".wl-row")).toBeNull();
      expect(button("Try again") !== undefined).toBe(status === "error");
    });

  it.each<[string, () => Response]>([
    ["refused", () => Response.json({ error: "internal words" }, { status: 400 })],
    ["dropped", () => { throw new TypeError("Failed to fetch"); }],
  ])("a list %s is the same error, with nothing of the route's (task 6.78)", async (_name, res) => {
    listAnswer = res;
    await open();
    await search();
    await openList();
    expect(dialog()!.querySelector(".wl .statusline.err")!.textContent).toContain("Hardcover didn't respond.");
    expect(dialog()!.textContent).not.toContain("internal words");
  });

  it("a list Hardcover fails is an error with Try again", async () => {
    listAnswer = () => new Response("down", { status: 500 });
    await open();
    await search();
    await openList();
    expect(dialog()!.querySelector(".wl .statusline.err")!.textContent).toContain("Hardcover didn't respond.");
    listAnswer = () => Response.json(list());
    const again = button("Try again")!;
    again.focus();
    await click(again);
    expect(dialog()!.querySelector(".wl-row")).not.toBeNull();
    // The button went with the error: focus is on the list's heading, not the page.
    expect(document.activeElement).toBe(dialog()!.querySelector(".wl-head"));
  });

  it("a book checked while the add is out stays checked, and the bar counts it", async () => {
    await open();
    await search();
    await click(box(TBI));
    const ok = bulkAnswer;
    let release!: (r: Response) => void;
    bulkAnswer = () => new Promise<Response>((r) => { release = r; });
    await click(addChosen());
    await click(box(SAKEYS));
    await act(async () => { release(await ok(bulks()[0])); });
    expect([box(TBI).checked, box(SAKEYS).checked]).toEqual([false, true]);
    expect(addChosen().textContent).toBe("Add 1 to Someday");
  });

  it("an add takes 100 books at most: Select all checks the first 100, and the next box won't check", async () => {
    listAnswer = () => Response.json(list({ books: Array.from({ length: 103 }, (_, i) => listed(100 + i, `Book ${i + 1}`)), extras: [] }));
    await open();
    await search();
    await openList();
    await click(selectAll());
    expect(boxes().filter((b) => b.checked)).toHaveLength(100);
    expect(addChosen().textContent).toBe("Add 100 to Someday");
    expect(bar()!.textContent).toContain("100 books at most");
    const next = box("Book 101 by Ada Quill");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(next.getAttribute("aria-describedby")!)!.textContent).toBe("100 books at most");
    await click(next);
    expect(next.checked).toBe(false);
    expect(addChosen().textContent).toBe("Add 100 to Someday");
    expect(selectAll().textContent).toBe("Select all");
    expect(selectAll().getAttribute("aria-disabled")).toBe("true");
  });

  describe("several to Coming out, a date each (task 5.57, TASK-292)", () => {
    const DATED = { ...SAKEY, hardcoverId: 7, title: "Dated One", releaseDate: "2097-05-04" };
    const ALSO = { ...SAKEY, hardcoverId: 8, title: "Dated Two", releaseDate: "2097-06-01" };
    const note = () => bar()!.querySelector<HTMLElement>(".choice-undated");
    const field = (id: number) => bar()!.querySelector<HTMLInputElement>(`[id="release-date-bar-hc:${id}"]`);
    const noneOf = (id: number) => bar()!.querySelector<HTMLInputElement>(`[id="release-none-bar-hc:${id}"]`);
    const sent = () => bulks().map((b) => [b.destination, b.picked.map((p: Record<string, unknown>) => [p.releaseDate, p.releaseSource])]);
    async function checkAll(hardcover: BookSearchAnswer["hardcover"]) {
      searchAnswer = () => Response.json(answer({ library: [], hardcover }));
      await open();
      await search();
      await click(chip("Coming out"));
      for (const b of boxes()) await click(b);
    }

    it("the bar counts the dateless one, asks for it, and No date yet for it adds all three in one add with one Undo (AC-4)", async () => {
      await checkAll([DATED, SAKEY, ALSO]);
      expect(note()!.textContent).toBe("1 has no release date");
      await click(addChosen());
      expect(bulks()).toEqual([]);
      // Its list opens on the one that is missing, tied to the line that says why; the dated ones say their dates.
      await act(async () => { await vi.waitFor(() => expect(document.activeElement).toBe(field(1))); });
      expect(document.getElementById(field(1)!.getAttribute("aria-describedby")!)).toBe(note());
      expect([field(7), field(8)]).toEqual([null, null]);
      expect([...bar()!.querySelectorAll(".res-release")].map((l) => l.textContent))
        .toEqual(["Out 4 May 2097 · Hardcover", "Out 1 Jun 2097 · Hardcover"]);
      expect(field(1)!.hasAttribute("aria-invalid")).toBe(false);
      // Again with nothing chosen: refused under the field.
      await click(addChosen());
      expect(bulks()).toEqual([]);
      expect(field(1)!.getAttribute("aria-invalid")).toBe("true");
      await click(noneOf(1)!);
      expect(note()!.textContent).toBe("");
      await click(addChosen());
      expect(sent()).toEqual([[{ kind: "release", date: null },
        [["2097-05-04", "hardcover"], [null, undefined], ["2097-06-01", "hardcover"]]]]);
      expect(document.querySelectorAll(".toast-undo")).toHaveLength(1);
      await click(document.querySelector(".toast-undo")!);
      expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "DELETE")).toHaveLength(1);
    });

    it("counts two; a typed date is yours, and a dated one can be changed in the list", async () => {
      await checkAll([SAKEY, SOLO, DATED]);
      expect(note()!.textContent).toBe("2 have no release date");
      await click(addChosen());
      await type(field(1)!, "2097-01-02");
      // The field stays while it is typed in, and the count follows.
      expect(field(1)!.value).toBe("2097-01-02");
      expect(note()!.textContent).toBe("1 has no release date");
      await click(noneOf(2)!);
      await click(bar()!.querySelector('button[aria-label="Change date: Dated One by Marcus Sakey"]')!);
      expect(field(7)!.value).toBe("2097-05-04");
      await type(field(7)!, "2097-05-05");
      await click(addChosen());
      expect(sent()).toEqual([[{ kind: "release", date: null }, [["2097-01-02", "hand"], [null, undefined], ["2097-05-05", "hand"]]]]);
    });

    it("a series' list says each book's date, and only for Coming out (AC-5)", async () => {
      listAnswer = () => Response.json(list({ books: [{ ...listed(2, "Two"), releaseDate: "2097-05-04" }, listed(3, "Three")], extras: [] }));
      await open();
      await search();
      await openList();
      const lines = () => [...dialog()!.querySelectorAll(".wl .res-release")].map((l) => l.textContent);
      expect(lines()).toEqual([]);
      await click(chip("Coming out"));
      expect(lines()).toEqual(["Out 4 May 2097 · Hardcover", "No release date on Hardcover"]);
      await click(selectAll());
      expect(note()!.textContent).toBe("1 has no release date");
      await click(chip("Someday"));
      expect(note()).toBeNull();
      await click(addChosen());
      expect(sent()).toEqual([[{ kind: "someday" }, [[undefined, undefined], [undefined, undefined]]]]);
    });
  });

  it("several to a new shelf: no name sends nothing; named, Add to becomes the shelf, and Undo takes it away again", async () => {
    await open();
    await search();
    await click(chip("Shelf…"));
    await click(button("New shelf…")!);
    await click(box(TBI));
    await click(box(SAKEYS));
    await click(addChosen());
    expect(bulks()).toEqual([]);
    const name = dialog()!.querySelector<HTMLInputElement>("#addto-new-name")!;
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(name);
    bulkAnswer = () => Response.json({
      ok: true, destination: { kind: "shelf", shelfId: "dark-tower" }, newShelf: true, books: [], created: ["c1"],
      added: ["c1", "the-blade-itself-joe-abercrombie"], statused: [], promoted: [], unparked: [],
    });
    await type(name, "Dark Tower");
    await click(addChosen());
    expect(bulks().map((b) => b.destination)).toEqual([{ kind: "new_shelf", name: "Dark Tower" }]);
    expect(chip("Dark Tower").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".toast-label")!.textContent).toBe("Added 2 to Dark Tower");
    await click(document.querySelector(".toast-undo")!);
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body).newShelf).toBe(true);
    expect(dialog()!.querySelector<HTMLInputElement>("#addto-new-name")!.value).toBe("Dark Tower");
    expect(button("New shelf…")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("an open list asks again after the add and after its Undo, and a failed quiet ask leaves it up", async () => {
    await open();
    await search();
    await openList();
    await click(box("Two by Ada Quill"));
    listAnswer = () => new Response("down", { status: 500 });
    await click(addChosen());
    expect(lists()).toHaveLength(2);
    expect(dialog()!.querySelectorAll(".wl-row")).toHaveLength(5);
    expect(dialog()!.querySelector(".wl .statusline")).toBeNull();
    listAnswer = () => Response.json(list({ extras: [] }));
    await click(document.querySelector(".toast-undo")!);
    expect(lists()).toHaveLength(3);
    expect(dialog()!.querySelectorAll(".wl-row")).toHaveLength(4);
  });
});

describe("one add or several send the same (task 5.55b, TASK-323)", () => {
  const SERIES = { ...SAKEY, hardcoverId: 7, title: "Salt", series: "Glass Coast", seriesId: 20, position: 3 };
  const box = () => dialog()!.querySelector<HTMLInputElement>('input[type="checkbox"][aria-label^="Salt"]')!;
  const addAll = () => click(dialog()!.querySelector(".choice-add")!);
  const bulkBodies = () => fetchMock.mock.calls.filter(([u]) => u === "/api/books/bulk").map(([, i]) => JSON.parse(i.body));
  const withNote = async () => {
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} note={5} /></UndoProvider>));
    await type(container.querySelector<HTMLInputElement>("#book-q")!, "salt");
    await submit(container.querySelector('form[role="search"]')!);
  };
  const tick = () => click(container.querySelector('input[type="checkbox"][aria-label^="Salt"]')!);
  const bar = () => click(container.querySelector(".choice-add")!);
  const detail = () => document.querySelector(".toast-detail")?.textContent ?? "";
  const undos = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/books" && i?.method === "DELETE").map(([, i]) => JSON.parse(i.body));
  beforeEach(() => {
    searchAnswer = () => Response.json(answer({ hardcover: [SERIES] }));
    bulkAnswer = (body) => Response.json({
      ok: true, destination: body.destination, books: [{ bookId: "salt", title: "Salt", reused: false }], created: ["salt"],
      added: ["salt"], statused: [], promoted: [], unparked: [], note: body.note ?? null,
    });
  });

  it("a result's own button and the bar send the same book, series and position with it (AC-1)", async () => {
    await open();
    await search();
    await click(box());
    await addAll();
    await click(document.querySelector(".toast-undo")!);
    await click(resultButtons().find((b) => b.closest("li")!.textContent!.includes("Salt"))!);
    expect(adds()[0].item).toEqual(bulkBodies()[0].picked[0]);
    expect(adds()[0].item.hardcover).toMatchObject({ series: "Glass Coast", position: 3 });
  });

  it("from a note, the bar's add sends it once, says it is resolved, and Undo reopens it (AC-1, AC-6)", async () => {
    await withNote();
    await tick();
    await bar();
    expect(bulkBodies()[0].note).toBe(5);
    expect(detail()).toBe("inbox note resolved");
    await click(document.querySelector(".toast-undo")!);
    expect(undos()[0].note).toEqual({ id: 5, bookId: "salt" });
    // The book is ticked again and the note is back (task 6.111): the next add resolves it.
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"][aria-label^="Salt"]')!.checked).toBe(true);
    await bar();
    expect(bulkBodies()[1].note).toBe(5);
  });

  it("a note the server says it didn't resolve is not mentioned, and Undo sends none (AC-4)", async () => {
    const ok = bulkAnswer;
    bulkAnswer = async (body) => Response.json({ ...await (await ok(body)).json(), note: null });
    await withNote();
    await tick();
    await bar();
    expect(detail()).toBe("");
    await click(document.querySelector(".toast-undo")!);
    expect(undos()[0]).not.toHaveProperty("note");
  });

  it("an add of several that writes nothing still says the note is resolved", async () => {
    bulkAnswer = (body) => Response.json({
      ok: true, destination: body.destination, books: [{ bookId: "salt", title: "Salt", reused: true }], created: [],
      added: [], statused: [], promoted: [], unparked: [], note: 5,
    });
    await withNote();
    await tick();
    await bar();
    expect(document.querySelector(".toast-label")!.textContent).toBe("Already in your library");
    expect(detail()).toBe("1 already listed · inbox note resolved");
  });

  it("a refused add keeps the note for the next try", async () => {
    const ok = bulkAnswer;
    bulkAnswer = () => Response.json({ error: "no" }, { status: 409 });
    await withNote();
    await tick();
    await bar();
    bulkAnswer = ok;
    await bar();
    expect(bulkBodies().map((b) => b.note)).toEqual([5, 5]);
  });
});

// 6.111 (TASK-427): *Undo* puts back what was sent, if the form is still empty, and gives the note back.
describe("Undo gives back what you typed or checked (6.111, TASK-427)", () => {
  const SALT = { ...SAKEY, hardcoverId: 7, title: "Salt" };
  const page = async (props: { hand?: { series: string; position: string; seriesId?: string } | null } = {}) => {
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} note={5} {...props} /></UndoProvider>));
    await act(async () => { await new Promise((r) => setImmediate(r)); });
  };
  const field = (f: string) => container.querySelector<HTMLInputElement>(`#hand-${f}`)!;
  const byHandTab = () => click([...container.querySelectorAll(".seg button")].find((b) => b.textContent === "By hand")!);
  const save = async (values: Record<string, string>) => {
    for (const [f, v] of Object.entries(values)) await type(field(f), v);
    await submit(container.querySelector("form.byhand")!);
  };
  const BOOK = { title: "Song of Susannah", author: "Stephen King", words: "85,000" };
  const undo = () => click(document.querySelector(".toast-undo")!);
  /** The line, before the form's, that says what came back. */
  const said = () => container.querySelector(".addb")!.previousElementSibling!.textContent;
  const find = async () => {
    await type(container.querySelector<HTMLInputElement>("#book-q")!, "salt");
    await submit(container.querySelector('form[role="search"]')!);
  };
  const box = (name: string) => container.querySelector<HTMLInputElement>(`input[type="checkbox"][aria-label^="${name}"]`)!;
  const bar = () => click(container.querySelector(".choice-add")!);
  const bulks = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/books/bulk" && JSON.parse(i.body).picked)
    .map(([, i]) => JSON.parse(i.body));
  /** What the next DELETE answers: held until `release` when asked, or refused. */
  let refuse: boolean;
  let hold: Promise<void> | null;

  beforeEach(() => {
    refuse = false;
    hold = null;
    searchAnswer = () => Response.json(answer({ hardcover: [SALT] }));
    const answers = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/books" && init?.method === "DELETE") {
        if (hold) await hold;
        if (refuse) return Response.json({ error: "gone" }, { status: 409 });
      }
      if (url === "/api/books" && init?.method === "POST") {
        const body = JSON.parse(init.body as string);
        return Response.json({ ...added, note: body.note ?? null });
      }
      return answers(url, init);
    });
    bulkAnswer = (body) => Response.json({
      ok: true, destination: body.destination,
      books: [{ bookId: "tbi", title: "The Blade Itself", reused: false }, { bookId: "salt", title: "Salt", reused: false }],
      created: ["tbi", "salt"], added: ["tbi", "salt"], statused: [], promoted: [], unparked: [], note: body.note ?? null,
    });
  });

  it("By hand: the fields read as typed, the note comes back, and it is said once (AC-1, AC-6)", async () => {
    await page();
    await byHandTab();
    expect(said()).toBe("");
    await save(BOOK);
    expect(field("title").value).toBe("");
    await undo();
    expect([field("title").value, field("author").value, field("words").value]).toEqual(["Song of Susannah", "Stephen King", "85,000"]);
    expect(said()).toBe("What you typed is back.");
    await submit(container.querySelector("form.byhand")!);
    expect(said()).toBe("");
    expect(adds()).toHaveLength(2);
    expect(adds()[1]).toEqual(adds()[0]);
    expect(adds()[1].note).toBe(5);
  });

  it("By hand from a gap row: the second add carries the same series id, and a field's error goes", async () => {
    await page({ hand: { series: "Foo.", position: "3", seriesId: "foo-x" } });
    await save({ title: "A", author: "B" });
    await submit(container.querySelector("form.byhand")!);
    expect(field("title").getAttribute("aria-invalid")).toBe("true");
    await undo();
    expect(field("title").value).toBe("A");
    expect(field("title").hasAttribute("aria-invalid")).toBe(false);
    await submit(container.querySelector("form.byhand")!);
    expect(adds()[1]).toEqual(adds()[0]);
    expect(adds()[1].item.hand.seriesId).toBe("foo-x");
  });

  it("By hand: a title typed before Undo, or while it is out, stays, and the note still comes back (AC-3)", async () => {
    await page();
    await byHandTab();
    await save(BOOK);
    await type(field("title"), "Wizard and Glass");
    await undo();
    expect([field("title").value, field("author").value]).toEqual(["Wizard and Glass", ""]);
    expect(said()).toBe("");
    await save({ author: "Stephen King" });
    expect(adds()[1].note).toBe(5);

    let release!: () => void;
    hold = new Promise<void>((r) => { release = r; });
    await undo();
    await type(field("title"), "Wolves");
    await act(async () => release());
    expect([field("title").value, field("author").value]).toEqual(["Wolves", ""]);
    expect(said()).toBe("");
  });

  it("with another way of adding open at Undo, neither the fields nor the ticks come back (AC-3)", async () => {
    const tab = (name: string) => click([...container.querySelectorAll(".seg button")].find((b) => b.textContent === name)!);
    await page();
    await byHandTab();
    await save(BOOK);
    await tab("Search");
    await undo();
    expect([field("title").value, field("author").value, field("words").value]).toEqual(["", "", ""]);
    expect(said()).toBe("");

    await find();
    await click(box("The Blade Itself"));
    await click(box("Salt"));
    await bar();
    await tab("Paste a list");
    await undo();
    expect([box("The Blade Itself").checked, box("Salt").checked]).toEqual([false, false]);
    expect(said()).toBe("");
  });

  it("checked books: both are ticked again; a book checked since is left alone, and the note comes back (AC-1, AC-3)", async () => {
    await page();
    await find();
    await click(box("The Blade Itself"));
    await click(box("Salt"));
    await bar();
    await undo();
    expect([box("The Blade Itself").checked, box("Salt").checked]).toEqual([true, true]);
    expect(said()).toBe("Your 2 checked books are back.");
    await bar();
    expect(said()).toBe("");
    expect(bulks()[1]).toEqual(bulks()[0]);

    await click(box("Salt"));
    await undo();
    expect([box("The Blade Itself").checked, box("Salt").checked]).toEqual([false, true]);
    expect(said()).toBe("");
    await bar();
    expect(bulks()[2].note).toBe(5);
    expect(bulks()[2].picked).toHaveLength(1);
  });

  it("several added from a note, undone, and one added alone: that one resolves the note (AC-5)", async () => {
    await page();
    await find();
    await click(box("The Blade Itself"));
    await click(box("Salt"));
    await bar();
    await undo();
    // The first result is your library's.
    await click(container.querySelector<HTMLButtonElement>(".res-add")!);
    expect(adds()).toEqual([{ item: { use: BLADE.id }, destination: { kind: "someday" }, note: 5 }]);
    expect(document.querySelector(".toast-detail")!.textContent).toContain("inbox note resolved");
  });

  it("a refused Undo leaves the ticks off and the note spent; the next add's own Undo gives its book back (AC-4)", async () => {
    await page();
    await find();
    await click(box("The Blade Itself"));
    await click(box("Salt"));
    await bar();
    refuse = true;
    await undo();
    expect([box("The Blade Itself").checked, box("Salt").checked]).toEqual([false, false]);
    expect(said()).toBe("");
    refuse = false;
    await click(box("Salt"));
    await bar();
    expect(bulks()[1]).not.toHaveProperty("note");
    await undo();
    expect(box("Salt").checked).toBe(true);
    expect(said()).toBe("Your checked book is back.");
  });
});

// Task 5.56, 2 of 3 (TASK-289, D-251): your own title or author on a Hardcover result, before the add.
describe("Edit title or author (task 5.56, TASK-289)", () => {
  const MINE = "The Blade, Itself";
  const row = () => dialog()!.querySelector<HTMLElement>('[aria-label="From Hardcover"] .res')!;
  const form = () => row().querySelector<HTMLFormElement>(".name-form");
  const fields = () => [...form()!.querySelectorAll<HTMLInputElement>("input")];
  const matches = () => fetchMock.mock.calls.filter(([u]) => u === "/api/books/match").map(([, i]) => JSON.parse(i.body));

  async function edit(title: string, author?: string) {
    await click(button("Edit title or author", row())!);
    await type(fields()[0], title);
    if (author !== undefined) await type(fields()[1], author);
    await submit(form()!);
  }

  it("a Hardcover result offers it and a library one doesn't; it opens two labelled fields filled from the result, the title focused", async () => {
    await open();
    await search();
    const library = dialog()!.querySelector('[aria-label="In your library"] .res')!;
    expect(button("Edit title or author", library)).toBeUndefined();
    await click(button("Edit title or author", row())!);
    expect(fields().map((f) => [f.labels![0].textContent, f.value])).toEqual([["Title", "The Blade Itself"], ["Author", "Marcus Sakey"]]);
    expect(document.activeElement).toBe(fields()[0]);
    // The form is in the buttons' place: nothing is added with a half-typed name.
    expect(row().querySelector(".res-add")).toBeNull();
  });

  it("Done puts your title on the row with Hardcover's under it, and the add sends both names (AC-1)", async () => {
    await open();
    await search();
    await edit("  The  Blade, Itself ");
    expect(form()).toBeNull();
    expect(row().querySelector(".rt")!.textContent).toBe(MINE);
    expect(row().querySelector(".res-theirs")!.textContent).toBe("On Hardcover: The Blade Itself");
    expect(document.activeElement!.textContent).toBe("Edit title or author");
    expect(adds()).toEqual([]);
    await click(row().querySelector(".res-add")!);
    expect(adds()[0].item).toEqual({ hardcover: { ...SAKEY_ITEM, title: MINE, hardcoverTitle: "The Blade Itself" } });
  });

  it("an author typed over is sent the same way; Hardcover's own typed back sends no name of yours", async () => {
    await open();
    await search();
    await edit("The Blade Itself", "M. Sakey");
    await click(button("Edit title or author", row())!);
    expect(fields()[1].value).toBe("M. Sakey");
    await submit(form()!);
    await click(row().querySelector(".res-add")!);
    expect(adds()[0].item).toEqual({ hardcover: { ...SAKEY_ITEM, authors: ["M. Sakey"], hardcoverAuthor: "Marcus Sakey" } });
    await click(document.querySelector(".toast-undo")!);
    await edit("The Blade Itself", "Marcus Sakey");
    expect(row().querySelector(".res-theirs")).toBeNull();
    await click(row().querySelector(".res-add")!);
    expect(adds()[1].item).toEqual({ hardcover: SAKEY_ITEM });
  });

  it("a checked result is added under your name, checked before the edit or after", async () => {
    const sent: unknown[] = [];
    bulkAnswer = (body) => { sent.push(...body.picked); return Response.json({ error: "no" }, { status: 400 }); };
    await open();
    await search();
    const check = () => row().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    const addAll = () => click(dialog()!.querySelector(".choice-add")!);
    await click(check());
    await edit(MINE);
    expect(check().checked).toBe(true);
    await addAll();
    await click(check());
    await click(check());
    await addAll();
    expect(sent).toHaveLength(2);
    for (const picked of sent) expect(picked).toMatchObject({ hardcover: { hardcoverId: 1, title: MINE, hardcoverTitle: "The Blade Itself" } });
  });

  it("an author your library spells another way is shown and sent as your library has them, checked or not", async () => {
    const sent: unknown[] = [];
    bulkAnswer = (body) => { sent.push(...body.picked); return Response.json({ error: "no" }, { status: 400 }); };
    spelled = "J.K. Rowling";
    await open();
    await search();
    await click(row().querySelector('input[type="checkbox"]')!);
    await edit("The Blade Itself", "J K Rowling");
    expect(row().querySelector(".rs")!.textContent).toContain("J.K. Rowling");
    await click(dialog()!.querySelector(".choice-add")!);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ hardcover: { hardcoverId: 1, authors: ["J.K. Rowling"], hardcoverAuthor: "Marcus Sakey" } });
  });

  it("with only the title typed, the author takes your library's spelling and is not sent as one you typed", async () => {
    const sent: unknown[] = [];
    bulkAnswer = (body) => { sent.push(...body.picked); return Response.json({ error: "no" }, { status: 400 }); };
    spelled = "Marcus Sakey Jr";
    await open();
    await search();
    await click(row().querySelector('input[type="checkbox"]')!);
    await edit(MINE);
    expect(row().querySelector(".res-theirs")!.textContent).toBe("On Hardcover: The Blade Itself");
    // *Done* again, your library not answering this time: still not yours.
    await click(button("Edit title or author", row())!);
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
    await submit(form()!);
    await click(dialog()!.querySelector(".choice-add")!);
    await click(row().querySelector(".res-add")!);
    for (const item of [sent[0], adds()[0].item] as { hardcover: Record<string, unknown> }[]) {
      expect(item.hardcover).toMatchObject({ title: MINE, authors: [spelled], hardcoverTitle: "The Blade Itself" });
      expect(item.hardcover).not.toHaveProperty("hardcoverAuthor");
    }
  });

  it("a name that is a book you have says it is in your library (AC-2)", async () => {
    matched = { id: BLADE.id, title: BLADE.title };
    await open();
    await search();
    expect(row().querySelector(".tag")!.textContent).toBe("Hardcover");
    await edit("The Blade Itself", "Joe Abercrombie");
    expect(matches()).toEqual([{ title: "The Blade Itself", authors: ["Joe Abercrombie"] }]);
    expect(row().querySelector(".tag")!.textContent).toBe("In your library");
    expect([...dialog()!.querySelectorAll('[role="status"]')].map((s) => s.textContent)).toContain("The Blade Itself is in your library.");
  });

  it("an empty title says Title is required beneath it, tied to the field, and nothing is sent (AC-3)", async () => {
    await open();
    await search();
    const before = fetchMock.mock.calls.length;
    await edit("   ");
    const why = form()!.querySelector(".field-err")!;
    expect(why.textContent).toBe("! Title is required");
    expect(fields()[0].getAttribute("aria-invalid")).toBe("true");
    expect(fields()[0].getAttribute("aria-describedby")).toBe(why.id);
    expect(document.activeElement).toBe(fields()[0]);
    expect(fetchMock.mock.calls).toHaveLength(before);
    await type(fields()[0], "T");
    expect(form()!.querySelector(".field-err")).toBeNull();
    await type(fields()[1], "");
    await submit(form()!);
    expect(form()!.querySelector(".field-err")!.textContent).toBe("! Author is required");
    expect(fetchMock.mock.calls).toHaveLength(before);
  });

  it("Esc closes the edit and not the sheet, changing nothing, focus back on its button (AC-5)", async () => {
    await open();
    await search();
    await click(button("Edit title or author", row())!);
    await type(fields()[0], "Gone");
    await key(fields()[0], "Escape");
    expect(form()).toBeNull();
    expect(dialog()).not.toBeNull();
    expect(row().querySelector(".rt")!.textContent).toBe("The Blade Itself");
    expect(document.activeElement!.textContent).toBe("Edit title or author");
  });
});
