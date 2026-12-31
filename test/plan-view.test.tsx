// @vitest-environment happy-dom
// Task 5.38c, part 2 of 2 (TASK-226; F-65, D-220): the planning sheet's two views in a browser-like tree. The sheet opens
// on the view `GET /api/plan/suggestions` names (`view`, TASK-225): *Recommended*, one ranked section of the answer's
// `recommended` rows then the headings it doesn't rank, or *By reason*, today's groups. The switch, *View*, is a radio
// group of two; a choice redraws the sheet at once and writes `PATCH /api/settings { planView }`; a failed write puts
// the view before back with a neutral line. The browser's half (keyboard, reload, axe, widths) is
// test/e2e/plan-sheet.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { UndoProvider } from "../src/components/Undo";
import type { PlanSuggestion, SuggestionReason } from "../src/db/plan-pick-queries";
import type { PeriodCapacity } from "../src/db/plan-queries";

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

const suggestion = (id: string, reason: SuggestionReason, detail: string, rank: number): PlanSuggestion => ({
  id, title: `Title ${id}`, author: null, universe: null, series: null, seriesPosition: null,
  authorId: null, seriesId: null, universeId: null, reason, detail, rank, status: "to_read", reread: false,
  unlisted: false, period: null, words: 90_000, estimated: false, follows: [],
});

// The roadmap Check's fixture as TASK-225's answer has it: D On deck, S's next book, A's book, and a release.
const BY_REASON = [
  suggestion("s-2", "next_in_series", "Next in Series S · you've read 1 of 2", 1),
  suggestion("a-2", "from_read_author", "You've read 1 by Author AA · last in 2026", 1),
  suggestion("d", "on_deck", "On deck", 1),
  suggestion("rel", "coming_out", "Out Apr 10, 2027", 1),
];
const RECOMMENDED = [
  suggestion("d", "on_deck", "On deck", 1),
  suggestion("s-2", "next_in_series", "Next in Series S · you've read 1 of 2", 2),
  suggestion("a-2", "from_read_author", "You've read 1 by Author AA · last in 2026", 3),
];

let container: HTMLDivElement;
let root: Root;
let view: string;
let saving: () => Response;
let fetchMock: ReturnType<typeof vi.fn>;
/** Every write the sheet sent, as [url, method, body]. */
const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== "GET")
  .map(([url, init]) => [url as string, init!.method as string, JSON.parse(init!.body as string)] as const);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  view = "recommended";
  saving = () => Response.json({ ok: true });
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET" && url === `/api/plan/suggestions?target=${TARGET}`) {
      return Response.json({ suggestions: BY_REASON, recommended: RECOMMENDED, view });
    }
    if (method === "PATCH" && url === "/api/settings") return saving();
    // The quarter's sheet reads its recipe too (task 5.60): none saved here.
    if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], fill: [], names: {} });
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
});

