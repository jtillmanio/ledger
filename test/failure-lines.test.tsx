// @vitest-environment happy-dom
// Tasks 6.58 and 6.59 (TASK-347 AC-2, TASK-348 AC-2): five screens now share how they send a move or save a parked
// row, and each keeps its own words when that fails. Rendered whole, so what is held is what you read: the picker,
// *Place them*, an On deck row, and the parked review's book and title rows. Task 6.78 adds the watch, franchise and
// books writes; the add and paste screens keep theirs in their own files.
import { act, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AddIssues from "../src/components/AddIssues";
import AddToFranchise from "../src/components/AddToFranchise";
import AddToTitleShelf from "../src/components/AddToTitleShelf";
import AllReads, { AddPastRead } from "../src/components/AllReads";
import BookName from "../src/components/BookName";
import BookNote from "../src/components/BookNote";
import BookPosition from "../src/components/BookPosition";
import BookShelves from "../src/components/BookShelves";
import BookStatus from "../src/components/BookStatus";
import CalibreDecide from "../src/components/CalibreDecide";
import Capture from "../src/components/Capture";
import CheckNewSeasons from "../src/components/CheckNewSeasons";
import FranchiseEdit from "../src/components/FranchiseEdit";
import FranchiseTree from "../src/components/FranchiseTree";
import GotIt from "../src/components/GotIt";
import HardcoverDate from "../src/components/HardcoverDate";
import RunSpine from "../src/components/IssueRow";
import { IssueRecord } from "../src/components/IssueRecord";
import IssueSearch from "../src/components/IssueSearch";
import MusicSearch from "../src/components/MusicSearch";
import NewFranchise from "../src/components/NewFranchise";
import NewShelf from "../src/components/NewShelf";
import OnDeckRow from "../src/components/OnDeckRow";
import OwnedToggles from "../src/components/OwnedToggles";
import PaceSettings from "../src/components/PaceSettings";
import ParkedDone from "../src/components/ParkedDone";
import ParkedReviewSetting from "../src/components/ParkedReviewSetting";
import ParkedRow from "../src/components/ParkedRow";
import ParkedTitleRow from "../src/components/ParkedTitleRow";
import PersonOtherWork from "../src/components/PersonOtherWork";
import PlaceThem from "../src/components/PlaceThem";
import PlanOpensSetting from "../src/components/PlanOpensSetting";
import PlanPickerSheet from "../src/components/PlanPicker";
import QuarterPaceLine from "../src/components/QuarterPaceLine";
import QueueButton from "../src/components/QueueButton";
import { useRailDrag } from "../src/components/RailDrag";
import { RankSorterProvider, useRankSorter, type RankOpen } from "../src/components/RankSorter";
import { ShelfDescription, ShelfHeading } from "../src/components/ShelfBooks";
import StartedSeriesReview from "../src/components/StartedSeries";
import TitleStatus from "../src/components/TitleStatus";
import TopBooks, { type TopRow } from "../src/components/TopBooks";
import { UndoProvider, useUndo, type OfferChip } from "../src/components/Undo";
import WatchMarkButton from "../src/components/WatchMarkButton";
import WatchSearch from "../src/components/WatchSearch";
import { PutBack, ViewsRow, WatchViewsProvider } from "../src/components/WatchViews";
import WhereToWatch, { RefreshWhereToWatch } from "../src/components/WhereToWatch";
import YearDecision from "../src/components/YearDecision";
import type { IssuePlacement } from "../src/db/comics-queries";
import { deckChip, offerChips } from "../src/lib/follow-offer";
import { EMPTY_NOTE } from "../src/lib/inbox";
import type { RailBook } from "../src/lib/plan-rail";
import { nowMark } from "../src/lib/watch-mark";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }));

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

/** An answer to a write: a status and its body (a string is sent as it is), or no answer at all. */
type Failure = [status: number, body?: object | string] | "dropped";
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
  const respond = (answer: Failure) => {
    if (answer === "dropped") throw new TypeError("Failed to fetch");
    if (typeof answer[1] === "string") return new Response(answer[1], { status: answer[0] });
    return Response.json(answer[1] ?? {}, { status: answer[0] });
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      if (writes[`GET ${url}`]) return respond(writes[`GET ${url}`]);
      if (url === "/api/shelves") return Response.json({ shelves: [{ id: "s", name: "Epics" }] });
      if (url === "/api/watch/franchises") return Response.json({ franchises: FRANCHISES });
      if (url === "/api/watch/shelves") return Response.json({ shelves: [] });
      if (url.startsWith("/api/watch/person/")) return Response.json({ status: "ok", imageBase: "", results: [OTHER] });
      const q = new URL(url, "http://x").searchParams;
      if (q.has("firstYear")) return Response.json({ years: Array.from({ length: 5 }, (_, i) => ({ year: period(String(Number(q.get("firstYear")) + i), null), quarters })) });
      if (q.has("unplaced")) return Response.json({ year: period(String(YEAR), null), quarters, books: [BOOK] });
      if (q.has("to")) return Response.json({ budget: { ...period(q.get("to")!, null) } });
      return Response.json({ book: { ...BOOK, status: "to_read", level: "someday", period: null, reread_period: null } });
    }
    sent.push(`${method} ${url}`);
    // Add issues asks the catalog on the route it writes to: its dry run is answered apart.
    const dry = String(init?.body).includes('"dryRun":true');
    const answer = dry ? writes.dryRun : writes[`${method} ${url}`] ?? writes[method];
    if (answer === undefined) throw new Error(`unexpected ${method} ${url}`);
    return respond(answer);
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

