// @vitest-environment happy-dom
// Task 5.64 (TASK-306; F-65, D-253): Surprise me on the planning sheet, in a browser-like tree. One tap shows one book
// that fits, with why; Another draws again; Put in places it with the sheet's own Undo. The draw, its answer and the
// 409 are test/plan-draft.test.ts'; the browser's half (keyboard, axe, widths) is test/e2e/plan-sheet.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { nothingFits } from "../src/components/SurpriseMe";
import { UndoProvider } from "../src/components/Undo";
import type { PlanSuggestion } from "../src/db/plan-pick-queries";
import type { PeriodCapacity } from "../src/db/plan-queries";
import type { QuarterSurprise, SurpriseBook } from "../src/db/plan-recipe-queries";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TARGET = "2027-Q2";
const CAPACITY = 760_000;
const period = (p: string, quarter: number | null, plannedWords: number): PeriodCapacity => ({
  period: p, year: 2027, quarter, capacity: CAPACITY, plannedWords, statedWords: plannedWords, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: 0.3, estimatedShare: 0,
} as PeriodCapacity);
const figures = (plannedWords = 260_000, opensOn: string | null = null): PlanFigures => ({
  year: 2027, total: period("2027", null, plannedWords),
  quarters: [1, 2, 3, 4].map((n) => ({ ...period(`2027-Q${n}`, n, plannedWords), opensOn: n === 2 ? opensOn : null })), settled: false,
} as PlanFigures);

const book = (id: string, title: string, o: Partial<SurpriseBook> = {}): SurpriseBook => ({
  id, title, author: "Ann Author", universe: null, series: null, seriesPosition: null, authorId: "ann", seriesId: null, universeId: null,
  status: "to_read", reread: false, unlisted: false, period: null, words: 62_000, estimated: false, detail: "On your to-read list",
  coverUrl: null, why: ["fits the 500k left", "a genre you haven’t read this year"], ...o,
});
const A = book("a", "The Alpha Book"), B = book("b", "Beta"), C = book("c", "Gamma");
const picked = (b: SurpriseBook, o: { startedOver?: boolean; fitting?: number } = {}): QuarterSurprise =>
  ({ room: 500_000, book: b, startedOver: false, fitting: 3, ...o });
type None = Extract<QuarterSurprise, { book: null }>;
const none = (o: Partial<None> = {}): None => ({ room: 26_000, book: null, long: 0, unknown: 0, waits: 0, loosen: [], clear: false, ...o });

let container: HTMLDivElement;
let root: Root;
let onSurprise: (q: URLSearchParams) => QuarterSurprise | Response | Promise<QuarterSurprise>;
let onPut: () => Response | Promise<Response>;
let onTakeBack: () => Response;
/** What the suggestions list, with no filter and with one. */
let listed: PlanSuggestion[];
let fetchMock: ReturnType<typeof vi.fn>;

const calls = () => fetchMock.mock.calls.map(([url, init]) => ({
  url: String(url), method: (init?.method as string | undefined) ?? "GET", body: init?.body ? JSON.parse(init.body as string) : null,
}));
const asks = () => calls().filter((c) => c.url.startsWith("/api/plan/surprise?")).map((c) => new URL(c.url, "http://x").searchParams);
const writes = () => calls().filter((c) => c.method !== "GET");