const flush = () => act(async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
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
const sections = () => [...sheet().querySelectorAll("section.ps-group")].map((s) => s.getAttribute("data-reason"));
const booksIn = (reason: string) => [...sheet().querySelectorAll(`section.ps-group[data-reason="${reason}"] li.ps-row`)]
  .map((li) => li.getAttribute("data-book"));
const radio = (name: string) => [...sheet().querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  .find((r) => r.closest("label")?.textContent === name)!;
const group = () => sheet().querySelector<HTMLElement>('[role="radiogroup"]')!;
const choose = async (name: string) => { act(() => radio(name).click()); await flush(); };

describe("the switch", () => {
  it("is a radio group named View of two radios, Recommended and By reason, after the search and before the budget", async () => {
    await draw();
    const labelledBy = group().getAttribute("aria-labelledby")!;
    expect(sheet().querySelector(`[id="${labelledBy}"]`)?.textContent).toBe("View");
    const radios = [...group().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => r.closest("label")?.textContent)).toEqual(["Recommended", "By reason"]);
    // One name, so the arrow keys move between them.
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    const order = [...sheet().querySelectorAll(".ps-search, .ps-view, .ps-budget")].map((el) => el.className.split(" ")[0]);
    expect(order).toEqual(["ps-search", "ps-view", "ps-budget"]);
  });
});

describe("the view the sheet opens on (AC-2, AC-3)", () => {
  it("Recommended: one section, D, S's next book and A's book in order, each with its reason line, then Coming out", async () => {
    await draw();
    expect(radio("Recommended").checked).toBe(true);
    expect(sections()).toEqual(["recommended", "coming_out"]);
    const ranked = sheet().querySelector('section.ps-group[data-reason="recommended"]')!;
    expect(ranked.querySelector("h3")?.textContent).toBe("Recommended");
    expect(booksIn("recommended")).toEqual(["d", "s-2", "a-2"]);
    expect([...ranked.querySelectorAll(".ps-why")].map((p) => p.textContent)).toEqual([
      "On deck", "Next in Series S · you've read 1 of 2", "You've read 1 by Author AA · last in 2026",
    ]);
    // Each book once: the ranked ones are in no other section.
    expect(booksIn("coming_out")).toEqual(["rel"]);
    expect(sheet().querySelectorAll("li.ps-row")).toHaveLength(4);
    expect(sheet().querySelector(".ps-lede")?.textContent).toBe(
      "Ranked by what you’ve read or put On deck most recently. Tap each book to add it.",
    );
  });

  it("By reason: today's headings, each book under its own", async () => {
    view = "by_reason";
    await draw();
    expect(radio("By reason").checked).toBe(true);
    expect(sections()).toEqual(["next_in_series", "from_read_author", "on_deck", "coming_out"]);
    expect(booksIn("on_deck")).toEqual(["d"]);
    expect(booksIn("next_in_series")).toEqual(["s-2"]);
    expect(booksIn("from_read_author")).toEqual(["a-2"]);
    expect(sheet().querySelector(".ps-lede")?.textContent).toBe("Grouped by reason. Tap each book to add it.");
  });
});

// Task 5.59 (TASK-297, D-253; mockup `plan`): four headings more, each an h3 in the sheet's order. *Catch up* leads and
// joins *Recommended*; *Owned and unread*, *Waiting longest* and *Like your favourites* follow *On deck*, which the due
// quarter moves up (5.34), and stay headings below the ranked list.
describe("5.59: the new groups (AC-6)", () => {
  const ALL: [SuggestionReason, string][] = [
    ["catch_up", "Catch up: book 4 is out 4 May · 2 to go"], ["next_in_series", "Next in Series S · you've read 1 of 2"],
    ["next_on_shelf", "Next on Shelf · you've read 1 of 2"], ["from_author", "More from W · you've read 0 of 1"],
    ["from_read_author", "You've read 1 by A · last in 2026"], ["on_deck", "On deck"],
    ["owned_unread", "On your shelf in paper"], ["waiting_longest", "On your list since before the app"],
    ["like_favourites", "Like Piranesi, #2 in 2025"], ["coming_out", "Out Apr 10, 2027"],
    ["recently_added", "Added Nov 3, 2026"], ["fits_room", "90k words · fits the 660k left"],
    ["genre_change", "Romance · none read in 2026"],
  ];
  const rows = ALL.map(([reason, detail]) => suggestion(reason, reason, detail, 1));
  const answer = (recommended: PlanSuggestion[]) => fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET" && url === `/api/plan/suggestions?target=${TARGET}`) {
      return Response.json({ suggestions: rows, recommended, view });
    }
    // The quarter's sheet reads its recipe too (task 5.60): none saved here.
    if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], fill: [], names: {} });
    throw new Error(`unexpected fetch ${url}`);
  });
  const drawAt = async (figures: PlanFigures) => {
    act(() => root.render(
      <UndoProvider><PlanSheetHost figures={figures} initial={TARGET}><div /></PlanSheetHost></UndoProvider>,
    ));
    await flush();
  };
  const headings = () => [...sheet().querySelectorAll("section.ps-group > h3")].map((h) => h.textContent);

  it("By reason: thirteen h3s, Catch up first and the three after On deck, each reason line and Put in named for its book", async () => {
    view = "by_reason";
    answer([]);
    await drawAt(FIGURES);
    expect(sections()).toEqual(ALL.map(([reason]) => reason));
    expect(headings().slice(0, 1)).toEqual(["Catch up before the next one"]);
    expect(headings().slice(5, 9)).toEqual(["On deck", "Owned and unread", "Waiting longest", "Like your favourites"]);
    for (const reason of ["catch_up", "owned_unread", "waiting_longest", "like_favourites"]) {
      const li = sheet().querySelector(`section.ps-group[data-reason="${reason}"] li.ps-row`)!;
      expect(li.querySelector(".ps-why")?.textContent).toBe(ALL.find(([r]) => r === reason)![1]);
      expect([...li.querySelectorAll("button")].map((b) => b.textContent)).toContain(`Put in Q2: Title ${reason}`);
    }
  });

  it("on the due quarter: Catch up, then On deck and the three after it, then the rest in their order", async () => {
    view = "by_reason";
    answer([]);
    await drawAt({ ...FIGURES, due: TARGET });
    expect(sections()).toEqual([
      "catch_up", "on_deck", "owned_unread", "waiting_longest", "like_favourites",
      "next_in_series", "next_on_shelf", "from_author", "from_read_author",
      "coming_out", "recently_added", "fits_room", "genre_change",
    ]);
  });

  it("Recommended: the ranked list, a catch-up first, then the three and the other headings below", async () => {
    answer([suggestion("catch_up", "catch_up", "Catch up: book 4 is out 4 May · 2 to go", 1),
      suggestion("on_deck", "on_deck", "On deck", 2)]);
    await drawAt(FIGURES);
    expect(sections()).toEqual([
      "recommended", "owned_unread", "waiting_longest", "like_favourites",
      "coming_out", "recently_added", "fits_room", "genre_change",
    ]);
    expect(booksIn("recommended")).toEqual(["catch_up", "on_deck"]);
  });
});

