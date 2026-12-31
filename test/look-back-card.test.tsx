// @vitest-environment happy-dom
// Task 5.62, part 2 of 2 (TASK-303; F-65, D-253, D-256): *Look back before you plan* on the planning sheet, in a
// browser-like tree. The card says how the last quarter went, folds and stays folded for that quarter, and offers the pace
// you really read at. The figures are TASK-302's (test/quarter-look-back.test.ts, with the route); the browser's half
// (a reload, the budget line moving, axe, widths) is test/e2e/plan-reminder.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LookBackAnswer } from "../src/app/api/plan/look-back/route";
import { PlanSheetHost, type PlanFigures } from "../src/components/PlanSheet";
import { UndoProvider } from "../src/components/Undo";
import type { PeriodCapacity } from "../src/db/plan-queries";
import { foldedIn, listed, lookBackPeriods, LOOK_BACK_COOKIE, paceLine, writeFolded } from "../src/lib/look-back";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TARGET = "2027-Q1";

const period = (p: string, quarter: number | null, capacity = 760_000): PeriodCapacity => ({
  period: p, year: 2027, quarter, capacity, plannedWords: 100_000, statedWords: 100_000, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: 0.13, estimatedShare: 0,
} as PeriodCapacity);
const figures = (over: Partial<PlanFigures> = {}, capacity = 760_000): PlanFigures => ({
  year: 2027, total: period("2027", null), quarters: [1, 2, 3, 4].map((n) => period(`2027-Q${n}`, n, capacity)), settled: false,
  due: TARGET, lookBack: [TARGET], ...over,
});

/** The mockup's quarter: 6 planned, 4 read, one carried, one to decide, 31 minutes a day against 45. */
const LAST: LookBackAnswer = {
  quarter: "2026-Q4", ended: true, days: 92,
  planned: { books: 6, words: 690_000 }, carried: 1, read: { books: 4, words: 528_000 }, listened: 0,
  noCount: [{ id: "h", title: "House of Leaves" }], noExactDay: 0,
  genres: [{ genre: "Fantasy", books: 2 }, { genre: "Science fiction", books: 1 }, { genre: "Horror", books: 1 }],
  pace: { minutes: 31, offer: 31, setting: 45 }, decide: ["Parable of the Sower"], holds: { now: 760_000, offer: 523_000 },
};

let container: HTMLDivElement;
let root: Root;
/** What `GET /api/plan/look-back` answers now. */
let answer: () => LookBackAnswer | Response | Promise<Response>;
/** What the pace's save answers. */
let saving: () => Response;
let fetchMock: ReturnType<typeof vi.fn>;
const asked = (path: string) => fetchMock.mock.calls.filter(([url, init]) => !init?.method && String(url).startsWith(path)).map(([url]) => String(url));
const reads = () => asked("/api/plan/look-back");
const saves = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/settings" && init?.method === "PATCH")
  .map(([, init]) => JSON.parse(init!.body as string));

const forget = () => { document.cookie = `${LOOK_BACK_COOKIE}=; path=/; max-age=0`; };

beforeEach(() => {
  forget();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  answer = () => LAST;
  saving = () => Response.json({ ok: true });
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH" && url === "/api/settings") return saving();
    if (init?.method) throw new Error(`unexpected fetch ${init.method} ${url}`);
    if (url.startsWith("/api/plan/look-back?")) {
      const body = await answer();
      return body instanceof Response ? body : Response.json(body);
    }
    if (url.startsWith("/api/plan/suggestions?")) return Response.json({ suggestions: [], recommended: [], view: "by_reason" });
    if (url.startsWith("/api/plan/recipe?")) return Response.json({ slots: [], fill: [], names: {} });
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
  forget();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  router.refresh.mockClear();
});

