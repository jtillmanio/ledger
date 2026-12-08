// @vitest-environment happy-dom
// Task 5.37, part 2 of 2 (TASK-218, D-218, F-68): the started-series review in a browser-like tree. Rows sit under
// their groups' headings in the list's order, each with its place line, *read X of Y*, the next book (an *Unlisted*
// tag on B's) and two real buttons named for the series (AC-3, AC-6). *On deck* is one write (`POST
// /api/books/started`): its toast names the book with Undo, the row leaves, focus goes to the next row's *On deck*,
// and Undo (`DELETE` with what POST answered) puts the row back in its place; the last decision leaves *All caught
// up.* with focus on the heading (AC-4). A refused decision keeps the row with a neutral line. The writes against
// the database are test/started-series.test.ts; the browser walk is test/e2e/started-series.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StartedSeriesReview from "../src/components/StartedSeries";
import { UndoProvider } from "../src/components/Undo";
import type { StartedSeries } from "../src/db/queries";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (s: Partial<StartedSeries> & Pick<StartedSeries, "series_id" | "name" | "book_id" | "title" | "group">): StartedSeries => ({
  universe: null, universe_id: null, read: 1, total: 3, words: 120_000, estimated: false, unlisted: false,
  last_read_on: null, ...s,
});
// The roadmap Check's listed three, in `startedSeries`'s order: B and F this year, A last year.
const SERIES = [
  row({ series_id: "b", name: "Series B", book_id: "b3", title: "Book B3", group: "this_year", read: 2, total: 3, unlisted: true,
    universe: "Verse", universe_id: "verse", words: 95_000, estimated: true }),
  row({ series_id: "f", name: "Series F", book_id: "f2", title: "Book F2", group: "this_year", read: 1, total: 2 }),
  row({ series_id: "a", name: "Series A", book_id: "a2", title: "Book A2", group: "last_year", read: 1, total: 3, words: null }),
];
const UNDO_A = { seriesId: "a", decision: "on_deck", decked: { bookId: "a2", ordinal: 2, prior: null }, follow: null };

