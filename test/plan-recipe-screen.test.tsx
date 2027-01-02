// @vitest-environment happy-dom
// Task 5.60, part 2 of 2 (TASK-299; F-65, D-253): the quarter recipe on the planning sheet, in a browser-like tree.
// The slots sit by the budget line: a filled one names its book, an open one is a button that sets the sheet's filters.
// The editor adds, counts, moves and removes slots, then saves the whole recipe with an Undo. The data is TASK-298's
// (test/plan-recipe.test.ts) and the filters an open slot sets are test/plan-filters.test.ts'; the browser's half
// (keyboard, axe, widths) is test/e2e/plan-sheet.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { UndoProvider } from "../src/components/Undo";
import type { PlanSuggestion } from "../src/db/plan-pick-queries";
import type { PeriodCapacity } from "../src/db/plan-queries";
import type { FilledSlot, RecipeSlot } from "../src/lib/plan-recipe";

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

const suggestion: PlanSuggestion = {
  id: "a", title: "The Lathe of Heaven", author: null, universe: null, series: null, seriesPosition: null,
  authorId: null, seriesId: null, universeId: null, reason: "on_deck", detail: "On deck", rank: 1, status: "to_read",
  reread: false, unlisted: false, period: null, words: 52_000, estimated: false, follows: [],
};

const slot = (kind: RecipeSlot["kind"], count: number, value: string | null = null): RecipeSlot => ({ kind, value, count });
/** The recipe's answer for `slots`, `filled` the titles filling each, in order. */
const recipe = (slots: RecipeSlot[], filled: string[][] = [], names: Record<string, string> = {}) => ({
  slots, names,
  fill: slots.map((s, i): FilledSlot<never> & { books: { id: string; title: string }[] } => ({
    ...s, position: i + 1, open: s.count - (filled[i]?.length ?? 0),
    books: (filled[i] ?? []).map((title) => ({ id: title, title })) as never,
  })),
});
const NONE = recipe([]);

let container: HTMLDivElement;
let root: Root;
/** What `GET /api/plan/recipe` answers now; a function to hold or fail one. */
let answer: () => unknown | Promise<unknown>;
/** What a placement or a recipe write does. */
let onWrite: (method: string, url: string, body: unknown) => Response;
let fetchMock: ReturnType<typeof vi.fn>;
const asked = () => fetchMock.mock.calls.filter(([, init]) => !init?.method).map(([url]) => String(url));
const recipeReads = () => asked().filter((u) => u.startsWith("/api/plan/recipe"));
const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== "GET")
  .map(([url, init]) => [url as string, init!.method as string, JSON.parse(init!.body as string)] as const);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  answer = () => NONE;
  onWrite = (method, url) => {
    if (url === "/api/plan") return Response.json(method === "POST" ? { move: { id: "m" } } : { ok: true });
    throw new Error(`unexpected fetch ${method} ${url}`);
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method !== "GET") return onWrite(method, url, JSON.parse(init!.body as string));
    if (url === `/api/plan/recipe?period=${TARGET}`) {
      const body = await answer();
      return body instanceof Response ? body : Response.json(body);
    }
    if (url.startsWith("/api/plan/suggestions?")) {
      return Response.json({ suggestions: [suggestion], recommended: [], view: "by_reason",
        ...(url.includes("&") && { everything: { books: [], total: 0 } }) });
    }
    if (url.startsWith("/api/plan/filters?")) {
      return Response.json({
        genres: [
          { genre: "Fantasy", name: "Fantasy", depth: 0, count: 5 },
          { genre: "Fantasy.Epic Fantasy", name: "Epic Fantasy", depth: 1, count: 2 },
          { genre: "Horror", name: "Horror", depth: 0, count: 1 },
        ],
        tags: [], length: { short: 1, medium: 1, long: 1, unknown: 0 }, own: { physical: 0, audio: 0, ebook: 0 },
        series: { standalone: 1, series: 0 }, total: 1,
      });
    }
    throw new Error(`unexpected fetch ${url}`);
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
const draw = async (target = TARGET, figures = FIGURES) => {
  act(() => root.render(
    <UndoProvider>
      <PlanSheetHost figures={figures} initial={target}><div /></PlanSheetHost>
    </UndoProvider>,
  ));
  await flush();
};
const sheet = () => container.querySelector<HTMLElement>("aside.plan-side")!;
const by = <T extends HTMLElement = HTMLElement>(sel: string) => sheet().querySelector<T>(sel);
const all = (sel: string) => [...sheet().querySelectorAll<HTMLElement>(sel)];
const button = (name: string, within: ParentNode = sheet()) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!;
const click = async (el: HTMLElement) => { act(() => el.click()); await flush(); };
const key = async (el: Element, k: string) => {
  act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); });
  await flush();
};

