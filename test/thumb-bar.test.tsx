// @vitest-environment happy-dom
// Task 1.8b, AC-2 and AC-3: the three slots, in their fixed order, named by the
// issue; the header repeating them in reverse; and the mark being the spine's own
// write, once, with the spine's own undo entry.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RunSpine from "../src/components/IssueRow";
import { HeaderVerbs, ThumbBar, VerbsProvider, DashboardVerbs, type BarConfig, type Upcoming } from "../src/components/ThumbBar";
import { UndoProvider } from "../src/components/Undo";
import { nowMark } from "../src/lib/watch-mark";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { refresh, router } = vi.hoisted(() => {
  const refresh = vi.fn();
  return { refresh, router: { refresh } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, prior: null })));
  vi.stubGlobal("fetch", fetchMock);
  refresh.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const up = (id: number, label: string): Upcoming => ({ placement_id: id, label, type: "core", notes: null });
const uncanny = [up(4, "Uncanny X-Men (1963) #141"), up(5, "Uncanny X-Men (1963) #142"), up(6, "Uncanny X-Men (1963) #143")];
const krakoa = [up(3, "X-Men (2019) #8"), up(4, "Excalibur (2019) #1")];

const comics = (over: Partial<Extract<BarConfig, { kind: "comics" }>> = {}): BarConfig => ({
  kind: "comics", runId: "r", title: "Uncanny X-Men", read: 3, total: 10, upcoming: uncanny, single: true, ...over,
});

/** The watch dashboard (task 8.7, TASK-196): Andor's season 2 in Now, Lost's S1 first in Up next. */
const andorS2 = { kind: "tv" as const, id: "tv-1", name: "Andor", season_id: "tv-1-s2", season_number: 2 };
const watching = (over: Partial<Extract<BarConfig, { kind: "watch" }>> = {}): BarConfig => ({
  kind: "watch", mark: nowMark(andorS2), start: { label: "Start S1", name: "Start S1, Lost", href: "/watch/title/tv-2/season/1" }, ...over,
});

const reading: BarConfig = { kind: "books", book: { id: "fifth", title: "The Fifth Season", status: "reading" }, next: null };

function draw(config: BarConfig) {
  act(() => root.render(
    <UndoProvider>
      <VerbsProvider config={config}>
        <header><HeaderVerbs /></header>
        <ThumbBar variant="dash" />
      </VerbsProvider>
    </UndoProvider>,
  ));
}

/** Each control's accessible name, in DOM order. */
const names = (where: string) =>
  [...container.querySelectorAll<HTMLElement>(`${where} > *`)].map((el) => el.getAttribute("aria-label") ?? el.textContent);
const bar = () => names(".actionbar");
const header = () => names(".headverbs");
const mark = () => container.querySelector<HTMLButtonElement>(".actionbar .mark")!;
const sent = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse((init as RequestInit).body as string)]);
const toastLines = () => [...container.ownerDocument.querySelectorAll(".toast-label, .toast-detail")].map((n) => n.textContent);