describe("a settled decision's own Undo", () => {
  const decisions: [string, () => ReactNode][] = [
    ["a stretch year", () => <YearDecision year={YEAR} state="settled" plannedWords={900_000} capacity={760_000} acceptedAt="2027-01-02" acceptedTotal={900_000} />],
    ["a kept quarter", () => <QuarterPaceLine pace={{ period: "2027-Q1", left: 172_000, fits: 98_000, warn: true, kept: true }} />],
  ];
  const failures: [string, Failure][] = [["a 409", [409, { error: "internal words" }]], ["the server failed", [500]], ["the connection dropped", DROPPED]];
  it.each(decisions.flatMap(([name, what]) => failures.map(([why, failure]) => ({ name, why, what, failure }))))(
    "$name: $why", async ({ what, failure }) => {
      writes.DELETE = failure;
      await show(what());
      await press("Undo");
      expect(sent).toEqual(["DELETE /api/plan/rebalance"]);
      expect(alert()).toBe("× Couldn't undo it.");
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
    ["another refusal", [400, { error: "internal words" }], "Couldn't plan it."],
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

// Task 6.78, the watch, comics and shell part: each screen keeps its words for a refusal, a 500 and a dropped
// connection, and an Undo the route refuses says the reason only where it did before.

/** The route's own words for a refused Undo. */
const REFUSED = "It has changed since.";
const SERVER: Failure = [500, { error: "internal words" }];
/** A refusal, a server error and no answer: what gets a screen's one *couldn't* line. */
const COULDNT: [string, Failure][] = [["a refusal", [404]], ["the server failed", SERVER], ["the connection dropped", DROPPED]];
const OTHER = { id: "movie-2", tmdbId: 2, kind: "movie", name: "Dune", year: 1984, posterPath: null, role: "director" };
const FOUND = { id: "movie-1", tmdbId: 1, kind: "movie", name: "Dune", year: 1984, posterPath: null, genres: [], seasons: null, tracked: null };
const ARTIST = { mbid: "m1", name: "Genesis", disambiguation: "band", area: null, beginYear: null, followed: null };
const FOLLOWED = {
  ok: true, artistId: "a1", name: "Genesis", disambiguation: "band", created: true, state: "want", releaseTypes: ["studio"],
  albums: [{ id: "al1", title: "Foxtrot", releaseType: "studio", releaseYear: 1972, status: "to_listen" }], note: null,
  change: { artistId: "a1", before: null },
};
const ISSUE = {
  id: "i1", placement_id: 1, sequence: 1, label: "Thor (1966) #1", type: "core", notes: null, completed: false,
  read_elsewhere: [], read_elsewhere_when: null,
};
const VIEW = { id: "v1", name: "Sci-fi" };

const says = (words: string) => vi.waitFor(async () => {
  await act(async () => {});
  expect(text()).toContain(words);
}, { timeout: 5000 });
/** The words of one element, once it has them. */
const reads = (selector: string, words: string) => vi.waitFor(async () => {
  await act(async () => {});
  expect(document.querySelector(selector)?.textContent).toContain(words);
}, { timeout: 5000 });
async function fill(selector: string, value: string) {
  await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector(selector)).not.toBeNull(); }, { timeout: 5000 });
  const el = document.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const click = (selector: string) => act(async () => { document.querySelector<HTMLButtonElement>(selector)!.click(); });
const media = () => vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));

const screen = {
  shelf: async () => {
    await show(<AddToTitleShelf titleIds={["movie-1"]} />);
    await press("Add this one to a shelf…");
    await fill(".shelf-picker input.txt", "Epics");
    await press("Add 1 to Epics");
  },
  person: async () => {
    await show(<PersonOtherWork personId="p" name="Nolan" />);
    await press("Find their other work");
    await press("Add Dune (1984)");
  },
  watchSearch: async (results: object[]) => {
    writes["POST /api/watch/search"] = [200, { query: "Dune", status: "ok", imageBase: "", results }];
    await show(<WatchSearch initialQuery="Dune" />);
    await press("Search");
  },
  musicSearch: async (artists: object[]) => {
    writes["POST /api/music/search"] = [200, { query: "Genesis", status: "ok", artists }];
    await show(<MusicSearch initialQuery="Genesis" />);
    await press("Search");
  },
  follow: async () => {
    await screen.musicSearch([ARTIST]);
    await press("Add Genesis (band)");
  },
  addIssues: async () => {
    await show(<AddIssues initial={{ run: { id: "thor", title: "Thor" }, placements: [] }}
      knownSeries={[{ title: "Thor", years: [1966] }]} runs={[{ id: "thor", title: "Thor" }]} />);
    await press("Type it");
    await fill("textarea", "Thor #400");
  },
  confirmIssues: async () => {
    writes.dryRun = [200, { matches: [] }];
    await screen.addIssues();
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(sent).toContain("POST /api/runs/thor/issues");
      expect(document.querySelector(".review-status")?.textContent).toBe("");
    }, { timeout: 5000 });
    await press("Add 1 issue");
  },
  spine: async (completed = false) => {
    media();
    await show(<RunSpine runId="r" title="Thor" issues={[{ ...ISSUE, completed }] as never} />);
  },
  range: async () => {
    media();
    await show(<RunSpine runId="r" title="Thor" issues={[ISSUE, { ...ISSUE, id: "i2", placement_id: 2, sequence: 2, label: "Thor (1966) #2" }] as never} />);
    await press("More for Thor (1966) #2");
    await press("Mark everything through here");
    await click('[role="dialog"] .btnrow .btn:not(.sec)');
  },
  markWatched: async () => {
    await show(<WatchMarkButton mark={nowMark({ kind: "movie", id: "movie-1", name: "Dune", season_id: null, season_number: null })} />);
    await press("Mark watched");
  },
  putBack: async () => {
    await show(<WatchViewsProvider views={[VIEW]} current={VIEW}><PutBack titleId="movie-1" name="Dune" /></WatchViewsProvider>);
    await press("Put back, Dune");
  },
  views: () => show(<ViewsRow views={[VIEW]} current={VIEW} filter={{}} filtered={false} />),
  capture: async () => {
    await show(<Capture />);
    await fill("textarea", "Priest's Black Panther");
    await press("Save");
  },
};

describe("Add to a shelf", () => {
  const LINE = "Couldn't add to the shelf. Nothing changed.";
  it("a name in use says the reason in the sheet", async () => {
    writes.POST = [409, { reason: "taken", error: "A shelf is called Epics already." }];
    await screen.shelf();
    await reads('[role="alert"]', "A shelf is called Epics already.");
    expect(text()).not.toContain(LINE);
  });

  it.each<[string, Failure]>([...COULDNT, ["another 409", [409, { error: "internal words" }]]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await screen.shelf();
    await says(LINE);
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
  });
});

describe("Check for new seasons", () => {
  it.each<[string, Failure, string]>([
    ["TMDB's rate", [429, { retryIn: 7 }], "TMDB asked us to slow down. Try again in 7 s."],
    ["no key", [503], "New seasons can't be checked: no TMDB key is set."],
    ["TMDB failed", [502], "TMDB didn't answer. Try again."],
    ["a refusal", [404], "TMDB didn't answer. Try again."],
    ["the server failed", SERVER, "TMDB didn't answer. Try again."],
    ["the connection dropped", DROPPED, "Couldn't reach the Ledger. Try again."],
  ])("%s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<CheckNewSeasons shows={1} checkedAt={null} now="2027-01-02T12:00:00Z" />);
    await press("Check now");
    await reads(".seasons-msg", line);
  });
});

describe("Where to watch", () => {
  const cases: [string, Failure, string][] = [
    ["TMDB's rate", [429, { retryIn: 7 }], "TMDB asked us to slow down. Try again in 7 s."],
    ["no such title", [404], "TMDB doesn't know this title."],
    ["no key", [503], "Where to watch can't be checked: no TMDB key is set."],
    ["TMDB failed", [502], "TMDB didn't answer. Try again."],
    ["another refusal", [400], "TMDB didn't answer. Try again."],
    ["the server failed", SERVER, "TMDB didn't answer. Try again."],
    ["the connection dropped", DROPPED, "Couldn't reach the Ledger. Try again."],
  ];
  it.each(cases)("the title's row: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<WhereToWatch titleId="movie-1" name="Dune" snapshot={{ checked_at: null, providers: [] }} now="2027-01-02T12:00:00Z" />);
    await press("Check where to watch");
    await reads(".where-msg", line);
  });

  it.each(cases)("the list's refresh: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<RefreshWhereToWatch titleIds={["movie-1"]} />);
    await press("Refresh where to watch");
    await reads(".where-msg", line);
  });
});