const head = () => by(".pr-head")?.textContent;
const filled = () => all(".pr-filled li").map((li) => li.textContent);
const open = () => all(".pr-slot").map((b) => b.textContent);
const openName = (words: string) => `${words}, open: show books that fill it`;
const done = () => by(".pr-done")?.textContent;
const inForce = () => all(".pf-force .chip").map((c) => c.textContent);
const editor = () => by(".pr-editor");
const rows = () => all(".pr-editor ol li").map((li) => li.querySelector(".pr-word")!.textContent);
const counts = () => all(".pr-editor ol li").map((li) => li.querySelector("output")!.textContent);
const chips = () => all(".pr-add button").map((b) => b.textContent);
const chip = (name: string) => button(name, by(".pr-add")!);
const more = (word: string) => by<HTMLButtonElement>(`button[aria-label="Move or remove: ${word}"]`)!;
const menu = () => all('[role="menuitem"]').map((m) => m.textContent);
const choose = async (word: string, item: string) => {
  await click(more(word));
  await click(all('[role="menuitem"]').find((m) => m.textContent === item)!);
};
const edit = async () => click(button("Change recipe"));
const save = async () => click(button("Save recipe"));
const undoToast = async () => click(document.querySelector<HTMLButtonElement>(".toast-undo")!);

describe("the slots (AC-1, AC-2, AC-5)", () => {
  it("AC-1: with no recipe saved the sheet draws no slots, only one quiet line that offers one", async () => {
    await draw();
    expect(by(".pr-slots")).toBeNull();
    expect(by(".pr-filled")).toBeNull();
    expect(head()).toBe("No recipe yet. Say the mix you want, like one long and two short.Make a recipe");
    expect(done()).toBeUndefined();
    // Between the budget line and the filters.
    expect(all(".ps-budget, .pr, .pf-row").map((el) => el.className.split(" ")[0])).toEqual(["ps-budget", "pr", "pf-row"]);
  });

  it("a year's sheet draws none and asks for none", async () => {
    await draw("2027");
    expect(by(".pr")).toBeNull();
    expect(recipeReads()).toEqual([]);
  });

  it("AC-2: 2 short with one short book planned says one is filled and one open, in words", async () => {
    answer = () => recipe([slot("length", 2, "short")], [["The Lathe of Heaven"]]);
    await draw();
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 1 of 2 filled");
    expect(filled()).toEqual(["✓ Short: The Lathe of Heaven"]);
    expect(by(".pr-slots")!.getAttribute("role")).toBe("group");
    expect(by(".pr-slots")!.getAttribute("aria-label")).toBe("Open slots");
    expect(open()).toEqual([openName("Short")]);
    expect(done()).toBe("");
  });

  it("an open slot says how many places of it are open, and a genre by its name", async () => {
    answer = () => recipe(
      [slot("length", 3, "short"), slot("genre", 1, "Fantasy.Epic Fantasy"), slot("reread", 1), slot("owned_paper", 1)],
      [], { "Fantasy.Epic Fantasy": "Epic Fantasy" },
    );
    await draw();
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 0 of 6 filled");
    expect(by(".pr-filled")).toBeNull();
    expect(open()).toEqual([
      openName("Short · 3 open"), openName("Epic Fantasy"), openName("A reread"), openName("Owned on paper"),
    ]);
  });

  it("AC-5: with every slot filled it says the mix is complete once, politely, and nothing else", async () => {
    answer = () => recipe([slot("length", 1, "long"), slot("new_author", 1)], [["Morning Star"], ["Babel"]]);
    await draw();
    expect(by(".pr-slots")).toBeNull();
    expect(done()).toBe("The mix is complete.");
    expect(by(".pr-done")!.getAttribute("role")).toBe("status");
    expect(sheet().textContent!.split("The mix is complete.")).toHaveLength(2);
    expect(sheet().textContent).not.toMatch(/behind|congrat|🎉/i);
  });

  it("draws a skeleton while it loads, then a neutral error with Try again", async () => {
    let release!: (r: unknown) => void;
    answer = () => new Promise((r) => { release = r; });
    await draw();
    expect(by(".pr-loading .pr-sk")).not.toBeNull();
    release(new Response("{}", { status: 500 }));
    await flush();
    const alert = by('.pr [role="alert"]')!;
    expect(alert.className).toContain("neutral-error");
    expect(alert.textContent).toBe("× Couldn’t load your recipe.");
    answer = () => recipe([slot("length", 1, "short")]);
    await click(button("Try again", by(".pr")!));
    expect(open()).toEqual([openName("Short")]);
  });
});