describe("the slots are fixed (AC-2)", () => {
  it("comics: Mark #141 read · + batch on the bar, + batch · Mark #141 read in the header", () => {
    draw(comics());
    // Search left the thumb bar for the phone's top bar and the header for the sidebar (6.25, D-178).
    expect(bar()).toEqual(["Mark #141 read", "+ batch"]);
    expect(header()).toEqual(["+ batch", "Mark #141 read"]);
  });

  it("the mark is the primary and the only filled slot: .btn, then .btn.sec, then the run's icon button", () => {
    draw(comics());
    const [first, second] = [...container.querySelectorAll(".actionbar > *")];
    expect(first.className).toBe("btn mark");
    expect(second.classList.contains("sec")).toBe(true);
    draw({ kind: "run", runId: "r", title: "Uncanny X-Men", upcoming: uncanny, single: true, onMark: async () => true, onRange: async () => {} });
    expect(container.querySelector(".actionbar > :nth-child(3)")!.classList.contains("iconbtn")).toBe(true);
  });

  it("no dashboard's thumb bar has a slot named Search, and each keeps its mark verb in slot 1 (6.25, D-178, AC-4)", () => {
    const dashboards: [BarConfig, string][] = [
      [comics(), "Mark #141 read"],
      [{ kind: "empty", verb: { label: "Start Uncanny X-Men", href: "/comics/uncanny" } }, "Start Uncanny X-Men"],
      [reading, "Log progress"],
      [{ kind: "books", book: null, next: { id: "lhd", title: "The Left Hand of Darkness", status: "to_read" } }, "Start The Left Hand of Darkness"],
      [{ kind: "books", book: null, next: null }, "Pick a book"],
      [watching(), "Mark S2 watched"],
      [watching({ mark: null }), "Start S1, Lost"],
      [watching({ mark: null, start: null }), "+ Add"],
    ];
    for (const [config, verb] of dashboards) {
      draw(config);
      expect(bar(), config.kind).not.toContain("Search (Ctrl K)");
      expect(container.querySelector(".actionbar .search, .actionbar [href='/search']"), config.kind).toBeNull();
      expect(bar()[0], config.kind).toBe(verb);
    }
  });

  it("no dashboard header carries a Search verb, and each keeps D-25's order, primary last (6.25, D-178, TASK-149 AC-5)", () => {
    // [config, the header's names in order]: the bar's slots reversed, Search gone; the primary (the
    // filled .btn that isn't .sec) is the last control.
    const dashboards: [BarConfig, string[]][] = [
      [comics(), ["+ batch", "Mark #141 read"]],
      [{ kind: "empty", verb: { label: "Start Uncanny X-Men", href: "/comics/uncanny" } }, ["Start Uncanny X-Men"]],
      [reading, ["Finished it, The Fifth Season", "Log pages"]],
      [{ kind: "books", book: null, next: { id: "lhd", title: "The Left Hand of Darkness", status: "to_read" } }, ["Start The Left Hand of Darkness"]],
      [{ kind: "books", book: null, next: null }, ["Pick a book"]],
      [watching(), ["+ Add", "Mark S2 watched"]],
      [watching({ mark: null }), ["+ Add", "Start S1, Lost"]],
      [watching({ mark: null, start: null }), ["+ Add"]],
    ];
    for (const [config, expected] of dashboards) {
      draw(config);
      expect(header(), config.kind).toEqual(expected);
      expect(container.querySelector(".headverbs .search, .headverbs [href='/search'], .headverbs [aria-label^='Search']"), config.kind)
        .toBeNull();
      const last = container.querySelector(".headverbs > :last-child")!;
      expect(last.classList.contains("btn") && !last.classList.contains("sec"), `${config.kind}: primary last`).toBe(true);
    }
  });

  it("names the issue by its full label when the run spans series, and truncates with a title", () => {
    draw(comics({ upcoming: krakoa, single: false }));
    expect(bar()[0]).toBe("Mark X-Men (2019) #8 read");
    expect(mark().title).toBe("Mark X-Men (2019) #8 read");
    expect(header().at(-1)).toBe("Mark X-Men (2019) #8 read");
  });

  it("the run detail: Mark #141 read · Mark through… · + Add issues", () => {
    const config: BarConfig = {
      kind: "run", runId: "r", title: "Uncanny X-Men", upcoming: uncanny, single: true,
      onMark: async () => true, onRange: async () => {},
    };
    draw(config);
    expect(bar()).toEqual(["Mark #141 read", "Mark through…", "Add issues"]);
    expect(container.querySelector(".actionbar a")!.getAttribute("href")).toBe("/comics/r/add");
  });

  it("an empty state is Start {next} and nothing else: no batch, no finish", () => {
    draw({ kind: "empty", verb: { label: "Start Uncanny X-Men", href: "/comics/uncanny" } });
    expect(bar()).toEqual(["Start Uncanny X-Men"]);
    expect(header()).toEqual(["Start Uncanny X-Men"]);
    expect(container.querySelector(".actionbar a")!.getAttribute("href")).toBe("/comics/uncanny");
  });

  it("with nothing to start it offers Pick a run, and watch offers Save to inbox", () => {
    draw({ kind: "empty", verb: { label: "Pick a run", href: "/comics/runs" } });
    expect(header()).toEqual(["Pick a run"]);
    draw({ kind: "empty", verb: { label: "Save to inbox", href: "/inbox" } });
    expect(header()).toEqual(["Save to inbox"]);
  });

  it("books with one in hand: Log progress · ✓ finished; the header says Finished it · Log pages (task 2.2)", () => {
    draw(reading);
    expect(bar()).toEqual(["Log progress", "Finished The Fifth Season"]);
    expect([...container.querySelectorAll(".actionbar > *")].map((el) => el.textContent)).toEqual(["Log progress", "✓ finished"]);
    // The name holds the words shown, which the two places say differently (6.86).
    expect(header()).toEqual(["Finished it, The Fifth Season", "Log pages"]);
    expect(container.querySelector(".headverbs > .btn.sec")!.textContent).toBe("Finished it");
  });

  it("books between books: Start {the top of the plan}, named in full, and no finish (task 2.2)", () => {
    draw({ kind: "books", book: null, next: { id: "lhd", title: "The Left Hand of Darkness", status: "to_read" } });
    expect(bar()).toEqual(["Start The Left Hand of Darkness"]);
    expect(header()).toEqual(["Start The Left Hand of Darkness"]);
    expect(container.querySelector<HTMLElement>(".headverbs .btn")!.title).toBe("Start The Left Hand of Darkness");
  });

  it("books with nothing planned: Pick a book, to Status's Up next (task 2.2)", () => {
    draw({ kind: "books", book: null, next: null });
    expect(bar()).toEqual(["Pick a book"]);
    expect(container.querySelector(".actionbar a")!.getAttribute("href")).toBe("/books/status?tab=next");
  });

  it("watch: Mark S2 watched · + Add, and no slot 3 (D-178, D-180)", () => {
    draw(watching());
    expect(bar()).toEqual(["Mark S2 watched", "+ Add"]);
  });

  it("a verb whose screen isn't built is drawn, aria-disabled, with its reason as a title", () => {
    draw(reading);
    const log = container.querySelector<HTMLElement>(".actionbar > :first-child")!;
    expect(log.getAttribute("aria-disabled")).toBe("true");
    expect(log.title).toBe("Logging pages arrives with sessions (2.1b)");
  });

  it("a run read through has nothing to mark: the primary says so and is disabled", () => {
    draw(comics({ upcoming: [], single: false }));
    expect(bar()[0]).toBe("All read");
    expect(mark().getAttribute("aria-disabled")).toBe("true");
  });
});

