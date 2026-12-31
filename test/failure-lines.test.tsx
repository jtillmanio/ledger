// @vitest-environment happy-dom
// Tasks 6.58 and 6.59 (TASK-347 AC-2, TASK-348 AC-2): five screens now share how they send a move or save a parked
// row, and each keeps its own words when that fails. Rendered whole, so what is held is what you read: the picker,
// *Place them*, an On deck row, and the parked review's book and title rows. Task 6.78 adds the watch and franchise writes.
import { act, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AddToFranchise from "../src/components/AddToFranchise";
import FranchiseEdit from "../src/components/FranchiseEdit";
import FranchiseTree from "../src/components/FranchiseTree";
import NewFranchise from "../src/components/NewFranchise";
import OnDeckRow from "../src/components/OnDeckRow";
import ParkedRow from "../src/components/ParkedRow";
import ParkedTitleRow from "../src/components/ParkedTitleRow";
import PlaceThem from "../src/components/PlaceThem";
import PlanPickerSheet from "../src/components/PlanPicker";
import { useRailDrag } from "../src/components/RailDrag";
import TitleStatus from "../src/components/TitleStatus";
import { UndoProvider } from "../src/components/Undo";
import WatchSearch from "../src/components/WatchSearch";
import type { RailBook } from "../src/lib/plan-rail";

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

/** The franchises there are: *Saga*, and one it can be nested under. */
const FRANCHISES = ["saga", "other"].map((id) => ({ id, name: id === "saga" ? "Saga" : "Other", parentId: null, parentName: null, titles: 1, nestable: true }));

/** An answer to a write: a status and its body, or no answer at all. */
type Failure = [status: number, body?: object] | "dropped";
const DROPPED = "dropped" as const;
const CLOSED: Failure = [409, { reason: "closed", error: "Q2 2027 opens 18 Mar." }];

let container: HTMLDivElement;
let root: Root;
/** What each write answers, by method, or by method and route. */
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
      if (url === "/api/watch/franchises") return Response.json({ franchises: FRANCHISES });
      const q = new URL(url, "http://x").searchParams;
      if (q.has("firstYear")) return Response.json({ years: Array.from({ length: 5 }, (_, i) => ({ year: period(String(Number(q.get("firstYear")) + i), null), quarters })) });
      if (q.has("unplaced")) return Response.json({ year: period(String(YEAR), null), quarters, books: [BOOK] });
      if (q.has("to")) return Response.json({ budget: { ...period(q.get("to")!, null) } });
      return Response.json({ book: { ...BOOK, status: "to_read", level: "someday", period: null, reread_period: null } });
    }
    sent.push(`${method} ${url}`);
    const answer = writes[`${method} ${url}`] ?? writes[method];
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
  it.each<[string, Failure]>([["a refusal", [404]], ["the quarter closed since", CLOSED], ["the server failed", [500]], ["the connection dropped", DROPPED]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await show(<OnDeckRow book={{ ...BOOK, pages: null, cover_url: null, ordinal: 1, reread: false } as never} period="2027-Q1" quarter="Q1 2027" />);
    await press("Plan Dune for Q1 2027");
    expect(sent).toEqual(["POST /api/plan"]);
    expect(text()).toContain("Couldn't plan Dune.");
    expect(text()).toContain("Retry");
  });
});

/** The plan rail's drag, on a block and the column it is dropped on: the whole rail needs a layout to drag in. */
function Rail() {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRailDrag(root, [{ period: "2027-Q2", quarter: 2, plannedWords: 0, capacity: 760_000 }]);
  const book: RailBook = { id: "b", title: "Dune", words: 188_000, estimated: false, period: "2027-Q1", genres: [], status: "to_read" };
  return (
    <div ref={root}>
      <button type="button" className="block" onPointerDown={(e) => drag.onPointerDown(e, book)}>Dune</button>
      <div className="qcol" data-period="2027-Q2" />
      {drag.layer}
    </div>
  );
}

