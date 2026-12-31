// @vitest-environment happy-dom
// Task 5.61, part 2 of 2 (TASK-301; F-65, D-253): Draft my quarter on the planning sheet, in a browser-like tree.
// One tap proposes a quarter in place of the groups; each pick has Keep, Swap and Drop, Reshuffle redraws the rest, and
// nothing is saved until Add these. The draft's rules are test/plan-draft.test.ts' and the write is
// test/plan-place-many.test.ts' (TASK-300); the browser's half (axe, widths, the rail) is test/e2e/plan-sheet.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { UndoProvider } from "../src/components/Undo";
import type { PlanSuggestion } from "../src/db/plan-pick-queries";
import type { PeriodCapacity } from "../src/db/plan-queries";
import type { DraftPickRow, QuarterDraft, QuarterSwap } from "../src/db/plan-recipe-queries";
import type { RecipeSlot } from "../src/lib/plan-recipe";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TARGET = "2027-Q2";
const CAPACITY = 760_000;

const period = (p: string, quarter: number | null, plannedWords = 260_000): PeriodCapacity => ({
  period: p, year: 2027, quarter, capacity: CAPACITY, plannedWords, statedWords: plannedWords, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: 0.3, estimatedShare: 0,
} as PeriodCapacity);
const figures = (plannedWords = 260_000, opensOn: string | null = null): PlanFigures => ({
  year: 2027, total: period("2027", null, plannedWords),
  quarters: [1, 2, 3, 4].map((n) => ({ ...period(`2027-Q${n}`, n, plannedWords), opensOn: n === 2 ? opensOn : null })), settled: false,
} as PlanFigures);

const suggestion = {
  id: "groups", title: "In The Groups", author: null, universe: null, series: null, seriesPosition: null,
  authorId: null, seriesId: null, universeId: null, reason: "on_deck", detail: "On deck", rank: 1, status: "to_read",
  reread: false, unlisted: false, period: null, words: 52_000, estimated: false, follows: [],
} as PlanSuggestion;

const TITLES: Record<string, string> = { a: "Alpha", b: "Beta", c: "Gamma", d: "Delta", e: "Epsilon", f: "Zeta" };
const row = (id: string, o: Partial<DraftPickRow> = {}): DraftPickRow => ({
  id, title: TITLES[id] ?? id, author: null, universe: null, series: null, seriesPosition: null, authorId: null, seriesId: null,
  universeId: null, status: "to_read", reread: false, unlisted: false, period: null, words: 50_000, estimated: false,
  reason: "on_deck", detail: "On deck", slot: null, kept: false, after: [], behind: [], meets: [], ...o,
});
const slot = (kind: RecipeSlot["kind"], count: number, value: string | null = null): RecipeSlot => ({ kind, value, count });
type Slots = QuarterDraft["slots"];
const open = (s: RecipeSlot, position: number, left: number, o: Partial<Slots[number]> = {}): Slots[number] =>
  ({ ...s, position, open: left, books: [], ...o });
const draft = (picks: DraftPickRow[], o: Partial<QuarterDraft> = {}): QuarterDraft => {
  const words = picks.reduce((n, p) => n + p.words!, 0);
  return { picks, slots: [], words, left: 500_000 - words, over: null, unkept: [], room: 500_000, names: {}, ...o };
};
const refused = (error: string, reason: string, more: object = {}) => Response.json({ error, reason, ...more }, { status: 409 });

let container: HTMLDivElement;
let root: Root;
/** What a draft, a swap and the two writes answer now. */
let onDraft: (q: URLSearchParams) => QuarterDraft | Response | Promise<QuarterDraft | Response>;
let onSwap: (q: URLSearchParams) => QuarterSwap | Response;
let onAccept: (body: { period: string; books: { id: string; reread: boolean }[] }) => Response;
let onUndo: () => Response;
let recipe: RecipeSlot[];
let fetchMock: ReturnType<typeof vi.fn>;

const calls = () => fetchMock.mock.calls.map(([url, init]) => ({
  url: String(url), method: (init?.method as string | undefined) ?? "GET", body: init?.body ? JSON.parse(init.body as string) : null,
}));
const drafts = () => calls().filter((c) => c.method === "GET" && c.url.startsWith("/api/plan/draft?"))
  .map((c) => new URL(c.url, "http://x").searchParams);