describe("an add from a person's page or watch search", () => {
  const adds = {
    "a person's other work": () => screen.person(),
    "watch search": async () => {
      await screen.watchSearch([FOUND]);
      await press("Add Dune (1984)");
    },
  };
  const cases = Object.entries(adds).flatMap(([name, go]) => ([
    ["TMDB is busy", [429], "TMDB is busy. Nothing was added; try again in a moment."],
    ...COULDNT.map(([why, failure]) => [why, failure, "Couldn't add Dune. Nothing was added."]),
  ] as [string, Failure, string][]).map(([why, failure, line]) => ({ name, why, failure, line, go })));

  it.each(cases)("$name: $why", async ({ failure, line, go }) => {
    writes["POST /api/watch/titles"] = failure;
    await go();
    await says(line);
    expect(text()).toContain("Retry");
  });
});

describe("the two searches", () => {
  const busy = (who: string) => `${who} is busy. Retrying in 5s.`;
  const failed = (who: string) => `${who} didn’t answer. Nothing was added.`;
  const unset = (who: string) => `${who} isn’t set up. Nothing was added.`;
  const cases: [string, Failure, (who: string) => string][] = [
    ["rate limited", [429, { status: "rate_limited", retryIn: 5 }], busy],
    ["it failed", [502, { status: "error", reason: "failed" }], failed],
    ["no key", [503, { status: "error", reason: "unconfigured" }], unset],
    ["a gateway's error page", [502, "<html>Bad gateway</html>"], failed],
    ["a refusal", [400], failed],
    ["the server failed", SERVER, failed],
    ["the connection dropped", DROPPED, failed],
  ];
  it.each(cases)("watch: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<WatchSearch initialQuery="Dune" />);
    await press("Search");
    await says(line("TMDB"));
  });

  it.each(cases)("music: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<MusicSearch initialQuery="Genesis" />);
    await press("Search");
    await says(line("MusicBrainz"));
  });

  it.each<[string, Failure]>([["a refusal", [400]], ["the server failed", SERVER], ["the connection dropped", DROPPED]])("Save to inbox: %s", async (_name, failure) => {
    writes["POST /api/inbox"] = failure;
    await screen.watchSearch([]);
    await press("Save to inbox");
    await says("Couldn’t save it. Try again.");
    act(() => root.unmount());
    root = createRoot(container);
    await screen.musicSearch([]);
    await press("Save to inbox");
    await says("Couldn’t save it. Try again.");
    expect(sent.filter((s) => s === "POST /api/inbox")).toHaveLength(2);
  });
});

describe("a music write", () => {
  const cases = (failed: string, nothing: string): [string, Failure, string][] => [
    ["MusicBrainz is busy", [429], `MusicBrainz is busy. ${nothing}; try again in a moment.`],
    ...COULDNT.map(([why, failure]): [string, Failure, string] => [why, failure, `${failed}. ${nothing}.`]),
  ];
  it.each(cases("Couldn't add Genesis", "Nothing was added"))("Add: %s", async (_name, failure, line) => {
    writes["POST /api/music/artists"] = failure;
    await screen.follow();
    await says(line);
    expect(text()).toContain("Retry");
  });

  it.each(cases("Couldn't open Genesis", "Nothing changed"))("Open: %s", async (_name, failure, line) => {
    writes["POST /api/music/artists"] = failure;
    await screen.musicSearch([{ ...ARTIST, followed: { artistId: "a1", state: "want" } }]);
    await press("Open Genesis (band)");
    await says(line);
  });

  it.each(cases("Couldn't change what you keep of Genesis", "Nothing changed"))("a chip: %s", async (_name, failure, line) => {
    writes["POST /api/music/artists"] = [200, FOLLOWED];
    await screen.follow();
    await says("Following Genesis");
    writes["POST /api/music/artists"] = failure;
    await press("EPs");
    await says(line);
  });

  it.each<[string, Failure]>([...COULDNT, ["a 409", [409, { error: "internal words" }]]])("Not for me: %s", async (_name, failure) => {
    writes["POST /api/music/artists"] = [200, FOLLOWED];
    writes["POST /api/music/not-for-me"] = failure;
    await screen.follow();
    await press("Not for me: Foxtrot");
    await says("Couldn't take Foxtrot off. Nothing changed.");
    expect(text()).not.toContain("internal words");
  });
});

