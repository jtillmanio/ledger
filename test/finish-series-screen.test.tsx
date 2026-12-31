// @vitest-environment happy-dom
// Task 5.63, part 2 of 2 (TASK-305; F-65, D-253): Finish this series, the body two sheets share, in a browser-like tree:
// what it says is left, the line between the quarter and the year, the button's words, and its refusals; and its way in
// and out of the planning sheet. The split's rules and the write are test/finish-series.test.ts' (TASK-304); the
// browser's half (keyboard, axe, widths, the page's rows after an accept) is test/e2e/series.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FinishSeries from "../src/components/FinishSeries";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { UndoProvider } from "../src/components/Undo";
import type { PlanSuggestion } from "../src/db/plan-pick-queries";
import type { SeriesFinish } from "../src/db/plan-recipe-queries";
import { type FinishBook, finishTotal, isLeft, outOfOrder, restYear, splitSeries } from "../src/lib/finish-series";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TITLES = ["", "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"];
const book = (n: number, o: Partial<FinishBook> = {}): FinishBook => ({
  id: `b${n}`, title: TITLES[n], position: n, words: 100_000, estimated: false, state: "plan", period: null, ordinal: null, notOut: false, ...o,
});
const planned = (n: number, period: string, ordinal: number | null = null) => book(n, { state: "planned", period, ordinal });
/** The Check's: 1 read, 5 planned in bare 2027, 250k of room. */
const CHECK = [book(2), book(3), book(4), planned(5, "2027"), book(6)];

/** What the route answers for these books, by the server's own functions. */
function answers(books: FinishBook[], o: Partial<SeriesFinish> = {}): SeriesFinish {
  const period = o.period ?? "2027-Q1";
  const room = o.room ?? 250_000;
  const split = splitSeries(books, room);
  return {
    id: "s", name: "The Saga", period, room, capacity: 760_000, year: restYear(period), read: 1, total: 6, books,
    left: finishTotal(books.filter(isLeft)), toPlan: finishTotal(books.filter((b) => b.state === "plan")),
    split, outOfOrder: outOfOrder(books, split, period), quarters: 1, waiting: false, ...o,
  };
}

const suggestion = {
  id: "b2", title: "Beta", author: null, universe: null, series: "The Saga", seriesPosition: 2, authorId: null, seriesId: "s",
  universeId: null, reason: "on_deck", detail: "On deck", rank: 1, status: "to_read", reread: false, unlisted: false,
  period: null, words: 100_000, estimated: false, follows: [],
} as PlanSuggestion;
const alone = { ...suggestion, id: "solo", title: "Standalone", series: null, seriesId: null, seriesPosition: null } as PlanSuggestion;

let container: HTMLDivElement;
let root: Root;
let onGet: () => Response;
let onPost: () => Response;
let onDelete: () => Response;
let fetchMock: ReturnType<typeof vi.fn>;
const onPlanned = vi.fn();
const calls = (method: string) => fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") === method)
  .map(([url, init]) => ({ url: String(url), body: init?.body ? JSON.parse(init.body as string) : null }));

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  onGet = () => Response.json(answers(CHECK));
  onPost = () => Response.json({ ok: true, undo: { moves: ["m"] } });
  onDelete = () => Response.json({ ok: true });
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/plan/series")) return method === "POST" ? onPost() : onGet();
    if (url === "/api/plan/draft" && method === "DELETE") return onDelete();
    if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], names: {}, fill: [] });
    if (url.startsWith("/api/plan/suggestions?")) {
      return Response.json({ suggestions: [suggestion, alone], recommended: [], view: "by_reason" });
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  // From 1024px the planning sheet is the side rail: drawn in place, no portal.
  vi.spyOn(window, "matchMedia").mockImplementation((q: string) => ({
    matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  }) as MediaQueryList);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  router.refresh.mockClear();
  onPlanned.mockReset();
});

const flush = () => act(async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); });
const draw = async (period = "2027-Q1") => {
  act(() => root.render(<FinishSeries series={{ id: "s", name: "The Saga" }} period={period} onPlanned={onPlanned} />));
  await flush();
};
const all = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => container.querySelector(sel)?.textContent;
const button = (name: string) => all("button").find((b) => b.textContent === name)!;
const press = async (name: string) => { act(() => { button(name).focus(); button(name).click(); }); await flush(); };
const put = () => text(".fs-foot .btn");
const heads = () => all(".fs-k").map((h) => h.textContent);
const lists = () => all("ol").map((ol) => [...ol.children].map((li) => (li as HTMLElement).dataset.book));
const row = (n: number) => container.querySelector(`[data-book="b${n}"]`)!.textContent;

