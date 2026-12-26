// @vitest-environment happy-dom
// Tasks 6.58 and 6.59 (TASK-347 AC-2, TASK-348 AC-2): five screens now share how they send a move or save a parked
// row, and each keeps its own words when that fails. Rendered whole, so what is held is what you read: the picker,
// *Place them*, an On deck row, and the parked review's book and title rows.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OnDeckRow from "../src/components/OnDeckRow";
import ParkedRow from "../src/components/ParkedRow";
import ParkedTitleRow from "../src/components/ParkedTitleRow";
import PlaceThem from "../src/components/PlaceThem";
import PlanPickerSheet from "../src/components/PlanPicker";
import { UndoProvider } from "../src/components/Undo";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const YEAR = 2027;
const period = (p: string, quarter: number | null) => ({
  period: p, year: YEAR, quarter, capacity: 760_000, plannedWords: 100_000, statedWords: 100_000, estimatedWords: 0,
  books: 1, readBooks: 0, unknownBooks: 0, load: 0.1, estimatedShare: 0, opensOn: null, over: null,
});
const quarters = [1, 2, 3, 4].map((q) => period(`${YEAR}-Q${q}`, q));
const BOOK = {
  id: "b", title: "Dune", author: "Frank Herbert", universe: null, series: null, series_position: null,
  author_id: null, series_id: null, universe_id: null, words: 188_000, estimated: false,
};

/** An answer to a write: a status and its body, or no answer at all. */
type Failure = [status: number, body?: object] | "dropped";
const DROPPED = "dropped" as const;
const CLOSED: Failure = [409, { reason: "closed", error: "Q2 2027 opens 18 Mar." }];

let container: HTMLDivElement;
let root: Root;
/** What each write answers, by method. */
let writes: Record<string, Failure>;
let sent: string[];

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  writes = {};
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      const q = new URL(url, "http://x").searchParams;
      if (q.has("firstYear")) return Response.json({ years: Array.from({ length: 5 }, (_, i) => ({ year: period(String(Number(q.get("firstYear")) + i), null), quarters })) });
      if (q.has("unplaced")) return Response.json({ year: period(String(YEAR), null), quarters, books: [BOOK] });
      if (q.has("to")) return Response.json({ budget: { ...period(q.get("to")!, null) } });
      return Response.json({ book: { ...BOOK, status: "to_read", level: "someday", period: null, reread_period: null } });
    }
    sent.push(`${method} ${url}`);
    const answer = writes[method];
    if (answer === undefined) throw new Error(`unexpected ${method} ${url}`);
    if (answer === "dropped") throw new TypeError("Failed to fetch");
    return Response.json(answer[1] ?? {}, { status: answer[0] });
  }));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const show = (what: ReactNode) => act(async () => { root.render(<UndoProvider>{what}</UndoProvider>); });
/** Presses the button whose words or name start with `name`, once it is there. */
async function press(name: string) {
  const find = () => [...document.querySelectorAll("button")]
    .find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim().startsWith(name));
  await vi.waitFor(async () => { await act(async () => {}); expect(find(), `button ${name}`).toBeTruthy(); }, { timeout: 5000 });
  await act(async () => { find()!.click(); });
}
const text = () => document.body.textContent ?? "";
/** The line a sheet says a failed save in. */
const alert = () => document.querySelector('[role="alert"]')?.textContent ?? "";

describe("the picker (Plan for…)", () => {
  it.each<[string, Failure, string]>([
    ["the book has moved", [404], "That book has moved. Close this and try again."],
    ["the quarter closed since", CLOSED, "Q2 2027 opens 18 Mar."],
    ["another refusal", [409, { error: "internal words" }], "Couldn't move it."],
    ["the server failed", [500], "Couldn't move it."],
    ["the connection dropped", DROPPED, "Couldn't move it."],
  ])("%s", async (_name, failure, says) => {
    writes.POST = failure;
    await show(<PlanPickerSheet bookId="b" title="Dune" opener={null} onClose={() => {}} />);
    await press("On deck");
    await press("Move to On deck");
    expect(sent).toEqual(["POST /api/plan"]);
    expect(alert()).toContain(says);
    expect(text()).not.toContain("internal words");
  });
});