describe("a comics write", () => {
  it.each<[string, Failure]>([["a 400", [400, { error: "internal words" }]], ...COULDNT])("a mark: %s", async (_name, failure) => {
    writes.POST = failure;
    await screen.spine();
    await click("button.chk");
    await says("That didn't save");
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
    expect(document.querySelector("button.chk")!.getAttribute("aria-pressed")).toBe("false");
  });

  // One array for every render: a new one would read as fresh data and reset the rows.
  const RECORD: IssuePlacement[] = [{
    placement_id: 1, run_id: "r", run_title: "Run", sequence: 1, run_total: 1, completed: false, read_when: null, this_run: false,
  }];
  it.each<[string, Failure]>([["a 400", [400, { error: "internal words" }]], ...COULDNT])("a mark from the issue sheet: %s", async (_name, failure) => {
    writes.POST = failure;
    await show(<IssueRecord heading="h2" label="#1" placements={RECORD} />);
    await press("Mark read");
    await says("That didn't save");
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
    // The button is back as it was, by its words and its name.
    const toggle = document.querySelector(".irec-toggle")!;
    expect(toggle.textContent).toBe("○ Mark read");
    expect(toggle.getAttribute("aria-label")).toBe("Mark read in Run, issue 1 of 1");
  });

  it("a mark's Undo, refused with a reason, says only that it couldn't, and the row stays read", async () => {
    writes.POST = [200, { ok: true, prior: null }];
    await screen.spine();
    await click("button.chk");
    await says("#1 read");
    writes.POST = [409, { error: "internal words" }];
    await press("Undo");
    await says("Couldn't undo");
    expect(text()).not.toContain("internal words");
    expect(document.querySelector("button.chk")!.getAttribute("aria-pressed")).toBe("true");
  });

  it.each<[string, Failure]>([["a 400", [400, { error: "internal words" }]], ...COULDNT])("a range: %s", async (_name, failure) => {
    writes.POST = failure;
    await screen.range();
    await reads('[role="dialog"] [role="alert"]', "That didn't save. Check your connection and try again.");
    expect(text()).not.toContain("internal words");
  });

  it("a range's Undo, refused with a reason, says only that it couldn't, and the rows stay read", async () => {
    writes = { POST: [200, { inserted: [1, 2], skipped: 0 }], DELETE: [409, { error: "internal words" }] };
    await screen.range();
    await says("2 issues marked read");
    await press("Undo");
    await says("Couldn't undo");
    expect(text()).not.toContain("internal words");
    expect([...document.querySelectorAll("button.chk")].map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true"]);
  });

  it.each<[string, Failure]>([["a 400", [400]], ...COULDNT])("Change date: %s", async (_name, failure) => {
    writes.PATCH = failure;
    await screen.spine(true);
    await press("More for Thor (1966) #1");
    await press("Change date");
    await press("Save");
    await reads('[role="dialog"] [role="alert"]', "That didn't save. Check your connection and try again.");
  });

  it("Change date's Undo, refused with a reason, says only that it couldn't", async () => {
    writes.PATCH = [200, { ok: true, prior: null }];
    await screen.spine(true);
    await press("More for Thor (1966) #1");
    await press("Change date");
    await press("Save");
    await says("#1 read");
    writes.POST = [409, { error: "internal words" }];
    await press("Undo");
    await says("Couldn't undo");
    expect(text()).not.toContain("internal words");
  });

  it.each<[string, Failure]>([...COULDNT, ["a 409", [409, { error: "internal words" }]]])("Up next: %s", async (_name, failure) => {
    writes.POST = failure;
    await show(<QueueButton runId="r" title="Thor" ordinal={null} />);
    await press("Add Thor to Up next");
    await says("Couldn't add Thor to Up next.");
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
  });

  it.each<[string, Failure]>([["a 400", [400]], ...COULDNT])("Add issues, the check: %s", async (_name, failure) => {
    writes.dryRun = failure;
    await screen.addIssues();
    await says("Couldn't check your catalog. Your lines are still here.");
  });

  it.each<[string, Failure]>([["a 400", [400]], ...COULDNT])("Add issues, the confirm: %s", async (_name, failure) => {
    writes.POST = failure;
    await screen.confirmIssues();
    await says("Couldn't add them. Your lines are still here.");
  });

  it.each<[string, Failure]>([["a 400", [400]], ...COULDNT])("issue search: %s", async (_name, failure) => {
    writes.POST = failure;
    await show(<IssueSearch runId="thor" staged={new Set()} placed={new Set()} onToggle={() => {}} onAnswer={() => {}} onTypeInstead={() => {}} />);
    await fill("#issue-q", "thor 1");
    await press("Search");
    await says("Metron didn't respond.");
  });
});

describe("a watch view", () => {
  const taken: Failure = [409, { error: "A view is called that already." }];
  const make = async () => {
    await show(<ViewsRow views={[]} current={null} filter={{}} filtered={false} />);
    await press("+ New view");
    await fill(".view-name input", "Epics");
    await click('.view-name button[type="submit"]');
  };
  const rename = async () => {
    await screen.views();
    await press("Options for Sci-fi");
    await press("Rename…");
    await fill(".view-name input", "Epics");
    await click('.view-name button[type="submit"]');
  };

  it.each<[string, () => Promise<void>]>([["make", make], ["rename", rename]])("%s: a name in use says the reason under the field", async (_name, go) => {
    writes = { POST: taken, PATCH: taken };
    await go();
    await reads('.view-name [role="alert"]', "A view is called that already.");
  });

  it.each<[string, () => Promise<void>, string]>([["make", make, "Couldn't make Epics."], ["rename", rename, "Couldn't rename Sci-fi."]])(
    "%s: refused with no reason, its own line and no request named", async (_name, go, line) => {
      writes = { POST: [409], PATCH: [409] };
      await go();
      await says(line);
      expect(text()).not.toContain("/api/watch/views");
    });

  const remove = async () => {
    await screen.views();
    await press("Options for Sci-fi");
    await press("Delete view");
  };
  const writesOf: [string, () => Promise<void>, string][] = [
    ["make", make, "Couldn't make Epics."],
    ["rename", rename, "Couldn't rename Sci-fi."],
    ["delete", remove, "Couldn't delete Sci-fi."],
    ["a title", screen.putBack, "Couldn't put Dune back."],
  ];
  const failures: [string, Failure][] = [["a refusal", [404, { error: "no such view" }]], ["the server failed", SERVER], ["the connection dropped", DROPPED]];

  it.each(writesOf.flatMap(([name, go, line]) => failures.map(([why, failure]) => ({ name, why, failure, go, line }))))(
    "$name: $why", async ({ failure, go, line }) => {
      writes = { POST: failure, PATCH: failure, DELETE: failure };
      await go();
      await says(line);
      expect(text()).toContain("Retry");
      expect(text()).not.toContain("no such view");
    });
});

describe("a watch mark", () => {
  it.each<[string, Failure]>([["a 400", [400]], ...COULDNT, ["a 409", [409, { error: "internal words" }]]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await screen.markWatched();
    await says("Dune watched didn't save");
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
  });
});

describe("the shell", () => {
  it.each<[string, Failure, string, string]>([
    ["a reason", [400, { error: "that is too long" }], ".field-err", "that is too long"],
    ["no reason", [400], ".field-err", EMPTY_NOTE],
    ["another refusal", [409, { error: "internal words" }], ".capture-failed", "Couldn't save it. Your note is still here."],
    ["the server failed", SERVER, ".capture-failed", "Couldn't save it. Your note is still here."],
    ["the connection dropped", DROPPED, ".capture-failed", "Couldn't save it. Your note is still here."],
  ])("Capture: %s", async (_name, failure, where, line) => {
    writes.POST = failure;
    await screen.capture();
    await reads(where, line);
    expect(document.querySelector("textarea")!.value).toBe("Priest's Black Panther");
  });

  it.each(COULDNT)("the parked review's end: %s", async (_name, failure) => {
    writes.POST = failure;
    await show(<ParkedDone parked={2} />);
    await press("Done reviewing");
    await says("Couldn't record the review.");
  });

  it.each<[string, Failure]>([["a 400", [400]], ["the server failed", SERVER], ["the connection dropped", DROPPED]])("the parked cadence and reading pace: %s", async (_name, failure) => {
    writes.PATCH = failure;
    await show(<ParkedReviewSetting initial="quarterly" />);
    await press("Monthly");
    await says("Couldn't save Review parked items. It's back to what it was.");
    expect([...document.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent)).toEqual(["Quarterly"]);
    act(() => root.unmount());
    root = createRoot(container);
    await show(<PaceSettings initial={{ minutesPerDay: 45, wordsPerMinute: 185, wordsPerPage: 275 }} year={YEAR} />);
    await press("Increase minutes a day");
    await says("Couldn't save your reading pace");
    expect(document.querySelector("output")!.textContent).toBe("45");
  });

  it("a setting's Undo, refused with a reason, says only that it couldn't", async () => {
    writes.PATCH = [200, {}];
    await show(<PlanOpensSetting initial={5} />);
    await press("Increase weeks before the next quarter");
    await says("Undo");
    writes.PATCH = [409, { error: "internal words" }];
    await press("Undo");
    await says("Couldn't undo");
    expect(text()).not.toContain("internal words");
    expect(document.querySelector("output")!.textContent).toBe("6");
  });
});

describe("an Undo refused says the route's reason", () => {
  const refusal: Failure = [409, { error: REFUSED }];
  const CHANGE = [200, { ok: true, change: {} }] as Failure;
  it.each<[string, () => Promise<void>]>([
    ["add to a shelf", async () => {
      writes = { POST: [200, { change: { shelfId: "s", name: "Epics", created: true, added: ["movie-1"] } }], PATCH: refusal };
      await screen.shelf();
    }],
    ["a parked title", async () => {
      writes = { POST: CHANGE, DELETE: refusal };
      await show(<ParkedTitleRow title={{ id: "movie-1", kind: "movie", name: "Arrival", midWay: false }}>Arrival</ParkedTitleRow>);
      await press("To watch: Arrival");
    }],
    ["a person's other work", async () => {
      writes = { POST: [200, { ok: true, titleId: "movie-2", name: "Dune", change: {} }], DELETE: refusal };
      await screen.person();
    }],
    ["an add from watch search", async () => {
      writes = { "POST /api/watch/titles": [200, { ok: true, titleId: "movie-1", name: "Dune", status: "to_watch", change: {} }], DELETE: refusal };
      await screen.watchSearch([FOUND]);
      await press("Add Dune (1984)");
    }],
    ["a watch view", async () => {
      writes = { PATCH: CHANGE, "POST /api/watch/views": refusal };
      await screen.putBack();
    }],
    ["a watch mark", async () => {
      writes = { POST: [200, { change: { appended: 1 } }], DELETE: refusal };
      await screen.markWatched();
    }],
    ["add issues", async () => {
      writes = {
        POST: [200, { ok: true, after: 0, created: [1], restored: [], skipped: [], revived: [], context: { run: { id: "thor", title: "Thor" }, placements: [] }, note: null, rules: [] }],
        DELETE: refusal,
      };
      await screen.confirmIssues();
    }],
    ["the parked review's end", async () => {
      writes = { POST: CHANGE, DELETE: refusal };
      await show(<ParkedDone parked={2} />);
      await press("Done reviewing");
    }],
    ["a music follow", async () => {
      writes = { "POST /api/music/artists": [200, FOLLOWED], DELETE: refusal };
      await screen.follow();
    }],
    ["Not for me", async () => {
      writes = { "POST /api/music/artists": [200, FOLLOWED], "POST /api/music/not-for-me": CHANGE, DELETE: refusal };
      await screen.follow();
      await press("Not for me: Foxtrot");
      await says("Foxtrot taken off");
    }],
  ])("%s", async (_name, go) => {
    await go();
    await press("Undo");
    await says(REFUSED);
    expect(text()).toContain("Couldn't undo");
  });
});

// Task 6.78, the books screens.

/** A status write's answer: no finish, so nothing to rank and no chips. */
const STATUS_SAVED = { change: {}, start: { on: "2027-01-02", precision: "exact" }, finish: null, format: null, offer: null, note: null };
const LISTEN = { id: 1, started_on: "2027-01-02", started_on_precision: "exact", finished_on: "2027-01-09", finished_on_precision: "exact", format: "audio", copy_id: null };
const COPIES = [{ id: 1, name: "Full cast" }, { id: 2, name: "One voice" }];
const SERIES = { series_id: "s1", name: "Cosmere", universe: null, universe_id: null, read: 1, total: 3, book_id: "b", title: "Elantris", words: 1000, estimated: false, unlisted: false, group: "this_year" };
const ranked = (id: number, title: string): TopRow => ({
  id: String(id), ordinal: id, title, readId: id, bookId: `b${id}`, rank: id, place: [], month: null, listened: false, cover: null, pending: false,
});
/** A reason the route gives, none, and the two ways to get no refusal at all, for a screen that says a 400's reason. */
const reasonOr = (none: string, failed: string, said: (why: string) => string): [string, Failure, string][] => [
  ["a reason", [400, { error: "it moved" }], said("it moved")],
  ["no reason", [400], none],
  ["another refusal", [404, { error: "internal words" }], failed],
  ["the server failed", SERVER, failed],
  ["the connection dropped", DROPPED, failed],
];
const NOT_SAVED = "That didn't save. Check your connection and try again.";
const notSaved = reasonOr("Not saved: the server refused it.", NOT_SAVED, (why) => `Not saved: ${why}.`);

const bookStatus = (status: string, started?: string) => show(
  <BookStatus bookId="b" status={status} title="Dune" expanded menu={false} readCount={0}
    {...(started && { startedOn: started, startPrecision: "exact" as const })} />,
);
const allReads = () => show(<AllReads id="reads" bookId="b" title="Dune" reads={[LISTEN as never]} copies={COPIES as never} onChanged={() => {}} />);
const pastRead = () => show(<AddPastRead bookId="b" title="Dune" copies={[]} onClose={() => {}} onLogged={() => {}} onUndone={() => {}} />);
const bookName = (names: object[] = []) => show(
  <BookName bookId="b" title="Dune" author="Frank Herbert" authorId="a" names={names as never} cover={null}>{null}</BookName>,
);

/** Opens the sorter on a book read, as a finish's toast does; with `ranked` given, nothing loads. */
function Sort(props: Partial<RankOpen>) {
  const sorter = useRankSorter()!;
  return (
    <button type="button" onClick={(e) => sorter.open({
      readId: 7, bookId: "b", title: "Dune", year: YEAR, tag: "Just finished", opener: e.currentTarget, ...props,
    })}>Open the sorter</button>
  );
}
const sorter = async (props: Partial<RankOpen> = {}) => {
  media();
  await show(<RankSorterProvider><Sort {...props} /></RankSorterProvider>);
  await press("Open the sorter");
};
const PLACING: Partial<RankOpen> = { subject: { readId: 7, bookId: "b", title: "Dune", sub: "", cover: null, pending: false, rank: null }, ranked: [] };

/** A toast that offers these chips, as a finish's does. */
function Offering({ chips }: { chips: OfferChip[] }) {
  const { push } = useUndo();
  return <button type="button" onClick={() => push({ label: "Finished Dune", undo: async () => {}, offer: chips })}>Finish</button>;
}
const followChip = async () => {
  await show(<Offering chips={offerChips({ now: [{ kind: "series", id: "s1", name: "Cosmere" }], done: [], take: [] } as never)} />);
  await press("Finish");
  await press("Stop following");
};
const onDeckChip = async () => {
  await show(<Offering chips={[deckChip({ id: "b", title: "Dune" } as never, {} as never)]} />);
  await press("Finish");
  await press("Take off On deck");
};

describe("a book's status", () => {
  it.each(notSaved)("a date saved: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await bookStatus("reading", "2027-01-02");
    await press("Started ");
    await click('input[value="none"]');
    await press("Save");
    await says(line);
    expect(sent).toEqual(["POST /api/progress/book"]);
    expect(text()).not.toContain("internal words");
  });

  // A status button opens no date control, and a 400's reason is drawn only under one: today nothing is said.
  it("a status button refused with a 400 stays as it was, with no connection line", async () => {
    writes.POST = [400, { error: "it moved" }];
    await bookStatus("to_read");
    await press("Reading");
    expect(sent).toEqual(["POST /api/progress/book"]);
    expect(document.querySelector(".status-toggle")!.textContent).toContain("Status: to read");
    expect(text()).not.toContain(NOT_SAVED);
  });

  it.each(COULDNT)("a status button: %s", async (_name, failure) => {
    writes.POST = failure;
    await bookStatus("to_read");
    await press("Reading");
    await says(NOT_SAVED);
  });

  it.each(notSaved)("the start picked just after Reading: %s", async (_name, failure, line) => {
    writes = { "POST /api/progress/book": [200, STATUS_SAVED], "POST /api/progress/book/read": failure };
    await bookStatus("to_read");
    await press("Reading");
    await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector('input[value="none"]')).not.toBeNull(); });
    await click('input[value="none"]');
    await press("Save");
    await says(line);
    expect(sent).toEqual(["POST /api/progress/book", "POST /api/progress/book/read"]);
    expect(text()).not.toContain("internal words");
  });

  it.each<[string, Failure]>([["a 400", [400]], ["the server failed", SERVER], ["the connection dropped", DROPPED]])("why you stopped: %s", async (_name, failure) => {
    writes = { "POST /api/progress/book": [200, STATUS_SAVED], "POST /api/progress/book/note": failure };
    await bookStatus("reading");
    await press("DNF");
    await fill(".closing input, form input.txt, form input[type=\"text\"]", "Too long");
    await press("Save");
    await says("The reason didn't save.");
    expect(text()).not.toContain("Reason saved");
  });
});