describe("a drag on the plan rail", () => {
  it.each<[string, Failure, string]>([
    ["the book has moved", [404], "Couldn't move it."],
    ["the quarter closed since", CLOSED, "Q2 2027 opens 18 Mar."],
    ["the server failed", [500], "Couldn't move it."],
    ["the connection dropped", DROPPED, "Couldn't move it."],
  ])("%s", async (_name, failure, says) => {
    writes.POST = failure;
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await show(<Rail />);
    document.querySelector(".qcol")!.getBoundingClientRect = () => new DOMRect(100, 0, 100, 100);
    const point = (at: EventTarget, type: string, x: number) => act(async () => {
      at.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", clientX: x, clientY: 50 }));
    });
    await point(document.querySelector(".block")!, "pointerdown", 0);
    await point(window, "pointermove", 150);
    expect(document.querySelector(".dropdelta")!.textContent).toBe("Q2 +188k → 188k / 760k");
    await point(window, "pointerup", 150);
    expect(sent).toEqual(["POST /api/plan"]);
    expect(document.querySelector(".dropdelta")!.textContent).toBe(says);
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

// Task 6.78: `send` answers these writes. A 400, a 404 and a 409 keep the screen's words with the route's reason in
// them, or its own line when there is none; a 500 and a dropped connection say it couldn't, with Retry.
describe("a watch write", () => {
  it.each<[string, Failure, string]>([
    ["a reason", [400, { error: "watchedOn is a day" }], "That wasn't saved: watchedOn is a day."],
    ["no reason", [400], "That wasn't saved."],
    ["the title is gone", [404, { error: "no such title" }], "Dune: watched didn't save"],
    ["the server failed", [500, { error: "internal words" }], "Dune: watched didn't save"],
    ["the connection dropped", DROPPED, "Dune: watched didn't save"],
  ])("%s", async (_name, failure, says) => {
    writes.POST = failure;
    await show(<TitleStatus titleId="movie-1" kind="movie" name="Dune" status="to_watch" rating={null} watchedOn={null} seasons={[]} />);
    await press("Status of Dune");
    await press("Watched");
    expect(sent).toEqual(["POST /api/watch/status"]);
    expect(text()).toContain(says);
    expect(text()).not.toMatch(/internal words|no such title/);
    expect(text().includes("Retry")).toBe(!says.startsWith("That wasn't"));
  });
});

describe("a franchise write", () => {
  const PATCH = "PATCH /api/watch/franchises/saga";
  const POST = "POST /api/watch/franchises";
  const REASON = { error: "franchises nest one level" };
  const title = { franchiseId: "saga", id: "movie-1", kind: "movie", name: "Dune", year: 1984, poster: null, status: "to_watch", seasons: null, release: 1, chronology: null } as const;
  const RESULT = { id: "movie-1", tmdbId: 1, kind: "movie", name: "Dune", year: 1984, posterPath: null, genres: [], seasons: null, tracked: null };

  /** Each screen: how to reach its write, and what it says to a reason, to none, and when it couldn't. */
  const screens = {
    "Add to franchise": {
      route: PATCH, reason: "franchises nest one level", none: "Couldn't add it there.", failed: "Couldn't add Dune to Saga. Nothing changed.",
      go: async () => {
        await show(<AddToFranchise titleId="movie-1" name="Dune" />);
        await press("Add to franchise");
        await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector('input[type="radio"]')).not.toBeNull(); }, { timeout: 5000 });
        await act(async () => { document.querySelector<HTMLInputElement>('input[type="radio"]')!.click(); });
        await press("Add to Saga");
      },
    },
    "Part of": {
      route: PATCH, reason: "franchises nest one level", none: "That can't be changed.", failed: "Couldn't save that. Nothing changed.",
      go: async () => {
        await show(<FranchiseEdit franchiseId="saga" name="Saga" hasParent={false} hasChildren={false} />);
        const select = () => document.querySelector<HTMLSelectElement>(".fr-part select")!;
        await vi.waitFor(async () => { await act(async () => {}); expect(select().options).toHaveLength(2); });
        await act(async () => {
          select().value = "other";
          select().dispatchEvent(new Event("change", { bubbles: true }));
        });
      },
    },
    "Remove": {
      route: PATCH, reason: "Couldn't change Dune: franchises nest one level", none: "Couldn't change Dune. Nothing changed.", failed: "Couldn't change Dune. Nothing changed.",
      go: async () => {
        await show(<FranchiseTree franchiseId="saga" name="Saga" hasParent={false} own={[title]} series={[]} initialOrder="release" />);
        await press("Edit order");
        await press("Remove Dune from Saga");
      },
    },
    "New franchise": {
      route: POST, reason: "franchises nest one level", none: "That name can't be used.", failed: "Couldn't make Dune.",
      go: async () => {
        await show(<NewFranchise />);
        await press("+ New franchise");
        document.querySelector<HTMLInputElement>("#new-franchise-name")!.value = "Dune";
        await press("Create");
      },
    },
    "an add's offer": {
      route: POST, reason: "Couldn't join the Saga franchise: franchises nest one level.", none: "Couldn't join the Saga franchise: nothing changed.",
      failed: "Couldn't join the Saga franchise. Nothing changed.",
      go: async () => {
        writes["POST /api/watch/search"] = [200, { query: "Dune", status: "ok", imageBase: "", results: [RESULT] }];
        writes["POST /api/watch/titles"] = [200, { ok: true, titleId: "movie-1", name: "Dune", status: "to_watch", note: null, change: {}, offer: { kind: "join", name: "Saga" } }];
        await show(<WatchSearch initialQuery="Dune" />);
        await press("Search");
        await press("Add Dune (1984)");
        await press("Join the Saga franchise");
      },
    },
  };
  const cases = Object.entries(screens).flatMap(([name, screen]) => ([
    ["a reason", [400, REASON], screen.reason], ["no reason", [404], screen.none],
    ["the server failed", [500, { error: "internal words" }], screen.failed], ["the connection dropped", DROPPED, screen.failed],
  ] as [string, Failure, string][]).map(([why, failure, says]) => ({ name, why, failure, says, screen })));

  it.each(cases)("$name: $why", async ({ why, failure, says, screen }) => {
    writes[screen.route] = failure;
    await screen.go();
    expect(sent.at(-1)).toBe(screen.route);
    expect(text()).toContain(says);
    expect(text()).not.toContain("internal words");
    expect(text().includes("Retry"), "Retry").toBe(!why.endsWith("reason"));
  });

  it("an add's offer: TMDB is busy", async () => {
    writes[POST] = [429, { error: "internal words" }];
    await screens["an add's offer"].go();
    expect(text()).toContain("TMDB is busy. No franchise was made; try again in a moment.");
  });
});

it("an On deck row's Undo, refused, says the route's reason", async () => {
  writes = { POST: [200, { move: { bookId: "b" } }], DELETE: [409, { error: "The book has moved since." }] };
  await show(<OnDeckRow book={{ ...BOOK, pages: null, cover_url: null, ordinal: 1, reread: false } as never} period="2027-Q1" quarter="Q1 2027" />);
  await press("Plan Dune for Q1 2027");
  await press("Undo");
  expect(sent).toEqual(["POST /api/plan", "DELETE /api/plan"]);
  expect(text()).toContain("Couldn't undo Dune: planned for Q1 2027.The book has moved since.");
});
