// @vitest-environment happy-dom
// Task 2.8 and task 5.34, part 3 of 4 (TASK-211, D-210): *Place them*'s four quarter buttons as the sheet draws
// them from `GET /api/plan?unplaced=`. An open quarter carries its current total, and amber *over* when it is
// already past its capacity (task 2.8); a quarter not open yet is disabled and says the day it opens in place of
// its total, the reason tied by `aria-describedby`, and a press writes nothing. The browser half, in a year whose
// quarters are all closed, is test/e2e/place-them.spec.ts; the payload's days, test/plan-opens-payload.test.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlaceThem from "../src/components/PlaceThem";
import { UndoProvider } from "../src/components/Undo";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const YEAR = 2027;
const quarter = (n: number, plannedWords: number, opensOn: string | null) => ({
  period: `${YEAR}-Q${n}`, year: YEAR, quarter: n, capacity: 760_000, plannedWords, statedWords: plannedWords, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: plannedWords / 760_000, estimatedShare: 0, opensOn,
});
/** Q1 open and already over, Q2 open with room, Q3 and Q4 not open yet. */
const UNPLACED = {
  year: { ...quarter(0, 1_000_000, null), period: String(YEAR), quarter: null, capacity: 3_040_000 },
  quarters: [quarter(1, 800_000, null), quarter(2, 100_000, null), quarter(3, 0, `${YEAR}-06-17`), quarter(4, 0, `${YEAR}-09-17`)],
  books: [{ id: "big", title: "Place Biggest", author: "Ursula Fixture", words: 200_000, estimated: false }],
};
const MOVE = { bookId: "big", from: String(YEAR), to: `${YEAR}-Q2`, placed: true, prior: [] };

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === `/api/plan?unplaced=${YEAR}`) return Response.json(UNPLACED);
    if (url === "/api/plan" && init?.method === "POST") return Response.json({ ok: true, move: MOVE });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  await act(async () => { root.render(<UndoProvider><PlaceThem year={YEAR} /></UndoProvider>); });
  await act(async () => {
    container.querySelector<HTMLButtonElement>(`button[data-place-them="${YEAR}"]`)!.click();
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const button = (n: number) => document.querySelector<HTMLButtonElement>(`button.place-q[data-period="${YEAR}-Q${n}"]`)!;
const described = (el: Element) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  .map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
const posts = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/plan" && init?.method === "POST");

describe("Place them's quarter buttons", () => {
  it("an open quarter carries its total, and amber over when it is already past its capacity", () => {
    expect(button(1).getAttribute("aria-disabled")).toBeNull();
    expect(button(1).querySelector(".mono")?.textContent).toBe("800k");
    expect(button(1).querySelector(".bdg")?.className).toBe("bdg bl");
    expect(button(1).querySelector(".bdg")?.textContent).toBe("over");
    expect(button(2).querySelector(".mono")?.textContent).toBe("100k");
    expect(button(2).querySelector(".bdg")).toBeNull();
  });

  it("a quarter not open yet is disabled, says the day it opens in place of its total, and tied by aria-describedby (TASK-211)", () => {
    for (const [n, text] of [[3, "Opens 17 Jun"], [4, "Opens 17 Sep"]] as const) {
      expect(button(n).getAttribute("aria-disabled"), `Q${n}`).toBe("true");
      expect(button(n).querySelector(".place-opens")?.textContent, `Q${n}`).toBe(text);
      expect(described(button(n)), `Q${n}`).toBe(text);
      expect(button(n).querySelector(".mono, .bdg"), `Q${n}`).toBeNull();
    }
  });

  it("pressing a closed quarter writes nothing and keeps the book on offer; an open one places it", async () => {
    await act(async () => { button(3).click(); });
    expect(posts()).toHaveLength(0);
    expect(document.querySelector(".place-title")?.textContent).toBe("Place Biggest");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    await act(async () => { button(2).click(); });
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1].body as string)).toEqual({ bookId: "big", from: String(YEAR), to: `${YEAR}-Q2` });
  });
});