describe("what is left (AC-1)", () => {
  it("says what you've read, what is left to plan and what all of it takes, and lists both halves in order", async () => {
    await draw();
    expect(text(".fs-lede")).toBe("You’ve read 1 of 6. Left to plan: 4 books, 400k words. "
      + "All that’s left to read is 5 books, 500k words: about 1 quarter at your budget, if you read nothing else.");
    expect(heads()).toEqual(["Q1 20272 books · 710k of 760k", "2027, no quarter yet2 books · 200k"]);
    expect(lists()).toEqual([["b2", "b3"], ["b4", "b5", "b6"]]);
    expect(row(5)).toBe("Epsilon100k#5 · Already in 2027, and stays there");
    expect(put()).toBe("Put 2 in Q1 and 2 in 2027");
    expect(calls("POST")).toEqual([]);
  });

  it("a book of unknown length is listed as that and goes with the rest; one in hand, Parked or not out is said below", async () => {
    onGet = () => Response.json(answers([
      book(1, { state: "in_hand" }), book(2, { words: null }), book(3), book(4, { state: "parked" }), book(5, { state: "not_out", notOut: true }),
    ], { quarters: 2 }));
    await draw();
    expect(text(".fs-lede")).toContain("Left to plan: 2 books, 100k words and one with no count.");
    expect(row(2)).toBe("Betano count#2 · goes with the rest");
    expect(all(".fs-notes p").map((p) => p.textContent)).toEqual([
      "You’re in the middle of Alpha, so it isn’t in this plan.", "Delta is Parked, so it’s left out.",
      "Epsilon isn’t out yet. This plans the ones that are.",
    ]);
    expect(lists().flat()).toEqual(["b2", "b3"]);
  });

  it("when all that is left is left to plan, the quarters are said of that; a series still going says so", async () => {
    onGet = () => Response.json(answers([book(2), book(3)], { waiting: true, quarters: 2 }));
    await draw();
    expect(text(".fs-lede")).toBe("You’ve read 1 of 6. Left to plan: 2 books, 200k words. That is about 2 quarters at your budget, if you read nothing else.");
    expect(text(".fs-notes")).toBe("There may be more books to come.");
  });

  it("with everything planned it lists where, and offers no button", async () => {
    onGet = () => Response.json(answers([planned(2, "2027-Q1", 1), planned(3, "2027")]));
    await draw();
    expect(text(".fs-lede")).toContain("Nothing is left to plan.");
    expect(heads()).toEqual(["Already planned"]);
    expect(all("button")).toEqual([]);
  });
});

describe("the line (AC-1, AC-2, AC-6)", () => {
  it("moves a book at a time: both figures, both lists, the button and the live line follow, and it holds at either end", async () => {
    await draw();
    await press("Read more in Q1");
    expect(lists()).toEqual([["b2", "b3", "b4"], ["b5", "b6"]]);
    expect(heads()).toEqual(["Q1 20273 books · 810k of 760k, over by 50k", "2027, no quarter yet1 book · 100k"]);
    expect(put()).toBe("Put 3 in Q1 and 1 in 2027");
    expect(text(".fs-said")).toBe("Q1 2027: 3 books, 300k words. 2027: 1 book, 100k words.");
    await press("Read more in Q1");
    expect(put(), "all in the quarter").toBe("Put 4 in Q1");
    expect(text(".fs-said"), "an emptied half has no words to say").toBe("Q1 2027: 4 books, 400k words. 2027: 0 books.");
    expect(button("Read more in Q1").getAttribute("aria-disabled")).toBe("true");
    await press("Read more in Q1");
    expect(put()).toBe("Put 4 in Q1");
    expect(document.activeElement).toBe(button("Read more in Q1"));
    for (let i = 0; i < 4; i++) await press("Read fewer in Q1");
    expect(put(), "all in the year: no quarter is named (AC-2)").toBe("Put 4 in 2027");
    expect(button("Read fewer in Q1").getAttribute("aria-disabled")).toBe("true");
    expect(heads()[0]).toBe("Q1 20270 books · 510k of 760k");
    expect(text(".fs-said")).toBe("Q1 2027: 0 books. 2027: 4 books, 400k words.");
  });

  it("with no room every book is offered in the year, and the button names no quarter (AC-2)", async () => {
    onGet = () => Response.json(answers(CHECK, { room: 0 }));
    await draw();
    expect(put()).toBe("Put 4 in 2027");
  });

  it("for a fourth quarter the rest go in the next year", async () => {
    onGet = () => Response.json(answers([book(2), book(3), book(4)], { period: "2027-Q4" }));
    await draw("2027-Q4");
    expect(put()).toBe("Put 2 in Q4 and 1 in 2028");
    expect(heads()[1]).toContain("2028, no quarter yet");
  });

  it("a planned book that would come before an earlier one says so on its row, and stops once the line makes it right (AC-3)", async () => {
    onGet = () => Response.json(answers([book(2), book(3), planned(4, "2027-Q2", 1), book(5)], { room: 100_000 }));
    await draw();
    expect(row(4)).toBe("Delta100k#4 · Already in Q2 2027, and stays thereIt would come before Gamma, which is earlier in the series.");
    await press("Read more in Q1");
    expect(row(4)).toBe("Delta100k#4 · Already in Q2 2027, and stays there");
  });
});

