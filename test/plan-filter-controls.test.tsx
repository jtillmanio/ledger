// @vitest-environment happy-dom
// Task 5.58, part 3 of 3 (TASK-296; F-65, D-253): the planning sheet's filter controls in a browser-like tree. TASK-295's
// reads take `genre`, `tag`, `length`, `own` and `series`; this part is what you press. *Filter* opens a panel of five
// fieldsets with the books each choice leaves (`GET /api/plan/filters`); the ones in force show in words, each removable,
// with *Clear*; the groups narrow, *Everything that matches* lists the rest 20 at a time, and *Nothing matches* names the
// filters. A book placed before a filter changed moves to *Placed just now* with its Undo. The browser's half (a real
// genre, the write, axe, widths) is test/e2e/plan-sheet.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { lengthLine } from "../src/components/PlanFilters";
import { UndoProvider } from "../src/components/Undo";
import type { PlanFilterChoices, PlanSearchHit, PlanSuggestion, SuggestionReason } from "../src/db/plan-pick-queries";
import type { PeriodCapacity } from "../src/db/plan-queries";
import {
  NO_PLAN_FILTERS, planFilterCount, planFilterQuery, planFilterSentence, planFilterWords, type PlanFilters,
} from "../src/lib/plan-filters";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TARGET = "2027-Q2";

const period = (p: string, quarter: number | null): PeriodCapacity => ({
  period: p, year: 2027, quarter, capacity: 760_000, plannedWords: 100_000, statedWords: 100_000, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: 0.13, estimatedShare: 0,
} as PeriodCapacity);
const FIGURES: PlanFigures = {
  year: 2027, total: period("2027", null), quarters: [1, 2, 3, 4].map((n) => period(`2027-Q${n}`, n)), settled: false,
};

const suggestion = (id: string, reason: SuggestionReason, extra: Partial<PlanSuggestion> = {}): PlanSuggestion => ({
  id, title: `Title ${id}`, author: null, universe: null, series: null, seriesPosition: null,
  authorId: null, seriesId: null, universeId: null, reason, detail: `why ${id}`, rank: 1, status: "to_read", reread: false,
  unlisted: false, period: null, words: 90_000, estimated: false, follows: [], ...extra,
});
const hit = (id: string): PlanSearchHit => ({
  id, title: `Title ${id}`, author: null, universe: null, series: null, seriesPosition: null,
  authorId: null, seriesId: null, universeId: null, status: "to_read", reread: false, unlisted: false, period: null,
  words: 50_000, estimated: false, level: null, calibre: false,
});

// What the panel's counts say: the roadmap's 148 books, 8 of them with no word count.
const COUNTS: PlanFilterChoices = {
  genres: [
    { genre: "Fantasy", name: "Fantasy", depth: 0, count: 58 },
    { genre: "Fantasy.Epic Fantasy", name: "Epic Fantasy", depth: 1, count: 21 },
    { genre: "Horror", name: "Horror", depth: 0, count: 17 },
  ],
  tags: [{ tag: "heist", count: 4 }, { tag: "cozy", count: 9 }],
  length: { short: 31, medium: 62, long: 47, unknown: 8 },
  own: { physical: 22, audio: 9, ebook: 130 },
  series: { standalone: 66, series: 82 },
  total: 148,
};

type Body = Record<string, unknown>;
type Reply = Body | (() => Promise<Body>);
const answer = (suggestions: PlanSuggestion[], everything?: { books: PlanSearchHit[]; total: number }): Body => ({
  suggestions, recommended: [], view: "by_reason", ...(everything && { everything }),
});
/** A reply held until `go()`: how a test makes an older answer arrive after a newer one. */
function held(body: Body) {
  let go!: () => void;
  const gate = new Promise<void>((r) => { go = r; });
  return { go, reply: async () => { await gate; return body; } };
}