const writes = () => calls().filter((c) => c.method !== "GET");

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  recipe = [];
  onDraft = () => draft([row("a"), row("b"), row("c")]);
  onSwap = () => ({ pick: null, takenOut: [] });
  onAccept = () => Response.json({ ok: true, undo: { moves: ["m"] } });
  onUndo = () => Response.json({ ok: true });
  const json = (body: object) => (body instanceof Response ? body : Response.json(body));
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/plan/draft")) {
      if (method === "POST") return onAccept(JSON.parse(init!.body as string));
      if (method === "DELETE") return onUndo();
      const q = new URL(url, "http://x").searchParams;
      return json(q.has("swap") ? onSwap(q) : await onDraft(q));
    }
    if (method === "PUT") {
      recipe = (JSON.parse(init!.body as string) as { slots: RecipeSlot[] }).slots;
      return Response.json({ before: [], after: recipe });
    }
    if (url === "/api/plan/close") {
      return Response.json(method === "GET"
        ? { quarter: "2027-Q1", into: TARGET, due: true, carried: [], decide: [{ id: "left", title: "Left Over", author: null, author_id: null, ordinal: 1 }] }
        : { ok: true, move: { bookId: "left" } });
    }
    if (url.startsWith("/api/plan/recipe?")) {
      return Response.json({ slots: recipe, names: {}, fill: recipe.map((s, i) => open(s, i + 1, s.count)) });
    }
    if (url.startsWith("/api/plan/suggestions?")) {
      return Response.json({ suggestions: [suggestion], recommended: [], view: "by_reason",
        ...(url.includes("&") && { everything: { books: [], total: 4 } }) });
    }
    if (url.startsWith("/api/plan/search?")) return Response.json({ hits: [{ ...suggestion, id: "hit", title: "A Match" }] });
    if (url.startsWith("/api/plan/filters?")) {
      return Response.json({ genres: [], tags: [], length: { short: 1, medium: 1, long: 1, unknown: 0 },
        own: { physical: 0, audio: 0, ebook: 0 }, series: { standalone: 1, series: 0 }, total: 1 });
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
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
  for (let i = 0; i < 60; i++) await Promise.resolve();
});
const draw = async (figs = figures(), target = TARGET) => {
  act(() => root.render(
    <UndoProvider>
      <PlanSheetHost figures={figs} initial={target}><div /></PlanSheetHost>
    </UndoProvider>,
  ));
  await flush();
};
const sheet = () => container.querySelector<HTMLElement>("aside.plan-side")!;
const by = <T extends HTMLElement = HTMLElement>(sel: string) => sheet().querySelector<T>(sel);
const all = (sel: string) => [...sheet().querySelectorAll<HTMLElement>(sel)];
const button = (name: string) => all("button").find((b) => b.textContent === name)!;
const click = async (el: HTMLElement) => { act(() => { el.focus(); el.click(); }); await flush(); };
const press = (name: string) => click(button(name));
const start = () => press("Draft my quarter");
const books = () => all(".pd-row").map((li) => li.dataset.book);
const rowOf = (id: string) => by(`.pd-row[data-book="${id}"]`)!;
const why = (id: string) => rowOf(id).querySelector(".ps-why")!.textContent;
const kept = () => all('.pd-verbs button[aria-pressed="true"]').map((b) => b.closest<HTMLElement>(".pd-row")!.dataset.book);
const total = () => by(".pd-sum")?.textContent;
const said = () => by(".ps-said")!.textContent;
const slotLines = () => all(".pd-open p").map((p) => p.textContent);
const focused = () => document.activeElement?.textContent;

