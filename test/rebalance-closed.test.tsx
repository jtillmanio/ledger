// @vitest-environment happy-dom
// Task 5.34b (TASK-315, D-210, D-211; mockup `rebalance`): the rebalance sheet draws the quarters that aren't open
// yet. The payload carries each quarter's opening day (`opensOn`, test/plan-opens-payload.test.ts), so the sheet
// says what it is told. On the quarter you're in, *Move the rest into Q1 2027* is `aria-disabled` and reads *Opens
// 18 Dec*, tied by `aria-describedby`, and a press sends nothing. On a year, *Even out the quarters* is off while
// any quarter is closed, naming the last to open (the owner's choice at the plan). A sheet left open past an answer
// that has changed shows the server's reason. The browser half is test/e2e/rebalance.spec.ts.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuarterRebalanceBody, RebalanceBody } from "../src/components/RebalanceSheet";
import { SheetCloseProvider } from "../src/components/Sheet";
import { UndoProvider } from "../src/components/Undo";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, prefetch: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const book = (id: string, title: string, words: number) => ({ id, title, words });

/** The quarter you're in, 172k left with 98k fitting, one 76k book past it; `opensOn` is Q1 2027's day. */
const quarterAnswer = (opensOn: string | null, past = [book("fs", "The Fifth Season", 76_000)]) => ({
  pace: { period: "2026-Q4", left: 172_000, fits: 98_000, warn: true, kept: false },
  overage: { books: past, longestFirst: past.map((b) => b.id) },
  next: { period: "2027-Q1", books: 5, opensOn },
});

/** 2027 over by 546k, its quarters opening on `opens`' days. */
const yearAnswer = (opens: (string | null)[], more: { even?: number[]; twice?: boolean } = {}) => ({
  decision: { state: "over", plannedWords: 3_585_000, capacity: 3_039_000 },
  overage: { books: [book("el", "Elantris", 300_000)], longestFirst: ["el"] },
  quarters: [892_000, 704_000, 1_145_000, 844_000].map((plannedWords, i) => ({ period: `2027-Q${i + 1}`, quarter: i + 1, plannedWords, opensOn: opens[i] })),
  next: { year: 2028, books: 44 },
  even: [897_000, 896_000, 896_000, 896_000], twice: false, ...more,
});

let container: HTMLDivElement;
let root: Root;
let answer: unknown;
let posted: () => Response;
let deleted: () => Response;
const close = vi.fn();
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
  (init?.method === "POST" ? posted() : init?.method === "DELETE" ? deleted() : Response.json(answer)));

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  posted = () => Response.json({ ok: true, undo: { kind: "moves", moves: [] } });
  deleted = () => Response.json({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

let opened = 0;
/** Opens the sheet's body afresh, as pressing its opener does: a new key, so it asks again. */
async function open(body: "quarter" | "year", payload: unknown) {
  answer = payload;
  opened += 1;
  await act(async () => {
    root.render(
      <UndoProvider>
        <SheetCloseProvider value={close}>
          {body === "quarter" ? <QuarterRebalanceBody key={opened} period="2026-Q4" /> : <RebalanceBody key={opened} year={2027} />}
        </SheetCloseProvider>
      </UndoProvider>,
    );
  });
}

const option = (action: string) => container.querySelector<HTMLElement>(`.rb-opt[data-action="${action}"]`)!;
const go = (action: string) => option(action).querySelector<HTMLButtonElement>("button.rb-go")!;
const delta = (action: string) => option(action).querySelector(".rb-delta")!.textContent;
const described = (el: Element) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  .map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
const press = (action: string) => act(async () => { go(action).click(); });
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init!.body)));
const alert = () => container.querySelector('[role="alert"]')?.textContent ?? null;

const CLOSED_LINE = "Opens 18 Dec. Q1 2027 takes no books until then.";
const YEAR_CLOSED = [null, "2027-03-18", "2027-06-17", "2027-09-17"];

