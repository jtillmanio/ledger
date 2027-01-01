// @vitest-environment happy-dom
// The code audit's sheet, focus and settings bugs (docs/review/code-audit.md: BKU-5, BKU-6, SHR-4, SHR-6, SHR-7):
// what an Undo, a Back or a removed row leaves behind. No database: the routes are stubbed.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CollectionList from "../src/components/CollectionList";
import InlineText from "../src/components/InlineText";
import ParkedReviewSetting from "../src/components/ParkedReviewSetting";
import PlaceThem from "../src/components/PlaceThem";
import RouteSheet from "../src/components/RouteSheet";
import ShowCovers from "../src/components/ShowCovers";
import StartOn from "../src/components/StartOn";
import { UndoProvider } from "../src/components/Undo";
import type { CollectionSeries } from "../src/db/collection-queries";

const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/books" }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let books: { id: string; title: string; author: null; words: number; estimated: boolean }[];

const quarter = (n: number | null) => ({
  period: n ? `2027-Q${n}` : "2027", year: 2027, quarter: n, capacity: 760_000, plannedWords: 1000, statedWords: 1000,
  estimatedWords: 0, books: 1, readBooks: 0, unknownBooks: 0, load: 0, estimatedShare: 0, opensOn: null,
});

beforeEach(() => {
  for (const f of Object.values(router)) f.mockReset();
  books = ["A", "B"].map((n, i) => ({ id: n, title: `Book ${n}`, author: null, words: 200 - i, estimated: false }));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.startsWith("/api/plan?unplaced")) return Response.json({ year: quarter(null), quarters: [1, 2, 3, 4].map(quarter), books });
    if (url === "/api/plan") return Response.json({ ok: true, move: { bookId: "A" } });
    if (url === "/api/books/owned") return Response.json({ change: { kind: "got", copy: { id: 0 } } });
    if (url === "/api/settings") return Response.json({ ok: true });
    throw new Error(url);
  }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const draw = (el: React.ReactNode) => act(async () => root.render(<UndoProvider>{el}</UndoProvider>));
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function click(el: Element | null | undefined) {
  if (!el) throw new Error(`nothing to press in: ${document.body.textContent}`);
  await act(async () => { (el as HTMLElement).click(); });
  await wait();
}
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
/** A press made with the keyboard: `click` alone is a mouse press, which moves no focus (6.106). */
async function pressByKey(el: Element | null | undefined) {
  (el as HTMLElement | null | undefined)?.focus();
  el?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await click(el);
}

describe("Place them, a placement undone (BKU-5)", () => {
  const open = async () => {
    await draw(<main><h1>Plan</h1><PlaceThem year={2027} /></main>);
    await click(button("Place them"));
  };

  it("refreshes the page when the sheet is closed already", async () => {
    await open();
    await click(document.querySelector('[data-period="2027-Q2"]'));
    await click(button("Stop"));
    const before = router.refresh.mock.calls.length;
    await click(button("Undo"));
    expect(router.refresh.mock.calls.length).toBe(before + 1);
  });

  it("comes off the closing card's count, and counts as still without a quarter", async () => {
    books = books.slice(0, 1);
    await open();
    await click(document.querySelector('[data-period="2027-Q2"]'));
    expect(document.querySelector(".place")!.textContent).toContain("1 placed.");
    await click(button("Undo"));
    expect(document.querySelector(".place")!.textContent).toContain("Nothing placed. 1 still has no quarter.");
  });
});

describe("the Collection's Want tab, a row done with (BKU-6)", () => {
  const series = [{
    id: "s", name: "S", owned: 0, total: 5,
    books: Array.from({ length: 5 }, (_, i) => ({
      id: `b${i + 1}`, title: `Book ${i + 1}`, author: null, author_id: null, position: i + 1, cover_url: null, release_date: null,
      state: "want", copies: [{ id: i + 1, format: "physical", name: null, state: "want" }],
    })),
  }] as unknown as CollectionSeries[];
  const at = () => document.activeElement!.getAttribute("aria-label");

  it.each([["Got it", 3, 4], ["Got it", 5, 4], ["Remove", 3, 4]])("%s on row %i moves focus to row %i's", async (verb, row, next) => {
    await draw(<><h1 tabIndex={-1}>Collection</h1><CollectionList tab="want" format="both" series={series} loose={[]} today="2026-12-24" /></>);
    const el = document.querySelector(`[data-copy="${row}"]`)!;
    if (verb === "Got it") await pressByKey(el.querySelector(".cp-got"));
    else {
      await pressByKey(el.querySelector(".row-more-btn"));
      await pressByKey([...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === "Remove"));
    }
    expect(document.querySelector(`[data-copy="${row}"]`)).toBeNull();
    expect(at()).toBe(verb === "Got it" ? `Got it: Book ${next}` : `More for Book ${next}`);
  });
});

describe("Settings' choices reach the pages kept for Back (SHR-4)", () => {
  it("Show covers refreshes", async () => {
    await draw(<ShowCovers initial />);
    await click(container.querySelector('[role="switch"]'));
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("Start on refreshes", async () => {
    await draw(<StartOn initial="last" />);
    await click(container.querySelector("button"));
    await click(button("Books"));
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("Review parked items refreshes, and so does its Undo", async () => {
    await draw(<ParkedReviewSetting initial="quarterly" />);
    await click(button("Monthly"));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    await click(button("Undo"));
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});

describe("a route sheet's exit (SHR-6)", () => {
  const sheet = <RouteSheet label="Book"><p>Body</p></RouteSheet>;
  const close = () => document.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
  /** The exit's animation, held open until the test ends it. */
  function holdExit() {
    let end = () => {};
    const finished = new Promise<void>((r) => { end = r; });
    document.querySelector<HTMLElement>('[role="dialog"]')!.getAnimations = () => [{ finished } as unknown as Animation];
    return () => act(async () => { end(); await new Promise((r) => setTimeout(r, 0)); });
  }

  it("goes back once", async () => {
    await draw(sheet);
    const end = holdExit();
    await click(close());
    await end();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("goes back no further when Back was pressed while it played", async () => {
    await draw(sheet);
    const end = holdExit();
    await click(close());
    await act(async () => { window.dispatchEvent(new PopStateEvent("popstate")); });
    await end();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("goes back no further once the sheet is gone", async () => {
    await draw(sheet);
    const end = holdExit();
    await click(close());
    await draw(null);
    await end();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe("a text edited in place, its screen left (SHR-7)", () => {
  const save = vi.fn(async () => ({ undo: async () => {} }));
  let leave: () => void;
  function Screen() {
    const [there, setThere] = useState(true);
    leave = () => setThere(false);
    return there ? <InlineText value="old" label="Note" add={{ text: "Add a note" }} save={save} saved="Saved the note" /> : <p>Elsewhere</p>;
  }
  const field = () => container.querySelector("textarea")!;
  beforeEach(async () => {
    save.mockClear();
    await draw(<Screen />);
    await click(container.querySelector(".inline-text"));
  });

  it("saves what was typed", async () => {
    field().value = "half a note";
    await act(async () => leave());
    await wait();
    expect(save.mock.calls).toEqual([["half a note"]]);
    expect(document.body.textContent).toContain("Saved the note");
  });

  it("saves nothing when nothing changed, or after Esc", async () => {
    await act(async () => leave());
    expect(save).not.toHaveBeenCalled();
    await draw(<Screen key="again" />);
    await click(container.querySelector(".inline-text"));
    field().value = "not this";
    await act(async () => { field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    await act(async () => leave());
    expect(save).not.toHaveBeenCalled();
  });
});