describe("all reads", () => {
  it.each(notSaved)("a re-date: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await allReads();
    await press("Finished ");
    await click('input[value="none"]');
    await press("Save");
    await says(line);
  });

  it.each(notSaved)("a copy: %s", async (_name, failure, line) => {
    writes.PATCH = failure;
    await allReads();
    await press("Listened · ");
    await click('input[value="1"]');
    await press("Save");
    await says(line);
  });

  it.each<[string, Failure, string]>([
    ...notSaved,
    ["a 409", [409, { error: "it isn't read" }], "Not saved: it isn't read."],
    ["a 409 with no reason", [409], "Not saved: the server refused it."],
  ])("a past read: %s", async (_name, failure, line) => {
    writes.PUT = failure;
    await pastRead();
    await press("Save");
    await says(line);
    expect(sent).toEqual(["PUT /api/progress/book/read"]);
  });
});

describe("a note and a position", () => {
  const note = reasonOr("The note didn't save: the note was refused.", "The note didn't save. Check your connection and try again.", (why) => `The note didn't save: ${why}.`);
  const position = reasonOr("The position didn't save: the position was refused.", "The position didn't save. Check your connection and try again.", (why) => `The position didn't save: ${why}.`);

  it.each(note)("a note: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<BookNote bookId="b" title="Dune" note={null} />);
    await press("Add a note");
    await fill("textarea", "Lent out");
    await press("Save");
    await says(line);
  });

  it.each(position)("a position: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await show(<BookPosition bookId="b" title="Dune" percent={null} />);
    await press("Where are you");
    await fill('input[type="number"]', "40");
    await press("Save");
    await says(line);
  });
});