let container: HTMLDivElement;
let root: Root;
/** Replies by `<route>?<the query without target>`, e.g. `suggestions?genre=Horror&length=short`. */
let table: Record<string, Reply>;
let fetchMock: ReturnType<typeof vi.fn>;
const asked = () => fetchMock.mock.calls.filter(([, init]) => !init?.method).map(([url]) => String(url));
const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== "GET")
  .map(([url, init]) => [url as string, init!.method as string] as const);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  table = { "suggestions?": answer([suggestion("a", "on_deck"), suggestion("b", "coming_out")]) };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "POST" && url === "/api/plan") return Response.json({ move: { id: "m" } });
    if (method === "DELETE" && url === "/api/plan") return Response.json({ ok: true });
    if (method !== "GET") throw new Error(`unexpected fetch ${method} ${url}`);
    // The quarter's sheet reads its recipe too (task 5.60): none saved here.
    if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], fill: [], names: {} });
    const u = new URL(url, "http://x");
    const params = new URLSearchParams(u.search);
    params.delete("target");
    const key = `${u.pathname.replace("/api/plan/", "")}?${params.toString()}`;
    const reply = table[key] ?? (u.pathname === "/api/plan/filters" && !params.has("tags") ? COUNTS : undefined);
    if (reply === undefined) throw new Error(`unexpected fetch ${url}`);
    return Response.json(typeof reply === "function" ? await reply() : reply);
  });
  vi.stubGlobal("fetch", fetchMock);
  // From 1024px the sheet is the side rail: drawn in place, no portal.
  vi.spyOn(window, "matchMedia").mockImplementation((q: string) => ({
    matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  }) as MediaQueryList);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  router.refresh.mockClear();
});

const flush = () => act(async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
});
const draw = async () => {
  act(() => root.render(
    <UndoProvider>
      <PlanSheetHost figures={FIGURES} initial={TARGET}><div /></PlanSheetHost>
    </UndoProvider>,
  ));
  await flush();
};
const sheet = () => container.querySelector<HTMLElement>("aside.plan-side")!;
const by = <T extends HTMLElement = HTMLElement>(sel: string) => sheet().querySelector<T>(sel);
const all = (sel: string) => [...sheet().querySelectorAll<HTMLElement>(sel)];
const books = (reason: string) => all(`section.ps-group[data-reason="${reason}"] li.ps-row`).map((li) => li.getAttribute("data-book"));
const text = (sel: string) => by(sel)?.textContent;
const button = (name: string, within: ParentNode = sheet()) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!;
const click = async (el: HTMLElement) => { act(() => el.click()); await flush(); };
const filterButton = () => by<HTMLButtonElement>(".pf-row .pf-open")!;
const panel = () => by(".pf-panel")!;
const fieldset = (legend: string) =>
  [...panel().querySelectorAll("fieldset")].find((f) => f.querySelector("legend")?.textContent === legend)!;
