// @vitest-environment happy-dom
// Tasks 6.58 and 6.59 (TASK-347 AC-2, TASK-348 AC-2): five screens now share how they send a move or save a parked
// row, and each keeps its own words when that fails. Rendered whole, so what is held is what you read: the picker,
// *Place them*, an On deck row, and the parked review's book and title rows. Task 6.78 adds the watch and franchise writes.
import { act, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AddIssues from "../src/components/AddIssues";
import AddToFranchise from "../src/components/AddToFranchise";
import AddToTitleShelf from "../src/components/AddToTitleShelf";
import Capture from "../src/components/Capture";
import CheckNewSeasons from "../src/components/CheckNewSeasons";
import FranchiseEdit from "../src/components/FranchiseEdit";
import FranchiseTree from "../src/components/FranchiseTree";
import RunSpine from "../src/components/IssueRow";
import IssueSearch from "../src/components/IssueSearch";
import MusicSearch from "../src/components/MusicSearch";
import NewFranchise from "../src/components/NewFranchise";
import OnDeckRow from "../src/components/OnDeckRow";
import PaceSettings from "../src/components/PaceSettings";
import ParkedDone from "../src/components/ParkedDone";
import ParkedReviewSetting from "../src/components/ParkedReviewSetting";
import ParkedRow from "../src/components/ParkedRow";
import ParkedTitleRow from "../src/components/ParkedTitleRow";
import PersonOtherWork from "../src/components/PersonOtherWork";
import PlaceThem from "../src/components/PlaceThem";
import PlanOpensSetting from "../src/components/PlanOpensSetting";
import PlanPickerSheet from "../src/components/PlanPicker";
import QueueButton from "../src/components/QueueButton";
import { useRailDrag } from "../src/components/RailDrag";
import TitleStatus from "../src/components/TitleStatus";
import { UndoProvider } from "../src/components/Undo";
import WatchMarkButton from "../src/components/WatchMarkButton";
import WatchSearch from "../src/components/WatchSearch";
import { PutBack, ViewsRow, WatchViewsProvider } from "../src/components/WatchViews";
import WhereToWatch, { RefreshWhereToWatch } from "../src/components/WhereToWatch";
import { EMPTY_NOTE } from "../src/lib/inbox";
import type { RailBook } from "../src/lib/plan-rail";
import { nowMark } from "../src/lib/watch-mark";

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
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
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
    if (answer === "dropped") throw new TypeError("Failed to fetch");
    if (typeof answer[1] === "string") return new Response(answer[1], { status: answer[0] });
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