// Task 5.51's rows beneath a placed one, when an answer lands late (found by TASK-297's browser run): book 1 placed
// again draws book 2 beneath it at once, so book 2 can be placed before book 1's own ask is answered. That answer must
// keep book 2, placed since, and book 3 beneath it.
describe("5.51: a late answer keeps a row placed since", () => {
  it.each([["after", true], ["before", false]])("book 1 undone and placed again, book 2 placed before book 1's answer lands (%s book 2's): book 2 and book 3 beneath it stay, through book 1's Undo", async (_order, last) => {
    view = "by_reason";
    const bb = (n: number) => ({ ...suggestion(`bb-${n}`, "next_in_series", "Next in BB · you've read 0 of 4", 1), follows: ["series:bb"] });
    let held: ((r: Response) => void) | null = null;
    let heldTwo: ((r: Response) => void) | null = null;
    let asks = 0;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "GET" && url === `/api/plan/suggestions?target=${TARGET}`) {
        return Response.json({ suggestions: [bb(1)], recommended: [], view });
      }
      if (method === "POST" && url === "/api/plan") return Response.json({ move: { id: "m" } });
      if (method === "DELETE" && url === "/api/plan") return Response.json({ ok: true });
      if (method === "GET" && url.includes("&next=")) {
        asks += 1;
        // Book 1's first ask, book 1's second (held back), book 2's.
        if (asks === 1) return Response.json({ next: [bb(2)] });
        if (asks === 2) return new Promise<Response>((resolve) => { held = resolve; });
        if (last) return Response.json({ next: [bb(3)] });
        return new Promise<Response>((resolve) => { heldTwo = resolve; });
      }
      // The quarter's sheet reads its recipe too (task 5.60): none saved here.
      if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], fill: [], names: {} });
      throw new Error(`unexpected fetch ${method} ${url}`);
    });
    await draw();
    const rowOf = (id: string) => sheet().querySelector<HTMLElement>(`li.ps-row[data-book="${id}"]`);
    const putIn = async (id: string) => {
      act(() => [...rowOf(id)!.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Put in"))!.click());
      await flush();
    };
    await putIn("bb-1");
    expect(rowOf("bb-2")).not.toBeNull();
    act(() => rowOf("bb-1")!.querySelector<HTMLButtonElement>(".ps-done button")!.click());
    await flush();
    expect(rowOf("bb-2")).toBeNull();
    await putIn("bb-1");
    // Book 2 is drawn again at once, before book 1's ask is answered: placed now.
    await putIn("bb-2");
    // Book 1's answer lands late, naming book 3, the next after both: after book 2's answer, or before it.
    await act(async () => { held!(Response.json({ next: [bb(3)] })); });
    await flush();
    if (!last) {
      await act(async () => { heldTwo!(Response.json({ next: [bb(3)] })); });
      await flush();
    }
    expect(rowOf("bb-2")?.querySelector(".ps-done")).not.toBeNull();
    expect(sheet().querySelectorAll('li.ps-row[data-book="bb-3"]')).toHaveLength(1);
    expect(booksIn("next_in_series")).toEqual(["bb-1", "bb-2", "bb-3"]);
    // Book 3 is book 2's: undoing book 1 leaves book 2's placed row and book 3 beneath it.
    act(() => rowOf("bb-1")!.querySelector<HTMLButtonElement>(".ps-done button")!.click());
    await flush();
    expect(booksIn("next_in_series")).toEqual(["bb-1", "bb-2", "bb-3"]);
    expect(rowOf("bb-3")?.getAttribute("data-beneath")).toBe("true");
  });
});