describe("watch's verbs (task 8.7, TASK-196, AC-2, AC-3)", () => {
  it("Mark S2 watched sends the season, watched, to the watch status write, and its Undo sends the change back", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true, change: { seasonId: "tv-1-s2", before: null } })));
    act(() => root.render(
      <UndoProvider>
        <DashboardVerbs config={watching()}><ThumbBar variant="dash" /></DashboardVerbs>
      </UndoProvider>,
    ));
    await act(async () => mark().click());
    expect(sent()).toEqual([["/api/watch/status", { seasonId: "tv-1-s2", status: "watched" }]]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(toastLines()[0]).toBe("Andor S2 watched");
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "DELETE" });
    expect(sent()[1]).toEqual(["/api/watch/status", { change: { seasonId: "tv-1-s2", before: null } }]);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("a film in Now reads Mark watched and sends the title", async () => {
    draw(watching({ mark: nowMark({ kind: "movie", id: "movie-9", name: "Dune", season_id: null, season_number: null }) }));
    expect(bar()[0]).toBe("Mark watched");
    await act(async () => mark().click());
    expect(sent()).toEqual([["/api/watch/status", { titleId: "movie-9", status: "watched" }]]);
  });

  it("with nothing in Now, Start is a link to Up next's first and writes nothing; + Add opens the add screen", () => {
    draw(watching({ mark: null }));
    const start = container.querySelector<HTMLAnchorElement>(".actionbar > :first-child")!;
    expect(start.tagName).toBe("A");
    expect(start.getAttribute("href")).toBe("/watch/title/tv-2/season/1");
    expect(container.querySelector(".actionbar > :nth-child(2)")!.getAttribute("href")).toBe("/watch/add");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the mark is the spine's own write (AC-3)", () => {
  it("one request per tap, to the same endpoint, and the page refreshes", async () => {
    draw(comics());
    await act(async () => mark().click());
    expect(sent()).toEqual([["/api/progress/issue", { placementId: 4, completed: true }]]);
    // A second tap while the answer is showing sends nothing.
    await act(async () => mark().click());
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled(); // VerbsProvider alone doesn't know the router
  });

  it("DashboardVerbs refreshes the page when the mark lands, and again on undo", async () => {
    act(() => root.render(
      <UndoProvider>
        <DashboardVerbs config={comics()}><ThumbBar variant="dash" /></DashboardVerbs>
      </UndoProvider>,
    ));
    await act(async () => mark().click());
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("pushes the same undo entry a spine tick does: same words, same inverse", async () => {
    // The thumb bar's mark of placement 4 …
    draw(comics());
    await act(async () => mark().click());
    const bar = { lines: toastLines(), calls: sent() };
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    const barCalls = sent();
    act(() => root.unmount());

    // … and the spine's tick of the same placement.
    root = createRoot(container);
    fetchMock.mockClear();
    const rows = Array.from({ length: 10 }, (_, n) => ({
      id: `i${n}`, placement_id: n + 1, sequence: n + 1, label: `Uncanny X-Men (1963) #${138 + n}`, type: "core",
      notes: null, completed: n < 3, read_elsewhere: [], read_elsewhere_when: null,
    }));
    act(() => root.render(<UndoProvider><RunSpine runId="r" title="Uncanny X-Men" issues={rows} /></UndoProvider>));
    await act(async () => container.querySelector<HTMLButtonElement>('button.chk[aria-label="Mark Uncanny X-Men (1963) #141 read in this run"]')!.click());
    expect(toastLines()).toEqual(bar.lines);
    expect(bar.lines).toEqual(["#141 read", "4 of 10 in Uncanny X-Men"]);
    expect(sent()).toEqual(bar.calls);
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    expect(sent()).toEqual(barCalls);
  });

  it("restores a read's own date on undo, as the spine does", async () => {
    const prior = { completedAt: "2026-03-14 00:00:00+00", precision: "approximate" };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior })));
    draw(comics());
    await act(async () => mark().click());
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    expect(sent()[1]).toEqual(["/api/progress/issue", { placementId: 4, completed: true, restore: prior }]);
  });

  it("a write that fails raises That didn't save with Retry, and nothing to undo", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    draw(comics());
    await act(async () => mark().click());
    expect(toastLines()).toEqual(["That didn't save"]);
    expect(document.querySelector(".toast-undo")!.textContent).toBe("Retry");
    expect(mark().dataset.state).toBe("idle");
    await act(async () => document.querySelector<HTMLButtonElement>(".toast-undo")!.click());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toastLines()).toEqual(["#141 read", "4 of 10 in Uncanny X-Men"]);
  });
});