describe("the slots follow each placement and Undo (AC-3)", () => {
  const two = (books: string[]) => recipe([slot("length", 2, "short")], [books]);

  it("a placed book that fills an open slot is named at once, and Undo on its row reopens the slot", async () => {
    answer = () => two([]);
    await draw();
    answer = () => two(["The Lathe of Heaven"]);
    await click(button("Put in Q2: The Lathe of Heaven"));
    expect(filled()).toEqual(["✓ Short: The Lathe of Heaven"]);
    expect(open()).toEqual([openName("Short")]);
    answer = () => two([]);
    await click(button("Undo: The Lathe of Heaven back out of Q2 2027"));
    expect(filled()).toEqual([]);
    expect(open()).toEqual([openName("Short · 2 open")]);
  });

  it("the toast's Undo reopens it too", async () => {
    answer = () => two([]);
    await draw();
    answer = () => two(["The Lathe of Heaven"]);
    await click(button("Put in Q2: The Lathe of Heaven"));
    expect(filled()).toEqual(["✓ Short: The Lathe of Heaven"]);
    answer = () => two([]);
    await undoToast();
    expect(filled()).toEqual([]);
    expect(open()).toEqual([openName("Short · 2 open")]);
  });

  it("reads again when the quarter's figures move under the sheet: a move on the rail, a Left from decision's Undo", async () => {
    answer = () => two([]);
    await draw();
    expect(recipeReads()).toHaveLength(1);
    answer = () => two(["The Lathe of Heaven"]);
    const moved = { ...FIGURES, quarters: FIGURES.quarters.map((q) => (q.period === TARGET ? { ...q, books: 2 } : q)) };
    await draw(TARGET, moved);
    expect(recipeReads()).toHaveLength(2);
    expect(filled()).toEqual(["✓ Short: The Lathe of Heaven"]);
    // A redraw with the same figures asks nothing.
    await draw(TARGET, { ...moved });
    expect(recipeReads()).toHaveLength(2);
  });

  it("keeps the old slots while it reads again, and drops a late answer", async () => {
    answer = () => two([]);
    await draw();
    let late!: (r: unknown) => void;
    answer = () => new Promise((r) => { late = r; });
    await click(button("Put in Q2: The Lathe of Heaven"));
    expect(open()).toEqual([openName("Short · 2 open")]);
    answer = () => two([]);
    await click(button("Undo: The Lathe of Heaven back out of Q2 2027"));
    late(two(["The Lathe of Heaven"]));
    await flush();
    expect(filled()).toEqual([]);
  });
});