describe("planning it", () => {
  it("sends the split as it stands, once, and hands on the count and the one Undo", async () => {
    await draw();
    await press("Read fewer in Q1");
    await press("Put 1 in Q1 and 3 in 2027");
    expect(calls("POST").map((c) => c.body)).toEqual([{ series: "s", period: "2027-Q1", quarter: ["b2"], year: ["b3", "b4", "b6"] }]);
    expect(onPlanned).toHaveBeenCalledTimes(1);
    expect(onPlanned.mock.calls[0][0]).toBe(4);
    await onPlanned.mock.calls[0][1]();
    expect(calls("DELETE")).toEqual([{ url: "/api/plan/draft", body: { undo: { moves: ["m"] } } }]);
  });

  it("a book changed since is named, and Look again reads the series again; any other failure keeps the split to try again", async () => {
    onPost = () => Response.json({ error: "Beta is planned in Q1 2027 now.", reason: "changed", books: [] }, { status: 409 });
    await draw();
    await press("Put 2 in Q1 and 2 in 2027");
    expect(text('[role="alert"]')).toBe("× Beta is planned in Q1 2027 now.");
    onGet = () => Response.json(answers([planned(2, "2027-Q1", 1), book(3)]));
    await press("Look again");
    expect(text('[role="alert"]')).toBeUndefined();
    expect(put()).toBe("Put 1 in Q1");
    onPost = () => new Response(null, { status: 500 });
    await press("Put 1 in Q1");
    expect(text('[role="alert"]')).toBe("× Couldn’t plan them. Nothing was saved.");
    expect(button("Look again")).toBeUndefined();
    expect(button("Put 1 in Q1").getAttribute("aria-disabled")).toBeNull();
    expect(onPlanned).not.toHaveBeenCalled();
  });

  it("a read that fails says so and tries again", async () => {
    onGet = () => new Response(null, { status: 500 });
    await draw();
    expect(text('[role="alert"]')).toBe("× Couldn’t load what’s left of the series.");
    onGet = () => Response.json(answers(CHECK));
    await press("Try again");
    expect(put()).toBe("Put 2 in Q1 and 2 in 2027");
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  it("a quarter that isn't open refuses in the route's words", async () => {
    onPost = () => Response.json({ error: "Q1 2027 opens 1 Jan.", reason: "closed" }, { status: 409 });
    await draw();
    await press("Put 2 in Q1 and 2 in 2027");
    expect(text('[role="alert"]')).toBe("× Q1 2027 opens 1 Jan.");
    expect(button("Look again")).toBeTruthy();
    expect(onPlanned).not.toHaveBeenCalled();
  });

  it.each<[string, () => Response]>([
    ["a 404", () => Response.json({ error: "internal words" }, { status: 404 })],
    ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
  ])("a save that fails with %s shows none of the server's words", async (_name, failure) => {
    onPost = failure;
    await draw();
    await press("Put 2 in Q1 and 2 in 2027");
    expect(text('[role="alert"]')).toBe("× Couldn’t plan them. Nothing was saved.");
    expect(button("Look again")).toBeUndefined();
    expect(onPlanned).not.toHaveBeenCalled();
  });

  it.each<[string, number, string]>([
    ["refused with a reason says it", 409, "× That series has changed."],
    ["that is gone says the screen's own line", 404, "× Couldn’t load what’s left of the series."],
  ])("a read %s", async (_name, status, line) => {
    onGet = () => Response.json({ error: "That series has changed." }, { status });
    await draw();
    expect(text('[role="alert"]')).toBe(line);
  });
});

describe("from the planning sheet", () => {
  const period = (p: string, quarter: number | null) => ({
    period: p, year: 2027, quarter, capacity: 760_000, plannedWords: 510_000, statedWords: 0, estimatedWords: 0, books: 1,
    readBooks: 0, unknownBooks: 0, load: 0.3, estimatedShare: 0,
  });
  /** 2027 with its first `open` quarters open. */
  const figures = (open: number) => ({
    year: 2027, total: period("2027", null), settled: false,
    quarters: [1, 2, 3, 4].map((n) => ({ ...period(`2027-Q${n}`, n), opensOn: n > open ? "2027-03-18" : null })),
  }) as unknown as PlanFigures;
  const plan = async (target: string, open = 1) => {
    act(() => root.render(<UndoProvider><PlanSheetHost figures={figures(open)} initial={target}><div /></PlanSheetHost></UndoProvider>));
    await flush();
  };
  const more = () => container.querySelector<HTMLElement>('[aria-label="More for Beta"]');
  const enter = async () => {
    act(() => more()!.click());
    act(() => all('[role="menuitem"]').find((b) => b.textContent === "Finish this series")!.click());
    // The body is its own chunk: it arrives after the tap, and React draws it as each act ends.
    for (let i = 0; i < 100 && !container.querySelector(".fs"); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
    expect(container.querySelector(".fs")).not.toBeNull();
  };
  const heading = () => container.querySelector<HTMLElement>(".plan-side h2")!;

  it("a row in a series has the ⋯, a standalone none; it takes the sheet's heading and body, and Back gives them back", async () => {
    await plan("2027-Q1");
    expect(container.querySelector('[aria-label="More for Standalone"]')).toBeNull();
    await enter();
    expect(heading().textContent).toBe("Finish The Saga");
    expect(document.activeElement).toBe(heading());
    expect(container.querySelector<HTMLElement>(".ps")!.hidden).toBe(true);
    await press("‹ Back to planning");
    expect(heading().textContent).toBe("Plan Q1 2027");
    expect(container.querySelector(".fs")).toBeNull();
    expect(container.querySelector<HTMLElement>(".ps")!.hidden).toBe(false);
    expect(document.activeElement).toBe(more());
  });

  it("planning it returns to the sheet with one line and one Undo, focused", async () => {
    await plan("2027-Q1");
    await enter();
    await press("Put 2 in Q1 and 2 in 2027");
    expect(heading().textContent).toBe("Plan Q1 2027");
    expect(text(".pd-added")).toContain("Planned 4 books of The Saga");
    expect(text(".toast-region")).toContain("Planned 4 books");
    const undo = container.querySelector<HTMLElement>(".pd-added button")!;
    expect(document.activeElement).toBe(undo);
    act(() => undo.click());
    await flush();
    expect(calls("DELETE")).toHaveLength(1);
    expect(container.querySelector(".pd-added")).toBeNull();
  });

  it("the toast's Undo, refused, gives the route's reason", async () => {
    onDelete = () => Response.json({ error: "It has moved since." }, { status: 409 });
    await plan("2027-Q1");
    await enter();
    await press("Put 2 in Q1 and 2 in 2027");
    act(() => container.querySelector<HTMLElement>(".toast-undo")!.click());
    await flush();
    expect(text(".toast-label")).toBe("Couldn't undo Planned 4 books.");
    expect(text(".toast-detail")).toBe("It has moved since.");
  });

  it("a year's sheet plans into the last quarter open in it, and offers it only while one is", async () => {
    await plan("2027", 2);
    await enter();
    expect(calls("GET").map((c) => c.url)).toContain("/api/plan/series?series=s&period=2027-Q2");
    // A year's sheet has no *Draft my quarter* for the Undo to leave focus on: its heading takes it.
    await press("Put 2 in Q2 and 2 in 2027");
    act(() => container.querySelector<HTMLElement>(".pd-added button")!.click());
    await flush();
    expect(container.querySelector(".pd-added")).toBeNull();
    expect(document.activeElement).toBe(heading());
    act(() => root.unmount());
    root = createRoot(container);
    await plan("2027", 0);
    expect(container.querySelector('[data-book="b2"]')).not.toBeNull();
    expect(more()).toBeNull();
  });
});