const openPanel = async () => { await click(filterButton()); };
const press = (legend: string, word: string) => click(
  [...fieldset(legend).querySelectorAll<HTMLButtonElement>("button")].find((b) => b.firstChild?.textContent === word)!,
);
/** Chooses `name` from the open menu of `legend` (Genre, Tag). */
async function choose(legend: string, name: string) {
  await click(fieldset(legend).querySelector<HTMLButtonElement>("button.chip.dd")!);
  await click([...fieldset(legend).querySelectorAll<HTMLButtonElement>(".menu .opt")].find((o) => o.firstChild?.textContent === name)!);
}
const inForce = () => all(".pf-force .chip").map((c) => c.textContent);
const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); });
function type(el: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => { set.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
const search = async (q: string) => {
  type(by<HTMLInputElement>('.ps-search input[type="search"]')!, q);
  act(() => { by(".ps-search")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await flush();
};

describe("the words and the query (pure)", () => {
  const f = (x: Partial<PlanFilters>): PlanFilters => ({ ...NO_PLAN_FILTERS, ...x });

  it("names the filters in force in the sheet's order, in the Library's words, never Physical", () => {
    const words = planFilterWords(f({ series: "series", own: "physical", length: "medium", tag: "heist", genre: "Fantasy.Epic Fantasy" }), "Epic Fantasy");
    expect(words).toEqual([
      { key: "genre", word: "Epic Fantasy" }, { key: "tag", word: "heist" }, { key: "length", word: "Medium" },
      { key: "own", word: "Paper" }, { key: "series", word: "In a series" },
    ]);
    expect(planFilterWords(f({ own: "audio" })).map((w) => w.word)).toEqual(["Audiobook"]);
    expect(planFilterWords(f({ own: "ebook", series: "standalone" })).map((w) => w.word)).toEqual(["Ebook", "Standalone"]);
    // Until the sheet knows a genre's name it says the path, and never splits it.
    expect(planFilterWords(f({ genre: "Fantasy.Epic Fantasy" }))).toEqual([{ key: "genre", word: "Fantasy.Epic Fantasy" }]);
    expect(planFilterCount(f({ genre: "Horror", length: "short" }))).toBe(2);
  });

  it("says them as a sentence part and builds the query the reads take", () => {
    expect(planFilterSentence(["Horror"])).toBe("Horror");
    expect(planFilterSentence(["Horror", "Audiobook"])).toBe("Horror and Audiobook");
    expect(planFilterSentence(["A", "B", "C"])).toBe("A, B and C");
    expect(planFilterQuery(NO_PLAN_FILTERS)).toBe("");
    expect(planFilterQuery(f({ own: "physical", genre: "Fantasy.Epic Fantasy", tag: "heist & co" })))
      .toBe("&genre=Fantasy.Epic%20Fantasy&tag=heist%20%26%20co&own=physical");
  });

  it("says what the length bands are, and how many books have no word count (books, not To read books)", () => {
    expect(lengthLine(null)).toBe("Short is under 80k words, Long is over 150k.");
    expect(lengthLine({ short: 31, medium: 62, long: 47, unknown: 0 })).toBe("Short is under 80k words, Long is over 150k.");
    expect(lengthLine(COUNTS.length)).toBe("Short is under 80k words, Long is over 150k. 148 books: 8 have no word count, so no length shows them.");
    expect(lengthLine({ short: 0, medium: 0, long: 0, unknown: 1 })).toContain("1 book: 1 has no word count, so no length shows it.");
  });
});

describe("the Filter button and its panel", () => {
  it("is drawn from the start, after the budget line, with the live region always in the tree", async () => {
    await draw();
    expect(filterButton().textContent).toBe("Filter");
    expect(filterButton().getAttribute("aria-expanded")).toBe("false");
    expect(by(".pf-panel")).toBeNull();
    const order = all(".ps-budget, .pf-row").map((el) => el.className.split(" ")[0]);
    expect(order).toEqual(["ps-budget", "pf-row"]);
    const live = by(".pf-n")!;
    expect(live.getAttribute("role")).toBe("status");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("");
    // Nothing is asked about the choices until the panel is opened.
    expect(asked().some((u) => u.startsWith("/api/plan/filters"))).toBe(false);
  });

  it("opens in place, reads the counts, and draws five fieldsets with the books each choice leaves", async () => {
    await draw();
    await openPanel();
    expect(filterButton().getAttribute("aria-expanded")).toBe("true");
    expect(by(".pf-panel")!.getAttribute("aria-label")).toBe("Filters");
    expect(asked().filter((u) => u.startsWith("/api/plan/filters"))).toEqual([`/api/plan/filters?target=${TARGET}`]);
    expect([...panel().querySelectorAll("legend")].map((l) => l.textContent)).toEqual(["Genre", "Tag", "Length", "Own it", "Series"]);
    const chips = (legend: string) => [...fieldset(legend).querySelectorAll("button.chip")].map((b) => b.textContent);
    expect(chips("Length")).toEqual(["Short31 books", "Medium62 books", "Long47 books"]);
    expect(chips("Own it")).toEqual(["Paper22 books", "Audiobook9 books", "Ebook130 books"]);
    expect(chips("Series")).toEqual(["Standalone66 books", "In a series82 books"]);
    expect(chips("Genre")).toEqual(["Any genre"]);
    expect(chips("Tag")).toEqual(["Any tag"]);
    expect(text(".pf-small")).toBe("Short is under 80k words, Long is over 150k. 148 books: 8 have no word count, so no length shows them.");
    expect(all(".pf-panel button[aria-pressed]").every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
    await click(filterButton());
    expect(by(".pf-panel")).toBeNull();
  });

  it("says Filter · 2 with two in force, and a choice that leaves none stays pressable", async () => {
    table["filters?"] = { ...COUNTS, own: { physical: 0, audio: 9, ebook: 130 } };
    table["suggestions?own=physical"] = answer([], { books: [], total: 0 });
    await draw();
    await openPanel();
    const paper = [...fieldset("Own it").querySelectorAll<HTMLButtonElement>("button")][0];
    expect(paper.getAttribute("aria-disabled")).toBeNull();
    expect(paper.disabled).toBe(false);
    await press("Own it", "Paper");
    await press("Length", "Short");
    expect(filterButton().textContent).toBe("Filter · 2");
  });

  it("a skeleton stands in for the choices on the first load, and a neutral error offers Try again", async () => {
    let fail = true;
    table["filters?"] = async () => {
      if (fail) throw new Error("no");
      return COUNTS;
    };
    await draw();
    await openPanel();
    const alert = by('.pf-panel [role="alert"]')!;
    expect(alert.textContent).toBe("× Couldn’t count the choices.");
    expect(alert.classList.contains("neutral-error")).toBe(true);
    expect(all(".pf-panel .pf-sk").length).toBeGreaterThan(0);
    fail = false;
    await click(button("Try again", panel()));
    expect(by('.pf-panel [role="alert"]')).toBeNull();
    expect(all(".pf-panel .pf-sk")).toHaveLength(0);
    expect(fieldset("Length").querySelectorAll("button")).toHaveLength(3);
  });
});

describe("filters in force (AC-2)", () => {
  beforeEach(() => {
    table["suggestions?genre=Horror"] = answer([suggestion("h1", "on_deck"), suggestion("h2", "coming_out")], { books: [hit("e1")], total: 1 });
    table["suggestions?genre=Horror&length=short"] = answer([suggestion("h1", "on_deck")], { books: [], total: 0 });
  });

  it("says both in words, each can be taken off on its own, and Clear brings back the sheet as it opened", async () => {
    await draw();
    const opened = all("section.ps-group").map((s) => s.getAttribute("data-reason"));
    await openPanel();
    await choose("Genre", "Horror");
    await press("Length", "Short");
    expect(inForce()).toEqual(["Take off Horror×", "Take off Short×"]);
    expect(by(".pf-force")!.getAttribute("aria-label")).toBe("Filters in force");
    expect(books("on_deck")).toEqual(["h1"]);
    expect(books("coming_out")).toEqual([]);
    expect(asked().filter((u) => u.startsWith("/api/plan/suggestions"))).toEqual([
      `/api/plan/suggestions?target=${TARGET}`,
      `/api/plan/suggestions?target=${TARGET}&genre=Horror`,
      `/api/plan/suggestions?target=${TARGET}&genre=Horror&length=short`,
    ]);

    // Taking Short off leaves Horror alone, and the sheet is Horror's.
    await click(by('.pf-force [data-force="length"]')!);
    expect(inForce()).toEqual(["Take off Horror×"]);
    expect(books("coming_out")).toEqual(["h2"]);
    expect(books("everything")).toEqual(["e1"]);

    await press("Length", "Short");
    await click(button("Clear the filters"));
    expect(inForce()).toEqual([]);
    expect(by(".pf-force")).toBeNull();
    expect(filterButton().textContent).toBe("Filter");
    expect(all("section.ps-group").map((s) => s.getAttribute("data-reason"))).toEqual(opened);
    expect(books("on_deck")).toEqual(["a"]);
    expect(books("coming_out")).toEqual(["b"]);
    expect(by(".ps-everything")).toBeNull();
    expect(text(".pf-n")).toBe("");
    expect(by("[aria-pressed='true']")).toBeNull();
  });

  it("counts the books that match in a polite live region: the groups' books and everything else", async () => {
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    expect(text(".pf-n")).toBe("3 books match");
    await press("Length", "Short");
    expect(text(".pf-n")).toBe("1 book matches");
    expect(by(".pf-n")!.getAttribute("aria-live")).toBe("polite");
  });

  it("gives focus to the next chip when one is taken off, else the one before, else Filter; Clear gives it to Filter", async () => {
    table["suggestions?genre=Horror&own=audio"] = answer([]);
    table["suggestions?own=audio"] = answer([]);
    table["suggestions?length=short"] = answer([]);
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await press("Length", "Short");
    await press("Own it", "Audiobook");
    expect(inForce()).toEqual(["Take off Horror×", "Take off Short×", "Take off Audiobook×"]);

    await click(by('.pf-force [data-force="length"]')!);
    expect(document.activeElement).toBe(by('.pf-force [data-force="own"]'));
    await click(by('.pf-force [data-force="own"]')!);
    expect(document.activeElement).toBe(by('.pf-force [data-force="genre"]'));
    await click(by('.pf-force [data-force="genre"]')!);
    expect(document.activeElement).toBe(filterButton());

    await press("Length", "Short");
    await press("Own it", "Audiobook");
    await click(button("Clear the filters"));
    expect(document.activeElement).toBe(filterButton());
  });

  it("pressing the chosen chip takes it off, and one choice replaces another", async () => {
    table["suggestions?length=long"] = answer([suggestion("l1", "on_deck")]);
    table["suggestions?length=short"] = answer([suggestion("s1", "on_deck")]);
    await draw();
    await openPanel();
    await press("Length", "Short");
    expect(fieldset("Length").querySelectorAll("[aria-pressed='true']")).toHaveLength(1);
    await press("Length", "Long");
    expect(inForce()).toEqual(["Take off Long×"]);
    expect(books("on_deck")).toEqual(["l1"]);
    await press("Length", "Long");
    expect(inForce()).toEqual([]);
    expect(books("on_deck")).toEqual(["a"]);
  });

  it("names a genre by the answer's name, never by splitting its path, and a genre in force the answer doesn't list is 0", async () => {
    table["suggestions?genre=Fantasy.Epic%20Fantasy"] = answer([suggestion("e", "on_deck")]);
    table["filters?genre=Fantasy.Epic+Fantasy"] = { ...COUNTS, genres: [] };
    await draw();
    await openPanel();
    await choose("Genre", "Epic Fantasy");
    expect(inForce()).toEqual(["Take off Epic Fantasy×"]);
    const dd = fieldset("Genre").querySelector("button.chip.dd")!;
    expect(dd.getAttribute("aria-label")).toBe("Genre: Epic Fantasy, 0 books");
    expect(dd.textContent).toBe("Epic Fantasy0 books");
  });

  it("a tag in force that isn't among the 30 listed counts the books the filters leave", async () => {
    table["suggestions?tag=heist"] = answer([suggestion("t", "on_deck")]);
    // With the tag chosen, the answer no longer lists it among the busiest 30.
    table["filters?tag=heist"] = { ...COUNTS, tags: [{ tag: "cozy", count: 9 }], total: 3 };
    await draw();
    await openPanel();
    await choose("Tag", "heist");
    expect(inForce()).toEqual(["Take off heist×"]);
    const dd = fieldset("Tag").querySelector("button.chip.dd")!;
    expect(dd.textContent).toBe("heist3 books");
    expect(dd.getAttribute("aria-label")).toBe("Tag: heist, 3 books");
  });
});

describe("the menus (the UX floor)", () => {
  it("opens on the current choice, else the first; the find field sends ArrowDown to the first choice and ArrowUp back; Esc closes the menu only", async () => {
    await draw();
    await openPanel();
    const chip = fieldset("Genre").querySelector<HTMLButtonElement>("button.chip.dd")!;
    expect(chip.getAttribute("aria-expanded")).toBe("false");
    await click(chip);
    expect(chip.getAttribute("aria-expanded")).toBe("true");
    const opts = () => [...fieldset("Genre").querySelectorAll<HTMLElement>(".menu .opt")];
    expect(opts().map((o) => o.firstChild?.textContent)).toEqual(["Fantasy", "Epic Fantasy", "Horror"]);
    expect(opts()[1].getAttribute("data-depth")).toBe("1");
    expect(opts()[0].textContent).toBe("Fantasy58 books");
    expect(document.activeElement).toBe(opts()[0]);

    const find = fieldset("Genre").querySelector<HTMLInputElement>("input.find")!;
    expect(find.getAttribute("aria-label")).toBe("Find a genre");
    act(() => find.focus());
    key(find, "Home");
    expect(document.activeElement).toBe(find);
    key(find, "ArrowDown");
    expect(document.activeElement).toBe(opts()[0]);
    key(opts()[0], "ArrowUp");
    expect(document.activeElement).toBe(find);
    act(() => opts()[0].focus());
    key(opts()[0], "End");
    expect(document.activeElement).toBe(opts()[2]);

    key(opts()[2], "Escape");
    await flush();
    expect(fieldset("Genre").querySelector(".menu")).toBeNull();
    expect(document.activeElement).toBe(chip);
    // The sheet is still there, and so is the panel.
    expect(sheet()).not.toBeNull();
    expect(by(".pf-panel")).not.toBeNull();
  });

  it("the genre find narrows the choices; choosing one closes the menu and returns focus to the chip, with the choice marked", async () => {
    table["suggestions?genre=Horror"] = answer([suggestion("h", "on_deck")]);
    await draw();
    await openPanel();
    const chip = () => fieldset("Genre").querySelector<HTMLButtonElement>("button.chip.dd")!;
    await click(chip());
    type(fieldset("Genre").querySelector<HTMLInputElement>("input.find")!, "hor");
    expect([...fieldset("Genre").querySelectorAll(".menu .opt")].map((o) => o.firstChild?.textContent)).toEqual(["Horror"]);
    await click(fieldset("Genre").querySelector<HTMLElement>(".menu .opt")!);
    expect(fieldset("Genre").querySelector(".menu")).toBeNull();
    expect(document.activeElement).toBe(chip());
    expect(chip().textContent).toBe("Horror17 books");
    expect(chip().getAttribute("data-on")).toBe("true");

    // Open again: it opens on the choice in force, which is marked, and *Any genre* comes first to take it off.
    await click(chip());
    const opts = [...fieldset("Genre").querySelectorAll<HTMLElement>(".menu .opt")];
    expect(opts[0].textContent).toBe("Any genre");
    expect(document.activeElement?.getAttribute("aria-current")).toBe("true");
    expect(document.activeElement?.firstChild?.textContent).toBe("Horror");
    await click(opts[0]);
    expect(inForce()).toEqual([]);
    expect(document.activeElement).toBe(chip());
  });

  it("the tag find asks the server for the tags holding the text after a pause, and drops a late answer", async () => {
    const slow = held({ ...COUNTS, tags: [{ tag: "hei", count: 1 }] });
    table["filters?tags=he"] = slow.reply;
    table["filters?tags=heist"] = { ...COUNTS, tags: [{ tag: "heist", count: 4 }, { tag: "heist crew", count: 2 }] };
    await draw();
    await openPanel();
    await click(fieldset("Tag").querySelector<HTMLButtonElement>("button.chip.dd")!);
    const find = fieldset("Tag").querySelector<HTMLInputElement>("input.find")!;
    expect(find.getAttribute("aria-label")).toBe("Find a tag");
    const pause = () => act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    type(find, "he");
    await pause();
    type(find, "heist");
    await pause();
    await flush();
    const tags = () => [...fieldset("Tag").querySelectorAll(".menu .opt")].map((o) => o.firstChild?.textContent);
    expect(tags()).toEqual(["heist", "heist crew"]);
    expect(asked().filter((u) => u.includes("tags="))).toEqual([
      `/api/plan/filters?target=${TARGET}&tags=he`, `/api/plan/filters?target=${TARGET}&tags=heist`,
    ]);
    // The older answer lands last and is not what shows.
    slow.go();
    await flush();
    expect(tags()).toEqual(["heist", "heist crew"]);
  });
});

describe("filters and typed text (AC-3)", () => {
  it("a search under a filter asks with both, and a changed filter runs it again", async () => {
    table["suggestions?genre=Horror"] = answer([suggestion("h", "on_deck")]);
    table["search?q=ab&genre=Horror"] = { hits: [hit("m1"), hit("m2")] };
    table["suggestions?genre=Horror&length=short"] = answer([suggestion("h", "on_deck")]);
    table["search?q=ab&genre=Horror&length=short"] = { hits: [hit("m1")] };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await search("ab");
    expect(all("section.ps-matches li.ps-row").map((li) => li.getAttribute("data-book"))).toEqual(["m1", "m2"]);
    // Typed matches stand in for the groups: no count, but the filters in force stay in words.
    expect(text(".pf-n")).toBe("");
    expect(inForce()).toEqual(["Take off Horror×"]);

    await press("Length", "Short");
    expect(all("section.ps-matches li.ps-row").map((li) => li.getAttribute("data-book"))).toEqual(["m1"]);
    expect(asked().filter((u) => u.startsWith("/api/plan/search"))).toEqual([
      `/api/plan/search?target=${TARGET}&q=ab&genre=Horror`,
      `/api/plan/search?target=${TARGET}&q=ab&genre=Horror&length=short`,
    ]);
  });

  it("no match under filters names the text and the filters", async () => {
    table["suggestions?genre=Horror"] = answer([suggestion("h", "on_deck")]);
    table["search?q=zz&genre=Horror"] = { hits: [] };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await search("zz");
    expect(text(".ps-search-line")).toBe("Nothing on your list matches “zz” with Horror.");
  });
});

describe("nothing matches (AC-4)", () => {
  it("says so, names the filters, and offers Clear; the view switch stays", async () => {
    table["suggestions?genre=Horror&own=audio"] = answer([], { books: [], total: 0 });
    table["suggestions?genre=Horror"] = answer([suggestion("h", "on_deck")]);
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await press("Own it", "Audiobook");
    expect(text(".pf-none-line")).toBe("Nothing matches Horror and Audiobook.");
    expect(by(".pf-none-line")!.getAttribute("role")).toBe("status");
    expect(by(".ps-empty")).toBeNull();
    expect(by(".ps-view")).not.toBeNull();
    expect(inForce()).toEqual(["Take off Horror×", "Take off Audiobook×"]);
    expect(text(".pf-n")).toBe("0 books match");

    await click(button("Clear the filters", by(".pf-none")!));
    expect(by(".pf-none")).toBeNull();
    expect(books("on_deck")).toEqual(["a"]);
    // The button that was pressed is gone: focus goes to Filter, not to the page.
    expect(document.activeElement).toBe(filterButton());
  });

  it("with no filter the old line stands", async () => {
    table["suggestions?"] = answer([]);
    await draw();
    expect(text(".ps-empty-line")).toBe("Nothing to suggest for Q2 2027.");
    expect(by(".pf-none")).toBeNull();
    expect(filterButton()).not.toBeNull();
  });
});

describe("a filter changed twice quickly (AC-5)", () => {
  it("shows the last choice's rows and counts, whichever answer comes last; the old rows stay, aria-busy, meanwhile", async () => {
    const first = held(answer([suggestion("old", "on_deck")]));
    const countsFirst = held({ ...COUNTS, length: { short: 1, medium: 1, long: 1, unknown: 0 } });
    table["suggestions?length=short"] = first.reply;
    table["filters?length=short"] = countsFirst.reply;
    table["suggestions?length=long"] = answer([suggestion("last", "on_deck")]);
    table["filters?length=long"] = { ...COUNTS, length: { short: 7, medium: 8, long: 9, unknown: 0 } };
    await draw();
    await openPanel();
    await press("Length", "Short");
    // The first answer hasn't come: the old rows are still there, and the sheet says it is busy.
    expect(by(".ps")!.getAttribute("aria-busy")).toBe("true");
    expect(books("on_deck")).toEqual(["a"]);
    await press("Length", "Long");
    expect(books("on_deck")).toEqual(["last"]);
    expect(by(".ps")!.getAttribute("aria-busy")).toBeNull();

    first.go();
    countsFirst.go();
    await flush();
    expect(books("on_deck")).toEqual(["last"]);
    expect([...fieldset("Length").querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Short7 books", "Medium8 books", "Long9 books"]);
    expect(inForce()).toEqual(["Take off Long×"]);
  });

  it("an older page of Everything that matches never lands under the newer filters", async () => {
    const page = held({ everything: { books: [hit("late")], total: 21 } });
    const full = Array.from({ length: 20 }, (_, i) => hit(`e${i + 1}`));
    table["suggestions?genre=Horror"] = answer([], { books: full, total: 21 });
    table["suggestions?genre=Horror&after=e20"] = page.reply;
    table["suggestions?genre=Fantasy"] = answer([], { books: [hit("f1")], total: 1 });
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(button("More of everything that matches"));
    await choose("Genre", "Fantasy");
    page.go();
    await flush();
    expect(all(".ps-everything li.ps-row").map((li) => li.getAttribute("data-book"))).toEqual(["f1"]);
  });
});

describe("Everything that matches", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => hit(`e${i + 1}`));

  it("comes after the groups with its total, rows as the search's, 20 at a time with More asking past the last one", async () => {
    table["suggestions?genre=Horror"] = answer([suggestion("h", "on_deck")], { books: twenty, total: 23 });
    // A repeated id is listed once.
    table["suggestions?genre=Horror&after=e20"] = { everything: { books: [hit("e20"), hit("e21"), hit("e22"), hit("e23")], total: 23 } };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    const names = all("section.ps-group").map((s) => s.getAttribute("data-reason"));
    expect(names).toEqual(["on_deck", "everything"]);
    expect(text(".ps-everything h3")).toBe("Everything that matches 23");
    expect(books("everything")).toHaveLength(20);
    expect(by(".ps-everything .ps-why")!.textContent).toBe("Someday");
    expect(text(".pf-n")).toBe("24 books match");

    await click(button("More of everything that matches"));
    const ids = books("everything");
    expect(ids).toHaveLength(23);
    expect(new Set(ids).size).toBe(23);
    expect(ids.at(-1)).toBe("e23");
    // Focus moves to the first new row.
    expect(document.activeElement).toBe(by('.ps-everything li[data-book="e21"] button'));
    expect(button("More of everything that matches")).toBeUndefined();
  });

  it("pages past the last book in the list, hidden or not", async () => {
    table["suggestions?genre=Horror"] = answer([], { books: twenty, total: 21 });
    table["suggestions?genre=Horror&after=e20"] = { everything: { books: [hit("e21")], total: 21 } };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(by('.ps-everything li[data-book="e20"] .ps-not')!);
    expect(books("everything")).not.toContain("e20");
    await click(button("More of everything that matches"));
    expect(asked().at(-1)).toBe(`/api/plan/suggestions?target=${TARGET}&genre=Horror&after=e20`);
    expect(books("everything").at(-1)).toBe("e21");
  });

  it("a failed page is a neutral line with Try again, and the rows stay", async () => {
    let ok = false;
    table["suggestions?genre=Horror"] = answer([], { books: twenty, total: 21 });
    table["suggestions?genre=Horror&after=e20"] = async () => {
      if (!ok) throw new Error("no");
      return { everything: { books: [hit("e21")], total: 21 } };
    };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(button("More of everything that matches"));
    const alert = by(".ps-everything [role='alert']")!;
    expect(alert.textContent).toBe("× Couldn’t load more.");
    expect(alert.classList.contains("neutral-error")).toBe(true);
    expect(books("everything")).toHaveLength(20);
    ok = true;
    await click(button("Try again", by(".ps-everything")!));
    expect(books("everything")).toHaveLength(21);
    expect(by(".ps-everything [role='alert']")).toBeNull();
  });

  it("is in both views, after the groups", async () => {
    const recommended = (body: Body): Body => ({ ...body, recommended: [suggestion("h", "on_deck")], view: "recommended" });
    table["suggestions?"] = recommended(answer([suggestion("h", "on_deck")]));
    table["suggestions?genre=Horror"] = recommended(answer([suggestion("h", "on_deck")], { books: [hit("e1")], total: 1 }));
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    expect(all("section.ps-group").map((s) => s.getAttribute("data-reason"))).toEqual(["recommended", "everything"]);
  });
});

describe("a book placed under a filter", () => {
  beforeEach(() => {
    table["suggestions?genre=Horror"] = answer([suggestion("b", "on_deck")], { books: [hit("e1")], total: 1 });
  });
  const putIn = (id: string) => by<HTMLButtonElement>(`li[data-book="${id}"] .ps-acts button[data-to]`)!;

  it("keeps its row and Undo, then moves to Placed just now when a later filter no longer draws it", async () => {
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(putIn("e1"));
    expect(writes()).toEqual([["/api/plan", "POST"]]);
    const row = () => by('li[data-book="e1"]')!;
    expect(row().querySelector(".ps-done")!.textContent).toContain("In Q2");
    // Still where it was while no filter changes.
    expect(books("everything")).toEqual(["e1"]);
    expect(by("section[data-reason='placed']")).toBeNull();

    // A later filter's answer doesn't have it (a planned book is in no suggestion): it moves.
    table["suggestions?genre=Horror&length=short"] = answer([suggestion("b", "on_deck")]);
    await press("Length", "Short");
    expect(books("placed")).toEqual(["e1"]);
    expect(by("section[data-reason='placed'] h3")!.textContent).toBe("Placed just now");
    expect(books("everything")).toEqual([]);
    expect(row().querySelector(".ps-done button")!.textContent).toContain("Undo");

    // Undo works from there, and the row stays until the next change so focus holds.
    await click(row().querySelector<HTMLButtonElement>(".ps-done button")!);
    expect(writes().at(-1)).toEqual(["/api/plan", "DELETE"]);
    expect(books("placed")).toEqual(["e1"]);
    expect(row().querySelector(".ps-acts")).not.toBeNull();

    // The next change drops an undone row.
    table["suggestions?genre=Horror&length=short&own=audio"] = answer([]);
    await press("Own it", "Audiobook");
    expect(by("section[data-reason='placed']")).toBeNull();
  });

  it("a placement still being written when the filter changes joins them", async () => {
    let finish!: () => void;
    const gate = new Promise<void>((r) => { finish = r; });
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") await gate;
      return base(url, init);
    });
    table["suggestions?genre=Horror&length=short"] = answer([suggestion("b", "on_deck")]);
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(putIn("e1"));
    await press("Length", "Short");
    expect(by('li[data-book="e1"]')).toBeNull();
    finish();
    await flush();
    expect(books("placed")).toEqual(["e1"]);
    expect(by('li[data-book="e1"] .ps-done')).not.toBeNull();
  });

  it("asks for the next book of a follow with the filters in force, and drops an answer to older ones", async () => {
    table["suggestions?genre=Horror"] = answer([suggestion("b", "next_in_series", { follows: ["series:s1"] })]);
    table["suggestions?next=series%3As1&genre=Horror"] = { next: [suggestion("b2", "next_in_series")] };
    await draw();
    await openPanel();
    await choose("Genre", "Horror");
    await click(putIn("b"));
    expect(asked()).toContain(`/api/plan/suggestions?target=${TARGET}&next=series%3As1&genre=Horror`);
    expect(all("li.ps-beneath").map((li) => li.getAttribute("data-book"))).toEqual(["b2"]);

    // A filter change gives the answer's own rows: the ones beneath a placed row are emptied, the placed one moves.
    table["suggestions?genre=Horror&length=short"] = answer([suggestion("b2", "next_in_series")]);
    await press("Length", "Short");
    expect(all("li.ps-beneath")).toHaveLength(0);
    expect(books("placed")).toEqual(["b"]);
    expect(books("next_in_series")).toEqual(["b2"]);
  });
});