describe("a book's name", () => {
  const edit = async () => {
    await bookName();
    await press("Edit title or author");
    await fill("form.name-form input", "Dune Messiah");
    await press("Save");
  };
  const keep = async () => {
    await bookName([{ source: "hardcover", field: "title", theirs: "Dune: A Novel", hidden: false }]);
    await press("Keep mine");
  };
  const GONE: Failure = [404, { error: "no such book" }];
  const failures: [string, Failure][] = [["a refusal with no field", [400, { error: "internal words" }]], ["the server failed", SERVER], ["the connection dropped", DROPPED]];

  it("a book that is gone says so, with no Retry", async () => {
    writes.POST = GONE;
    await edit();
    await says("This book is no longer in your library.");
    expect(text()).not.toContain("Retry");
    expect(text()).not.toContain("no such book");
  });

  it.each(failures)("%s", async (_name, failure) => {
    writes.POST = failure;
    await edit();
    await says("The name didn't save. Check your connection and try again.");
    expect(text()).toContain("Retry");
    expect(text()).not.toContain("internal words");
  });

  it("Keep mine on a book that is gone says so", async () => {
    writes.POST = GONE;
    await keep();
    await says("This book is no longer in your library.");
  });

  it.each(failures)("Keep mine: %s", async (_name, failure) => {
    writes.POST = failure;
    await keep();
    await says(NOT_SAVED);
    expect(text()).not.toContain("internal words");
  });
});

describe("a book's copies and shelves", () => {
  const writesOf: [string, () => Promise<void>, string, string][] = [
    ["a copy", async () => { await show(<OwnedToggles bookId="b" title="Dune" owned={[]} />); await press("I own it on paper"); }, '[aria-label="I own it on paper"]', "false"],
    ["onto a shelf", async () => { await show(<BookShelves bookId="b" title="Dune" on={[]} />); await press("Epics"); }, "button.pp-chip", "false"],
    ["off a shelf", async () => { await show(<BookShelves bookId="b" title="Dune" on={["s"]} />); await press("✓Epics"); }, "button.pp-chip", "true"],
  ];

  // Only a 409 carries the route's words here: a 404 that has some stays the screen's own line.
  const refusals: [string, Failure][] = [...COULDNT, ["a 404 with words", [404, { error: "internal words" }]]];

  it.each(writesOf.flatMap(([name, go, control, back]) => refusals.map(([why, failure]) => ({ name, why, failure, go, control, back }))))(
    "$name: $why", async ({ failure, go, control, back }) => {
      writes = { POST: failure, PATCH: failure };
      await go();
      await says("Couldn't save Dune.");
      expect(text()).not.toContain("internal words");
      expect(text()).toContain("Retry");
      expect(document.querySelector(control)!.getAttribute("aria-pressed")).toBe(back);
    });
});