describe("the run detail's bar", () => {
  const rows = [
    { id: "a", placement_id: 1, sequence: 1, label: "X-Men (2019) #7", type: "core", notes: null, completed: true, read_elsewhere: [], read_elsewhere_when: null },
    { id: "b", placement_id: 2, sequence: 2, label: "Marauders (2019) #1", type: "core", notes: null, completed: false, read_elsewhere: [], read_elsewhere_when: null },
    { id: "c", placement_id: 3, sequence: 3, label: "X-Men (2019) #8", type: "core", notes: null, completed: false, read_elsewhere: [], read_elsewhere_when: null },
  ];

  it("names the next unread by its full label on a run spanning two series, and marks it with the spine's write", async () => {
    act(() => root.render(<UndoProvider><RunSpine runId="r" title="Krakoa" issues={rows} /></UndoProvider>));
    expect(container.querySelector(".actionbar.run")).not.toBeNull();
    expect(bar()).toEqual(["Mark Marauders (2019) #1 read", "Mark through…", "Add issues"]);
    await act(async () => mark().click());
    expect(sent()).toEqual([["/api/progress/issue", { placementId: 2, completed: true }]]);
    // The row ticked at once, and the toast names the issue.
    expect(container.querySelector('button.chk[aria-label="Mark Marauders (2019) #1 read in this run"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(toastLines()).toEqual(["Marauders (2019) #1 read", "2 of 3 in Krakoa"]);
  });

  it("Mark through… opens the pick list of unread rows", async () => {
    act(() => root.render(<UndoProvider><RunSpine runId="r" title="Krakoa" issues={rows} /></UndoProvider>));
    await act(async () => container.querySelector<HTMLButtonElement>('.actionbar button[aria-haspopup="dialog"]')!.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector("h2")!.textContent).toBe("Mark through…");
    expect([...dialog.querySelectorAll(".pick-label")].map((n) => n.textContent)).toEqual(["Marauders (2019) #1", "X-Men (2019) #8"]);
  });
});

describe("the books verbs write through the book write (task 2.2, Q4)", () => {
  const written = { change: { id: 1 }, finish: null, start: { on: null, precision: "none" }, format: null, offer: null };
  beforeEach(() => { fetchMock.mockImplementation(async () => new Response(JSON.stringify(written))); });

  it("✓ finished finishes the book in hand today: one POST to /api/progress/book, a refresh, a toast with Undo", async () => {
    draw(reading);
    await act(async () => container.querySelector<HTMLButtonElement>(".actionbar .btn.sec")!.click());
    expect(sent()).toEqual([["/api/progress/book", { bookId: "fifth", status: "read", finish: { mode: "today" } }]]);
    expect(refresh).toHaveBeenCalledTimes(1);
    const [label, detail] = toastLines();
    expect(label).toBe("The Fifth Season: read");
    expect(detail).toMatch(/^Finished \d{1,2} [A-Z][a-z]+ \d{4}$/); // today, named as 2.2f's toast names it
  });

  it("a second tap before the page redraws writes nothing more", async () => {
    draw(reading);
    const finish = container.querySelector<HTMLButtonElement>(".actionbar .btn.sec")!;
    await act(async () => { finish.click(); finish.click(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("Start {title} sets the top of the plan to Reading, with Undo", async () => {
    draw({ kind: "books", book: null, next: { id: "lhd", title: "The Left Hand of Darkness", status: "to_read" } });
    await act(async () => container.querySelector<HTMLButtonElement>(".actionbar .btn")!.click());
    expect(sent()).toEqual([["/api/progress/book", { bookId: "lhd", status: "reading" }]]);
    expect(toastLines()).toEqual(["The Left Hand of Darkness: reading", "Was to read"]);
  });

  it("Start on a planned reread is the same write, and its toast says the book was read (task 5.32, AC-2)", async () => {
    draw({ kind: "books", book: null, next: { id: "hamnet", title: "Hamnet", status: "read" } });
    await act(async () => container.querySelector<HTMLButtonElement>(".actionbar .btn")!.click());
    expect(sent()).toEqual([["/api/progress/book", { bookId: "hamnet", status: "reading" }]]);
    expect(toastLines()).toEqual(["Hamnet: reading", "Was read"]);
  });

  it("a failed finish says so with Retry, and nothing is undoable", async () => {
    fetchMock.mockImplementation(async () => new Response("no", { status: 500 }));
    draw(reading);
    await act(async () => container.querySelector<HTMLButtonElement>(".actionbar .btn.sec")!.click());
    expect(container.ownerDocument.body.textContent).toContain("Couldn't finish The Fifth Season.");
    expect(container.ownerDocument.body.textContent).not.toContain("Nothing changed");
    expect([...container.ownerDocument.querySelectorAll(".toast button")].map((b) => b.textContent)).toContain("Retry");
  });
});