const flush = () => act(async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
});
const draw = async (f = figures(), target = TARGET) => {
  act(() => root.render(
    <UndoProvider>
      <PlanSheetHost figures={f} initial={target}><div /></PlanSheetHost>
    </UndoProvider>,
  ));
  await flush();
};
/** The sheet closed and the page loaded again. */
const reload = async () => {
  act(() => root.unmount());
  root = createRoot(container);
  await draw();
};
const sheet = () => container.querySelector<HTMLElement>("aside.plan-side")!;
const card = () => sheet().querySelector<HTMLElement>("section.lb");
const fold = () => card()!.querySelector<HTMLButtonElement>("h3 > button")!;
const body = () => card()!.querySelector<HTMLElement>(".lb-back")!;
const facts = () => Object.fromEntries([...body().querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling!.textContent]));
const lines = () => [...body().querySelectorAll("p")].map((p) => p.textContent);
const buttons = () => [...body().querySelectorAll("button")].map((b) => b.textContent);
const button = (name: string, within: ParentNode = document) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!;
const click = async (el: HTMLElement) => { act(() => el.click()); await flush(); };
const with_ = (over: Partial<LookBackAnswer>) => { answer = () => ({ ...LAST, ...over }); };

describe("the card (AC-1)", () => {
  it("comes first in the sheet, before the search: a heading with a button that says its state", async () => {
    await draw();
    expect(reads()).toEqual([`/api/plan/look-back?period=${TARGET}`]);
    expect(card()!.compareDocumentPosition(sheet().querySelector(".ps-search")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fold().textContent).toBe("Q4 2026: 6 planned, 4 read");
    expect(fold().getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(fold().getAttribute("aria-controls")!)).toBe(body());
  });

  it("says what was planned, read, carried and is still to decide, the genres, and the pace against your setting", async () => {
    await draw();
    expect(facts()).toEqual({
      Planned: "6 books · 690k", Read: "4 books · 528k", "Carried into Q1": "1 book", "Still to decide": "Parable of the Sower",
      "Genres read": "Fantasy 2 · Science fiction 1 · Horror 1",
    });
    expect(lines()).toEqual([
      "You read about 31 minutes a day. Your setting is 45.",
      "House of Leaves has no word count, so it isn’t in the pace.",
      "Plan at 31 changes your reading pace, so every budget follows: Q1 holds 523k words, not 760k.",
    ]);
    expect(buttons()).toEqual(["Plan at 31 minutes a day", "Keep 45"]);
  });

  it("the words follow the budget line: what this quarter holds now, moved by the pace alone", async () => {
    // The quarter you're in: 100k of its capacity is what you've read there, which the pace doesn't touch.
    with_({ holds: { now: 450_000, offer: 310_000 } });
    await draw(figures({}, 550_000));
    expect(lines().at(-1)).toContain("Q1 holds 410k words, not 550k.");
  });

  it("a quarter still running says so far, and nothing carried", async () => {
    with_({ ended: false, carried: null, decide: [] });
    await draw();
    expect(fold().textContent).toBe("Q4 2026: 6 planned, 4 read so far");
    expect(Object.keys(facts())).toEqual(["Planned", "Read", "Genres read"]);
    expect(lines()[0]).toBe("You read about 31 minutes a day so far. Your setting is 45.");
  });

  it("names what the figures leave out: listens, and reads with no exact day", async () => {
    with_({ listened: 2, noExactDay: 1, noCount: [] });
    await draw();
    expect(lines()).toContain("2 of the 4 were listens, so they aren’t in the pace.");
    expect(lines()).toContain("1 more has no exact day, so it isn’t counted here.");
  });

  it("reading more than planned is said the same way", async () => {
    with_({ planned: { books: 3, words: 300_000 }, pace: { minutes: 52, offer: 52, setting: 45 }, holds: { now: 760_000, offer: 878_000 } });
    await draw();
    expect(fold().textContent).toBe("Q4 2026: 3 planned, 4 read");
    expect(lines()[0]).toBe("You read about 52 minutes a day. Your setting is 45.");
    expect(card()!.textContent).not.toMatch(/behind|only 4|missed|short of/i);
  });

  it("shows on the quarters the page names, never on a year or another quarter", async () => {
    await draw(figures(), "2027-Q2");
    expect(card()).toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    await draw(figures(), "2027");
    expect(card()).toBeNull();
    expect(reads()).toEqual([]);
  });

  it("a read that fails says so and tries again", async () => {
    answer = () => new Response("{}", { status: 500 });
    await draw();
    expect(sheet().querySelector(".lb .neutral-error")!.textContent).toBe("× Couldn’t load how Q4 2026 went.");
    answer = () => LAST;
    await click(button("Try again", sheet().querySelector(".lb")!));
    expect(fold().textContent).toBe("Q4 2026: 6 planned, 4 read");
  });
});

describe("folding (AC-1)", () => {
  it("folds, stays folded for that quarter once the page is loaded again, and opens again for good", async () => {
    await draw();
    await click(fold());
    expect(fold().getAttribute("aria-expanded")).toBe("false");
    expect(body().hidden).toBe(true);
    await reload();
    expect(fold().getAttribute("aria-expanded")).toBe("false");
    expect(body().hidden).toBe(true);
    await click(fold());
    await reload();
    expect(fold().getAttribute("aria-expanded")).toBe("true");
  });

  it("is kept by quarter: the next one opens unfolded, and folding it leaves the first folded", () => {
    writeFolded("2027-Q1", true);
    expect(foldedIn(document.cookie, "2027-Q1")).toBe(true);
    expect(foldedIn(document.cookie, "2027-Q2")).toBe(false);
    writeFolded("2027-Q2", true);
    expect(["2027-Q1", "2027-Q2"].map((p) => foldedIn(document.cookie, p))).toEqual([true, true]);
    writeFolded("2027-Q3", true);
    expect(["2027-Q1", "2027-Q2", "2027-Q3"].map((p) => foldedIn(document.cookie, p))).toEqual([false, true, true]);
    writeFolded("2027-Q2", false);
    expect(["2027-Q2", "2027-Q3"].map((p) => foldedIn(document.cookie, p))).toEqual([false, true]);
  });
});

describe("a quarter with no recorded plan (AC-2)", () => {
  it("shows what was read and no planned figure, as a fact and not a fault", async () => {
    with_({ planned: null, carried: null });
    await draw();
    expect(fold().textContent).toBe("Q4 2026: 4 read");
    expect(Object.keys(facts())).toEqual(["Read", "Still to decide", "Genres read"]);
    expect(lines()[0]).toBe("What you planned for Q4 wasn’t recorded, so only what you read is here. From Q1 on, Done planning records it.");
    expect(card()!.textContent).not.toMatch(/\d+ planned|carried|forgot|should have|didn’t/i);
    expect(card()!.querySelector(".neutral-error, .decide, [role=alert]")).toBeNull();
  });
});

describe("no reads last quarter (AC-3)", () => {
  it("there is no card, though a plan was recorded", async () => {
    with_({ read: { books: 0, words: 0 }, genres: [], noCount: [], pace: null, holds: null });
    await draw();
    expect(reads()).toHaveLength(1);
    expect(sheet().querySelector(".lb")).toBeNull();
    expect(sheet().querySelector(".ps-search")).not.toBeNull();
  });
});

describe("choosing the pace (AC-4)", () => {
  it("saves it, refreshes the budget, keeps focus in the card; the toast's Undo puts the setting back", async () => {
    await draw();
    const before = asked("/api/plan/suggestions").length;
    await click(button("Plan at 31 minutes a day"));
    expect(saves()).toEqual([{ minutesPerDay: 31 }]);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(asked("/api/plan/suggestions").length).toBe(before + 1);
    expect(lines()[0]).toBe("You read at your pace, about 31 minutes a day.");
    expect(buttons()).toEqual([]);
    expect(document.activeElement).toBe(fold());
    expect(document.querySelector(".toast .toast-label")!.textContent).toBe("Planning at 31 minutes a day");

    // The page's new figures arrive, and the card reads its own again.
    with_({ pace: { minutes: 31, offer: 31, setting: 31 }, holds: { now: 523_000, offer: 523_000 } });
    await draw(figures({}, 523_000));
    expect(sheet().querySelector(".ps-figure")!.textContent).toContain("of 523k");
    expect(reads()).toHaveLength(2);

    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(saves()).toEqual([{ minutesPerDay: 31 }, { minutesPerDay: 45 }]);
    expect(router.refresh).toHaveBeenCalledTimes(2);
    with_({});
    await draw();
    expect(buttons()).toEqual(["Plan at 31 minutes a day", "Keep 45"]);
  });

  it("an Undo before the page has its new figures brings the offer back all the same", async () => {
    await draw();
    await click(button("Plan at 31 minutes a day"));
    expect(buttons()).toEqual([]);
    // No redraw between: the capacity the sheet was given never changed.
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(saves()).toEqual([{ minutesPerDay: 31 }, { minutesPerDay: 45 }]);
    expect(buttons()).toEqual(["Plan at 31 minutes a day", "Keep 45"]);
  });

  it("saves the nearest pace the setting takes", async () => {
    with_({ pace: { minutes: 0, offer: 1, setting: 45 }, holds: { now: 760_000, offer: 17_000 } });
    await draw();
    expect(lines()[0]).toBe("You read less than a minute a day. Your setting is 45.");
    await click(button("Plan at 1 minute a day"));
    expect(saves()).toEqual([{ minutesPerDay: 1 }]);
  });

  it("a save that fails says so and changes nothing", async () => {
    saving = () => new Response("{}", { status: 500 });
    await draw();
    await click(button("Plan at 31 minutes a day"));
    expect(body().querySelector('[role="alert"]')!.textContent).toBe("× Couldn’t save your pace. It’s still 45.");
    expect(buttons()).toEqual(["Plan at 31 minutes a day", "Keep 45"]);
    expect(router.refresh).not.toHaveBeenCalled();
    expect(document.querySelector(".toast-undo")).toBeNull();
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  it.each<[string, () => Response]>([
    ["a 400", () => Response.json({ error: "internal words" }, { status: 400 })],
    ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
  ])("a save that fails with %s says the same, and shows none of the server's words", async (_name, failure) => {
    saving = failure;
    await draw();
    await click(button("Plan at 31 minutes a day"));
    expect(body().querySelector('[role="alert"]')!.textContent).toBe("× Couldn’t save your pace. It’s still 45.");
    expect(router.refresh).not.toHaveBeenCalled();
    expect(document.querySelector(".toast-undo")).toBeNull();
  });

  it("an Undo that is refused says only that it couldn't", async () => {
    await draw();
    await click(button("Plan at 31 minutes a day"));
    saving = () => Response.json({ error: "It has changed since." }, { status: 409 });
    await click(document.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(document.querySelector(".toast .toast-label")!.textContent).toBe("Couldn't undo Planning at 31 minutes a day.");
    expect(document.querySelector(".toast .toast-detail")).toBeNull();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("Keep 45 changes no setting and folds the card", async () => {
    await draw();
    await click(button("Keep 45"));
    expect(saves()).toEqual([]);
    expect(router.refresh).not.toHaveBeenCalled();
    expect(fold().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(fold());
    expect(foldedIn(document.cookie, TARGET)).toBe(true);
  });
});

describe("a pace equal to the setting (AC-5)", () => {
  it("says you read at your pace and offers nothing", async () => {
    with_({ pace: { minutes: 45, offer: 45, setting: 45 }, noCount: [], holds: { now: 760_000, offer: 760_000 } });
    await draw();
    expect(lines()).toEqual(["You read at your pace, about 45 minutes a day."]);
    expect(buttons()).toEqual([]);
  });
});

describe("which sheets, and the words", () => {
  it("the quarter the plan is due for, and the quarter you're in for its first 14 days", () => {
    expect(lookBackPeriods("2027-Q1", "2026-12-20")).toEqual(["2027-Q1"]);
    expect(lookBackPeriods(null, "2026-12-20")).toEqual([]);
    expect(lookBackPeriods(null, "2027-01-01")).toEqual(["2027-Q1"]);
    expect(lookBackPeriods(null, "2027-01-14")).toEqual(["2027-Q1"]);
    expect(lookBackPeriods(null, "2027-01-15")).toEqual([]);
    expect(lookBackPeriods("2027-Q1", "2027-01-05")).toEqual(["2027-Q1"]);
    expect(lookBackPeriods("2027-Q1", "2027-02-20")).toEqual(["2027-Q1"]);
    // The next quarter opened 12 weeks early, in this one's first days.
    expect(lookBackPeriods("2027-Q2", "2027-01-10")).toEqual(["2027-Q2", "2027-Q1"]);
  });

  it("names up to three, then how many more", () => {
    expect([1, 2, 3, 6].map((n) => listed(["A", "B", "C", "D", "E", "F"].slice(0, n)))).toEqual(["A", "A and B", "A, B and C", "A, B and 4 more"]);
  });

  it("a pace the setting can't take is said as it is", () => {
    expect(paceLine({ minutes: 1000, offer: 600, setting: 600 }, true)).toBe("You read about 1000 minutes a day. Your setting is 600.");
    expect(paceLine({ minutes: 45, offer: 45, setting: 45 }, false)).toBe("You read at your pace so far, about 45 minutes a day.");
  });
});