describe("a book shelf itself", () => {
  const make = async () => {
    await show(<NewShelf />);
    await press("+ New shelf");
    await fill("#new-shelf-name", "Sagas");
    await press("Create");
  };
  /** Types `text` in the open field and saves it with Enter. */
  const enter = async (text: string) => {
    await fill("textarea", text);
    await act(async () => { document.querySelector("textarea")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  };
  const rename = async () => {
    await show(<ShelfHeading shelfId="s" name="Epics" />);
    await press("Epics");
    await enter("Sagas");
  };
  /** The heading's words: the shelf's name as the screen has it. */
  const heading = () => document.querySelector("h1")?.textContent;
  /** The body of the last request. */
  const lastBody = () => String(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.body);
  const remove = async () => {
    await show(<ShelfHeading shelfId="s" name="Epics" />);
    await press("More for Epics");
    await press("Delete shelf");
  };

  it.each<[string, Failure, string]>([
    ["a name in use", [409, { error: "You already have a shelf called Sagas." }], "You already have a shelf called Sagas."],
    ["a 409 with no reason", [409], "That name can't be used."],
    ["a 400 with no reason", [400], "That name can't be used."],
  ])("a new one: %s", async (_name, failure, line) => {
    writes.POST = failure;
    await make();
    await reads(".field-err", line);
  });

  it.each(COULDNT)("a new one: %s", async (_name, failure) => {
    writes.POST = failure;
    await make();
    await says("Couldn't make Sagas.");
    expect(text()).toContain("Retry");
  });

  it("a rename to a name in use says the route's words", async () => {
    writes.PATCH = [409, { error: "You already have a shelf called Sagas." }];
    await rename();
    await says("You already have a shelf called Sagas.");
  });

  it.each<[string, Failure]>([...COULDNT, ["a 409 with no reason", [409]], ["a 404 with words", [404, { error: "internal words" }]]])("a rename: %s", async (_name, failure) => {
    writes.PATCH = failure;
    await rename();
    await says("Couldn't save. Epics is as it was.");
    expect(heading()).toBe("Epics");
    expect(text()).not.toContain("internal words");
  });

  it("a second rename that fails names the shelf as it is now", async () => {
    writes.PATCH = [200, { change: {} }];
    await rename();
    await says("Renamed to Sagas");
    writes.PATCH = DROPPED;
    await press("Sagas");
    await enter("Tales");
    // Nothing refreshes here, so the `name` prop is still the older one.
    await says("Couldn't save. Sagas is as it was.");
    expect(heading()).toBe("Sagas");
  });

  it("Retry sends the new name", async () => {
    writes.PATCH = DROPPED;
    await rename();
    await says("Couldn't save. Epics is as it was.");
    expect(heading()).toBe("Epics");
    writes.PATCH = [200, { change: {} }];
    await press("Retry");
    await says("Renamed to Sagas");
    expect(heading()).toBe("Sagas");
    expect(lastBody()).toBe(JSON.stringify({ name: "Sagas" }));
  });

  it("a description keeps its label", async () => {
    writes.PATCH = DROPPED;
    await show(<ShelfDescription shelfId="s" name="Epics" description="Long ones" />);
    await press("Description of Epics");
    await enter("Longer ones");
    await says("Couldn't save. Description of Epics is as it was.");
  });

  it.each(COULDNT)("a delete: %s", async (_name, failure) => {
    writes.PATCH = failure;
    await remove();
    await says("Couldn't delete Epics. It is as it was.");
  });
});

describe("a book that is coming out", () => {
  const remove = async () => {
    await show(<GotIt bookId="b" title="Dune">Dune</GotIt>);
    await press("More for Dune");
    await press("Remove");
  };
  const useDate = async () => {
    await show(<HardcoverDate bookId="b" title="Dune" yours="2027-03-01" theirs="2027-04-01" words="April" />);
    await press("Use Hardcover's date");
  };
  const failures: [string, Failure, string][] = [
    ["a 404", [404, { error: "it is gone" }], "it is gone"],
    ["a 409", [409, { error: "it moved" }], "it moved"],
    ["a 400", [400, { error: "bad date" }], "bad date"],
    ["the server failed, saying why", [500, { error: "the date service is down" }], "the date service is down"],
    ["the server failed", [500], "the server refused it"],
    ["the connection dropped", DROPPED, "couldn't reach the server"],
    ["an answer that isn't JSON", [200, "<html>"], "couldn't reach the server"],
  ];

  it.each(failures)("Remove: %s", async (_name, failure, why) => {
    writes.DELETE = failure;
    await remove();
    await reads('.rel-got [role="status"]', `Not removed: ${why}`);
    expect(text()).not.toContain("/api/releases");
    expect(text()).not.toContain("Failed to fetch");
  });

  it.each(failures)("Use Hardcover's date: %s", async (_name, failure, why) => {
    writes.PATCH = failure;
    await useDate();
    await reads('.rel-theirs [role="status"]', `Not saved: ${why}`);
    expect(text()).not.toContain("Failed to fetch");
  });

  // A status region has to be on the page before its words for them to be announced.
  it.each<[string, () => ReactNode, string, () => Promise<void>, string]>([
    ["Remove's", () => <GotIt bookId="b" title="Dune">Dune</GotIt>, '.rel-got [role="status"]',
      async () => { await press("More for Dune"); await press("Remove"); }, "Not removed: couldn't reach the server"],
    ["Use Hardcover's date's", () => <HardcoverDate bookId="b" title="Dune" yours="2027-03-01" theirs="2027-04-01" words="April" />,
      '.rel-theirs [role="status"]', () => press("Use Hardcover's date"), "Not saved: couldn't reach the server"],
  ])("%s line is announced", async (_name, what, selector, go, line) => {
    writes = { DELETE: DROPPED, PATCH: DROPPED };
    await show(what());
    const region = document.querySelector(selector);
    expect(region).not.toBeNull();
    expect(region!.textContent).toBe("");
    await go();
    await reads(selector, line);
    expect(document.querySelector(selector)).toBe(region);
  });
});

describe("ranking a book", () => {
  const moveUp = async () => {
    await show(<TopBooks rows={[ranked(1, "Dune"), ranked(2, "Emma")]} year={YEAR} />);
    await press("More for Emma");
    await press("Move up");
  };

  it.each<[string, Failure]>([...COULDNT, ["a 409", [409, { error: "internal words" }]]])("a move: %s", async (_name, failure) => {
    writes.POST = failure;
    await moveUp();
    await says("Couldn't move Emma. It's back where it was.");
    expect(text()).not.toContain("internal words");
  });

  it.each(COULDNT)("the sorter's year: %s", async (_name, failure) => {
    writes["GET /api/progress/book/rank?readId=7"] = failure;
    await sorter();
    await says(`Couldn't load ${YEAR}'s ranking.`);
  });

  it.each(COULDNT)("a placement: %s", async (_name, failure) => {
    writes.POST = failure;
    await sorter(PLACING);
    await press("Make it #1");
    await says(NOT_SAVED);
  });

  /** One ranked read, so one pick settles the place. */
  const ONE: Partial<RankOpen> = { ...PLACING, ranked: [{ readId: 1, bookId: "b1", title: "Emma", sub: "", cover: null, pending: false, rank: 1 }] };
  const cards = () => [...document.querySelectorAll<HTMLButtonElement>(".tot-card")];
  const ors = () => document.querySelectorAll(".tot-or").length;
  const pressCard = (at: number) => act(async () => { cards()[at].click(); });

  it.each<[string, number]>([["the first card", 0], ["the second card", 1]])("the last pick on %s leaves no lone or", async (_name, at) => {
    await sorter(ONE);
    await says("Which did you like more?");
    let drop!: (why: Error) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((_resolve, reject) => { drop = reject; })));
    await pressCard(at);
    await says("Saving…");
    expect(cards()).toHaveLength(2);
    expect(ors()).toBe(1);
    await act(async () => { drop(new TypeError("Failed to fetch")); });
    await says(NOT_SAVED);
    expect(cards()).toHaveLength(2);
    expect(ors()).toBe(1);
    expect(cards()[1].textContent).toContain("#1");
    expect(cards().map((card) => card.getAttribute("aria-disabled"))).toEqual(["true", "true"]);
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it("Try again sends the same place, asking nothing again", async () => {
    const tryAgain = () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Try again");
    writes.POST = DROPPED;
    await sorter(ONE);
    await says("Which did you like more?");
    await pressCard(1);
    await says(NOT_SAVED);
    // The picks are done: a card sends nothing more.
    await pressCard(0);
    await pressCard(1);
    expect(sent).toHaveLength(1);
    const button = tryAgain();
    await press("Try again");
    await says(NOT_SAVED);
    expect(tryAgain()).toBe(button);
    writes.POST = [200, { change: { readId: 7, year: YEAR, after: [{ readId: 7, rank: 2 }], left: [1, 7] } }];
    await press("Try again");
    await says("Ranked Dune");
    const bodies = vi.mocked(fetch).mock.calls.map(([, init]) => String(init?.body));
    expect(bodies).toEqual(Array(3).fill(JSON.stringify({ readId: 7, rank: 2 })));
  });
});

describe("the started-series review", () => {
  it.each<[string, Failure]>([["a 400", [400, { error: "internal words" }]], ["the server failed", SERVER], ["the connection dropped", DROPPED]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await show(<StartedSeriesReview series={[SERIES as never]} />);
    await press("On deck: Cosmere");
    await reads(".started-problem", "Couldn't save that.");
  });
});

describe("a Calibre decision", () => {
  it.each<[string, Failure]>([["a 409", [409, { error: "internal words" }]], ["the server failed", SERVER], ["the connection dropped", DROPPED]])("%s", async (_name, failure) => {
    writes.POST = failure;
    await show(<CalibreDecide calibreId={1} title="Dune" bookId="b" bookTitle="Dune" decided={null} />);
    await press("Merge");
    await says("Couldn't save that. It is still waiting.");
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    expect(text()).not.toContain("internal words");
  });
});

describe("a finish's chips", () => {
  it.each(COULDNT)("a follow: %s", async (_name, failure) => {
    writes.POST = failure;
    await followChip();
    await says("Couldn't save");
    expect(text()).toContain("Retry");
  });

  it.each(COULDNT)("On deck: %s", async (_name, failure) => {
    writes.POST = failure;
    await onDeckChip();
    await says("Couldn't save");
    expect(text()).toContain("Retry");
  });

  it("a follow's Undo, refused with a reason, says only that it couldn't", async () => {
    writes.POST = [200, { prior: "reading", priorFrom: null }];
    await followChip();
    await says("Not following Cosmere");
    writes.POST = [409, { error: "internal words" }];
    await press("Undo");
    await says("Couldn't undo");
    expect(text()).not.toContain("internal words");
  });
});

describe("a books Undo refused says the route's reason", () => {
  const refusal: Failure = [409, { error: REFUSED }];
  it.each<[string, () => Promise<void>]>([
    ["a book's name", async () => {
      writes = { POST: [200, { change: { now: { authorId: "a" } } }], DELETE: refusal };
      await bookName();
      await press("Edit title or author");
      await fill("form.name-form input", "Dune Messiah");
      await press("Save");
    }],
    ["a book's status", async () => {
      writes = { POST: [200, STATUS_SAVED], DELETE: refusal };
      await bookStatus("to_read");
      await press("Reading");
    }],
    ["a re-date", async () => {
      writes = { POST: [200, { redate: {} }], DELETE: refusal };
      await allReads();
      await press("Finished ");
      await click('input[value="none"]');
      await press("Save");
    }],
    ["a copy", async () => {
      writes = { PATCH: [200, { copied: {} }], DELETE: refusal };
      await allReads();
      await press("Listened · ");
      await click('input[value="1"]');
      await press("Save");
    }],
    ["a past read", async () => {
      writes = { PUT: [200, { logged: {} }], DELETE: refusal };
      await pastRead();
      await press("Save");
    }],
    ["a note", async () => {
      writes = { POST: [200, { change: { bookId: "b", prior: null, note: "Lent out" } }], DELETE: refusal };
      await show(<BookNote bookId="b" title="Dune" note={null} />);
      await press("Add a note");
      await fill("textarea", "Lent out");
      await press("Save");
    }],
    ["a position", async () => {
      writes = { POST: [200, { change: { percent: 40, prior: null } }], DELETE: refusal };
      await show(<BookPosition bookId="b" title="Dune" percent={null} />);
      await press("Where are you");
      await fill('input[type="number"]', "40");
      await press("Save");
    }],
    ["a new shelf", async () => {
      writes = { POST: [200, { shelf: { id: "s2", name: "Sagas" } }], DELETE: refusal };
      await show(<NewShelf />);
      await press("+ New shelf");
      await fill("#new-shelf-name", "Sagas");
      await press("Create");
    }],
    ["a book put on a shelf", async () => {
      writes = { POST: [200, { added: ["b"] }], DELETE: refusal };
      await show(<BookShelves bookId="b" title="Dune" on={[]} />);
      await press("Epics");
    }],
    ["a book taken off a shelf", async () => {
      writes.PATCH = [200, { change: {} }];
      await show(<BookShelves bookId="b" title="Dune" on={["s"]} />);
      await press("✓Epics");
      await says("Removed from Epics");
      writes.PATCH = refusal;
    }],
    ["a shelf's delete", async () => {
      writes.PATCH = [200, { change: {} }];
      await show(<ShelfHeading shelfId="s" name="Epics" />);
      await press("More for Epics");
      await press("Delete shelf");
      await says("Deleted Epics");
      writes.PATCH = refusal;
    }],
    ["a ranking move", async () => {
      writes = { POST: [200, { change: { readId: 2, year: YEAR, after: [{ readId: 2, rank: 1 }], left: [] } }], DELETE: refusal };
      await show(<TopBooks rows={[ranked(1, "Dune"), ranked(2, "Emma")]} year={YEAR} />);
      await press("More for Emma");
      await press("Move up");
    }],
    ["a placement", async () => {
      writes = { POST: [200, { change: { readId: 7, year: YEAR, after: [{ readId: 7, rank: 1 }], left: [7] } }], DELETE: refusal };
      await sorter(PLACING);
      await press("Make it #1");
    }],
    ["a started series", async () => {
      writes = { POST: [200, { undo: {} }], DELETE: refusal };
      await show(<StartedSeriesReview series={[SERIES as never]} />);
      await press("On deck: Cosmere");
    }],
  ])("%s", async (_name, go) => {
    await go();
    await press("Undo");
    await says(REFUSED);
    expect(text()).toContain("Couldn't undo");
  });
});