describe("6.78: Put in that didn't save", () => {
  it.each<[string, () => Response, string]>([
    ["the book has moved", () => Response.json({}, { status: 404 }), "That book has already been moved."],
    ["another refusal", () => Response.json({ error: "internal words" }, { status: 409 }), "Couldn’t place it."],
    ["the server failed", () => Response.json({}, { status: 500 }), "Couldn’t place it."],
    ["the connection dropped", () => { throw new TypeError("Failed to fetch"); }, "Couldn’t place it."],
  ])("%s: its row says so and can be pressed again", async (_name, answer, says) => {
    const reads = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (url === "/api/plan" && init?.method === "POST" ? answer() : reads(url, init)));
    await draw();
    const row = () => sheet().querySelector<HTMLElement>('li.ps-row[data-book="d"]')!;
    const putIn = () => [...row().querySelectorAll("button")].find((b) => b.textContent?.startsWith("Put in"));
    act(() => putIn()!.click());
    await flush();
    expect(writes().map(([url, method]) => [url, method])).toEqual([["/api/plan", "POST"]]);
    expect(row().textContent).toContain(says);
    expect(row().textContent).not.toContain("internal words");
    expect(putIn()).toBeTruthy();
  });
});

describe("choosing a view (AC-3)", () => {
  it("redraws the sheet at once and keeps the choice through PATCH /api/settings { planView }", async () => {
    await draw();
    await choose("By reason");
    expect(radio("By reason").checked).toBe(true);
    expect(sections()).toEqual(["next_in_series", "from_read_author", "on_deck", "coming_out"]);
    expect(writes()).toEqual([["/api/settings", "PATCH", { planView: "by_reason" }]]);
    expect(sheet().querySelector('[role="alert"]')).toBeNull();

    await choose("Recommended");
    expect(sections()).toEqual(["recommended", "coming_out"]);
    expect(writes().map(([, , body]) => body)).toEqual([{ planView: "by_reason" }, { planView: "recommended" }]);
  });

  it("a failed save puts the view before back and says so in the neutral error style, never red", async () => {
    saving = () => new Response("{}", { status: 500 });
    await draw();
    await choose("By reason");
    expect(writes()).toEqual([["/api/settings", "PATCH", { planView: "by_reason" }]]);
    expect(radio("Recommended").checked).toBe(true);
    expect(sections()).toEqual(["recommended", "coming_out"]);
    const alert = sheet().querySelector<HTMLElement>('.ps-view [role="alert"]')!;
    expect(alert.textContent).toBe("× Couldn’t save the view. It’s back to Recommended.");
    expect(alert.classList.contains("neutral-error")).toBe(true);
    expect(sheet().querySelectorAll('[class*="danger"]')).toHaveLength(0);

    // The next choice that saves clears the line.
    saving = () => Response.json({ ok: true });
    await choose("By reason");
    expect(radio("By reason").checked).toBe(true);
    expect(sheet().querySelector('.ps-view [role="alert"]')).toBeNull();
  });

  it("a book put aside with Not now stays aside in the other view", async () => {
    await draw();
    act(() => sheet().querySelector<HTMLButtonElement>('li.ps-row[data-book="s-2"] .ps-not')!.click());
    await flush();
    expect(booksIn("recommended")).toEqual(["d", "a-2"]);
    await choose("By reason");
    expect(sections()).toEqual(["from_read_author", "on_deck", "coming_out"]);
  });
});