const suggestion = (id: string, title: string) => ({
  id, title, author: null, universe: null, series: null, seriesPosition: null, authorId: null, seriesId: null, universeId: null,
  reason: "on_deck", detail: "On deck", rank: 1, status: "to_read", reread: false, unlisted: false, period: null, words: 52_000,
  estimated: false, follows: [],
}) as PlanSuggestion;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const order = [A, B, C];
  let i = 0;
  onSurprise = () => picked(order[i++ % 3]);
  onPut = () => Response.json({ ok: true, undo: { moves: ["m"] } });
  onTakeBack = () => Response.json({ ok: true });
  listed = [suggestion("groups", "In The Groups")];
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/plan/surprise?")) {
      const got = await onSurprise(new URL(url, "http://x").searchParams);
      return got instanceof Response ? got : Response.json(got);
    }
    if (url === "/api/plan/draft") return method === "POST" ? onPut() : onTakeBack();
    if (url.startsWith("/api/plan/draft?")) {
      return Response.json({ picks: [], slots: [], words: 0, left: 500_000, over: null, unkept: [], room: 500_000, names: {} });
    }
    if (url.startsWith("/api/plan/recipe?")) {
      return Response.json({ slots: [{ kind: "reread", value: null, count: 1 }], names: {},
        fill: [{ kind: "reread", value: null, count: 1, position: 1, open: 1, books: [] }] });
    }
    if (url.startsWith("/api/plan/suggestions?")) {
      return Response.json({ suggestions: listed, recommended: [], view: "by_reason",
        ...(url.includes("&") && { everything: { books: [], total: 0 } }) });
    }
    if (url.startsWith("/api/plan/filters?")) {
      return Response.json({ genres: [], tags: [], length: { short: 1, medium: 1, long: 1, unknown: 0 },
        own: { physical: 1, audio: 1, ebook: 1 }, series: { standalone: 1, series: 1 }, total: 1 });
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
const card = () => sheet().querySelector<HTMLElement>(".sup-card");
const all = (sel: string, scope: ParentNode = sheet()) => [...scope.querySelectorAll<HTMLElement>(sel)];
const button = (name: string, scope: ParentNode = sheet()) => all("button", scope).find((b) => b.textContent === name)!;
const click = async (el: HTMLElement) => { act(() => { el.focus(); el.click(); }); await flush(); };
const press = (name: string, scope?: ParentNode) => click(button(name, scope));
const open = async () => { await draw(); await press("Surprise me"); };
const title = () => card()!.querySelector("h3")!.textContent;
const why = () => card()!.querySelector(".ps-why")!.textContent;
const line = () => card()!.querySelector(".sup-line")?.textContent;
const said = () => all(".ps-said").map((p) => p.textContent);
const alerts = () => all('[role="alert"]').map((p) => p.textContent);
const names = () => all("button", card()!).map((b) => b.textContent);
const focused = () => document.activeElement?.textContent;
const placedNow = () => all('[data-reason="placed"] li').map((li) => li.dataset.book);
/** Set *Paper* from the Filter panel. */
const filterPaper = async () => {
  await press("Filter");
  await click(all(".pf-panel button.chip").find((b) => b.textContent!.startsWith("Paper"))!);
};

describe("the pick (AC-1, AC-6)", () => {
  it("one tap shows a book: its title a heading, its line, why it fits; the groups stay, and nothing is written", async () => {
    await draw();
    expect(button("Surprise me").getAttribute("aria-expanded")).toBe("false");
    await press("Surprise me");
    expect(button("Surprise me").getAttribute("aria-expanded")).toBe("true");
    expect(card()!.getAttribute("aria-label")).toBe("Surprise me");
    expect(title()).toBe("The Alpha Book");
    expect(card()!.querySelector(".cv")!.textContent).toBe("AB");
    expect(card()!.querySelector(".ps-sub a")!.textContent).toBe("Ann Author");
    expect(why()).toBe("62k words · fits the 500k left · a genre you haven’t read this year");
    expect(names()).toEqual(["Put in Q2: The Alpha Book", "Another", "Close"]);
    expect(all('[data-reason="on_deck"]')).toHaveLength(1);
    expect(asks()).toHaveLength(1);
    expect(asks()[0].get("period")).toBe(TARGET);
    expect(asks()[0].get("seed")).toMatch(/^\d{1,9}$/);
    expect(asks()[0].getAll("shown")).toEqual([]);
    expect(writes()).toEqual([]);
  });

  it("sits between Draft my quarter and Filter", async () => {
    await draw();
    expect(all(".pf-row button").map((b) => b.textContent)).toEqual(["Draft my quarter", "Surprise me", "Filter"]);
  });

  it("is said once, through the sheet's one line, with nothing else live on the card", async () => {
    await open();
    expect(said()).toEqual(["The Alpha Book by Ann Author. 62k words, fits the 500k left, a genre you haven’t read this year."]);
    expect(all("[role=status],[aria-live],[role=alert]", card()!)).toEqual([]);
  });

  it("says ~ for an estimated length, and tags an Unlisted book and a reread", async () => {
    onSurprise = () => picked(book("x", "X", { estimated: true, unlisted: true, status: "unlisted" }));
    await open();
    expect(why()).toMatch(/^~62k words · /);
    expect(all(".ps-tag", card()!).map((t) => t.textContent)).toEqual(["Unlisted"]);
    onSurprise = () => picked(book("y", "Y", { reread: true, status: "read" }));
    await press("Another");
    expect(all(".ps-tag", card()!).map((t) => t.textContent)).toEqual(["Reread"]);
  });

  it("Another sends every book shown, in order, and keeps focus; the old book stays, busy, until the answer", async () => {
    await open();
    await press("Another");
    expect(title()).toBe("Beta");
    expect(focused()).toBe("Another");
    let answer!: (a: QuarterSurprise) => void;
    onSurprise = () => new Promise((r) => { answer = r; });
    await press("Another");
    expect(asks().at(-1)!.getAll("shown")).toEqual(["a", "b"]);
    expect(title()).toBe("Beta");
    expect(card()!.getAttribute("aria-busy")).toBe("true");
    expect(button("Another").getAttribute("aria-disabled")).toBe("true");
    expect(said()).toEqual([""]);
    await press("Another"); // held: no second ask
    expect(asks()).toHaveLength(3);
    act(() => answer(picked(C)));
    await flush();
    expect(title()).toBe("Gamma");
    expect(focused()).toBe("Another");
  });

  it("once every book was shown it starts over and says so; the next ask still names them all, in order (AC-2)", async () => {
    await open();
    onSurprise = () => picked(B, { startedOver: true });
    await press("Another");
    expect(line()).toBe("You’ve seen every book that fits, so it starts over.");
    expect(said()[0]).toMatch(/^You’ve seen every book that fits, so it starts over\. Beta by Ann Author\./);
    onSurprise = () => picked(C);
    await press("Another");
    expect(asks().at(-1)!.getAll("shown")).toEqual(["a", "b"]);
    expect(line()).toBeUndefined();
    onSurprise = () => picked(B, { startedOver: true });
    await press("Another");
    await press("Another");
    expect(asks().at(-1)!.getAll("shown")).toEqual(["a", "b", "c", "b"]);
    onSurprise = () => picked(C, { startedOver: true, fitting: 1 });
    await press("Another");
    expect(line()).toBe("It’s the only book that fits, so here it is again.");
  });

  it("Close gives focus back to the button; opened again it repeats none of the books shown", async () => {
    await open();
    await press("Close");
    expect(card()).toBeNull();
    expect(focused()).toBe("Surprise me");
    expect(said()).toEqual([""]);
    await press("Surprise me");
    expect(asks().at(-1)!.getAll("shown")).toEqual(["a"]);
  });

  it("a pick that can't be read says so and can be tried again; focus lands on Another", async () => {
    onSurprise = () => new Response(null, { status: 500 });
    await open();
    expect(alerts()).toEqual(["× Couldn’t pick a book."]);
    onSurprise = () => picked(A);
    await press("Try again");
    expect(alerts()).toEqual([]);
    expect(title()).toBe("The Alpha Book");
    expect(focused()).toBe("Another");
  });

  it("a year's sheet and a quarter not open yet offer none", async () => {
    await draw(figures(), "2027");
    expect(button("Surprise me")).toBeUndefined();
    act(() => root.unmount());
    root = createRoot(container);
    await draw(figures(260_000, "2027-03-18"));
    expect(button("Surprise me")).toBeUndefined();
  });
});

describe("putting it in", () => {
  it("places that one book through the write that refuses a planned one; Undo is the same button, and takes it back", async () => {
    onSurprise = () => picked(book("a", "The Alpha Book", { reread: true, status: "read" }));
    await open();
    await press("Put in Q2: The Alpha Book");
    expect(writes()).toEqual([{ url: "/api/plan/draft", method: "POST", body: { period: TARGET, books: [{ id: "a", reread: true }] } }]);
    expect(card()!.querySelector(".sup-in")!.textContent).toBe("✓ In Q2 ·");
    expect(focused()).toBe("Undo: The Alpha Book back out of Q2");
    expect(document.querySelector(".toast-region")!.textContent).toContain("Put in Q2 2027");
    expect(router.refresh).toHaveBeenCalled();
    await press("Undo: The Alpha Book back out of Q2");
    expect(writes().at(-1)).toEqual({ url: "/api/plan/draft", method: "DELETE", body: { undo: { moves: ["m"] } } });
    expect(focused()).toBe("Put in Q2: The Alpha Book");
    expect(card()!.querySelector(".sup-in")).toBeNull();
  });

  it("refused because it was planned elsewhere, it says so once, takes Put in away and offers Another (AC-5)", async () => {
    onPut = () => Response.json({ error: "The Alpha Book is planned in Q3 2027 already. Nothing was added.", reason: "changed", books: [] }, { status: 409 });
    listed = [suggestion("a", "The Alpha Book")]; // its row is in the sheet too
    await open();
    await click(button("Put in Q2: The Alpha Book", card()!));
    expect(alerts()).toEqual(["× The Alpha Book is planned in Q3 2027 already. Nothing was added."]);
    expect(card()!.querySelector('[role="alert"]')).not.toBeNull();
    expect(names()).toEqual(["Another", "Close"]);
    expect(focused()).toBe("Another");
    // The page behind catches up with the plan that moved; the refusal stays.
    await draw(figures(500_000));
    expect(alerts()).toHaveLength(1);
    await press("Another");
    expect(title()).toBe("Beta");
    expect(names()[0]).toBe("Put in Q2: Beta");
    // Its own row doesn't say it again once the card has moved on.
    expect(alerts()).toEqual([]);
  });

  it("while a book is being put in, nothing closes the card: its Undo and a refusal have somewhere to land", async () => {
    await open();
    let answer!: (r: Response) => void;
    onPut = () => new Promise((r) => { answer = r; });
    await press("Put in Q2: The Alpha Book");
    for (const name of ["Surprise me", "Draft my quarter", "Close"]) {
      expect(button(name).getAttribute("aria-disabled"), name).toBe("true");
      await press(name);
    }
    expect(title()).toBe("The Alpha Book");
    act(() => answer(Response.json({ ok: true, undo: {} })));
    await flush();
    expect(card()!.querySelector(".sup-in")).not.toBeNull();
    expect(button("Surprise me").hasAttribute("aria-disabled")).toBe(false);
  });

  it("a refusal that lands after a filter has drawn another book leaves that one its Put in", async () => {
    await open();
    let answer!: (r: Response) => void;
    onPut = () => new Promise((r) => { answer = r; });
    await press("Put in Q2: The Alpha Book");
    await filterPaper();
    expect(title()).toBe("Beta");
    act(() => answer(Response.json({ error: "Planned already.", reason: "changed" }, { status: 409 })));
    await flush();
    expect(names()[0]).toBe("Put in Q2: Beta");
  });

  it("a book you said Not now to, then put in from the card, has its row and its Undo back", async () => {
    listed = [suggestion("a", "The Alpha Book")];
    await draw();
    await press("Not now: The Alpha Book");
    expect(all('[data-book="a"]')).toHaveLength(0);
    await press("Surprise me");
    await press("Put in Q2: The Alpha Book");
    await press("Another");
    expect(all('[data-book="a"] .ps-done')).toHaveLength(1);
  });

  it("a write that fails says so and can be pressed again", async () => {
    onPut = () => new Response(null, { status: 500 });
    await open();
    await press("Put in Q2: The Alpha Book");
    expect(alerts()).toEqual(["× Couldn’t place it."]);
    expect(focused()).toBe("Put in Q2: The Alpha Book");
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  it.each<[string, () => Response]>([
    ["a 400", () => Response.json({ error: "internal words" }, { status: 400 })],
    ["a 409 with no reason", () => Response.json({}, { status: 409 })],
    ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
  ])("a write that fails with %s says the same, and shows none of the server's words", async (_name, failure) => {
    onPut = failure;
    await open();
    await press("Put in Q2: The Alpha Book");
    expect(alerts()).toEqual(["× Couldn’t place it."]);
    expect(focused()).toBe("Put in Q2: The Alpha Book");
  });

  it("the toast's Undo, refused, gives the route's reason", async () => {
    onTakeBack = () => Response.json({ error: "It has moved since." }, { status: 409 });
    await open();
    await press("Put in Q2: The Alpha Book");
    await click(document.querySelector<HTMLElement>(".toast-undo")!);
    expect(document.querySelector(".toast-label")!.textContent).toBe("Couldn't undo Put in Q2 2027.");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("It has moved since.");
  });

  it("once the card moves on, a book put in that the sheet lists nowhere is in Placed just now, with its Undo", async () => {
    await open();
    await press("Put in Q2: The Alpha Book");
    expect(placedNow()).toEqual([]);
    await press("Another");
    expect(placedNow()).toEqual(["a"]);
    await press("Put in Q2: Beta");
    await press("Close");
    expect(placedNow()).toEqual(["a", "b"]);
    const row = all('[data-reason="placed"] li')[0];
    await click(all(".ps-done button", row)[0]);
    expect(writes().at(-1)!.method).toBe("DELETE");
  });

  it("and so is one whose write lands after the plan moved and the card drew another", async () => {
    await open();
    let answer!: (r: Response) => void;
    onPut = () => new Promise((r) => { answer = r; });
    await press("Put in Q2: The Alpha Book");
    await draw(figures(720_000));
    expect(title()).toBe("Beta");
    act(() => answer(Response.json({ ok: true, undo: {} })));
    await flush();
    expect(placedNow()).toEqual(["a"]);
  });

  it("one the sheet does list keeps its own row, placed there too", async () => {
    listed = [suggestion("a", "The Alpha Book")];
    await open();
    await click(button("Put in Q2: The Alpha Book", card()!));
    expect(all('[data-reason="on_deck"] .ps-done')).toHaveLength(1);
    await press("Another");
    expect(placedNow()).toEqual([]);
  });
});

describe("when nothing fits", () => {
  const say = (o: Partial<None>, inWords = "") => nothingFits(none(o), "Q1", inWords);

  it("names the filters, then the room", () => {
    expect(say({ long: 4, loosen: ["genre"] }, "Horror and Paper")).toBe("Every book that matches Horror and Paper is longer than the 26k left in Q1.");
    expect(say({ long: 1, clear: true }, "Horror and Paper")).toBe("The only book that matches Horror and Paper is longer than the 26k left in Q1.");
    expect(say({ loosen: ["genre"] }, "Poetry")).toBe("Nothing on your list matches Poetry.");
    expect(say({ long: 4 }, "Horror")).toBe("Every book that matches Horror is longer than the 26k left in Q1. Taking a book out of Q1 would make room.");
    expect(say({ long: 9 })).toBe("Every book you could plan is longer than the 26k left in Q1. Taking a book out of Q1 would make room.");
    expect(say({ room: 0, long: 9 }, "Horror")).toBe("No room is left in Q1. Taking a book out of Q1 would make room.");
    expect(say({})).toBe("No book on your list is left to plan.");
  });

  it("counts each reason when there are several, and says a lone one whole", () => {
    expect(say({ long: 3, unknown: 1, waits: 2, loosen: ["own"] }, "Paper"))
      .toBe("No book that matches Paper fits the 26k left in Q1: 3 are longer, 1 has no word count and 2 wait for an earlier book in their series.");
    expect(say({ unknown: 2 })).toBe("Every book you could plan has no word count, so it can’t be measured against the room.");
    expect(say({ waits: 1 })).toBe("The only book you could plan waits for an earlier book in its series.");
  });

  it("says it on the card and aloud, and offers each filter worth taking off; that draws again under what is left", async () => {
    await draw();
    await filterPaper();
    onSurprise = () => none({ long: 2, loosen: ["own"] });
    await press("Surprise me");
    expect(asks()[0].get("own")).toBe("physical");
    expect(title()).toBe("Nothing fits.");
    expect(line()).toBe("Every book that matches Paper is longer than the 26k left in Q2.");
    expect(said()).toEqual(["Nothing fits. Every book that matches Paper is longer than the 26k left in Q2."]);
    expect(names()).toEqual(["Take off Paper", "Close"]);
    // Until the next answer, what it says is still about the filters it was asked with.
    let answer!: (a: QuarterSurprise) => void;
    onSurprise = () => new Promise((r) => { answer = r; });
    await press("Take off Paper", card()!);
    expect(line()).toBe("Every book that matches Paper is longer than the 26k left in Q2.");
    act(() => answer(picked(A)));
    await flush();
    expect(asks().at(-1)!.has("own")).toBe(false);
    expect(title()).toBe("The Alpha Book");
    expect(focused()).toBe("Another");
  });

  it("stands in for the sheet’s own Nothing matches while it is open, so that is said once", async () => {
    listed = [];
    await draw();
    await filterPaper();
    expect(all(".pf-none")).toHaveLength(1);
    onSurprise = () => none({ loosen: ["own"] });
    await press("Surprise me");
    expect(line()).toBe("Nothing on your list matches Paper.");
    expect(all(".pf-none")).toHaveLength(0);
    await press("Close");
    expect(all(".pf-none")).toHaveLength(1);
  });

  it("when only all of them would do, it offers to clear them", async () => {
    await draw();
    await filterPaper();
    onSurprise = () => none({ long: 2, clear: true });
    await press("Surprise me");
    expect(names()).toEqual(["Clear the filters", "Close"]);
    onSurprise = () => none({ long: 2 });
    await press("Clear the filters", card()!);
    // Still nothing: focus goes to the card's heading.
    expect(focused()).toBe("Nothing fits.");
  });
});

describe("beside the rest of the sheet", () => {
  it("a filter changed draws again under it, and says that pick", async () => {
    await open();
    await filterPaper();
    expect(asks()).toHaveLength(2);
    expect(asks()[1].get("own")).toBe("physical");
    expect(asks()[1].getAll("shown")).toEqual(["a"]);
    expect(said()[0]).toMatch(/^Beta by/);
  });

  it("an open recipe slot draws again among the books that fill it", async () => {
    await open();
    await click(all(".pr-slot")[0]);
    expect(asks().at(-1)!.get("slot")).toBe("reread");
  });

  it("it and the draft are never open together", async () => {
    await open();
    await press("Draft my quarter");
    expect(card()).toBeNull();
    expect(all(".pd")).toHaveLength(1);
    await press("Surprise me");
    expect(all(".pd")).toHaveLength(0);
    expect(title()).toBe("Beta");
    expect(said()[0]).toMatch(/^Beta by/);
  });

  it("the plan moved: the figure follows while the book fits, another is drawn when it doesn't, and one put in stays", async () => {
    await open();
    await draw(figures(560_000));
    expect(asks()).toHaveLength(1);
    expect(why()).toBe("62k words · fits the 200k left · a genre you haven’t read this year");
    await draw(figures(720_000));
    expect(asks()).toHaveLength(2);
    expect(title()).toBe("Beta");
    await draw(figures(690_000));
    await press("Put in Q2: Beta");
    await draw(figures(752_000)); // the room it left
    expect(asks()).toHaveLength(2);
    expect(title()).toBe("Beta");
  });

  it("nothing fitted, then room was made: it draws again", async () => {
    onSurprise = () => none({ long: 3 });
    await open();
    onSurprise = () => picked(A);
    await draw(figures(100_000));
    expect(title()).toBe("The Alpha Book");
  });
});