describe("Place them", () => {
  it.each<[string, Failure, string]>([
    ["the book has moved", [404], "That book has moved since. Skip it, or close and open this again."],
    ["the quarter closed since", CLOSED, "Q2 2027 opens 18 Mar."],
    ["the server failed", [500], "Couldn't place it."],
    ["the connection dropped", DROPPED, "Couldn't place it."],
  ])("%s", async (_name, failure, says) => {
    writes.POST = failure;
    await show(<PlaceThem year={YEAR} />);
    await press("Place them");
    await vi.waitFor(() => expect(document.querySelector("button.place-q")).not.toBeNull());
    await act(async () => { document.querySelector<HTMLButtonElement>("button.place-q")!.click(); });
    expect(sent).toEqual(["POST /api/plan"]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(says);
    // The book is still the one on offer.
    expect(document.querySelector(".place-title")?.textContent).toBe("Dune");
  });
});

describe("an On deck row", () => {
  it.each<[string, Failure]>([["a refusal", [404]], ["the quarter closed since", CLOSED], ["the connection dropped", DROPPED]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await show(<OnDeckRow book={{ ...BOOK, pages: null, cover_url: null, ordinal: 1, reread: false } as never} period="2027-Q1" quarter="Q1 2027" />);
    await press("Plan Dune for Q1 2027");
    expect(sent).toEqual(["POST /api/plan"]);
    expect(text()).toContain("Couldn't plan Dune.");
    expect(text()).toContain("Retry");
  });
});

describe("the parked review's book row", () => {
  const row = (midRead: boolean) => show(<ParkedRow book={BOOK} midRead={midRead}>Dune</ParkedRow>);
  const problem = () => document.querySelector(".parked-problem")?.textContent;

  it.each<[string, Failure, string]>([
    ["a reason", [400, { error: "it changed elsewhere" }], "Not saved: it changed elsewhere."],
    ["no reason", [400], "Not saved: the server refused it."],
    ["the server failed", [500], "Couldn't save that."],
    ["the connection dropped", DROPPED, "Couldn't save that."],
  ])("Unlisted and Pick it back up: %s", async (_name, failure, says) => {
    writes.POST = failure;
    await row(true);
    for (const verb of ["Unlisted: Dune", "Pick it back up: Dune"]) {
      await press(verb);
      expect(problem(), verb).toBe(says);
    }
    expect(sent).toEqual(["POST /api/progress/book", "POST /api/progress/book"]);
  });

  it.each<[string, Failure, string]>([
    ["the book is gone", [409], "That book is no longer in your library."],
    ["the server failed", [500], "Couldn't plan it."],
    ["the connection dropped", DROPPED, "Couldn't plan it."],
  ])("Plan…: %s", async (_name, failure, says) => {
    writes.POST = failure;
    await row(false);
    await press("Plan Dune");
    await press("On deck");
    await press("Add to On deck");
    expect(sent).toEqual(["POST /api/books/bulk"]);
    expect(alert()).toContain(says);
  });
});

describe("the parked review's title row", () => {
  const row = () => show(<ParkedTitleRow title={{ id: "movie-1", kind: "movie", name: "Arrival", midWay: false }}>Arrival</ParkedTitleRow>);
  const problem = () => document.querySelector(".parked-problem")?.textContent;

  it.each<[string, Failure, string]>([
    ["a reason", [400, { error: "it isn't parked" }], "Not saved: it isn't parked."],
    ["no reason", [404], "Not saved."],
    ["the server failed", [500], "Couldn't save that."],
    ["the connection dropped", DROPPED, "Couldn't save that."],
  ])("%s", async (_name, failure, says) => {
    writes.POST = failure;
    await row();
    for (const verb of ["To watch: Arrival", "Off the watchlist: Arrival"]) {
      await press(verb);
      expect(problem(), verb).toBe(says);
    }
    expect(sent).toEqual(["POST /api/watch/status", "POST /api/parked/watch"]);
  });

  it("an Undo refused because it changed since says it couldn't, and the row stays gone", async () => {
    writes = { POST: [200, { change: {} }], DELETE: [409] };
    await row();
    await press("To watch: Arrival");
    expect(document.querySelector(".parked-row")).toBeNull();
    await press("Undo");
    expect(sent).toEqual(["POST /api/watch/status", "DELETE /api/watch/status"]);
    expect(text()).toContain("Couldn't undo Back to watch.");
    expect(document.querySelector(".parked-row")).toBeNull();
  });
});