describe("an open slot sets the filters (AC-1)", () => {
  it("puts its own filter in force in place of the others, a genre by its name", async () => {
    answer = () => recipe(
      [slot("length", 1, "short"), slot("genre", 1, "Fantasy.Epic Fantasy"), slot("new_author", 1), slot("reread", 1),
        slot("owned_paper", 1), slot("owned_audio", 1)],
      [], { "Fantasy.Epic Fantasy": "Epic Fantasy" },
    );
    await draw();
    const press = async (words: string) => click(button(openName(words)));
    const query = () => asked().filter((u) => u.startsWith("/api/plan/suggestions?")).at(-1);
    await press("Short");
    expect(inForce()).toEqual(["Take off Short×"]);
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&length=short`);
    // Never merged: the next slot's filter is alone.
    await press("Epic Fantasy");
    expect(inForce()).toEqual(["Take off Epic Fantasy×"]);
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&genre=Fantasy.Epic%20Fantasy`);
    await press("A new author");
    expect(inForce()).toEqual(["Take off A new author×"]);
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&slot=new_author`);
    expect(by(".pf-row .pf-open")!.textContent).toBe("Filter · 1");
    await press("A reread");
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&slot=reread`);
    await press("Owned on paper");
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&own=physical`);
    await press("An audiobook");
    expect(query()).toBe(`/api/plan/suggestions?target=${TARGET}&own=audio`);
    // Clear takes a slot off too.
    await press("A reread");
    await click(button("Clear the filters", by(".pf-force")!));
    expect(by(".pf-force")).toBeNull();
    // The Filter panel never draws the two slots.
    await click(by(".pf-row .pf-open")!);
    expect(by(".pf-panel")!.textContent).not.toMatch(/reread|new author/i);
  });
});

describe("the editor", () => {
  const saved = [slot("length", 1, "long"), slot("length", 2, "short")];

  it("opens in the recipe's place with focus on its heading, and Cancel or Esc closes it without closing the sheet", async () => {
    answer = () => recipe(saved);
    await draw();
    await edit();
    expect(by(".pr-slots")).toBeNull();
    expect(editor()!.getAttribute("role")).toBe("region");
    expect(editor()!.getAttribute("aria-label")).toBe("Change your recipe");
    expect(document.activeElement).toBe(by(".pr-editor h3"));
    expect(by(".pr-editor h3")!.textContent).toBe("Your recipe 3 books");
    expect(rows()).toEqual(["Long", "Short"]);
    expect(counts()).toEqual(["1", "2"]);
    expect(chips()).toEqual(["Medium", "A genre…", "A reread", "A new author", "Owned on paper", "An audiobook"]);
    expect(editor()!.textContent).toContain("One recipe for every quarter, up to 12 books. Earlier slots are filled first.");
    await key(document.activeElement!, "Escape");
    expect(editor()).toBeNull();
    expect(sheet()).not.toBeNull();
    expect(document.activeElement).toBe(button("Change recipe"));
    expect(writes()).toEqual([]);
  });

  it("makes a recipe: adds slots, counts, adds a genre, and Save sends the whole of it", async () => {
    let now = NONE;
    answer = () => now;
    onWrite = (method, url, body) => {
      const slots = (body as { slots: RecipeSlot[] }).slots;
      now = recipe(slots);
      return Response.json({ ok: true, before: [], after: slots });
    };
    await draw();
    await click(button("Make a recipe"));
    expect(rows()).toEqual([]);
    await click(chip("Medium"));
    await click(by<HTMLButtonElement>('button[aria-label="Increase medium"]')!);
    await click(by<HTMLButtonElement>(".pr-add button.chip.dd")!);
    await click(all(".pr-add .menu .opt").find((o) => o.textContent === "Epic Fantasy")!);
    await click(chip("A reread"));
    expect(rows()).toEqual(["Medium", "Epic Fantasy", "A reread"]);
    expect(editor()!.textContent).toContain("A finished reread leaves the quarter, so its slot opens again.");
    await save();
    const slots = [slot("length", 2, "medium"), slot("genre", 1, "Fantasy.Epic Fantasy"), slot("reread", 1)];
    expect(writes()).toEqual([["/api/plan/recipe", "PUT", { slots }]]);
    expect(editor()).toBeNull();
    expect(by(".pr-head h3")!.textContent).toBe("Your recipe 0 of 4 filled");
    expect(document.activeElement).toBe(button("Change recipe"));
  });

  it("Save's Undo puts the recipe before back, only over the one it saved", async () => {
    let now = recipe(saved);
    answer = () => now;
    onWrite = (method, url, body) => {
      const { slots } = body as { slots: RecipeSlot[] };
      const before = now.slots;
      now = recipe(slots);
      return Response.json({ ok: true, before, after: slots });
    };
    await draw();
    await edit();
    await choose("Long", "Remove");
    await save();
    expect(open()).toEqual([openName("Short · 2 open")]);
    await undoToast();
    expect(writes().at(-1)).toEqual(["/api/plan/recipe", "PUT", { slots: saved, expect: [saved[1]] }]);
    expect(open()).toEqual([openName("Long"), openName("Short · 2 open")]);
  });

  it("moves and removes from the row's menu, keeping focus by it", async () => {
    answer = () => recipe([slot("length", 1, "long"), slot("length", 1, "short"), slot("reread", 1)]);
    await draw();
    await edit();
    await click(more("Long"));
    expect(menu()).toEqual(["Move down", "Remove"]);
    await key(all('[role="menuitem"]')[0], "Escape");
    expect(editor()).not.toBeNull();
    await click(more("A reread"));
    expect(menu()).toEqual(["Move to top", "Move up", "Remove"]);
    expect(all('[role="menuitem"].danger')).toEqual([]);
    await click(all('[role="menuitem"]')[0]);
    expect(rows()).toEqual(["A reread", "Long", "Short"]);
    expect(document.activeElement).toBe(more("A reread"));
    await choose("A reread", "Move down");
    expect(rows()).toEqual(["Long", "A reread", "Short"]);
    expect(document.activeElement).toBe(more("A reread"));
    // The next row's menu takes focus, else the first chip.
    await choose("A reread", "Remove");
    expect(document.activeElement).toBe(more("Short"));
    await choose("Short", "Remove");
    expect(document.activeElement).toBe(all(".pr-add button")[0]);
  });

  it("Esc in a count's field puts the old value back and keeps the editor", async () => {
    answer = () => recipe(saved);
    await draw();
    await edit();
    await click(by<HTMLButtonElement>('button[aria-label="2, edit short"]')!);
    await key(by("input.val")!, "Escape");
    expect(editor()).not.toBeNull();
    expect(counts()).toEqual(["1", "2"]);
  });

  it("a count's name starts with the number shown and changes with it (6.86)", async () => {
    answer = () => recipe(saved);
    await draw();
    await edit();
    expect(by('button[aria-label="2, edit short"]')!.textContent).toBe("2");
    await click(by<HTMLButtonElement>('button[aria-label="Increase short"]')!);
    expect(by('button[aria-label="3, edit short"]')!.textContent).toBe("3");
  });

  it("holds a recipe at 12 books: the counts stop and the chips say why", async () => {
    answer = () => recipe([slot("length", 11, "short"), slot("reread", 1)]);
    await draw();
    await edit();
    const plus = by<HTMLButtonElement>('button[aria-label="Increase short"]')!;
    expect(plus.getAttribute("aria-disabled")).toBe("true");
    const medium = chip("Medium");
    expect(medium.getAttribute("aria-disabled")).toBe("true");
    expect(medium.disabled).toBe(false);
    const why = medium.getAttribute("aria-describedby")!;
    expect(document.getElementById(why)!.textContent).toBe("12 books is the most a recipe holds. Take one off to add another.");
    await click(medium);
    await click(chip("A genre…"));
    expect(rows()).toEqual(["Short", "A reread"]);
  });

  it("an unchanged recipe just closes, writing nothing", async () => {
    answer = () => recipe(saved);
    await draw();
    await edit();
    await save();
    expect(editor()).toBeNull();
    expect(writes()).toEqual([]);
  });

  it("AC-4: a failed save keeps what you chose and says so in the neutral error style", async () => {
    answer = () => recipe(saved);
    onWrite = () => new Response("{}", { status: 500 });
    await draw();
    await edit();
    await click(chip("A new author"));
    await click(by<HTMLButtonElement>('button[aria-label="Increase long"]')!);
    await save();
    expect(rows()).toEqual(["Long", "Short", "A new author"]);
    expect(counts()).toEqual(["2", "2", "1"]);
    const alert = by('.pr-editor [role="alert"]')!;
    expect(alert.className).toContain("neutral-error");
    expect(alert.textContent).toBe("× Couldn’t save the recipe.");
    expect(button("Save recipe").getAttribute("aria-disabled")).toBeNull();
    expect(document.querySelector(".toast")).toBeNull();
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  it.each<[string, () => Response]>([
    ["a 400", () => Response.json({ error: "internal words" }, { status: 400 })],
    ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
  ])("a save that fails with %s says the same, and shows none of the server's words", async (_name, failure) => {
    answer = () => recipe(saved);
    onWrite = failure;
    await draw();
    await edit();
    await click(chip("A new author"));
    await save();
    expect(rows()).toEqual(["Long", "Short", "A new author"]);
    expect(by('.pr-editor [role="alert"]')!.textContent).toBe("× Couldn’t save the recipe.");
    expect(document.querySelector(".toast")).toBeNull();
  });

  it("Save's Undo, refused, gives the route's reason", async () => {
    let now = recipe(saved);
    answer = () => now;
    onWrite = (_method, _url, body) => {
      const { slots } = body as { slots: RecipeSlot[] };
      const before = now.slots;
      now = recipe(slots);
      return Response.json({ ok: true, before, after: slots });
    };
    await draw();
    await edit();
    await choose("Long", "Remove");
    await save();
    onWrite = () => Response.json({ error: "The recipe has changed since." }, { status: 409 });
    await undoToast();
    expect(document.querySelector(".toast-label")!.textContent).toBe("Couldn't undo Recipe saved.");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("The recipe has changed since.");
  });
});