let container: HTMLDivElement;
let root: Root;
let answers: Record<string, () => Response>;
let fetchMock: ReturnType<typeof vi.fn>;
const sent = () => fetchMock.mock.calls.map(([url, init]) =>
  [url as string, (init?.method ?? "GET") as string, init?.body ? JSON.parse(init.body as string) : null] as const);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  answers = {
    "POST /api/books/started": () => Response.json({ ok: true, undo: UNDO_A }),
    "DELETE /api/books/started": () => Response.json({ ok: true }),
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? "GET"} ${url}`];
    if (!answer) throw new Error(`unexpected fetch ${init?.method ?? "GET"} ${url}`);
    return answer();
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const flush = () => act(async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
});
const draw = async (series = SERIES) => {
  act(() => root.render(
    <UndoProvider>
      <main><h1 tabIndex={-1}>Series you&apos;ve started</h1><StartedSeriesReview series={series} /></main>
    </UndoProvider>,
  ));
  await flush();
};
const rowsShown = () => [...container.querySelectorAll<HTMLElement>("li[data-started]")].map((li) => li.dataset.started);
const rowOf = (id: string) => container.querySelector<HTMLElement>(`li[data-started="${id}"]`)!;
const named = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const press = async (b: HTMLButtonElement) => { act(() => b.click()); await flush(); };
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ").trim();

describe("the list (AC-3, AC-6)", () => {
  it("puts each row under its group's heading, h2s with counts, in the list's order", async () => {
    await draw();
    const sections = [...container.querySelectorAll("section")];
    expect(sections.map((s) => text(s.querySelector("h2")))).toEqual(["This year 2", "Last year 1"]);
    expect(sections.map((s) => [...s.querySelectorAll<HTMLElement>("li[data-started]")].map((li) => li.dataset.started)))
      .toEqual([["b", "f"], ["a"]]);
  });

  it("shows each series' name, read X of Y and the next book; B's carries Unlisted, its universe and series linked", async () => {
    await draw();
    const b = rowOf("b");
    expect(text(b.querySelector(".rm"))).toBe("read 2 of 3");
    expect(text(b.querySelector(".started-next"))).toBe("Next: Book B3 · ~95kUnlisted");
    expect(b.querySelector(".bdg.dn")?.textContent).toBe("Unlisted");
    expect([...b.querySelectorAll(".started-place a")].map((a) => [a.textContent, a.getAttribute("href")]))
      .toEqual([["Verse", "/books/universes/verse"], ["Series B", "/books/series/b"]]);
    expect(text(rowOf("a").querySelector(".rm"))).toBe("read 1 of 3");
    expect(text(rowOf("a").querySelector(".started-next"))).toBe("Next: Book A2 · no count");
    expect(rowOf("a").querySelector(".bdg")).toBeNull();
    expect(rowOf("f").querySelector(".started-next .bdg")).toBeNull();
  });

  it("gives every row two real buttons named for its series; Skip is grey", async () => {
    await draw();
    for (const s of SERIES) {
      expect(named(`On deck: ${s.name}`).tagName).toBe("BUTTON");
      expect(named(`On deck: ${s.name}`).type).toBe("button");
      expect(named(`Skip: ${s.name}`).className).toBe("btn sec sm");
    }
    expect(container.innerHTML).not.toMatch(/danger/);
  });
});

describe("a decision (AC-4)", () => {
  it("On deck on A: one write, a toast naming book 2 with Undo, the row leaves and focus moves on; Undo puts it back", async () => {
    // A is last, so focus goes to the row before it.
    await draw();
    named("On deck: Series A").focus();
    await press(named("On deck: Series A"));
    expect(sent()).toEqual([["/api/books/started", "POST", { seriesId: "a", bookId: "a2", decision: "on_deck" }]]);
    expect(text(container.querySelector(".toast-label"))).toBe("Book A2 On deck");
    expect(container.querySelector(".toast-undo")?.textContent).toBe("Undo");
    expect(rowsShown()).toEqual(["b", "f"]);
    expect(document.activeElement).toBe(named("On deck: Series F"));
    expect([...container.querySelectorAll("h2")].map(text)).toEqual(["This year 2"]);

    await press(container.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(sent()[1]).toEqual(["/api/books/started", "DELETE", { undo: UNDO_A }]);
    expect(rowsShown()).toEqual(["b", "f", "a"]);
  });

  it("focus goes to the next row's On deck, and Undo returns the row to its place, not the end", async () => {
    await draw();
    await press(named("Skip: Series B"));
    expect(text(container.querySelector(".toast-label"))).toBe("Skipped Series B");
    expect(rowsShown()).toEqual(["f", "a"]);
    expect(document.activeElement).toBe(named("On deck: Series F"));
    await press(container.querySelector<HTMLButtonElement>(".toast-undo")!);
    expect(rowsShown()).toEqual(["b", "f", "a"]);
  });

  it("the last decision leaves All caught up. with one action, and focus on the heading", async () => {
    await draw([SERIES[2]]);
    await press(named("Skip: Series A"));
    expect(rowsShown()).toEqual([]);
    const slate = container.querySelector(".slate")!;
    expect(text(slate.querySelector("b"))).toBe("All caught up.");
    expect([...slate.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]))
      .toEqual([["See On deck", "/books/status?tab=next"]]);
    expect(document.activeElement?.tagName).toBe("H1");
  });

  it("a refused decision (409) keeps the row, pushes no toast, and says so in a neutral line", async () => {
    answers["POST /api/books/started"] = () => Response.json({ error: "changed" }, { status: 409 });
    await draw();
    await press(named("On deck: Series F"));
    expect(rowsShown()).toEqual(["b", "f", "a"]);
    expect(container.querySelector(".toast-label")).toBeNull();
    expect(text(rowOf("f").querySelector(".started-problem"))).toBe(
      "Not saved: this series has changed since the list was read. Reload to see it.");
    expect(rowOf("f").querySelector(".started-problem")?.getAttribute("role")).toBe("status");
  });
});
