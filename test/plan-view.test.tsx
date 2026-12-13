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
import type { PeriodCapacity, PlanSuggestion, SuggestionReason } from "../src/db/queries";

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