describe("the quarter you're in: Into the next quarter (AC-1)", () => {
  it("while Q1 2027 is closed it is aria-disabled, reads Opens 18 Dec, stays focusable, and a press sends nothing", async () => {
    await open("quarter", quarterAnswer("2026-12-18"));
    const next = go("next");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(delta("next")).toBe(CLOSED_LINE);
    expect(described(next)).toBe(`Move the rest into Q1 2027 ${CLOSED_LINE}`);
    expect(option("next").hasAttribute("data-closed")).toBe(true);
    // Not the disabled attribute: focus reaches it, so its reason can be read out.
    expect(next.disabled).toBe(false);
    next.focus();
    expect(document.activeElement).toBe(next);
    await press("next");
    expect(posts()).toEqual([]);
    expect(close).not.toHaveBeenCalled();
    expect(alert()).toBeNull();
  });

  it("On deck and Keep it stay enabled beside it", async () => {
    await open("quarter", quarterAnswer("2026-12-18"));
    for (const action of ["on_deck", "keep"]) {
      expect(go(action).getAttribute("aria-disabled"), action).toBeNull();
      expect(option(action).hasAttribute("data-closed"), action).toBe(false);
    }
  });

  it("once Q1 2027 is open it is enabled, with its figures, and moves the rest of the quarter you're in", async () => {
    await open("quarter", quarterAnswer(null));
    expect(go("next").getAttribute("aria-disabled")).toBeNull();
    expect(option("next").hasAttribute("data-closed")).toBe(false);
    expect(delta("next")).toBe("Q4 2026 172k left → 96k. Q1 2027 then holds 6 books.");
    await press("next");
    expect(posts()).toEqual([{ action: "next", period: "2026-Q4" }]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("with nothing to move, it says that and not the day: opening would not change it", async () => {
    await open("quarter", quarterAnswer("2026-12-18", []));
    expect(go("next").getAttribute("aria-disabled")).toBe("true");
    expect(delta("next")).toMatch(/^Every book past what fits is already started\./);
    expect(option("next").hasAttribute("data-closed")).toBe(false);
  });

  it("the sheet asks again each time it opens: a quarter opened since is enabled (AC-3)", async () => {
    await open("quarter", quarterAnswer("2026-12-18"));
    expect(go("next").getAttribute("aria-disabled")).toBe("true");
    await open("quarter", quarterAnswer(null));
    expect(go("next").getAttribute("aria-disabled")).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(Array(2).fill("/api/plan/rebalance?period=2026-Q4"));
  });
});

describe("a year: Even out the quarters (AC-2)", () => {
  it("is off while a quarter is closed, naming the last to open, and a press sends nothing", async () => {
    await open("year", yearAnswer(YEAR_CLOSED));
    const line = "Not until every quarter is open: Q4 opens 17 Sep.";
    expect(go("even").getAttribute("aria-disabled")).toBe("true");
    expect(delta("even")).toBe(line);
    expect(described(go("even"))).toBe(`Even out the quarters ${line}`);
    expect(option("even").hasAttribute("data-closed")).toBe(true);
    await press("even");
    expect(posts()).toEqual([]);
    // The next year's own lane, On deck and Accept name no quarter: they stay.
    for (const action of ["next", "on_deck", "accept"]) expect(go(action).getAttribute("aria-disabled"), action).toBeNull();
  });

  it("is on once every quarter is open, with its before and after", async () => {
    await open("year", yearAnswer([null, null, null, null]));
    expect(go("even").getAttribute("aria-disabled")).toBeNull();
    expect(option("even").hasAttribute("data-closed")).toBe(false);
    expect(delta("even")).toBe("Q1–Q4: 892 · 704 · 1,145 · 844 → 897 · 896 · 896 · 896. Same books, same 3,585k.");
    await press("even");
    expect(posts()).toEqual([{ action: "even", year: 2027 }]);
  });

  // Task 5.68: the write would refuse the first and move nothing for the second, so neither is offered.
  it.each([
    ["a book is in two of its quarters", { twice: true }, "A book is in two of 2027’s quarters, so they can’t be evened out."],
    ["it would move nothing", { even: [892_000, 704_000, 1_145_000, 844_000] }, "Nothing to move: the books left to read are as even as they go."],
  ])("is off when %s, says so, and a press sends nothing", async (_when, more, line) => {
    await open("year", yearAnswer([null, null, null, null], more));
    expect(go("even").getAttribute("aria-disabled")).toBe("true");
    expect(described(go("even"))).toBe(`Even out the quarters ${line}`);
    expect(option("even").hasAttribute("data-closed")).toBe(false);
    await press("even");
    expect(posts()).toEqual([]);
    for (const action of ["next", "on_deck", "accept"]) expect(go(action).getAttribute("aria-disabled"), action).toBeNull();
  });
});

describe("a sheet left open past an answer that has changed (AC-4)", () => {
  const refused = (error: string, period: string, opensOn: string) => () => Response.json({ error, reason: "closed", period, opensOn }, { status: 409 });

  it("the quarter's sheet shows the server's reason, stays open and offers no undo", async () => {
    await open("quarter", quarterAnswer(null));
    posted = refused("Q1 2027 opens 1 Jan.", "2027-Q1", "2027-01-01");
    await press("next");
    expect(alert()).toBe("× Q1 2027 opens 1 Jan.");
    expect(close).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(document.querySelector(".toast-label")).toBeNull();
  });

  it("so does the year's", async () => {
    await open("year", yearAnswer([null, null, null, null]));
    posted = refused("Q4 2027 opens 17 Sep.", "2027-Q4", "2027-09-17");
    await press("even");
    expect(alert()).toBe("× Q4 2027 opens 17 Sep.");
    expect(close).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("any other failure keeps the sheet's own words", async () => {
    await open("quarter", quarterAnswer(null));
    posted = () => new Response("", { status: 500 });
    await press("next");
    expect(alert()).toBe("× Couldn't do that.");
  });
});

// Task 6.59 (TD-41): the quarter's sheet and the year's list, save and refuse through the same code.
describe.each([
  { body: "quarter" as const, payload: () => quarterAnswer(null), actions: ["next", "on_deck", "keep"], sent: { action: "on_deck", period: "2026-Q4" },
    decide: "keep", words: "Couldn't keep it.", failed: "Q4 2026" },
  { body: "year" as const, payload: () => yearAnswer([null, null, null, null]), actions: ["next", "on_deck", "even", "accept"], sent: { action: "on_deck", year: 2027 },
    decide: "accept", words: "Couldn't accept it.", failed: "2027" },
])("the $body sheet, through the shared code (6.59)", ({ body, payload, actions, sent, decide, words, failed }) => {
  it("draws its peers as one list of equal buttons, each described by its own title and line", async () => {
    await open(body, payload());
    expect([...container.querySelectorAll<HTMLElement>(".rb > .rb-opts > .rb-opt")].map((el) => el.dataset.action)).toEqual(actions);
    for (const a of actions) {
      expect(go(a).className, a).toBe("btn sec sm rb-go");
      expect(described(go(a)), a).toBe(`${option(a).querySelector(".rb-title")!.textContent} ${delta(a)}`);
    }
    expect(container.querySelector(".sheet-cancel")!.textContent).toBe("Cancel");
  });

  it("a move is sent once, refreshes, closes and offers its Undo", async () => {
    await open(body, payload());
    await press("on_deck");
    expect(posts()).toEqual([sent]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".toast")!.textContent).toContain("Moved 1 book to On deck");
  });

  it("a decision that didn't save says so in its own words, and the sheet stays open", async () => {
    await open(body, payload());
    posted = () => new Response("", { status: 500 });
    await press(decide);
    expect(alert()).toBe(`× ${words}`);
    expect(posts()).toEqual([{ ...sent, action: decide }]);
    expect(close).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  // Task 6.78: the words each failure is said in, whatever sends the write.
  const reply = (status: number) => () => Response.json({ error: "internal words" }, { status });
  const dropped = () => { throw new TypeError("Failed to fetch"); };

  it.each<[string, () => Response]>([["a 400", reply(400)], ["a dropped connection", dropped]])(
    "a move or a decision that fails with %s says its own words", async (_name, failure) => {
      await open(body, payload());
      posted = failure;
      await press("on_deck");
      expect(alert()).toBe("× Couldn't do that.");
      await press(decide);
      expect(alert()).toBe(`× ${words}`);
      expect(close).not.toHaveBeenCalled();
    });

  it("a 409 with words and no reason: only the year's move gives them, and only its Accept says the year fits", async () => {
    await open(body, payload());
    posted = reply(409);
    await press("on_deck");
    expect(alert()).toBe(body === "year" ? "× internal words" : "× Couldn't do that.");
    await press(decide);
    expect(alert()).toBe(body === "year" ? "× 2027 fits now. No action is needed." : `× ${words}`);
  });

  it("a move's Undo, refused, gives the route's reason", async () => {
    await open(body, payload());
    deleted = () => Response.json({ error: "It has moved since." }, { status: 409 });
    await press("on_deck");
    await act(async () => { document.querySelector<HTMLButtonElement>(".toast-undo")!.click(); });
    expect(document.querySelector(".toast-label")!.textContent).toBe("Couldn't undo Moved 1 book to On deck.");
    expect(document.querySelector(".toast-detail")!.textContent).toBe("It has moved since.");
    const undone = fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([, init]) => JSON.parse(String(init!.body)));
    expect(undone).toEqual([{ undo: { kind: "moves", moves: [] } }]);
  });

  it("figures that can't be read offer only Close", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("", { status: 500 }));
    await open(body, payload());
    expect(alert()).toBe(`× Couldn't work out ${failed}'s figures. Close and try again.`);
    expect([...container.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Close"]);
  });
});

describe("written once (6.59, TD-40, TD-41)", () => {
  const source = (name: string) => readFileSync(`src/components/${name}.tsx`, "utf8");
  const times = (text: string, part: string) => text.split(part).length - 1;

  it("one list, one read, one write and one pressed button in the rebalance sheets", () => {
    const text = source("RebalanceSheet");
    for (const part of ['className="rb-opts"', "fetch(`/api/plan/rebalance?", 'send<T>("/api/plan/rebalance"', "setBusy(action)"]) {
      expect(times(text, part), part).toBe(1);
    }
  });

  it("both parked rows fold, leave and hand focus on through useParkedRow", () => {
    for (const name of ["ParkedRow", "ParkedTitleRow"]) {
      expect(source(name), name).toContain("useParkedRow(");
      expect(source(name), name).not.toMatch(/querySelectorAll|"Kept parked"|setBusy/);
    }
  });

  it("the dashboard's Also line marks through WatchMarkButton", () => {
    expect(source("WatchNow")).toContain("<WatchMarkButton ");
    expect(source("WatchNow")).not.toContain("markWatched");
  });
});