describe("the draft on the sheet", () => {
  it("one tap draws it in place of the view and the groups, adds it up against the budget, and writes nothing", async () => {
    await draw();
    expect(by('[data-reason="on_deck"]')).not.toBeNull();
    expect(button("Draft my quarter").getAttribute("aria-expanded")).toBe("false");
    await start();
    expect(button("Draft my quarter").getAttribute("aria-expanded")).toBe("true");
    expect(by(".pd")!.getAttribute("aria-label")).toBe("Draft for Q2 2027");
    expect(books()).toEqual(["a", "b", "c"]);
    expect(total()).toBe("3 books · 150k. It would bring Q2 to 410k of 760k. Nothing is saved until you add them.");
    expect(by('[data-reason="on_deck"]')).toBeNull();
    expect(by(".ps-view")).toBeNull();
    // Its foot stands in for the sheet's, with one primary button.
    expect(all(".btn:not(.sec):not(.pf-quiet)").map((b) => b.textContent)).toEqual(["Add these 3"]);
    expect(button("Done")).toBeUndefined();
    expect(drafts().map(String)).toEqual([`period=${TARGET}&seed=1`]);
    expect(writes()).toEqual([]);
  });

  it("names every control for its book", async () => {
    await draw();
    await start();
    expect([...rowOf("b").querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Keep Beta", "Swap Beta", "Drop Beta"]);
    expect(rowOf("b").querySelector(".pd-verbs")!.getAttribute("aria-label")).toBe("Beta");
  });

  it("each pick says the slot it fills and why it is there; the recipe counts what is drafted", async () => {
    recipe = [slot("length", 2, "short"), slot("reread", 1)];
    onDraft = () => draft(
      [row("a", { meets: [1] }), row("b", { meets: [2], reread: true, status: "read", detail: "#2 in 2025" }), row("c")],
      { slots: [open(recipe[0], 1, 1), open(recipe[1], 2, 0)] },
    );
    await draw();
    await start();
    expect(["a", "b", "c"].map(why)).toEqual(["Fills Short · On deck", "Fills A reread · #2 in 2025", "On deck"]);
    expect(rowOf("b").querySelector(".ps-tag")!.textContent).toBe("Reread");
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 2 of 3 drafted");
    expect(all(".pr-slot").map((b) => b.textContent)).toEqual(["Short, open: show books that fill it"]);
  });

  it("a pick suggested for fitting the room says where it comes from: the draft has been filling that room", async () => {
    onDraft = () => draft([
      row("a", { reason: "fits_room", detail: "50k words · fits the 500k left" }),
      row("b", { reason: "fits_room", detail: "50k words · fits the 500k left", unlisted: true, status: "unlisted" }),
    ]);
    await draw();
    await start();
    expect(["a", "b"].map(why)).toEqual(["On your to-read list", "In your library, not on your list"]);
    expect(rowOf("b").querySelector(".ps-tag")!.textContent).toBe("Unlisted");
  });

  it("Not now drops it, brings the groups back and gives focus to the button; the next one starts fresh", async () => {
    await draw();
    await start();
    await press("Keep Beta");
    await press("Not now");
    expect(by(".pd")).toBeNull();
    expect(by('[data-reason="on_deck"]')).not.toBeNull();
    expect(focused()).toBe("Draft my quarter");
    expect(writes()).toEqual([]);
    await start();
    expect(String(drafts().at(-1))).toBe(`period=${TARGET}&seed=1`);
    expect(kept()).toEqual([]);
  });

  it("a year's sheet and a quarter not open yet offer none", async () => {
    await draw(figures(), "2027");
    expect(button("Draft my quarter")).toBeUndefined();
    act(() => root.unmount());
    root = createRoot(container);
    await draw(figures(260_000, "2027-03-18"));
    expect(button("Draft my quarter")).toBeUndefined();
  });

  it("with no room left it says so, the budget line above offers the stretch year, and nothing is asked", async () => {
    await draw(figures(800_000));
    const b = button("Draft my quarter");
    expect(b.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(b.getAttribute("aria-describedby")!)!.textContent).toBe("No room is left in Q2 to draft for.");
    expect(all("button").filter((x) => x.textContent === "Accept as a stretch year")).toHaveLength(1);
    await click(b);
    expect(drafts()).toEqual([]);
  });

  it("a draft that can't be read says so and can be tried again", async () => {
    let fail = true;
    onDraft = () => (fail ? new Response(null, { status: 500 }) : draft([row("a")]));
    await draw();
    await start();
    expect(by('.pd [role="alert"]')!.textContent).toBe("× Couldn’t draft the quarter.");
    fail = false;
    await press("Try again");
    expect(books()).toEqual(["a"]);
    expect(focused()).toBe("A draft for Q2");
  });

  it("the search's matches stand in for it while typed, and it is as it was after", async () => {
    vi.useFakeTimers();
    try {
      await draw();
      await start();
      await press("Keep Beta");
      const field = by<HTMLInputElement>('input[type="search"]')!;
      const type = async (text: string) => {
        act(() => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
          field.dispatchEvent(new Event("input", { bubbles: true }));
        });
        await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
      };
      await type("match");
      expect(by(".ps-matches")).not.toBeNull();
      expect(by(".pd")).toBeNull();
      await type("");
      expect(books()).toEqual(["a", "b", "c"]);
      expect(kept()).toEqual(["b"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Reshuffle (AC-2)", () => {
  it("leaves two kept picks where they are and changes another", async () => {
    onDraft = (q) => (q.get("seed") === "1" ? draft([row("a"), row("b"), row("c"), row("d")])
      // The route lists the kept ones first.
      : draft([row("b", { kept: true }), row("d", { kept: true }), row("e"), row("c")]));
    await draw();
    await start();
    await press("Keep Beta");
    await press("Keep Delta");
    expect(kept()).toEqual(["b", "d"]);
    await press("Reshuffle");
    expect(books()).toEqual(["e", "b", "c", "d"]);
    expect(kept()).toEqual(["b", "d"]);
    expect(drafts().at(-1)!.getAll("keep")).toEqual(["b", "d"]);
    expect(said()).toBe("Reshuffled. New: Epsilon. 4 books, 200k.");
    expect(focused()).toBe("Reshuffle");
  });

  it("tries further seeds until a pick changes", async () => {
    onDraft = (q) => draft([row("a"), row(Number(q.get("seed")) < 4 ? "b" : "e")]);
    await draw();
    await start();
    await press("Reshuffle");
    expect(books()).toEqual(["a", "e"]);
    expect(drafts().map((q) => q.get("seed"))).toEqual(["1", "2", "3", "4"]);
    // The next one goes on from there.
    onDraft = () => draft([row("a"), row("f")]);
    await press("Reshuffle");
    expect(drafts().at(-1)!.get("seed")).toBe("5");
  });

  it("when no seed changes anything it swaps one you haven't kept, so another that fits is always found", async () => {
    onDraft = () => draft([row("a"), row("b")]);
    onSwap = (q) => (q.get("swap") === "b" ? { pick: row("e"), takenOut: [] } : { pick: null, takenOut: [] });
    await draw();
    await start();
    await press("Keep Alpha");
    await press("Reshuffle");
    expect(drafts().filter((q) => !q.has("swap"))).toHaveLength(5); // the first, and four seeds
    expect(books()).toEqual(["a", "e"]);
    expect(said()).toBe("Reshuffled. New: Epsilon. 2 books, 100k.");
  });

  it("with nothing else that fits it stays as it was and says so", async () => {
    await draw();
    await start();
    await press("Reshuffle");
    expect(books()).toEqual(["a", "b", "c"]);
    expect(by(".pd-notice")!.textContent).toBe("Nothing else fits, so the draft stays as it was.");
    expect(said()).toBe("Nothing else fits, so the draft stays as it was.");
  });

  it("a kept book let go is named, with why", async () => {
    onDraft = (q) => (q.get("seed") === "1" ? draft([row("a"), row("b"), row("c")])
      : draft([row("e")], { unkept: [{ id: "a", why: "gone" }, { id: "b", why: "waits", for: "c" }] }));
    await draw();
    await start();
    await press("Keep Alpha");
    await press("Keep Beta");
    await press("Reshuffle");
    expect(by(".pd-notice")!.textContent)
      .toBe("Alpha was let go: it can’t be drafted any more. Beta was let go: it comes after Gamma, which isn’t in the draft.");
    expect(kept()).toEqual([]);
    onDraft = () => draft([row("f")]);
    await press("Reshuffle");
    expect(drafts().at(-1)!.getAll("keep")).toEqual([]);
  });
});

describe("Swap (AC-3)", () => {
  it("puts the next book in its place, says what it replaced, and keeps focus on that row's Swap", async () => {
    onSwap = () => ({ pick: row("e", { words: 70_000 }), takenOut: [] });
    await draw();
    await start();
    await press("Swap Beta");
    const q = drafts().at(-1)!;
    expect([q.getAll("draft"), q.get("swap"), q.getAll("keep")]).toEqual([["a", "b", "c"], "b", []]);
    expect(books()).toEqual(["a", "e", "c"]);
    expect(why("e")).toBe("On deck · swapped in for Beta");
    expect(total()).toContain("3 books · 170k. It would bring Q2 to 430k of 760k.");
    expect(said()).toBe("Epsilon swapped in for Beta. 3 books, 170k.");
    expect(focused()).toBe("Swap Epsilon");
  });

  it("no longer says what it replaced once a redraw may hold that book again", async () => {
    onSwap = () => ({ pick: row("e"), takenOut: [] });
    await draw();
    await start();
    await press("Swap Beta");
    onDraft = () => draft([row("e"), row("b"), row("f")]);
    await press("Reshuffle");
    expect(books()).toEqual(["e", "b", "f"]);
    expect(why("e")).toBe("On deck");
  });

  it("a kept one says what it replaced until that book is back beside it", async () => {
    onSwap = () => ({ pick: row("e"), takenOut: [] });
    await draw();
    await start();
    await press("Swap Beta");
    await press("Keep Epsilon");
    onDraft = () => draft([row("e", { kept: true }), row("f")]);
    await press("Reshuffle");
    expect(why("e")).toBe("On deck · swapped in for Beta");
    onDraft = () => draft([row("e", { kept: true }), row("b"), row("d")]);
    await press("Reshuffle");
    expect(books()).toContain("b");
    expect(why("e")).toBe("On deck");
  });

  it("with nothing else that fits, the pick stays and its row says so", async () => {
    await draw();
    await start();
    await press("Swap Beta");
    expect(books()).toEqual(["a", "b", "c"]);
    expect(rowOf("b").querySelector(".pd-note")!.textContent).toBe("Nothing else fits here, so it stays.");
    expect(all(".pd-note")).toHaveLength(1);
    expect(said()).toBe("Nothing else fits in place of Beta, so it stays.");
    expect(focused()).toBe("Swap Beta");
  });

  it("names the later books of its series that went with it", async () => {
    onDraft = () => draft([row("a"), row("b", { after: ["a"], behind: ["a"], detail: "After Alpha" }), row("c")]);
    onSwap = () => ({ pick: row("e"), takenOut: ["b"] });
    await draw();
    await start();
    await press("Swap Alpha");
    expect(books()).toEqual(["e", "c"]);
    expect(by(".pd-notice")!.textContent).toBe("Beta went too: it comes after Alpha.");
    expect(said()).toBe("Epsilon swapped in for Alpha. Beta went too: it comes after Alpha. 2 books, 100k.");
  });

  it("a book that can't be drafted any more says so on its row, and the draft stays", async () => {
    onSwap = () => refused("That book can't be drafted any more.", "changed") as never;
    await draw();
    await start();
    await press("Swap Beta");
    expect(rowOf("b").querySelector('[role="alert"]')!.textContent).toBe("× That book can't be drafted any more.");
    expect(books()).toEqual(["a", "b", "c"]);
  });
});

describe("Keep and Drop", () => {
  it("Drop takes the book out, the later ones that needed it too, and focus stays at the row's place", async () => {
    onDraft = () => draft([row("a"), row("b", { after: ["a"], behind: ["a"] }), row("c"), row("d", { after: ["b"], behind: ["a", "b"] })]);
    await draw();
    await start();
    await press("Drop Alpha");
    expect(books()).toEqual(["c"]);
    expect(focused()).toBe("Drop Gamma");
    expect(said()).toBe("Alpha dropped. Beta and Delta went too: they come after it. 1 book, 50k.");
    expect(button("Add this 1")).toBeUndefined();
    expect(button("Add this one")).toBeDefined();
    // Passed over: never offered again while the draft is open. The others may come back.
    await press("Reshuffle");
    expect(drafts().at(-1)!.getAll("drop")).toEqual(["a"]);
  });

  it("dropping the last pick leaves no Add button, and focus on Reshuffle", async () => {
    onDraft = () => draft([row("a")]);
    await draw();
    await start();
    await press("Drop Alpha");
    expect(books()).toEqual([]);
    // Alpha fits and others may: only an answer can say that nothing does.
    expect(total()).toBe("The draft is empty. Reshuffle looks for other books.");
    expect(all(".pd-foot button").map((b) => b.textContent)).toEqual(["Not now", "Reshuffle"]);
    expect(focused()).toBe("Reshuffle");
    onDraft = () => draft([]);
    await press("Reshuffle");
    expect(total()).toBe("No other book fits the 500k left in Q2.");
  });

  it("a title with *after* in it is announced whole", async () => {
    onDraft = () => draft([row("a"), row("b", { title: "The Day after Tomorrow", after: ["a"], behind: ["a"] }), row("c")]);
    await draw();
    await start();
    await press("Drop Alpha");
    expect(said()).toBe("Alpha dropped. The Day after Tomorrow went too: it comes after it. 1 book, 50k.");
  });

  it("Keep holds the earlier books it needs too, and letting one of those go lets it go", async () => {
    onDraft = () => draft([row("a"), row("b", { after: ["a"], behind: ["a"] }), row("c")]);
    await draw();
    await start();
    await press("Keep Beta");
    expect(kept()).toEqual(["a", "b"]);
    expect(said()).toBe("Alpha is kept too: Beta comes after it.");
    await press("Keep Alpha");
    expect(kept()).toEqual([]);
  });

  it("a pick whose On deck book before it was dropped no longer says it follows it", async () => {
    onDraft = () => draft([row("a"), row("b", { behind: ["a"], detail: "After Alpha", reason: "everything" })]);
    await draw();
    await start();
    expect(why("b")).toBe("After Alpha");
    await press("Drop Alpha");
    expect(books()).toEqual(["b"]);
    expect(why("b")).toBe("On your to-read list");
  });
});

describe("a slot left open (AC-4)", () => {
  it("says why in a line, by what the slot asks for", async () => {
    recipe = [slot("length", 1, "short"), slot("genre", 1, "Fantasy.Epic Fant."), slot("reread", 1), slot("new_author", 1),
      slot("owned_paper", 1), slot("owned_audio", 1)];
    onDraft = () => draft([row("a", { words: 460_000 })], {
      slots: recipe.map((s, i) => open(s, i + 1, 1)), names: { "Fantasy.Epic Fant.": "Epic Fantasy" },
    });
    await draw();
    await start();
    expect(slotLines()).toEqual([
      "Short stays open. No short book fits the 40k left.",
      "Epic Fantasy stays open. No Epic Fantasy book fits the 40k left.",
      "A reread stays open. No book you’ve read fits the 40k left.",
      "A new author stays open. No book by a new author fits the 40k left.",
      "Owned on paper stays open. No book you own on paper fits the 40k left.",
      "An audiobook stays open. No audiobook you own fits the 40k left.",
    ]);
  });

  it("never claims that none fits when one does, but comes too early in its series", async () => {
    recipe = [slot("length", 1, "long")];
    onDraft = () => draft([row("a")], { slots: [open(recipe[0], 1, 1, { early: "Leviathan Wakes" })] });
    await draw();
    await start();
    expect(slotLines()).toEqual(["Long stays open. Leviathan Wakes fits, but it comes before a book in this draft."]);
  });

  it("a slot you emptied says Reshuffle can fill it; the recipe counts it open", async () => {
    recipe = [slot("length", 1, "short")];
    onDraft = () => draft([row("a", { meets: [1] }), row("b")], { slots: [open(recipe[0], 1, 0)] });
    await draw();
    await start();
    expect(slotLines()).toEqual([]);
    await press("Drop Alpha");
    expect(slotLines()).toEqual(["Short is open. Reshuffle looks for a book to fill it."]);
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 0 of 1 drafted");
  });

  it("once Reshuffle has looked and found nothing it says why, not that Reshuffle can fill it", async () => {
    recipe = [slot("length", 1, "short")];
    onDraft = (q) => (q.getAll("drop").length === 0
      ? draft([row("a", { meets: [1] }), row("b")], { slots: [open(recipe[0], 1, 0)] })
      : draft([row("b")], { slots: [open(recipe[0], 1, 1)] }));
    await draw();
    await start();
    await press("Drop Alpha");
    await press("Reshuffle");
    expect(books()).toEqual(["b"]);
    expect(slotLines()).toEqual(["Short stays open. No other short book fits the 450k left."]);
    // It swaps another pick instead: the slot has still just been looked for.
    onSwap = () => ({ pick: row("e"), takenOut: [] });
    await press("Reshuffle");
    expect(books()).toEqual(["e"]);
    expect(slotLines()).toEqual(["Short stays open. Reshuffle found no book for it."]);
  });

  it("the slots are filled in the draft's order, as the recipe will once it is accepted", async () => {
    // A kept short book back in second place, behind a new one that is short and by a new author.
    recipe = [slot("length", 1, "short"), slot("new_author", 1)];
    const slots = [open(recipe[0], 1, 0), open(recipe[1], 2, 0)];
    onDraft = (q) => (q.get("seed") === "1" ? draft([row("a", { meets: [2] }), row("b", { meets: [1] })], { slots })
      : draft([row("b", { meets: [1], kept: true }), row("e", { meets: [1, 2] })], { slots }));
    await draw();
    await start();
    expect(["a", "b"].map(why)).toEqual(["Fills A new author · On deck", "Fills Short · On deck"]);
    await press("Keep Beta");
    await press("Reshuffle");
    expect(books()).toEqual(["e", "b"]);
    expect(["e", "b"].map(why)).toEqual(["Fills Short · On deck", "On deck"]);
    const why2 = ["A new author stays open. What fits it in this draft fills an earlier slot."];
    expect(slotLines()).toEqual(why2);
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 1 of 2 drafted");
    // Reshuffle finds nothing else: it doesn't say that Reshuffle will.
    await press("Reshuffle");
    expect(by(".pd-notice")!.textContent).toBe("Nothing else fits, so the draft stays as it was.");
    expect(slotLines()).toEqual(why2);
  });

  it("a short reread that takes the short slot says why the reread's is open, on the first draft", async () => {
    recipe = [slot("length", 1, "short"), slot("reread", 1)];
    // The server drafts a Read book for a reread slot alone.
    onDraft = () => draft([row("a", { slot: 2, meets: [1, 2], reread: true, status: "read" })],
      { slots: [open(recipe[0], 1, 1), open(recipe[1], 2, 0)] });
    await draw();
    await start();
    expect(why("a")).toBe("Fills Short · On deck");
    expect(slotLines()).toEqual(["A reread stays open. What fits it in this draft fills an earlier slot."]);
  });

  it("under a filter it names how many books fit, and a filter that changes redraws the draft with what was kept", async () => {
    recipe = [slot("length", 1, "long")];
    onDraft = () => draft([row("b"), row("a")], { slots: [open(recipe[0], 1, 1)] });
    await draw();
    await start();
    await press("Keep Beta");
    await press("Filter");
    await click(all(".pf-panel .chip").find((c) => c.textContent!.startsWith("Short"))!);
    const q = drafts().at(-1)!;
    expect([q.get("length"), q.getAll("keep"), q.get("seed")]).toEqual(["short", ["b"], "1"]);
    expect(slotLines()).toEqual([
      "Long stays open. No long book fits the 400k left with these filters.",
      "5 books fit these filters. Take one off for a fuller draft.",
    ]);
  });

  it("an open slot pressed shows the books that fill it, and the draft comes back with what was kept", async () => {
    recipe = [slot("length", 1, "long")];
    onDraft = () => draft([row("a"), row("b")], { slots: [open(recipe[0], 1, 1)] });
    await draw();
    await start();
    await press("Keep Beta");
    await press("Long, open: show books that fill it");
    expect(by(".pd")).toBeNull();
    expect(by('[data-reason="on_deck"]')).not.toBeNull();
    await start();
    expect(drafts().at(-1)!.getAll("keep")).toEqual(["b"]);
  });

  it("with no book at all it says so", async () => {
    onDraft = () => draft([]);
    await draw();
    await start();
    expect(total()).toBe("No book fits the 500k left in Q2.");
    expect(all(".pd-foot button").map((b) => b.textContent)).toEqual(["Not now", "Reshuffle"]);
  });
});

describe("Add these", () => {
  it("writes the books in the draft's order, says so in one line with one Undo, and reads the sheet again", async () => {
    onDraft = () => draft([row("a"), row("b", { reread: true, status: "read" }), row("c")]);
    await draw();
    await start();
    await press("Add these 3");
    expect(writes()).toEqual([{ url: "/api/plan/draft", method: "POST", body: {
      period: TARGET, books: [{ id: "a", reread: false }, { id: "b", reread: true }, { id: "c", reread: false }],
    } }]);
    expect(by(".pd")).toBeNull();
    expect(by(".pd-added")!.textContent).toBe("✓ Added 3 books to Q2Undo: take the 3 back out of Q2");
    // The toast says it to a screen reader; the line isn't live too.
    expect(by(".pd-added")!.closest("[aria-live], [role=status]")).toBeNull();
    expect(document.querySelector(".toast-region")!.textContent).toContain("Added 3 books to Q2 2027");
    expect(focused()).toBe("Undo: take the 3 back out of Q2");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(calls().filter((c) => c.url.startsWith("/api/plan/suggestions?"))).toHaveLength(2);

    await press("Undo: take the 3 back out of Q2");
    expect(writes().at(-1)).toEqual({ url: "/api/plan/draft", method: "DELETE", body: { undo: { moves: ["m"] } } });
    expect(by(".pd-added")).toBeNull();
    expect(focused()).toBe("Draft my quarter");
    expect(router.refresh).toHaveBeenCalledTimes(2);
    expect(document.querySelector(".toast-undo")).toBeNull();
  });

  it("the toast's Undo is the same one", async () => {
    await draw();
    await start();
    await press("Add these 3");
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(writes().map((w) => w.method)).toEqual(["POST", "DELETE"]);
    expect(by(".pd-added")).toBeNull();
    expect(focused()).toBe("Draft my quarter");
  });

  it("Ctrl+Z with focus on the line's Undo gives it to the button that drafts", async () => {
    await draw();
    await start();
    await press("Add these 3");
    expect(focused()).toBe("Undo: take the 3 back out of Q2");
    act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true })); });
    await flush();
    expect(writes().map((w) => w.method)).toEqual(["POST", "DELETE"]);
    expect(focused()).toBe("Draft my quarter");
  });

  it("an Undo refused says so and keeps the line", async () => {
    onUndo = () => refused("Couldn't undo. Something has changed since.", "changed");
    await draw();
    await start();
    await press("Add these 3");
    await press("Undo: take the 3 back out of Q2");
    expect(by(".pd-added")).not.toBeNull();
    expect(by('.pd-after [role="alert"]')!.textContent).toBe("× Couldn’t undo it: something has changed since.");
  });

  it("AC-5: a book planned elsewhere since is named; Draft again keeps the rest of what was kept", async () => {
    onAccept = () => refused("Alpha is planned in Q3 2027 already. Nothing was added.", "changed",
      { books: [{ id: "a", title: "Alpha", now: "is planned in Q3 2027 already" }] });
    await draw();
    await start();
    await press("Keep Alpha");
    await press("Keep Beta");
    await press("Add these 3");
    expect(by('.pd [role="alert"]')!.textContent).toBe("× Alpha is planned in Q3 2027 already. Nothing was added.");
    expect(books()).toEqual(["a", "b", "c"]);
    expect(router.refresh).not.toHaveBeenCalled();
    onDraft = () => draft([row("b", { kept: true }), row("e"), row("c")]);
    await press("Draft again");
    expect(drafts().at(-1)!.getAll("keep")).toEqual(["b"]);
    expect(books()).toEqual(["e", "b", "c"]);
    expect(kept()).toEqual(["b"]);
    expect(by('.pd [role="alert"]')).toBeNull();
    expect(focused()).toBe("A draft for Q2");
  });

  it("a write that fails keeps the draft, and one press writes once", async () => {
    onAccept = () => new Response(null, { status: 500 });
    await draw();
    await start();
    const add = button("Add these 3");
    act(() => { add.click(); add.click(); });
    await flush();
    expect(writes()).toHaveLength(1);
    expect(by('.pd [role="alert"]')!.textContent).toBe("× Couldn’t add them. Nothing was saved.");
    expect(books()).toEqual(["a", "b", "c"]);
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  it("a quarter closed since refuses in the route's words", async () => {
    onAccept = () => refused("Q2 2027 opens 18 Mar.", "closed");
    await draw();
    await start();
    await press("Add these 3");
    expect(by('.pd [role="alert"]')!.textContent).toBe("× Q2 2027 opens 18 Mar.");
    expect(books()).toEqual(["a", "b", "c"]);
    // No book moved, so there is nothing to draft again without.
    expect(button("Draft again")).toBeUndefined();
  });

  it.each<[string, () => Response]>([
    ["a 400", () => Response.json({ error: "internal words" }, { status: 400 })],
    ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
  ])("a write that fails with %s keeps the draft and shows none of the server's words", async (_name, failure) => {
    onAccept = failure;
    await draw();
    await start();
    await press("Add these 3");
    expect(by('.pd [role="alert"]')!.textContent).toBe("× Couldn’t add them. Nothing was saved.");
    expect(books()).toEqual(["a", "b", "c"]);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("the toast's Undo, refused, gives the route's reason", async () => {
    onUndo = () => refused("It has moved since.", "changed");
    await draw();
    await start();
    await press("Add these 3");
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Couldn't undo Added 3 books to Q2 2027.");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("It has moved since.");
  });

  it("an answer that lands after Not now changes nothing", async () => {
    let land: (d: QuarterDraft) => void = () => {};
    onDraft = () => new Promise<QuarterDraft>((r) => { land = r; });
    await draw();
    await start();
    expect(by(".pd .ps-loading")).not.toBeNull();
    await press("Not now");
    land(draft([row("a")]));
    await flush();
    expect(by(".pd")).toBeNull();
  });
});

describe("the plan changed while a draft is open", () => {
  it("a book placed elsewhere on the sheet, or undone, redraws it to the room left, with what was kept", async () => {
    await draw();
    await start();
    await press("Keep Beta");
    // The page's new figures after a match was placed.
    onDraft = () => draft([row("b", { kept: true })]);
    await draw(figures(700_000));
    expect(drafts()).toHaveLength(2);
    expect(drafts().at(-1)!.getAll("keep")).toEqual(["b"]);
    expect(books()).toEqual(["b"]);
    await draw(figures(700_000));
    expect(drafts()).toHaveLength(2);
  });

  it("a *Left from* decision, its Undo and the toast's redraw it, though no figure on the page moves", async () => {
    await draw({ ...figures(), due: TARGET, leftFrom: "2027-Q1" });
    await start();
    expect(drafts()).toHaveLength(1);
    await press("Someday: Left Over");
    expect(drafts()).toHaveLength(2);
    await press("Undo: Left Over, back where it was");
    expect(drafts()).toHaveLength(3);
    await press("Someday: Left Over");
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(drafts()).toHaveLength(5);
  });

  it("with no draft open nothing is asked", async () => {
    await draw();
    await draw(figures(700_000));
    expect(drafts()).toEqual([]);
  });
});

describe("the recipe changed while a draft is open", () => {
  it("a recipe saved before it was opened, then undone, redraws it too", async () => {
    recipe = [slot("length", 1, "short"), slot("reread", 1)];
    await draw();
    await press("Change recipe");
    await click(by('button[aria-label="Move or remove: A reread"]')!);
    await click(all('[role="menuitem"]').find((m) => m.textContent === "Remove")!);
    await press("Save recipe");
    await start();
    expect(drafts()).toHaveLength(1);
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(drafts()).toHaveLength(2);
  });

  it("redraws the draft to it", async () => {
    recipe = [slot("length", 1, "short"), slot("reread", 1)];
    onDraft = () => draft([row("a")], { slots: recipe.map((s, i) => open(s, i + 1, 1)) });
    await draw();
    await start();
    await press("Change recipe");
    await click(by('button[aria-label="Move or remove: A reread"]')!);
    await click(all('[role="menuitem"]').find((m) => m.textContent === "Remove")!);
    await press("Save recipe");
    expect(drafts()).toHaveLength(2);
    expect(slotLines()).toHaveLength(1);
  });
});
